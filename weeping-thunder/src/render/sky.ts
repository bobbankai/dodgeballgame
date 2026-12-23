// The sky: a painted gradient, stars, sun or black sun, a deck of broken cloud overhead and heaped clouds round the
// horizon. The clouds were marched offline and hold how they look lit from six sides; the sun of the moment mixes them.
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, positionWorld, cameraPosition, normalize, dot, mix, smoothstep, saturate, max, pow, mrt, abs, floor, fract, sin, common, atan, texture, step, length, asin } from './tsl';
import { U } from './env'; import { sane, nz, hash12, ANISO } from './noise'; import { ID, gbuf, kept, FAR } from './gbuf'; import { grabImage } from '../core/net'; import { handOver } from './keep'; import { BEHIND } from './lean';
export const eclipse = common(0), tower = common(0);
const T: Record<string, any> = {}; let ready = false;
export async function skyInit() {
  if (ready) return; ready = true;
  await Promise.all(['heap_a', 'heap_b', 'deck_a', 'deck_b'].map(async n => { const b = await grabImage(`env/sky_${n}.webp`); const t = handOver(new THREE.Texture(b as any)); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = n[0] === 'h' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = n[0] === 'h' ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = n[0] !== 'h'; t.anisotropy = n[0] === 'h' ? 1 : ANISO(8); t.needsUpdate = true; T[n] = t; }));
}
export const skyColor = Fn(([rd]: any) => {
  const y = rd.y.toVar(), s = dot(rd, U.sunDir).toVar();
  const c = mix(U.skyHor, U.skyMid, smoothstep(-.02, .22, y)).toVar(); c.assign(mix(c, U.skyTop, smoothstep(.12, .75, y))); c.assign(mix(c, U.fogCol, smoothstep(.02, -.12, y)));
  c.addAssign(U.skyGlow.mul(pow(saturate(s), 5).mul(.32).add(pow(saturate(s), 48).mul(.5))));
  return c;
});
const pick = (k: any, a: any, b: any) => mix(b, a, step(0, k)); // which of two opposite sides the light is on
/** Shade, body, and lit side, with the step between them kept a little hard, as gouache dries. */
const wash = (L: any) => { const l = saturate(L).toVar(), mid = mix(U.cloudDark, U.cloudLit, .56); const t = smoothstep(.06, .50, l), h = smoothstep(.40, .92, l); return mix(mix(U.cloudDark, mid, t), U.cloudLit.mul(U.sunPow.mul(.30).add(.95)), h); };
/** How the painted sheet of cloud takes light from the side, 0..1, and how thick it is; for clouds seen from above. */
export const deckSide = (q: any, S: any, l: any) => { const a = texture(T.deck_a, q).level(l).toVar(), b = texture(T.deck_b, q).level(l).toVar(), k = S.xz.mul(S.xz).div(dot(S.xz, S.xz)); return vec2(pick(S.x, a.r, a.b).mul(k.x).add(pick(S.z, b.r, b.b).mul(k.y)), b.g); };
/** rgb + cover */
export const cloudAt = Fn(([rd]: any) => {
  const S = U.sunDir, s = saturate(dot(rd, S)).toVar(), fr = nz(rd.xz.mul(5.3).add(rd.y.mul(7.1))).toVar();
  // the deck: a sheet of cloud on a plane above, drifting
  const q = rd.xz.div(max(rd.y.add(.085), .03)).mul(.26).add(vec2(U.time.mul(.0011), U.time.mul(.0004))).toVar(); q.addAssign(fr.rg.sub(.5).mul(.012)); const da = texture(T.deck_a, q).toVar(), db = texture(T.deck_b, q).toVar();
  const dl = pick(S.x, da.r, da.b).mul(S.x.mul(S.x)).add(pick(S.z, db.r, db.b).mul(S.z.mul(S.z))).add(da.g.mul(S.y.mul(S.y))).toVar(), th = mix(float(.92), float(-.30), smoothstep(.25, 1, U.cloud)); const thick = db.g.add(fr.g.sub(.5).mul(.10)).toVar();
  const dc = smoothstep(th, th.add(.34), thick).mul(smoothstep(-.02, .10, rd.y)).toVar(); const veil = float(1).sub(dc.mul(dc)); const col = wash(dl.mul(.9).add(veil.mul(.22)).sub(thick.mul(.10))).toVar(); col.addAssign(U.skyGlow.mul(pow(s, 7)).mul(veil.mul(.9).add(.12)));
  col.assign(mix(col, U.skyHor, smoothstep(.17, .0, rd.y).mul(.55))); const cov = dc.toVar();
  // the heaps: a panorama of half the horizon, seen twice round
  const az = atan(rd.x, rd.z), el = asin(rd.y.clamp(-1, 1)).mul(180 / Math.PI); const uv = vec2(az.div(Math.PI).add(U.time.mul(.00016)), float(1).sub(el.add(2).div(60))).toVar(); uv.addAssign(fr.gr.sub(.5).mul(vec2(.0022, .0050)));
  const ha = texture(T.heap_a, uv).level(0).toVar(), hb = texture(T.heap_b, uv).level(0).toVar(); const hz = length(rd.xz).max(1e-3), eaz = vec2(rd.z, rd.x.negate()).div(hz); const a = dot(S.xz, eaz).toVar(), c = dot(S, rd).toVar(), b2 = max(float(1).sub(a.mul(a)).sub(c.mul(c)), 0).toVar();
  const hl = pick(a, ha.r, ha.b).mul(a.mul(a)).add(ha.g.mul(b2)).add(pick(c, hb.r, hb.b).mul(c.mul(c))).toVar(); const amt = max(tower, U.heap), ht = mix(float(1.05), float(.30), amt).toVar(); const hc = smoothstep(ht, ht.add(.22), hb.g.add(fr.g.sub(.5).mul(.08))).mul(step(-2, el)).mul(smoothstep(58, 50, el)).mul(smoothstep(0, .2, amt)).mul(smoothstep(-1.5, 4.5, el)).toVar();
  const hcol = wash(hl.mul(1.12).add(ha.g.mul(.16)).sub(.06)).toVar(); hcol.addAssign(U.skyGlow.mul(pow(s, 9)).mul(hb.r.mul(1.1).add(float(1).sub(hb.g).mul(.8)))); hcol.assign(mix(hcol, U.skyHor, smoothstep(15, 0, el).mul(.78)));
  col.assign(mix(col, hcol, hc)); cov.assign(max(cov, hc)); return vec4(col, cov);
});
export function makeSky() {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.side = THREE.BackSide; m.depthWrite = false; m.name = 'sky';
  m.colorNode = Fn(() => {
    const rd = normalize(positionWorld.sub(cameraPosition)).toVar(), c = skyColor(rd).toVar(), s = dot(rd, U.sunDir).toVar();
    // stars: two layers of cells, the bright ones breathing
    If(U.stars.greaterThan(0), () => { const g = rd.xz.div(abs(rd.y).add(.55)).mul(62).toVar(), id = floor(g), h = hash12(id).toVar(), f = fract(g).sub(.5).sub(vec2(hash12(id.add(7.1)), hash12(id.add(3.7))).sub(.5).mul(.6));
    const st = smoothstep(.085, .0, f.length()).mul(smoothstep(.72, 1, h)).mul(sin(U.time.mul(h.mul(3).add(.6)).add(h.mul(90))).mul(.35).add(.75)); const milk = pow(nz(rd.xz.mul(.35).add(rd.y.mul(.2))).r, 2.2).mul(smoothstep(.5, .0, abs(rd.x.mul(.6).add(rd.z.mul(.5)).add(rd.y.mul(-.15)))));
    c.addAssign(U.stars.mul(smoothstep(-.02, .25, rd.y)).mul(st.mul(1.5).mul(mix(vec3(.7, .85, 1), vec3(1, .85, .7), fract(h.mul(17)))).add(milk.mul(vec3(.20, .22, .42))))); });
    const cl = cloudAt(rd).toVar(), open = float(1).sub(cl.a).toVar(); c.assign(mix(c, cl.rgb, cl.a));
    const disc = smoothstep(.99945, .99972, s); c.addAssign(U.sunCol.mul(U.sunPow).mul(disc.mul(3).add(smoothstep(.985, 1, s).mul(.35))).mul(float(1).sub(eclipse)).mul(open.mul(open)));
    // black sun: a hole in the sky with a torn corona
    If(eclipse.greaterThan(0), () => { const an = rd.sub(U.sunDir), r = an.length().toVar(); const tear = nz(vec2(an.x.div(r.add(.001)), an.y.div(r.add(.001))).mul(.35).add(U.time.mul(.01))).r;
    const cor = pow(saturate(float(1).sub(r.sub(.095).div(tear.mul(.32).add(.05)))), 2.2).mul(smoothstep(.092, .094, r)); c.addAssign(eclipse.mul(cor).mul(U.skyGlow).mul(2.4)); c.assign(mix(c, vec3(.004, 0, .01), eclipse.mul(smoothstep(.0975, .0935, r)))); });
    c.addAssign(U.flashCol.mul(U.flash).mul(cl.a.mul(.5).add(.12)));
    return vec4(sane(c), 1);
  })();
  m.mrtNode = mrt({ aux: gbuf(vec2(0), ID.env), output: kept(FAR) });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BEHIND.dome, 48, 24), m); mesh.frustumCulled = false; mesh.renderOrder = BEHIND.sky; mesh.onBeforeRender = (_r, _s, cam) => { mesh.position.setFromMatrixPosition(cam.matrixWorld); mesh.updateMatrixWorld(); }; return mesh;
}
