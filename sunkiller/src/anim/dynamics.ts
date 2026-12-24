// Things that follow: hair (spring bones) and cloth (verlet strips and capes) with the body as capsules.
import * as THREE from 'three/webgpu';
import { G } from '../render/globals';
import { noise1 } from '../core/math';

const v = () => new THREE.Vector3(), a = v(), b = v(), c = v(), d = v(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), STEP = 1 / 90;

interface Joint { bone: THREE.Object3D; parent: THREE.Object3D; len: number; dir: THREE.Vector3; tail: THREE.Vector3; prev: THREE.Vector3; stiff: number; drag: number; grav: number; r: number }
export class Springs {
  chains: Joint[][] = []; cols: { bone: THREE.Object3D; p: THREE.Vector3; r: number; w: THREE.Vector3 }[] = []; wind = 1; private h = STEP; private fresh = true; stiffMul = 1; lift = 0;
  constructor(root: THREE.Object3D, ex: any) {
    const f = (n: string) => root.getObjectByName(n); for (const c of ex.colliders ?? []) { const o = f(c.bone); if (o) this.cols.push({ bone: o, p: new THREE.Vector3(...(c.p as [number, number, number])), r: c.r, w: v() }); }
    for (const ch of ex.chains ?? []) { const r = f(ch.root); if (!r) continue; const walk = (o: THREE.Object3D, list: Joint[]) => { const kids = o.children.filter((k) => (k as any).isBone); if (!kids.length) return list; const k = kids[0], dir = k.position.clone(), len = dir.length(); if (len > 1e-4) list.push({ bone: o, parent: o.parent!, len, dir: dir.normalize(), tail: v(), prev: v(), stiff: ch.stiff, drag: ch.drag, grav: ch.grav, r: ch.r }); for (const q of kids.slice(1)) { const sub = walk(q, []); if (sub.length) this.chains.push(sub); } return walk(k, list); }; const l = walk(r, []); if (l.length) this.chains.push(l); }
  }
  reset() { this.fresh = true; }
  update(dt: number, time: number) {
    if (this.fresh) { this.fresh = false; for (const ch of this.chains) for (const j of ch) { j.bone.quaternion.identity(); j.bone.updateWorldMatrix(false, false); j.tail.copy(j.dir).multiplyScalar(j.len).applyMatrix4(j.bone.matrixWorld); j.prev.copy(j.tail); } this.h = STEP; }
    dt = Math.min(dt, 0.1); const n = dt > 0 ? Math.max(1, Math.round(dt / STEP)) : 0, h = n ? dt / n : STEP, vr = h / this.h; if (n) this.h = h; for (const k of this.cols) k.w.copy(k.p).applyMatrix4(k.bone.matrixWorld); const W = G.wind.value as THREE.Vector3;
    this.chains.forEach((ch, ci) => {
      for (const j of ch) {
        j.parent.getWorldQuaternion(qa); a.setFromMatrixPosition(j.parent.matrixWorld); c.copy(j.bone.position).applyMatrix4(j.parent.matrixWorld); b.copy(j.dir).applyQuaternion(qa); const L = j.len;
        for (let s = 0; s < n; s++) {
          const g = 0.55 + 0.75 * noise1(time * 2.3 + s * h * 2 + ci * 0.21, 3), wk = this.wind * 0.9 * h * STEP * 60 * j.len * 14; d.copy(j.tail).sub(j.prev).multiplyScalar(Math.pow(1 - j.drag, h * 60 * 0.8) * (s ? 1 : vr)); j.prev.copy(j.tail); j.tail.add(d).addScaledVector(b, j.stiff * this.stiffMul * h * 0.42 * (L / 0.06)); j.tail.y -= (j.grav * 0.25 + 0.05) * h * (L / 0.06) - this.lift * h * (L / 0.06); j.tail.x += W.x * g * wk; j.tail.z += W.z * g * wk;
          for (const k of this.cols) { const R = k.r * 0.98 + j.r * 0.5; d.copy(j.tail).sub(k.w); const q = d.lengthSq(); if (q < R * R && q > 1e-9) j.tail.copy(k.w).addScaledVector(d.normalize(), R); } d.copy(j.tail).sub(c).normalize(); j.tail.copy(c).addScaledVector(d, L);
        }
        d.copy(j.tail).sub(c).normalize(); qb.setFromUnitVectors(b, d); qc.copy(qa).invert().multiply(qb).multiply(qa); j.bone.quaternion.copy(qc); j.bone.updateMatrix(); j.bone.matrixWorld.multiplyMatrices(j.parent.matrixWorld, j.bone.matrix);
      }
    });
  }
}

export interface Capsule { a: THREE.Object3D; b: THREE.Object3D; r: number; oa?: THREE.Vector3; ob?: THREE.Vector3; A: THREE.Vector3; B: THREE.Vector3 }
/** a grid of points: rows hang from row 0, whose points are pinned to bones */
export class Cloth {
  n: number; P: Float32Array; O: Float32Array; geo = new THREE.BufferGeometry(); rest: Float32Array; pins: { bone: THREE.Object3D; o: THREE.Vector3 }[]; caps: Capsule[]; damp = 0.988; grav = 9; wind = 1; stiff = 1; private h = STEP; private fresh = true; margin = 0.012; private w: Float32Array; /** extra acceleration, e.g. the updraught of a power */ push = new THREE.Vector3(); floor = -1e9; tear = 0;
  constructor(public cols: number, public rows: number, pins: { bone: THREE.Object3D; o: THREE.Vector3 }[], public rowLen: number, widths: (row: number) => number, caps: Capsule[], private spread = new THREE.Vector3(0, 0, 0), uvAspect = 1) {
    this.pins = pins; this.caps = caps; this.n = cols * rows; this.P = new Float32Array(this.n * 3); this.O = new Float32Array(this.n * 3); this.w = new Float32Array(rows); const base = pins.length > 1 ? pins[0].o.distanceTo(pins[1].o) : 0.04; for (let r = 0; r < rows; r++) this.w[r] = base * widths(r); this.rest = this.w;
    const uv = new Float32Array(this.n * 2), col = new Float32Array(this.n * 4), idx: number[] = []; for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const i = r * cols + q; uv[i * 2] = (q / (cols - 1)) * uvAspect; uv[i * 2 + 1] = r / (rows - 1); col.set([0.8, 0.02, 0, 1], i * 4); if (r && q) idx.push(i - cols - 1, i - 1, i, i - cols - 1, i, i - cols); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); this.geo.setAttribute('color', new THREE.BufferAttribute(col, 4)); this.geo.setIndex(idx);
  }
  reset() { this.fresh = true; }
  private pin(i: number, out: THREE.Vector3) { const p = this.pins[i]; return out.copy(p.o).applyMatrix4(p.bone.matrixWorld); }
  update(dt: number, time: number) {
    const { cols, rows, P, O } = this, Wd = G.wind.value as THREE.Vector3;
    for (const k of this.caps) { k.A.setFromMatrixPosition(k.a.matrixWorld); k.B.setFromMatrixPosition(k.b.matrixWorld); if (k.oa) k.A.copy(k.oa).applyMatrix4(k.a.matrixWorld); if (k.ob) k.B.copy(k.ob).applyMatrix4(k.b.matrixWorld); }
    const now: number[] = []; for (let q = 0; q < cols; q++) { this.pin(q, a); now.push(a.x, a.y, a.z); }
    if (this.fresh) { this.fresh = false; this.h = STEP; const s = c.copy(this.spread).transformDirection(this.pins[0].bone.matrixWorld).multiplyScalar(this.spread.length()); for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const i = (r * cols + q) * 3, k = r * this.rowLen; P[i] = O[i] = now[q * 3] + s.x * k; P[i + 1] = O[i + 1] = now[q * 3 + 1] - k * 0.96 + s.y * k; P[i + 2] = O[i + 2] = now[q * 3 + 2] + s.z * k; } for (let k = 0; k < 40; k++) this.step(now, now, 1, time, Wd, STEP, 1); }
    const from = Array.from(P.subarray(0, cols * 3)); dt = Math.min(dt, 0.1); if (dt > 0) { const n = Math.max(1, Math.round(dt / STEP)), h = dt / n, vr = h / this.h; this.h = h; for (let s = 1; s <= n; s++) this.step(from, now, s / n, time + s * h, Wd, h, s === 1 ? vr : 1); }
    this.mesh();
  }
  private step(from: number[], to: number[], u: number, time: number, Wd: THREE.Vector3, h: number, vr: number) {
    const { cols, rows, P, O, rowLen } = this, h2 = h * h, keep = Math.pow(this.damp, h / STEP) * vr; for (let k = 0; k < cols * 3; k++) { O[k] = P[k]; P[k] = from[k] + (to[k] - from[k]) * u; }
    const wx = Wd.x, wz = Wd.z, ws = Math.hypot(wx, wz);
    for (let r = 1; r < rows; r++) for (let q = 0; q < cols; q++) { const i = (r * cols + q) * 3, g = noise1(time * 1.7 - r * 0.33 + q * 0.13, 5), g2 = noise1(time * 3.1 - r * 0.5, 8), k = this.wind * (r / rows) * 6.5; const x = P[i], y = P[i + 1], z = P[i + 2]; P[i] += (x - O[i]) * keep + (wx * k * (0.8 + g) - wz * g2 * k * 0.5 + this.push.x) * h2; P[i + 1] += (y - O[i + 1]) * keep + (-this.grav + ws * k * (0.35 + 0.6 * g2) + this.push.y) * h2; P[i + 2] += (z - O[i + 2]) * keep + (wz * k * (0.8 + g) + wx * g2 * k * 0.5 + this.push.z) * h2; O[i] = x; O[i + 1] = y; O[i + 2] = z; }
    const link = (i: number, j: number, L: number, wi: number, wj: number, s: number) => { i *= 3; j *= 3; const x = P[j] - P[i], y = P[j + 1] - P[i + 1], z = P[j + 2] - P[i + 2], D = Math.sqrt(x * x + y * y + z * z) || 1e-6, m = ((D - L) / D / (wi + wj)) * s; P[i] += x * m * wi; P[i + 1] += y * m * wi; P[i + 2] += z * m * wi; P[j] -= x * m * wj; P[j + 1] -= y * m * wj; P[j + 2] -= z * m * wj; };
    for (let it = 0; it < 5; it++) {
      for (let r = 1; r < rows; r++) for (let q = 0; q < cols; q++) { const i = r * cols + q; link(i - cols, i, rowLen, r === 1 ? 0 : 1, 1, 1); if (q) link(i - 1, i, this.w[r], 1, 1, 1); if (r > 1 && it % 2 === 0) link(i - 2 * cols, i, rowLen * 2, r === 2 ? 0 : 1, 1, 0.16 * this.stiff); if (q > 1 && it === 0) link(i - 2, i, this.w[r] * 2, 1, 1, 0.3 * this.stiff); if (q && r && it === 1) { const D = Math.hypot(rowLen, this.w[r]); link(i - cols - 1, i, D, r === 1 ? 0 : 1, 1, 0.3); } }
      if (it > 1) for (const k of this.caps) { b.subVectors(k.B, k.A); const LL = b.lengthSq() || 1e-6, R = k.r + this.margin; for (let i = cols * 3; i < this.n * 3; i += 3) { d.set(P[i], P[i + 1], P[i + 2]).sub(k.A); const t = Math.min(1, Math.max(0, d.dot(b) / LL)); d.addScaledVector(b, -t); const D = d.lengthSq(); if (D < R * R && D > 1e-10) { const m = R / Math.sqrt(D) - 1; P[i] += d.x * m; P[i + 1] += d.y * m; P[i + 2] += d.z * m; O[i] += (P[i] - O[i]) * 0.25; O[i + 1] += (P[i + 1] - O[i + 1]) * 0.25; O[i + 2] += (P[i + 2] - O[i + 2]) * 0.25; } } }
    }
    for (let i = cols * 3 + 1; i < this.n * 3; i += 3) if (P[i] < this.floor + 0.01) P[i] = this.floor + 0.01;
  }
  private mesh() {
    const { cols, rows, P } = this, p = this.geo.attributes.position as THREE.BufferAttribute, nr = this.geo.attributes.normal as THREE.BufferAttribute, N = nr.array as Float32Array; (p.array as Float32Array).set(P); const g = (r: number, q: number) => (Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, q))) * 3;
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const i0 = g(r, q - 1), i1 = g(r, q + 1), j0 = g(r - 1, q), j1 = g(r + 1, q), k = (r * cols + q) * 3; a.set(P[i1] - P[i0], P[i1 + 1] - P[i0 + 1], P[i1 + 2] - P[i0 + 2]); b.set(P[j1] - P[j0], P[j1 + 1] - P[j0 + 1], P[j1 + 2] - P[j0 + 2]); c.crossVectors(b, a).normalize(); N[k] = c.x; N[k + 1] = c.y; N[k + 2] = c.z; }
    p.needsUpdate = nr.needsUpdate = true;
  }
}
