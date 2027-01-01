// Flakes that belong to a body. While someone burns away (or is made out of light) the shader eats along a pattern of noise; this
// reads the same noise at the same points of the moving skin, so a flake comes loose at the very spot, in the very moment, that the
// burning edge passes it, and with the speed that part of the body had. When a body is being made they arrive there instead.
import * as THREE from 'three/webgpu';
import { triAt } from '../render/noise';
import type { Glow } from '../render/cel';
import { SPR, type Particles, type R2, type Sprite } from './particles';
import { Rng } from '../core/math';

export interface ShedOpts { meshes: THREE.Mesh[]; glow: Glow; /** points of the skin that are watched */ n?: number; color?: string[]; /** how bright; the Hush's flakes are dark: 0 */ bright?: number; size?: [number, number]; life?: R2; /** where the air takes them */ drift?: THREE.Vector3; /** seconds a flake needs to arrive */ lead?: number; spr?: Sprite[]; /** 0 glows, 1 cools, 2 ends as ash */ cool?: number; /** flakes for each point */ per?: number }
const cache = new WeakMap<THREE.BufferGeometry, Uint32Array>();
/** corners picked evenly over the surface */
function picks(g: THREE.BufferGeometry, n = 700) {
  let k = cache.get(g); if (k) return k; const P = g.attributes.position, ix = g.index!, m = (g.userData.runs?.[0][1] ?? ix.count) / 3, A = new Float32Array(m), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let s = 0; for (let i = 0; i < m; i++) { a.fromBufferAttribute(P, ix.getX(i * 3)); b.fromBufferAttribute(P, ix.getX(i * 3 + 1)).sub(a); c.fromBufferAttribute(P, ix.getX(i * 3 + 2)).sub(a); s += b.cross(c).length(); A[i] = s; }
  const r = new Rng(9); k = new Uint32Array(n); for (let i = 0; i < n; i++) { const t = ((i + r.next()) / n) * s; let lo = 0, hi = m - 1; while (lo < hi) { const q = (lo + hi) >> 1; if (A[q] < t) lo = q + 1; else hi = q; } k[i] = ix.getX(lo * 3 + Math.floor(r.next() * 3)); } for (let i = n - 1; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)), t = k[i]; k[i] = k[j]; k[j] = t; } cache.set(g, k); return k;
}
export class Shedder {
  done = false; private S: { m: THREE.Mesh; i: number; q: THREE.Vector3; seen: boolean }[] = []; private d: number; private idle = 0; private r = new Rng(3); private P = new THREE.Vector3(); private N = new THREE.Vector3(); private V = new THREE.Vector3(); private T = new THREE.Vector3(); private Q = new THREE.Vector3();
  constructor(private parts: Particles, private o: ShedOpts) { this.d = o.glow.dissolve.value; const n = Math.round((o.n ?? 260) * (0.5 + 0.5 * parts.quality)), tri = o.meshes.map((m) => m.geometry.index?.count ?? 0), all = tri.reduce((a, b) => a + b, 0) || 1; o.meshes.forEach((m, k) => { if (!m.geometry.index) return; const L = picks(m.geometry), c = Math.min(L.length, Math.max(6, Math.round((n * tri[k]) / all))); for (let i = 0; i < c; i++) this.S.push({ m, i: L[i], q: new THREE.Vector3(), seen: false }); }); }
  private at(m: THREE.Mesh, i: number) { const g = m.geometry, P = this.P, N = this.N, s = m as THREE.SkinnedMesh; P.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, i); N.fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, i).multiplyScalar(0.02).add(P); if (s.isSkinnedMesh) { s.applyBoneTransform(i, P); s.applyBoneTransform(i, N); } P.applyMatrix4(m.matrixWorld); N.applyMatrix4(m.matrixWorld).sub(P).normalize(); }
  update(dt: number) {
    const o = this.o, d = o.glow.dissolve.value, was = this.d; this.d = d; if (dt <= 0) return; if (d === was) { this.idle += dt; if (this.idle > 1.2) this.done = true; return; } this.idle = 0; const making = d < was, lead = o.lead ?? 0.24, c0 = was * 1.15 - 0.08, c1 = d * 1.15 - 0.08, sh = making ? ((c1 - c0) / dt) * lead : 0, lo = Math.min(c0, c1) + sh, hi = Math.max(c0, c1) + sh, { P, N, V, T, Q, r } = this, cols = o.color ?? ['#ffc65c', '#ff9a30', '#ffe2a0'], spr = o.spr ?? ['shard', 'ember', 'ash'], sz = o.size ?? [0.012, 0.030];
    for (const s of this.S) { this.at(s.m, s.i); if (s.seen) V.copy(P).sub(s.q).divideScalar(dt).clampLength(0, 7); else V.set(0, 0, 0); s.q.copy(P); s.seen = true; const dn = triAt(P, N, 0.55, 0) * 0.6 + triAt(P, N, 1.7, 1) * 0.4; if (dn <= lo || dn > hi) continue;
      for (let k = 0; k < (o.per ?? 1); k++) { const z = r.range(sz[0], sz[1]), life = o.life === undefined ? r.range(0.5, 1.2) : typeof o.life === 'number' ? o.life : r.range(o.life[0], o.life[1]), color = this.parts.col(r.pick(cols)), kind = SPR[r.pick(spr)], add = o.bright === 0 ? 0 : 1, br = o.bright || 1; r.sphere(T);
        if (making) { Q.copy(P).addScaledVector(N, r.range(0.15, 0.5)).addScaledVector(T, 0.22); if (o.drift) Q.addScaledVector(o.drift, -lead * 1.5); T.copy(P).addScaledVector(V, lead); this.parts.spawn({ p: Q, life: lead * 1.02, size: [z * 1.3, z * 0.7], rot: r.range(0, 6.28), spin: r.range(-9, 9), color, alpha: 1, to: T, pull: 1, spr: kind, add, fadeIn: 0.25, cool: 0, swirl: 0.04 }, br); }
        else { V.multiplyScalar(0.55).addScaledVector(N, r.range(0.25, 1.1)).addScaledVector(T, 0.35); if (o.drift) V.add(o.drift); this.parts.spawn({ p: P, v: V, life, size: [z * 1.25, z * 0.35], rot: r.range(0, 6.28), spin: r.range(-7, 7), color, alpha: 1, drag: 2.2, grav: -0.9, swirl: 0.10, spr: kind, add, fadeIn: 0.02, cool: o.cool ?? 2 }, br); } } }
    if ((d <= 0 && making) || d >= 1) this.done = this.idle > 0 || d >= 1;
  }
}
