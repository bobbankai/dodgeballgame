// The sky: painted gradient, sun and glow, stars, and banked clouds with lit rims.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, positionWorld, cameraPosition, normalize, dot, mix, smoothstep, saturate, max, pow, mrt, abs, floor, fract, sin, uniform, positionLocal, If, atan } from './tsl';
import { U } from './env'; import { sane, nz, hash12 } from './noise'; import { ID } from './toon';
export const eclipse = uniform(0);
export const skyColor = Fn(([rd]: any) => {
  const y = rd.y.toVar(), s = dot(rd, U.sunDir).toVar();
  const c = mix(U.skyHor, U.skyMid, smoothstep(-.02, .22, y)).toVar(); c.assign(mix(c, U.skyTop, smoothstep(.12, .75, y))); c.assign(mix(c, U.fogCol, smoothstep(.02, -.12, y)));
  c.addAssign(U.skyGlow.mul(pow(saturate(s), 5).mul(.32).add(pow(saturate(s), 48).mul(.5))));
  return c;
});
/** Clouds as a painter lays them: heaped masses built from round puffs, a lit side, a blue-violet underside. rgb + cover */
const heap = (q: any) => nz(q).r.mul(.56).add(float(1).sub(nz(q.mul(2.9).add(.31)).a).mul(.24)).add(float(1).sub(nz(q.mul(6.7).add(.13)).a).mul(.13)).add(float(1).sub(nz(q.mul(15.3)).a).mul(.07));
export const tower = uniform(0);
export const cloudAt = Fn(([rd]: any) => {
  const y = max(rd.y.add(.09), .03), w = vec2(U.time.mul(.0014), U.time.mul(.0006));
  const q = rd.xz.div(y).mul(.062).add(w).toVar(); q.addAssign(nz(q.mul(2.3)).rg.sub(.5).mul(.018));
  const d = heap(q).toVar(), d2 = heap(q.add(U.sunDir.xz.mul(.020)));
  const th = float(.86).sub(U.cloud.mul(.42)); const cov = smoothstep(th, th.add(.07), d).mul(smoothstep(-.01, .10, rd.y)).toVar();
  const core = smoothstep(th, th.add(.26), d).toVar(), li = saturate(d.sub(d2).mul(4.2).add(.62).sub(core.mul(.42))).toVar();
  // towers on the horizon: the great white clouds of late summer
  const az = atan(rd.x, rd.z).div(6.28318), tq = vec2(az.mul(3).add(w.x.mul(.3)), rd.y.mul(.62)).toVar(); const te = heap(tq.mul(1.2)).toVar(), th2 = nz(vec2(az.mul(3), .37)).r; const top = th2.mul(.62).sub(.12).toVar();
  const td = te.sub(smoothstep(0, 1, rd.y.div(max(top, .02))).mul(.62)).toVar(), tc = smoothstep(.10, .16, td).mul(tower).mul(smoothstep(-.03, .02, rd.y)).toVar(); const tl = saturate(te.sub(heap(tq.mul(1.2).add(vec2(U.sunDir.x.mul(rd.z).sub(U.sunDir.z.mul(rd.x)).mul(.016), .014)))).mul(4.4).add(.62)).toVar();
  li.assign(mix(li, tl, tc)); core.assign(mix(core, .45, tc)); cov.assign(max(cov, tc));
  const s = pow(saturate(dot(rd, U.sunDir)), 7); const three = smoothstep(.12, .45, li).mul(.5).add(smoothstep(.45, .8, li).mul(.5));
  const col = mix(U.cloudDark, U.cloudLit, three).add(U.skyGlow.mul(s).mul(float(1).sub(core)).mul(1.1)); return vec4(mix(col, U.skyHor, smoothstep(.16, .0, rd.y).mul(.5)), cov);
});
export function makeSky() {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.side = THREE.BackSide; m.depthWrite = false; m.name = 'sky';
  m.colorNode = Fn(() => {
    const rd = normalize(positionWorld.sub(cameraPosition)).toVar(), c = skyColor(rd).toVar(), s = dot(rd, U.sunDir).toVar();
    // stars: two layers of cells, the bright ones breathing
    const g = rd.xz.div(abs(rd.y).add(.55)).mul(62).toVar(), id = floor(g), h = hash12(id).toVar(), f = fract(g).sub(.5).sub(vec2(hash12(id.add(7.1)), hash12(id.add(3.7))).sub(.5).mul(.6));
    const st = smoothstep(.085, .0, f.length()).mul(smoothstep(.72, 1, h)).mul(sin(U.time.mul(h.mul(3).add(.6)).add(h.mul(90))).mul(.35).add(.75)); const milk = pow(nz(rd.xz.mul(.35).add(rd.y.mul(.2))).r, 2.2).mul(smoothstep(.5, .0, abs(rd.x.mul(.6).add(rd.z.mul(.5)).add(rd.y.mul(-.15)))));
    c.addAssign(U.stars.mul(smoothstep(-.02, .25, rd.y)).mul(st.mul(1.5).mul(mix(vec3(.7, .85, 1), vec3(1, .85, .7), fract(h.mul(17)))).add(milk.mul(vec3(.20, .22, .42)))));
    const disc = smoothstep(.99945, .99972, s); c.addAssign(U.sunCol.mul(U.sunPow).mul(disc).mul(3).mul(float(1).sub(eclipse)));
    const cl = cloudAt(rd).toVar(); c.assign(mix(c, cl.rgb, cl.a.mul(.95)));
    // black sun: a hole in the sky with a torn corona
    const an = rd.sub(U.sunDir), r = an.length().toVar(); const tear = nz(vec2(an.x.div(r.add(.001)), an.y.div(r.add(.001))).mul(.35).add(U.time.mul(.01))).r;
    const cor = pow(saturate(float(1).sub(r.sub(.095).div(tear.mul(.32).add(.05)))), 2.2).mul(step1(r, .092)); c.addAssign(eclipse.mul(cor).mul(U.skyGlow).mul(2.4)); c.assign(mix(c, vec3(.004, 0, .01), eclipse.mul(smoothstep(.0975, .0935, r))));
    c.addAssign(U.flashCol.mul(U.flash).mul(cl.a.mul(.5).add(.12)));
    return vec4(sane(c), 1);
  })();
  m.mrtNode = mrt({ aux: vec4(0, 0, ID.env, 5000) });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.onBeforeRender = (_r, _s, cam) => { mesh.position.setFromMatrixPosition(cam.matrixWorld); mesh.updateMatrixWorld(); }; return mesh;
}
const step1 = (r: any, e: number) => smoothstep(e, e + .002, r); void positionLocal; void If;
