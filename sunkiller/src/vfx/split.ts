// A drum of a broken column that comes flying, and the light goes through it: two halves, smooth as glass where they were cut,
// the faces still hot. The stone is a heap of flat faces; a plane cuts every face it meets, and closes both halves.
import * as THREE from 'three/webgpu';
import { CelMaterial } from '../render/cel';
import { noise } from '../render/noise';
import { abs, attribute, exp, float, length, min, mix, saturate, smoothstep, uniform, varying, vec2, vec3, type N } from '../render/tsl';
import { Rng, clamp } from '../core/math';
import { movers } from '../render/motion';
import { ember } from './marks';

type P3 = THREE.Vector3; type Face = { p: P3[]; /** 0 weathered skin, 1 torn stone, 2 the cut */ k: number };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** a fluted drum lying about the y axis, both ends broken off */
function drum(r: number, h: number, R: Rng): Face[] {
  const n = 20, F: Face[] = [], lo: P3[] = [], hi: P3[] = [], tl = R.range(-0.16, 0.16), tz = R.range(-0.16, 0.16);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, q = r * (i % 2 ? 0.93 : 1) * R.range(0.985, 1.015), x = Math.cos(a) * q, z = Math.sin(a) * q; lo.push(V(x, -h / 2 + R.range(-0.05, 0.05) * h, z)); hi.push(V(x, h / 2 + (x * tl + z * tz) / r * h + R.range(-0.07, 0.07) * h, z)); }
  const a = V(0, -h / 2 - 0.02 * h, 0), b = V(0, h / 2 + 0.05 * h, 0); for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push({ p: [lo[i], hi[i], hi[j], lo[j]], k: 0 }, { p: [a, lo[i], lo[j]], k: 1 }, { p: [b, hi[j], hi[i]], k: 1 }); } return F;
}
/** what lies on the side the plane's normal points to, closed again */
function half(F: Face[], n: P3, d: number): Face[] {
  const out: Face[] = [], rim: P3[] = []; for (const f of F) { const q: P3[] = []; for (let i = 0; i < f.p.length; i++) { const a = f.p[i], b = f.p[(i + 1) % f.p.length], da = a.dot(n) - d, db = b.dot(n) - d; if (da >= 0) q.push(a); if (da * db < 0) { const c = a.clone().lerp(b, da / (da - db)); q.push(c); rim.push(c); } } if (q.length > 2) out.push({ p: q, k: f.k }); }
  if (rim.length > 2) { const m = rim.reduce((s, p) => s.add(p), V()).divideScalar(rim.length), u = V(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize(), w = n.clone().cross(u); const s = rim.map((p) => ({ p, a: Math.atan2(p.clone().sub(m).dot(w), p.clone().sub(m).dot(u)) })).sort((x, y) => y.a - x.a); for (let i = 0; i < s.length; i++) out.push({ p: [m, s[i].p, s[(i + 1) % s.length].p], k: 2 }); }
  return out;
}
function mesh(F: Face[], n: P3 | null, d: number) {
  const P: number[] = [], Q: number[] = [], K: number[] = [], a = V(), b = V(), c = V(); for (const f of F) for (let i = 1; i < f.p.length - 1; i++) { const T = [f.p[0], f.p[i], f.p[i + 1]]; c.crossVectors(a.subVectors(T[1], T[0]), b.subVectors(T[2], T[0])); if (c.lengthSq() < 1e-12) continue; c.normalize(); for (const p of T) { P.push(p.x, p.y, p.z); Q.push(c.x, c.y, c.z); K.push(f.k === 1 ? 1 : 0, f.k === 2 ? 1 : 0, n ? Math.abs(p.dot(n) - d) : 9); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('face', new THREE.Float32BufferAttribute(K, 3)); return g;
}

interface Part { m: THREE.Mesh; v: P3; w: P3; c: P3; r: number; rest: boolean }
export class Split {
  group = new THREE.Group(); private F: Face[]; private parts: Part[] = []; private heat = uniform(0) as N; /** the whole face alight, for a picture or two */ private flash = uniform(0) as N; /** the way the blade went through it, and across that */ private ua = uniform(new THREE.Vector3(1, 0, 0)) as N; private ub = uniform(new THREE.Vector3(0, 0, 1)) as N; private mat: THREE.Material; private a = V(); private q = new THREE.Quaternion(); private t = 0; /** a half comes down: where, how hard */ onLand: ((p: P3, v: number) => void) | null = null;
  constructor(private r: number, h: number, colors: [string, string], private floor: (x: number, z: number, y: number) => number, seed = 3) {
    const top = uniform(new THREE.Color(colors[0])) as N, inner = uniform(new THREE.Color(colors[1])) as N, L = varying(attribute('position', 'vec3')) as N, f = varying(attribute('face', 'vec3')) as N;
    this.mat = new CelMaterial({ kind: 'world', color: '#ffffff', ramp: [0.42, 0.60], albedo: () => { const n = noise(L.xy.mul(0.9).add(L.z.mul(0.7))).r, n2 = noise(L.xz.mul(1.9)).b; return mix(mix(top.mul(n.mul(0.5).add(0.72)), inner.mul(n2.mul(0.9).add(0.45)), f.x), vec3(0.05, 0.03, 0.03), f.y); }, emissive: () => { const u = L.dot(this.ua), w = L.dot(this.ub), /* a net of hair cracks where the heat got into it */ bend = noise(vec2(u, w).mul(0.7)).rb.sub(0.5).mul(0.16), n = noise(vec2(u, w).mul(0.62).add(bend)).b, fine = noise(vec2(w, u).mul(1.5).add(bend)).b, m = noise(vec2(u, w).mul(0.9)).r, rim = exp(f.z.div(-0.045)).mul(0.85), /* dark glass with a few scores still running, hottest along the edge */ edge = exp(min(float(this.r).sub(length(L.xz)), float(h * 0.5).sub(abs(L.y))).max(0).div(-0.055)).mul(0.72), net = smoothstep(0.80, 0.95, n).mul(0.62).add(smoothstep(0.84, 0.97, fine).mul(0.30)).mul(smoothstep(0.30, 0.62, m)), face = net.add(edge), all = this.flash.mul(0.75), glow = saturate(this.heat.mul(mix(rim, face, smoothstep(0.4, 0.6, f.y))).add(all.mul(f.y))); return ember(glow, vec3(1.0, 0.55, 0.14)); } });
    this.F = drum(r, h, new Rng(seed)); this.group.name = 'split'; this.add(this.F, null, 0);
  }
  private add(F: Face[], n: P3 | null, d: number) { const g = mesh(F, n, d); g.computeBoundingSphere(); const c = g.boundingSphere!.center.clone(), m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'split'; movers(m); this.group.add(m); const p = { m, v: V(), w: V(), c, r: this.r * (n ? 0.45 : 0.9), rest: true }; this.parts.push(p); return p; }
  /** the whole stone, here and turned like this */ put(p: P3, q: THREE.Quaternion) { const x = this.parts[0]; x.m.position.copy(p); x.m.quaternion.copy(q); x.m.updateMatrixWorld(true); return this; }
  /** cut through `p` along the plane with this normal: both halves go on with `v`, thrown apart at `apart` m/s */
  cut(p: P3, n: P3, v: P3, apart: number, spin = 3) {
    const w = this.parts[0], qi = w.m.quaternion.clone().invert(), ln = n.clone().normalize().applyQuaternion(qi), d = p.clone().sub(w.m.position).applyQuaternion(qi).dot(ln), at = w.m.position.clone(), q = w.m.quaternion.clone(); this.group.remove(w.m); w.m.geometry.dispose(); this.parts = []; const al = n.clone().cross(v).normalize().applyQuaternion(qi); this.ua.value.copy(al); this.ub.value.copy(ln).cross(al).normalize();
    for (const s of [1, -1]) { const h = this.add(half(this.F, ln.clone().multiplyScalar(s), d * s), ln, d); h.m.position.copy(at); h.m.quaternion.copy(q); h.v.copy(v).addScaledVector(n, s * apart); h.w.copy(n).cross(v).normalize().multiplyScalar(s * spin); h.rest = false; h.m.updateMatrixWorld(true); } this.heat.value = 1.15; this.flash.value = 1; this.t = 0;
  }
  update(dt: number) {
    if (this.parts.length < 2 || dt <= 0) return; this.t += dt; this.heat.value = 1.15 * (0.30 * Math.exp(-this.t * 0.45) + 0.70 * Math.exp(-this.t * 2.2)); this.flash.value = Math.exp(-this.t / 0.011); for (const x of this.parts) { if (x.rest) continue; x.v.y -= 9.8 * dt; const m = x.m, c = this.a.copy(x.c).applyQuaternion(m.quaternion).add(m.position); /* it turns about its own middle */ const w = x.w.length(); c.addScaledVector(x.v, dt); if (w > 1e-3) { this.q.setFromAxisAngle(x.w.clone().divideScalar(w), w * dt); m.quaternion.premultiply(this.q).normalize(); } const f = this.floor(c.x, c.z, c.y + 0.6), low = (Number.isFinite(f) ? f : -1e4) + x.r * 0.7; if (c.y < low) { const hit = -x.v.y; c.y = low; if (hit > 1) this.onLand?.(c.clone(), hit); x.v.y = hit > 1.2 ? hit * 0.28 : 0; x.v.x *= 0.62; x.v.z *= 0.62; x.w.multiplyScalar(0.55); if (x.v.lengthSq() < 0.06) x.rest = true; } m.position.copy(c).sub(x.c.clone().applyQuaternion(m.quaternion)); m.updateMatrixWorld(true); }
  }
  dispose() { this.group.removeFromParent(); for (const x of this.parts) x.m.geometry.dispose(); this.mat.dispose(); this.parts = []; }
}
void clamp;
