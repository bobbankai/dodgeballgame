import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, uniform, texture, positionWorld, positionView, cameraPosition, cameraViewMatrix, normalize, dot, mix, smoothstep, saturate, pow, mrt, length, abs, reflect, max, sin } from './tsl';
import { U } from './env'; import { sane, nz, brush, within } from './noise'; import { ID, gbuf } from './gbuf'; import { mirrorTex, mirrored, rainRipple } from './paint'; import { skyColor } from './sky'; import { lampLight, throughAir } from './lit'; import { SunShadow } from './shadow';
export type WaterOpt = { deep: number; shallow: number; calm?: number; foam?: number; clear?: number };
/** Rings from feet and blades: xyz = centre and age, w = strength. */
export const ringU = (() => { const a = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 9, 0)); return a; })();
export function waterMaterial(o: WaterOpt, hTex: THREE.Texture | null, ext: any, sun: SunShadow, rings: any) {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.name = 'water'; const D = new THREE.Color(o.deep), S = new THREE.Color(o.shallow), calm = o.calm ?? .6;
  m.colorNode = Fn(() => {
    const P = positionWorld.toVar(), V = normalize(cameraPosition.sub(P)).toVar(), d = length(cameraPosition.sub(P)).toVar(), q = P.xz, t = U.time;
    const n1 = nz(q.mul(.055).add(vec2(t.mul(.011), t.mul(.007)))).rg.sub(.5), n2 = nz(q.mul(.19).add(vec2(t.mul(-.021), t.mul(.017)))).gr.sub(.5); const w = n1.mul(.8).add(n2.mul(.45)).mul(float(1).sub(calm).mul(.42)).toVar();
    w.addAssign(rainRipple(q).xy.mul(.16));
    for (let i = 0; i < 6; i++) { const r = rings.element(i); If(r.w.greaterThan(1e-4), () => { const v = q.sub(r.xy), l = length(v), R = r.z.mul(2.6); w.addAssign(v.div(l.add(.02)).mul(sin(l.sub(R).mul(16)).mul(smoothstep(.55, 0, abs(l.sub(R)))).mul(r.w))); }); }
    const N = normalize(vec3(w.x, 1, w.y)).toVar(); const dep = hTex ? U.waterY.sub(texture(hTex, q.sub(ext.xy).div(ext.z).add(.5)).level(0).r).toVar() : float(3).toVar();
    const far = smoothstep(12, 70, d); const R = reflect(V.negate(), N); const sky = skyColor(normalize(vec3(R.x, abs(R.y).max(.02), R.z))); const mir = mirrorTex.node ? mirrored(P, vec2(N.x, N.z.mul(.7)).mul(mix(float(.16), float(.05), far)), smoothstep(6, 60, d).mul(.35).add(.08), sky, float(1)) : sky;
    const sh = sun.at(P, vec3(0, 1, 0)); const amb = mix(U.ambBot, U.ambTop, .85).mul(U.ambPow), E = amb.add(U.sunCol.mul(U.sunPow).mul(sh.mul(.6).add(.1))); const k = smoothstep(0, o.clear ?? 1.2, dep); const body = mix(vec3(S.r, S.g, S.b), vec3(D.r, D.g, D.b), k).mul(brush(q.mul(.11).add(w)).b.mul(.25).add(.88)).mul(E).toVar();
    const lamp = lampLight(P, N, V, float(0), float(.6), float(1), float(120)); body.addAssign(vec3(S.r, S.g, S.b).mul(lamp.rgb).mul(.5));
    const fr = pow(float(1).sub(saturate(dot(N, V))), 3.4).mul(.92).add(.06).toVar(); const col = mix(body, mir, fr).toVar(); col.addAssign(lamp.rgb.add(.001).normalize().mul(lamp.a).mul(.7)); 
    // sun or moon on the water: not a disc but a path of small broken flecks, thickest under the light, in a soft shine. Right under the eye a fleck would be as big as a hand, a white hole in the picture: there only the shine is left
    const H = normalize(U.sunDir.add(V)), g1 = nz(q.mul(.31).add(vec2(t.mul(.013), t.mul(-.009)))).rg.sub(.5), g2 = nz(q.mul(1.13).add(vec2(t.mul(-.029), t.mul(.023)))).gr.sub(.5), Ng = normalize(vec3(w.x.add(g1.x.mul(.20)).add(g2.x.mul(.30)), 1, w.y.add(g1.y.mul(.20)).add(g2.y.mul(.30))));
    col.addAssign(U.sunCol.mul(U.sunPow).mul(sh).mul(smoothstep(.45, .8, pow(saturate(dot(Ng, H)), 900)).mul(smoothstep(1.4, 6, d)).mul(1.7).add(pow(saturate(dot(N, H)), 70).mul(.10))));
    If(dep.lessThan(.28), () => { const fq = q.mul(.6).add(t.mul(.02)), fo = smoothstep(.16, .02, dep.add(within(nz(fq), fq).g.sub(.5).mul(.16)).add(sin(t.mul(.9).add(q.x.mul(.3))).mul(.03))).mul(o.foam ?? .5); col.assign(mix(col, E.mul(.75), fo.mul(smoothstep(-.02, .01, dep)))); }); void max; // only where it is shallow
    return vec4(sane(throughAir(col, P)), 1);
  })();
  /* it faces up: left at zero it would seem to face the eye, and the shading of nooks and corners would darken open water */ m.mrtNode = mrt({ aux: gbuf(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz, ID.water) }); return m;
}
void uniform;
