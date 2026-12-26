// Things with weight. `Ruptures`: the ground breaking open, simulated in Blender as rigid bodies and played back from a texture that
// holds every piece's place and turn for every frame. `Rubble`: loose stones that fly, bounce, roll, come to rest and sink away.
import * as THREE from 'three/webgpu';
import { G, lens } from '../render/globals';
import { CelMaterial } from '../render/cel';
import { noise } from '../render/noise';
import { Fn, abs, attribute, cross, exp, float, floor, fract, int, ivec2, max, min, mix, normalLocal, normalize, positionLocal, saturate, sin, smoothstep, step, textureLoad, uniform, varying, vec2, vec3, type N } from '../render/tsl';
import { Rng, clamp, lerp } from '../core/math';
import { loadBin } from '../core/assets';
import { ember } from './marks';

const ud = (k: string, v: any): N => uniform(v).onObjectUpdate(({ object }: any) => object.userData[k]);
const turn = (q: N, v: N): N => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
export type Floor = (x: number, z: number, y: number) => number;

export interface RuptureOpts { p: THREE.Vector3; r: number; yaw?: number; /** seconds it lies there before it sinks */ life?: number; /** heat in the torn faces: 0 cold stone, 1 fresh from the sun; below 0 the Hush's cold light */ heat?: number; delay?: number; /** faster or slower than its size asks for */ speed?: number }
/** the ground breaking open */
export class Ruptures {
  group = new THREE.Group(); private M: { m: THREE.Mesh; t: number; o: RuptureOpts | null }[] = []; private F = 1; private fps = 30; private home!: Float32Array; private end!: Float32Array; private piece!: Float32Array; ready = false; floor: Floor = (_x, _z, y) => y; top = uniform(new THREE.Color('#5d6478')) as N; inner = uniform(new THREE.Color('#39353e')) as N;
  async load(n = 3) {
    const buf = await loadBin('fx/rupture.bin'), [nv, ni, np, F, fps] = new Uint32Array(buf, 4, 5); let o = 24; const f = (k: number) => { const a = new Float32Array(buf, o, k); o += k * 4; return a; }, pn = f(nv * 6), pi = f(nv * 2); f(np * 3); const ix = new Uint32Array(buf, o, ni); o += ni * 4; const D = f(F * np * 7); this.F = F; this.fps = fps;
    const tx = new Float32Array(np * 2 * F * 4); for (let a = 0; a < F; a++) for (let i = 0; i < np; i++) { const s = (a * np + i) * 7, d = (a * np + i) * 8; tx.set([D[s], D[s + 1], D[s + 2], 0, D[s + 3], D[s + 4], D[s + 5], D[s + 6]], d); } const T = new THREE.DataTexture(tx, np * 2, F, THREE.RGBAFormat, THREE.FloatType); T.needsUpdate = true;
    const P = new Float32Array(nv * 3), Q = new Float32Array(nv * 3); this.piece = new Float32Array(nv); for (let i = 0; i < nv; i++) { P.set(pn.subarray(i * 6, i * 6 + 3), i * 3); Q.set(pn.subarray(i * 6 + 3, i * 6 + 6), i * 3); this.piece[i] = pi[i * 2]; } this.home = new Float32Array(np * 2); this.end = new Float32Array(np * 2); for (let i = 0; i < np; i++) { this.home.set([D[i * 7], D[i * 7 + 2]], i * 2); const e = ((F - 1) * np + i) * 7; this.end.set([D[e], D[e + 2]], i * 2); }
    const start = new Float32Array(np); for (let i = 0; i < np; i++) { let a = 0; const d = (f: number, c: number) => D[(f * np + i) * 7 + c]; while (a < F - 1 && Math.hypot(d(a, 0) - d(0, 0), d(a, 1) - d(0, 1), d(a, 2) - d(0, 2)) + Math.hypot(d(a, 3) - d(0, 3), d(a, 4) - d(0, 4), d(a, 5) - d(0, 5)) < 0.006) a++; start[i] = a; } const pc3 = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) pc3.set([pi[i * 2], pi[i * 2 + 1], start[pi[i * 2]]], i * 3);
    const aP = new THREE.BufferAttribute(P, 3), aN = new THREE.BufferAttribute(Q, 3), aI = new THREE.BufferAttribute(pc3, 3), index = new THREE.BufferAttribute(new Uint32Array(ix), 1), a = ud('a', new THREE.Vector4()), pc = attribute('piece', 'vec3'), id = int(pc.x.add(0.5)), fr = min(a.x, F - 1.001), f0 = floor(fr), k = fract(fr), row0 = int(f0), row1 = int(f0.add(1)), at = (c: number, r: N) => textureLoad(T, ivec2(id.mul(2).add(c), r)), q0 = at(1, row0), q1 = at(1, row1), rnd = fract(sin(pc.x.mul(12.989)).mul(43758.5));
    const place = mix(at(0, row0).xyz, at(0, row1).xyz, k), q = normalize(mix(q0, q1, k)), lift = attribute('lift', 'vec2'), sink = smoothstep(rnd.mul(0.55), rnd.mul(0.55).add(0.45), a.z), vN = varying(turn(q, attribute('normal', 'vec3'))), vL = varying(attribute('position', 'vec3').add(vec3(rnd.mul(7), rnd.mul(3), rnd.mul(5)))), vI = varying(pc.y);
    const mat = new CelMaterial({ kind: 'world', color: '#ffffff', ramp: [0.42, 0.60], position: Fn(() => { normalLocal.assign(turn(q, attribute('normal', 'vec3'))); return turn(q, positionLocal).add(place).add(vec3(0, mix(lift.x, lift.y, smoothstep(0.05, 0.7, a.x.div(F))).sub(sink.mul(0.30)).sub(smoothstep(pc.z.add(0.6), pc.z.sub(0.6), a.x).mul(0.035)), 0)); })(), normal: () => { const c = ud('y', new THREE.Vector2(1, 0)); const n = normalize(vN); return vec3(n.x.mul(c.x).add(n.z.mul(c.y)), n.y, n.z.mul(c.x).sub(n.x.mul(c.y))); },
      albedo: () => { const n = noise(vL.xy.mul(0.9).add(vL.z.mul(0.7))).r, n2 = noise(vL.xz.mul(2.3)).b; return mix(this.top.mul(n.mul(0.5).add(0.72)), this.inner.mul(n2.mul(0.9).add(0.45)), vI); },
      emissive: () => { const n = noise(vL.xy.mul(1.3).add(vL.z)).b, m = noise(vL.yz.mul(2.9).add(vL.x)).g, h = vI.mul(abs(a.y)).mul(smoothstep(0.46, 0.66, n).mul(m.mul(0.7).add(0.55)).add(0.06)); return ember(h, vec3(1.0, 0.52, 0.12)).mul(step(0, a.y)).mul(0.85).add(vec3(0.20, 0.20, 0.46).mul(h.mul(h).mul(0.42).mul(step(a.y, 0)))); } });
    for (let i = 0; i < n; i++) { const g = new THREE.BufferGeometry(); g.setAttribute('position', aP); g.setAttribute('normal', aN); g.setAttribute('piece', aI); g.setAttribute('lift', new THREE.BufferAttribute(new Float32Array(nv * 2), 2)); g.setIndex(index); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; m.name = 'rupture'; m.userData = { a: new THREE.Vector4(), y: new THREE.Vector2(1, 0) }; this.group.add(m); this.M.push({ m, t: 0, o: null }); }
    this.ready = true; return this;
  }
  add(o: RuptureOpts) {
    if (!this.ready) return; const s = this.M.find((x) => !x.o) ?? this.M.reduce((a, b) => (b.t > a.t ? b : a)), { m } = s, yaw = o.yaw ?? (o.p.x * 3.1 + o.p.z * 1.7) % 6.28, c = Math.cos(yaw), sn = Math.sin(yaw); s.o = o; s.t = -(o.delay ?? 0); m.visible = false; m.position.copy(o.p); m.rotation.y = yaw; m.scale.setScalar(o.r); m.userData.y.set(c, sn); const L = m.geometry.attributes.lift as THREE.BufferAttribute, n = this.home.length / 2, h = new Float32Array(n * 2);
    const g = (x: number, z: number) => { const y = this.floor(o.p.x + (x * c + z * sn) * o.r, o.p.z + (z * c - x * sn) * o.r, o.p.y); return Number.isFinite(y) ? clamp((y - o.p.y) / o.r, -0.8, 0.8) : 0; }; for (let i = 0; i < n; i++) { h[i * 2] = g(this.home[i * 2], this.home[i * 2 + 1]); h[i * 2 + 1] = g(this.end[i * 2], this.end[i * 2 + 1]); } for (let i = 0; i < this.piece.length; i++) { const k = this.piece[i] * 2; L.setXY(i, h[k], h[k + 1]); } L.needsUpdate = true;
  }
  update(dt: number) { for (const s of this.M) { if (!s.o) continue; const o = s.o, life = o.life ?? 4.5; s.t += dt; if (s.t < 0) continue; const u = clamp((s.t - life) / 1.5); s.m.visible = u < 1; if (u >= 1) { s.o = null; continue; } const H = o.heat ?? 0; s.m.userData.a.set(Math.min(s.t * this.fps * Math.sqrt(3 / o.r) * (o.speed ?? 1), this.F - 1), H * Math.exp(-s.t * 1.15), u, 0); } }
  clear() { for (const s of this.M) { s.o = null; s.m.visible = false; } }
  warm(p: THREE.Vector3) { for (const s of this.M.slice(0, 1)) { s.m.visible = true; s.m.position.copy(p); } return () => { for (const s of this.M) if (!s.o) s.m.visible = false; }; }
}

type R2 = number | [number, number];
export interface RubbleOpts { p: THREE.Vector3; n: number; /** half a stone's size, metres */ size?: R2; speed?: R2; dir?: THREE.Vector3; /** 0 a line .. 1 every way */ cone?: number; /** starts anywhere within this of p */ r?: number; heat?: number; life?: R2; delay?: number }
interface Stone { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; s: THREE.Vector3; r: number; t: number; life: number; heat: number; rest: boolean; on: boolean }
/** loose stones */
export class Rubble {
  mesh: THREE.InstancedMesh; private S: Stone[] = []; private head = 0; private rng = new Rng(41); private heat: THREE.InstancedBufferAttribute; private m4 = new THREE.Matrix4(); private a = new THREE.Vector3(); private dq = new THREE.Quaternion(); floor: Floor = (_x, _z, y) => y; /** a stone lands: where, how hard */ onLand: ((p: THREE.Vector3, v: number, r: number) => void) | null = null;
  constructor(cap: number, top: N, inner: N) {
    const base = new THREE.IcosahedronGeometry(1, 0), P = base.attributes.position, R = new Rng(5), seen = new Map<string, number>(); for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(2)).join(), f = seen.get(k) ?? R.range(0.68, 1.12); seen.set(k, f); P.setXYZ(i, P.getX(i) * f, P.getY(i) * f, P.getZ(i) * f); } base.computeVertexNormals(); base.deleteAttribute('uv'); this.heat = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); this.heat.setUsage(THREE.DynamicDrawUsage); base.setAttribute('heat', this.heat);
    const H = varying(attribute('heat', 'vec2')), vL = varying(attribute('position', 'vec3')), mat = new CelMaterial({ kind: 'world', color: '#ffffff', ramp: [0.42, 0.60], albedo: () => mix(top, inner, H.y).mul(noise(vL.xy.mul(0.35).add(H.y.mul(5))).r.mul(0.7).add(0.62)), emissive: () => { const n = noise(vL.xy.mul(0.34).add(vL.z.mul(0.21)).add(H.y.mul(3))).b, m = noise(vL.yz.mul(0.8).add(H.y)).g; return ember(saturate(H.x.mul(smoothstep(0.52, 0.70, n).mul(m.mul(0.7).add(0.5)).add(0.03))), vec3(1.0, 0.52, 0.12)); } });
    this.mesh = new THREE.InstancedMesh(base, mat, cap); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.visible = false; this.mesh.name = 'rubble'; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < cap; i++) this.S.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(), r: 0.1, t: 0, life: 0, heat: 0, rest: false, on: false }); this.zero();
  }
  private zero() { this.m4.makeScale(0, 0, 0); this.m4.setPosition(0, -900, 0); for (let i = 0; i < this.S.length; i++) this.mesh.setMatrixAt(i, this.m4); this.mesh.instanceMatrix.needsUpdate = true; }
  add(o: RubbleOpts, k = 1) {
    const R = this.rng, rg = (x: R2 | undefined, d: [number, number]) => { const y = x ?? d; return typeof y === 'number' ? y * R.range(0.7, 1.3) : lerp(y[0], y[1], Math.pow(R.next(), 1.7)); }, d = o.dir ?? new THREE.Vector3(0, 1, 0), n = Math.max(1, Math.round(o.n * k));
    for (let i = 0; i < n; i++) { const s = this.S[this.head]; this.head = (this.head + 1) % this.S.length; const r = rg(o.size, [0.03, 0.09]); R.sphere(this.a); s.v.copy(d).multiplyScalar(1 - (o.cone ?? 0.6)).addScaledVector(this.a, o.cone ?? 0.6); s.v.normalize(); if (d.y > 0.2 && s.v.y < 0.12) s.v.y = 0.12 + Math.abs(s.v.y) * 0.6; s.v.multiplyScalar(rg(o.speed, [2, 5])); R.sphere(this.a); s.p.copy(o.p).addScaledVector(this.a, (o.r ?? 0.2) * R.next()); s.p.y = Math.max(s.p.y, o.p.y + r * 0.5); s.s.set(r * R.range(0.8, 1.35), r * R.range(0.55, 0.95), r * R.range(0.8, 1.3)); s.r = r; R.sphere(s.w); s.w.multiplyScalar(R.range(4, 15) * Math.min(1.5, 0.08 / r + 0.4)); s.q.set(R.range(-1, 1), R.range(-1, 1), R.range(-1, 1), R.range(-1, 1)).normalize(); s.t = -(o.delay ?? 0); s.life = rg(o.life, [2.4, 4.2]); s.heat = (o.heat ?? 0) * R.range(0.4, 1.1); s.rest = false; s.on = true; }
    this.mesh.visible = true;
  }
  update(dt: number) {
    if (!this.mesh.visible) return; let live = 0; const S = this.S, { m4, a, dq } = this, H = this.heat.array as Float32Array;
    S.forEach((s, i) => { if (!s.on) return; live++; s.t += dt; if (s.t < 0) { m4.makeScale(0, 0, 0); m4.setPosition(0, -900, 0); this.mesh.setMatrixAt(i, m4); return; } const gone = clamp((s.t - s.life) / 0.7);
      if (gone >= 1) { s.on = false; m4.makeScale(0, 0, 0); m4.setPosition(0, -900, 0); this.mesh.setMatrixAt(i, m4); return; }
      if (!s.rest) { const n = dt > 0.02 ? 2 : 1, h = dt / n; for (let j = 0; j < n; j++) { s.v.y -= 9.8 * h; s.v.multiplyScalar(1 - 0.12 * h); s.p.addScaledVector(s.v, h); const f = this.floor(s.p.x, s.p.z, s.p.y + 0.4), low = (Number.isFinite(f) ? f : -1e4) + s.s.y * 0.72; if (s.p.y < low) { const vy = -s.v.y; s.p.y = low; if (vy > 1.2) this.onLand?.(s.p, vy, s.r); s.v.y = vy > 0.7 ? vy * 0.34 : 0; s.v.x *= 0.66; s.v.z *= 0.66; a.set(s.v.z, 0, -s.v.x).divideScalar(Math.max(0.03, s.r)); s.w.lerp(a, 0.75); if (s.v.lengthSq() < 0.05) { s.rest = true; } } const w = s.w.length(); if (w > 0.01) { dq.setFromAxisAngle(a.copy(s.w).divideScalar(w), w * h); s.q.premultiply(dq).normalize(); } } }
      const k = (1 - gone * gone) * /* nothing may fill the lens */ (lens.p ? clamp((s.p.distanceTo(lens.p) - s.r * 3 - 0.5) / 1.8) : 1); a.copy(s.s).multiplyScalar(k); m4.compose(s.p, s.q, a); m4.elements[13] -= gone * s.s.y * 0.7; this.mesh.setMatrixAt(i, m4); H[i * 2] = s.heat * Math.exp(-s.t * 1.5); H[i * 2 + 1] = (i * 0.618) % 1; });
    this.mesh.instanceMatrix.needsUpdate = true; this.heat.needsUpdate = true; if (!live) this.mesh.visible = false;
  }
  clear() { for (const s of this.S) s.on = false; this.zero(); this.mesh.visible = false; this.rng = new Rng(41); this.head = 0; }
}
void exp; void max; void vec2; void G;
