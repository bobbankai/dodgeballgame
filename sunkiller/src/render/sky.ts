// The sky dome, and the fog colour that has to match it. Two complete skies are kept so one can burn away into the
// other (The Last Noon). `ring` is the dead sun: a black disc with a thin white-hot edge.
import * as THREE from 'three/webgpu';
import { G } from './globals';
import { noise } from './noise';
import { Fn, abs, atan, cross, dot, exp, float, floor, fract, hash, max, mix, normalize, pow, positionWorld, cameraPosition, saturate, smoothstep, step, uniform, vec2, vec3, vec4, positionLocal, sqrt, min, select, If, type N } from './tsl';
import { lerp } from '../core/math';

export interface SkyDef {
  zen: string; hor: string; gnd: string;
  glow: string; glowAmt: number; glowPow: number;
  /** azimuth (0 = +Z, 90 = +X) and elevation in degrees */
  sun: [number, number]; sunCol: string; sunI: number; sunR: number; corona: number; dead: number;
  stars: number; cov: number; lit: string; shade: string; speed: number;
  /** the evening side: the horizon opposite the sun, and how much of it there is */ anti: string; antiAmt: number;
}
export const SKY0: SkyDef = { zen: '#05060b', hor: '#141a26', gnd: '#07090e', glow: '#5b7ba8', glowAmt: 0.2, glowPow: 5, sun: [180, 24], sunCol: '#ffffff', sunI: 3, sunR: 2.4, corona: 0.6, dead: 1, stars: 0, cov: 0.5, lit: '#2c3a52', shade: '#0a0d14', speed: 1, anti: '#6f78a8', antiAmt: 0 };

const mk = () => ({
  zen: uniform(new THREE.Color()) as N, hor: uniform(new THREE.Color()) as N, gnd: uniform(new THREE.Color()) as N, glow: uniform(new THREE.Color()) as N, sunCol: uniform(new THREE.Color()) as N, lit: uniform(new THREE.Color()) as N, shade: uniform(new THREE.Color()) as N, anti: uniform(new THREE.Color()) as N,
  dir: uniform(new THREE.Vector3(0, 0.4, -1).normalize()) as N, a: uniform(new THREE.Vector4()) as N, b: uniform(new THREE.Vector4()) as N, c: uniform(new THREE.Vector4()) as N,
}); // a: glowAmt glowPow sunI sunR(rad)  b: corona dead stars cov  c: speed antiAmt
type U = ReturnType<typeof mk>;
export const A = mk(), B = mk();
export const burn = uniform(0) as N, burnCol = uniform(new THREE.Color('#ffb648')) as N;

export const dirOf = (az: number, el: number, out = new THREE.Vector3()) => { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
const COLS = ['zen', 'hor', 'gnd', 'glow', 'sunCol', 'lit', 'shade', 'anti'] as const;
export function writeSky(u: U, d: SkyDef) {
  for (const k of COLS) u[k].value.set(d[k]);
  dirOf(d.sun[0], d.sun[1], u.dir.value); u.a.value.set(d.glowAmt, d.glowPow, d.sunI, (d.sunR * Math.PI) / 180); u.b.value.set(d.corona, d.dead, d.stars, d.cov); u.c.value.x = d.speed; u.c.value.y = d.antiAmt;
}
const c1 = new THREE.Color(), c2 = new THREE.Color();
/** blend two sky definitions (colours in linear light) */
export function mixSky(a: SkyDef, b: SkyDef, t: number, u: U = A) {
  for (const k of COLS) u[k].value.copy(c1.set(a[k])).lerp(c2.set(b[k]), t);
  dirOf(lerp(a.sun[0], b.sun[0], t), lerp(a.sun[1], b.sun[1], t), u.dir.value);
  u.a.value.set(lerp(a.glowAmt, b.glowAmt, t), lerp(a.glowPow, b.glowPow, t), lerp(a.sunI, b.sunI, t), (lerp(a.sunR, b.sunR, t) * Math.PI) / 180); u.b.value.set(lerp(a.corona, b.corona, t), lerp(a.dead, b.dead, t), lerp(a.stars, b.stars, t), lerp(a.cov, b.cov, t)); u.c.value.x = lerp(a.speed, b.speed, t); u.c.value.y = lerp(a.antiAmt, b.antiAmt, t);
}

/** how far a direction is turned away from the sun, 0 .. antiAmt */
export const away = (d: N, u: U = A): N => smoothstep(0.45, -0.80, dot(d.xz, u.dir.xz).div(max(d.xz.length().mul(u.dir.xz.length()), 0.0001))).mul(u.c.y);
const base = (d: N, u: U) => {
  // opposite the sun: the blue of the coming night low down, rose above it
  const w = away(d, u), eve = mix(u.anti, mix(u.hor, u.anti, 0.30), smoothstep(0.02, 0.24, d.y)), hor = mix(u.hor, eve, w), m = saturate(dot(d, u.dir)); let c: N = mix(hor, u.zen, smoothstep(0, 1, pow(saturate(d.y), 0.6))); c = mix(c, u.gnd, smoothstep(0, -0.22, d.y));
  return c.add(u.glow.mul(pow(m, u.a.y).add(pow(m, u.a.y.mul(9)).mul(0.7))).mul(u.a.x));
};
/** where the burn has reached, 0..1, and its glowing edge */
const burnAt = (d: N) => { const n = noise(d.xz.mul(0.7).add(d.y.mul(0.3))).r.mul(0.55).add(noise(d.xy.mul(1.9).add(3.1)).r.mul(0.2)), h = burn.mul(1.9).sub(n).sub(saturate(d.y).oneMinus().mul(0.75)); return vec2(smoothstep(0, 0.05, h), exp(abs(h.sub(0.02)).mul(-26)).mul(step(0.001, burn)).mul(step(burn, 0.999))); };
/** fog colour for a view direction */
export const horizon = (d: N) => { const f = normalize(vec3(d.x, max(d.y, 0.015).mul(0.6), d.z)); return mix(base(f, A), base(f, B), smoothstep(0.25, 0.8, burn)); };

/** the light the sun leaves in mist, seen along `d`: most of it straight towards the sun one sees */
export const shine = (d: N): N => { const co = dot(d, A.dir), lobe = (g: number) => { const x = float(1 + g * g).sub(co.mul(2 * g)); return float(1 - g * g).div(x.mul(sqrt(x))); }; return G.key.mul(lobe(0.62).mul(0.55).add(lobe(-0.2).mul(0.45))).mul(G.airSun); };
/** how much of the sun's light arrives at P (all of it, unless the sun is a thing near by); `faroff`: out where the world ends */
export const reaches = (P: N): N => { const v = P.sub(G.sunNear.xyz), w = G.sunNear.w; return select(w.greaterThan(0), min(w.mul(w).div(dot(v, v).add(1)), 2.5), float(1)); }, /** the mist round a near sun glows, and lights what stands in it from everywhere */ aglow = (P: N): N => { const v = P.sub(G.sunNear.xyz), w = G.sunNear.w; return G.key.mul(G.airSun).mul(min(w.mul(w).div(dot(v, v).add(1)), 2.5)); }, faroff = (): N => select(G.sunNear.w.greaterThan(0), float(0.03), float(1));
/** how much of the sky lies behind mist, looking from P along `d` to where the world ends */
export const hidden = (P: N, d: N): N => { const k = max(d.y.mul(G.fog.z), 1e-5); return exp(G.fog.x.mul(exp(max(P.y.sub(G.fog.w), 0).mul(G.fog.z).negate())).mul(float(1).sub(exp(k.mul(-500))).div(k)).mul(G.fogMix).negate()).oneMinus(); };
/** the sky without its drawing, the clouds as an even veil: what still water mirrors where the picture itself knows nothing. `mist`: how much of it lies behind mist (`hidden`) */
export const veiled = (d: N, mist?: N): N => { const f = normalize(vec3(d.x, max(d.y, 0.015), d.z)), one = (u: U) => { const b = base(f, u).toVar(), c = mix(b, mix(u.shade, u.lit, 0.42).add(u.glow.mul(pow(saturate(dot(f, u.dir)), 7)).mul(u.a.x).mul(0.6)), smoothstep(0, 0.16, f.y).mul(u.b.w.mul(1.25).min(1)).mul(0.85)); return mist ? mix(c, b.mul(G.fogTint).add(shine(f).mul(faroff())), mist) : c; }; return mix(one(A), one(B), smoothstep(0.25, 0.8, burn)); };
const full = (d: N, u: U) => {
  const t = G.time.mul(u.c.x); let c: N = base(d, u); const m = dot(d, u.dir), ang = float(1).sub(m).mul(2).max(0).sqrt(), r = ang.div(u.a.w);
  // sun disc, corona, or the ring of the dead one
  const right = normalize(cross(vec3(0, 1, 0.001), u.dir)), up = cross(u.dir, right), px = dot(d, right), py = dot(d, up), th = atan(py, px);
  const wisps = noise(vec2(th.mul(0.4774), r.mul(0.03).sub(t.mul(0.004)))).r.mul(0.65).add(noise(vec2(th.mul(1.2732).add(t.mul(0.006)), r.mul(0.05))).b.mul(0.35));
  const out = max(r.sub(1), 0), cor = exp(out.mul(-1.6)).mul(0.55).add(exp(out.mul(mix(float(0.9), 0.22, smoothstep(0.35, 0.75, wisps))).negate()).mul(0.5)).mul(u.b.x).mul(smoothstep(0.96, 1.02, r));
  const disc = smoothstep(1.02, 0.975, r), limb = mix(float(0.75), 1, saturate(float(1).sub(r.mul(r)))); const ringW = exp(abs(r.sub(1.005)).mul(-34)).add(exp(abs(r.sub(1.01)).mul(-9)).mul(0.25)), bead = smoothstep(0.86, 1, wisps.add(0.35));
  const alive = u.sunCol.mul(u.a.z).mul(disc.mul(limb).add(cor)), dead = u.sunCol.mul(u.a.z).mul(ringW.mul(bead.mul(0.6).add(0.7)).add(cor.mul(0.7)));
  c = mix(c, c.mul(0.02), disc.mul(u.b.y)); c = c.add(mix(alive, dead, u.b.y));
  // stars
  const g = d.xz.div(float(1).add(abs(d.y))).mul(70), cell = floor(g), f = fract(g).sub(0.5), h = hash(cell.x.add(cell.y.mul(157.3)).add(900)), h2 = hash(cell.x.mul(3.7).add(cell.y.mul(91.1)).add(300)), off = vec2(h2.sub(0.5), fract(h2.mul(17.3)).sub(0.5)).mul(0.7);
  c = c.add(vec3(0.85, 0.92, 1).mul(smoothstep(0.075, 0, f.sub(off).length()).mul(step(0.8, h)).mul(h2.mul(1.4).add(0.3)).mul(u.b.z).mul(smoothstep(0.02, 0.25, d.y)).mul(smoothstep(1, 2.4, r)).mul(G.time.mul(2).add(h.mul(60)).sin().mul(0.25).add(0.8))));
  // clouds: two drifting layers, lit from the sun's side
  const q = d.xz.div(max(d.y, 0).add(0.16)), dr = vec2(t.mul(0.0012), t.mul(0.0005)), sl = u.dir.xz.mul(0.022);
  const n1 = noise(q.mul(0.045).add(dr)).g, n2 = noise(q.mul(0.13).add(dr.mul(1.9))).r, n3 = noise(q.mul(0.36).sub(dr)).g, dens = n1.mul(0.56).add(n2.mul(0.30)).add(n3.mul(0.14)), dens2 = noise(q.mul(0.045).add(dr).add(sl)).g.mul(0.56).add(noise(q.mul(0.13).add(dr.mul(1.9)).add(sl.mul(1.6))).r.mul(0.30)).add(n3.mul(0.14));
  const thr = float(1).sub(u.b.w), cv = smoothstep(thr, thr.add(0.16), dens).mul(smoothstep(0.0, 0.10, d.y)).mul(step(0.001, u.b.w)), li = saturate(dens.sub(dens2).mul(7).add(0.42)), edge = smoothstep(thr.add(0.14), thr.add(0.02), dens);
  const near = pow(saturate(m), 7), cc = mix(u.shade, u.lit, li.mul(0.75).add(edge.mul(0.25))).add(u.glow.mul(near).mul(edge.mul(0.9).add(0.15)).mul(u.a.x).mul(1.6));
  return mix(c, cc, cv.mul(0.94).mul(smoothstep(0, 1.2, r).mul(0.6).add(0.4)));
};

export function makeSky() {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
  m.fragmentNode = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)).toVar(), col = full(d, A).toVar();
    If(burn.greaterThan(0.0005), () => { const e = burnAt(d).toVar(); If(e.x.greaterThan(0.001), () => { col.assign(mix(col, full(d, B), e.x)); }); col.addAssign(burnCol.mul(e.y).mul(5)); });
    return vec4(mix(col, G.silBg, G.silW), 0); // alpha 0 marks sky for the light shafts
  })();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); mesh.name = 'sky'; mesh.frustumCulled = false; mesh.renderOrder = 100; mesh.scale.setScalar(900); // opaque, drawn last: only empty pixels pay for it
  mesh.onBeforeRender = (_r: any, _s: any, cam: any) => { mesh.position.setFromMatrixPosition(cam.matrixWorld); mesh.scale.setScalar(cam.far * 0.9); mesh.updateMatrixWorld(true); };
  void positionLocal; return mesh;
}
