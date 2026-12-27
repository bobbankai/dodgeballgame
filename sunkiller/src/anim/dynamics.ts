// Things that follow: hair (spring bones) and cloth (verlet strips and capes) with the body as capsules.
import * as THREE from 'three/webgpu';
import { G } from '../render/globals';
import { noise1 } from '../core/math';

const v = () => new THREE.Vector3(), a = v(), b = v(), c = v(), d = v(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), qm = new THREE.Matrix4(), e0 = v(), STEP = 1 / 90;

interface Joint { bone: THREE.Object3D; parent: THREE.Object3D; len: number; dir: THREE.Vector3; tail: THREE.Vector3; prev: THREE.Vector3; stiff: number; drag: number; grav: number; r: number }
export class Springs {
  chains: Joint[][] = []; cols: { bone: THREE.Object3D; p: THREE.Vector3; r: number; w: THREE.Vector3 }[] = []; wind = 1; private h = STEP; private fresh = true; stiffMul = 1; lift = 0; /** how far a lock may swing out of its cut, radians: short, styled hair keeps its shape even when he lies down */ limit = 1.15;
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
          for (const k of this.cols) { const R = k.r * 0.98 + j.r * 0.5; d.copy(j.tail).sub(k.w); const q = d.lengthSq(); if (q < R * R && q > 1e-9) j.tail.copy(k.w).addScaledVector(d.normalize(), R); } d.copy(j.tail).sub(c).normalize(); const co = d.dot(b), li = this.limit; if (co < Math.cos(li)) { const an = Math.acos(Math.max(-1, co)), to = li + (an - li) * 0.12, si = Math.sin(an) || 1e-4; d.multiplyScalar(Math.sin(to) / si).addScaledVector(b, Math.sin(an - to) / si).normalize(); } j.tail.copy(c).addScaledVector(d, L);
        }
        d.copy(j.tail).sub(c).normalize(); qb.setFromUnitVectors(b, d); qc.copy(qa).invert().multiply(qb).multiply(qa); j.bone.quaternion.copy(qc); j.bone.updateMatrix(); j.bone.matrixWorld.multiplyMatrices(j.parent.matrixWorld, j.bone.matrix);
      }
    });
  }
}

/** a point that goes where the body goes; `more` shares it between bones the way the skin beneath it is shared */
export interface Pin { bone: THREE.Object3D; o: THREE.Vector3; more?: { bone: THREE.Object3D; o: THREE.Vector3; w: number }[] }
/** a pin for a place on (or just above) someone's clothes: it takes the weights of the vertex nearest to it (or to `like`, so that neighbours stay together), passing over those that follow a bone named in `not`. Call it while they stand in their rest pose */
export function skinPin(m: THREE.SkinnedMesh, p: THREE.Vector3, like = p, not?: RegExp): Pin {
  const g = m.geometry, P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight; a.copy(like).applyMatrix4(qm.copy(m.matrixWorld).invert()); let best = 1e9, k = 0; for (let i = 0; i < P.count; i++) { const x = P.getX(i) - a.x, y = P.getY(i) - a.y, z = P.getZ(i) - a.z, d2 = x * x + y * y + z * z; if (d2 >= best) continue; if (not) { let w = 0; for (let j = 0; j < 4; j++) if (not.test(m.skeleton.bones[I.getComponent(i, j)].name)) w += W.getComponent(i, j); if (w > 0.2) continue; } best = d2; k = i; }
  const L: { bone: THREE.Object3D; o: THREE.Vector3; w: number }[] = []; let sum = 0; for (let j = 0; j < 4; j++) { const w = W.getComponent(k, j); if (w < 0.04) continue; const bone = m.skeleton.bones[I.getComponent(k, j)]; L.push({ bone, o: bone.worldToLocal(p.clone()), w }); sum += w; } for (const l of L) l.w /= sum; return { bone: L[0].bone, o: L[0].o, more: L.length > 1 ? L : undefined };
}

export interface Capsule { a: THREE.Object3D; b: THREE.Object3D; r: number; oa?: THREE.Vector3; ob?: THREE.Vector3; A: THREE.Vector3; B: THREE.Vector3 }
/** A sheet of cloth hanging from bones: rows hang from row 0, whose points are pinned. Air pushes on it only as far as it
 *  stands against the air, so it streams, billows and flutters, and gravity always brings it down again. It is drawn finer
 *  than it is worked out (a smooth surface through the points). */
export class Cloth {
  n: number; P: Float32Array; O: Float32Array; geo = new THREE.BufferGeometry(); rest: Float32Array; pins: Pin[]; caps: Capsule[]; damp = 0.993; grav = 9.8; /** how much of the air it catches: 0.5 heavy wool, 1.5 thin silk */ wind = 1; stiff = 1;
  /** how high a point may rise over its pin, radians (negative = it always hangs at least that much) */ rise = 0.12; /** how far it may swing from where it would hang, metres per metre of length; 0 = free */ leash = 0; /** which way it hangs, radians out from the body */ slope = 0.2;
  private h = STEP; private fresh = true; margin = 0.012; private w: Float32Array; /** extra acceleration, e.g. the updraught of a power */ push = new THREE.Vector3(); floor = -1e9; private N: Float32Array; private out: Float32Array; private seed = Math.random() * 40; private last: number[] = []; private fall = 0; private fr: number; private fc: number; private T: Float32Array; private S: Float32Array; private lead: Pin[][]; private fold?: (u: number, v: number) => number;
  constructor(public cols: number, public rows: number, pins: Pin[], public rowLen: number, widths: (row: number) => number, caps: Capsule[], private spread = new THREE.Vector3(0, 0, 0), uvAspect = 1, private fine: [number, number] = [2, 3], o: { /** rows that lie on the body before it begins to hang, first to last */ lead?: Pin[][]; /** how far the surface stands out, metres, across (0..1) and along (0..1) */ fold?: (u: number, v: number) => number } = {}) {
    this.lead = o.lead ?? []; this.fold = o.fold; const all = rows + this.lead.length;
    this.pins = pins; this.caps = caps; this.n = cols * rows; this.P = new Float32Array(this.n * 3); this.O = new Float32Array(this.n * 3); this.N = new Float32Array(this.n * 3); this.out = new Float32Array(cols * 3); this.w = new Float32Array(rows); const base = pins.length > 1 ? pins[0].o.distanceTo(pins[1].o) : 0.04; for (let r = 0; r < rows; r++) this.w[r] = base * widths(r); this.rest = this.w;
    const C = (this.fc = (cols - 1) * fine[0] + 1), R = (this.fr = (all - 1) * fine[1] + 1), M = C * R, uv = new Float32Array(M * 2), col = new Float32Array(M * 4), idx: number[] = []; this.T = new Float32Array(all * C * 3); this.S = new Float32Array(all * cols * 3); for (let r = 0; r < R; r++) for (let q = 0; q < C; q++) { const i = r * C + q; uv[i * 2] = (q / (C - 1)) * uvAspect; uv[i * 2 + 1] = r / (R - 1); col.set([0.8, 0.02, 0, 1], i * 4); if (r && q) idx.push(i - C - 1, i - 1, i, i - C - 1, i, i - C); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(M * 3), 3).setUsage(THREE.DynamicDrawUsage)); /* where it was in the last picture: it moves in the world, so only it knows */ this.geo.setAttribute('prev', new THREE.BufferAttribute(new Float32Array(M * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); this.geo.setAttribute('color', new THREE.BufferAttribute(col, 4)); this.geo.setIndex(idx);
  }
  reset() { this.fresh = true; }
  private pin(i: number, out: THREE.Vector3) { return this.where(this.pins[i], out); }
  private where(p: Pin, out: THREE.Vector3) { if (!p.more) return out.copy(p.o).applyMatrix4(p.bone.matrixWorld); out.set(0, 0, 0); for (const m of p.more) out.addScaledVector(e0.copy(m.o).applyMatrix4(m.bone.matrixWorld), m.w); return out; }
  update(dt: number, time: number) {
    const { cols, rows, P, O } = this, Wd = G.wind.value as THREE.Vector3;
    for (const k of this.caps) { k.A.setFromMatrixPosition(k.a.matrixWorld); k.B.setFromMatrixPosition(k.b.matrixWorld); if (k.oa) k.A.copy(k.oa).applyMatrix4(k.a.matrixWorld); if (k.ob) k.B.copy(k.ob).applyMatrix4(k.b.matrixWorld); }
    const now: number[] = []; for (let q = 0; q < cols; q++) { this.pin(q, a); now.push(a.x, a.y, a.z); }
    if (this.leash) { const X = this.caps[0]; for (let q = 0; q < cols; q++) { const x = now[q * 3] - (X ? X.B.x : 0), z = now[q * 3 + 2] - (X ? X.B.z : 0), l = Math.hypot(x, z) || 1; this.out[q * 3] = x / l; this.out[q * 3 + 2] = z / l; } }
    if (this.fresh) { this.fresh = false; this.h = STEP; this.fall = 0; const s = c.copy(this.spread).transformDirection(this.pins[0].bone.matrixWorld).multiplyScalar(this.spread.length()); for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const i = (r * cols + q) * 3, k = r * this.rowLen; P[i] = O[i] = now[q * 3] + s.x * k; P[i + 1] = O[i + 1] = now[q * 3 + 1] - k * 0.96 + s.y * k; P[i + 2] = O[i + 2] = now[q * 3 + 2] + s.z * k; } this.normals(); for (let k = 0; k < 40; k++) this.step(now, now, 1, time + (k - 40) * STEP, Wd, STEP, 1); this.last = now; }
    const from = Array.from(P.subarray(0, cols * 3)); dt = Math.min(dt, 0.1); if (dt > 0) { this.fall += (Math.max(0, (this.last[1] - now[1]) / dt) - this.fall) * (1 - Math.exp(-8 * dt)); const n = Math.max(1, Math.round(dt / STEP)), h = dt / n, vr = h / this.h; this.h = h; for (let s = 1; s <= n; s++) this.step(from, now, s / n, time + s * h, Wd, h, s === 1 ? vr : 1); this.last = now; }
    this.mesh();
  }
  private normals() { const { cols, rows, P, N } = this; for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const i0 = (r * cols + (q ? q - 1 : 0)) * 3, i1 = (r * cols + (q < cols - 1 ? q + 1 : q)) * 3, j0 = ((r ? r - 1 : 0) * cols + q) * 3, j1 = ((r < rows - 1 ? r + 1 : r) * cols + q) * 3, ax = P[i1] - P[i0], ay = P[i1 + 1] - P[i0 + 1], az = P[i1 + 2] - P[i0 + 2], bx = P[j1] - P[j0], by = P[j1 + 1] - P[j0 + 1], bz = P[j1 + 2] - P[j0 + 2], x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax, l = Math.sqrt(x * x + y * y + z * z) || 1, k = (r * cols + q) * 3; N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; } }
  private step(from: number[], to: number[], u: number, time: number, Wd: THREE.Vector3, h: number, vr: number) {
    const { cols, rows, P, O, N, rowLen, out } = this, h2 = h * h, keep = Math.pow(this.damp, h / STEP) * vr, t = time + this.seed; for (let k = 0; k < cols * 3; k++) { O[k] = P[k]; P[k] = from[k] + (to[k] - from[k]) * u; }
    // the air: a wind that comes in gusts, and eddies that run down the cloth
    const gust = 3.1 * (0.92 + 0.5 * noise1(t * 0.45, 3)), wx = Wd.x * gust, wz = Wd.z * gust, top = 0.42 / h, kn = 1.7 * this.wind, kt = 0.55 * this.wind + 0.25;
    for (let r = 1; r < rows; r++) { const f = r / rows, e1 = noise1(t * 2.6 - r * 0.42, 5), e2 = noise1(t * 3.7 - r * 0.55, 8);
      for (let q = 0; q < cols; q++) {
        const i = (r * cols + q) * 3, x = P[i], y = P[i + 1], z = P[i + 2], vx = (x - O[i]) * vr, vy = (y - O[i + 1]) * vr, vz = (z - O[i + 2]) * vr, low = Math.min(1, Math.max(0.1, (y - this.floor) * 2.2)); /* there is hardly any wind down on the ground */ let ux = wx * low - vx / h, uy = -vy / h, uz = wz * low - vz / h; const U = Math.sqrt(ux * ux + uy * uy + uz * uz), s = Math.min(U, 7) * 0.34 * (0.25 + 0.75 * f), e = e1 + noise1(t * 2.1 - r * 0.3 + q * 0.5, 11) * 0.5; const l = Math.hypot(ux, uz) || 1; ux += (-uz / l) * e * s; uz += (ux / l) * e * s; uy += e2 * s * 0.6;
        const nx = N[i], ny = N[i + 1], nz = N[i + 2], un = ux * nx + uy * ny + uz * nz, k = Math.min(kn * Math.abs(un), top) * un; P[i] += vx * keep + (nx * k + ux * kt + this.push.x) * h2; P[i + 1] += vy * keep + (ny * k + uy * kt - this.grav + this.push.y) * h2; P[i + 2] += vz * keep + (nz * k + uz * kt + this.push.z) * h2; O[i] = x; O[i + 1] = y; O[i + 2] = z;
      } }
    const link = (i: number, j: number, L: number, wi: number, wj: number, s: number) => { i *= 3; j *= 3; const x = P[j] - P[i], y = P[j + 1] - P[i + 1], z = P[j + 2] - P[i + 2], D = Math.sqrt(x * x + y * y + z * z) || 1e-6, m = ((D - L) / D / (wi + wj)) * s; P[i] += x * m * wi; P[i + 1] += y * m * wi; P[i + 2] += z * m * wi; P[j] -= x * m * wj; P[j + 1] -= y * m * wj; P[j + 2] -= z * m * wj; };
    const el = Math.min(1.45, this.rise + Math.max(0, this.push.y) * 0.13 + Math.max(0, this.fall - 0.6) * 0.45), sl = Math.sin(el), sn = Math.sin(this.slope), cs = Math.cos(this.slope), free = this.push.lengthSq() > 4;
    for (let it = 0; it < 5; it++) {
      for (let r = 1; r < rows; r++) for (let q = 0; q < cols; q++) { const i = r * cols + q; link(i - cols, i, rowLen, r === 1 ? 0 : 1, 1, 1); if (q) link(i - 1, i, this.w[r], 1, 1, 1); if (r > 1 && it % 2 === 0) link(i - 2 * cols, i, rowLen * 2, r === 2 ? 0 : 1, 1, 0.22 * this.stiff); if (q > 1 && it === 0) link(i - 2, i, this.w[r] * 2, 1, 1, 0.3 * this.stiff); if (q && r && it === 1) { const D = Math.hypot(rowLen, this.w[r]); link(i - cols - 1, i, D, r === 1 ? 0 : 1, 1, 0.3); } }
      if (it === 1 || it === 3) for (let r = 1; r < rows; r++) for (let q = 0; q < cols; q++) { // never longer than it is, never higher than it can fly, never further round than it can swing
        const i = (r * cols + q) * 3, L = r * rowLen, X = P[q * 3], Y = P[q * 3 + 1], Z = P[q * 3 + 2], hi = Y + L * sl; if (P[i + 1] > hi) { const d = (hi - P[i + 1]) * 0.6; P[i + 1] += d; O[i + 1] += d * 0.75; }
        if (this.leash && !free) { const tx = X + out[q * 3] * L * sn, ty = Y - L * cs, tz = Z + out[q * 3 + 2] * L * sn, dx = P[i] - tx, dy = P[i + 1] - ty, dz = P[i + 2] - tz, D = Math.sqrt(dx * dx + dy * dy + dz * dz), R = 0.03 + this.leash * L; if (D > R) { const m = (R / D - 1) * 0.7; P[i] += dx * m; P[i + 1] += dy * m; P[i + 2] += dz * m; O[i] += dx * m * 0.7; O[i + 1] += dy * m * 0.7; O[i + 2] += dz * m * 0.7; } }
        const dx = P[i] - X, dy = P[i + 1] - Y, dz = P[i + 2] - Z, D = Math.sqrt(dx * dx + dy * dy + dz * dz); if (D > L * 1.015) { const m = (L * 1.015) / D - 1; P[i] += dx * m; P[i + 1] += dy * m; P[i + 2] += dz * m; }
      }
      if (it > 1) for (const k of this.caps) { b.subVectors(k.B, k.A); const LL = b.lengthSq() || 1e-6, R = k.r + this.margin; for (let i = cols * 3; i < this.n * 3; i += 3) { d.set(P[i], P[i + 1], P[i + 2]).sub(k.A); const t = Math.min(1, Math.max(0, d.dot(b) / LL)); d.addScaledVector(b, -t); const D = d.lengthSq(); if (D < R * R && D > 1e-10) { const m = R / Math.sqrt(D) - 1; P[i] += d.x * m; P[i + 1] += d.y * m; P[i + 2] += d.z * m; O[i] += (P[i] - O[i]) * 0.25; O[i + 1] += (P[i + 1] - O[i + 1]) * 0.25; O[i + 2] += (P[i + 2] - O[i + 2]) * 0.25; } } }
    }
    for (let i = cols * 3 + 1; i < this.n * 3; i += 3) if (P[i] < this.floor + 0.012) { P[i] = this.floor + 0.012; /* what lies on the ground drags */ O[i - 1] += (P[i - 1] - O[i - 1]) * 0.55; O[i + 1] += (P[i + 1] - O[i + 1]) * 0.55; O[i] = P[i]; } this.normals();
  }
  private mesh() {
    const { cols, S, T, fc: C, fr: R, lead } = this, rows = this.rows + lead.length, [sc, sr] = this.fine, p = this.geo.attributes.position as THREE.BufferAttribute, nr = this.geo.attributes.normal as THREE.BufferAttribute, Q = p.array as Float32Array, N = nr.array as Float32Array;
    lead.forEach((l, r) => l.forEach((x, q) => { this.where(x, a); S[(r * cols + q) * 3] = a.x; S[(r * cols + q) * 3 + 1] = a.y; S[(r * cols + q) * 3 + 2] = a.z; })); S.set(this.P, lead.length * cols * 3);
    // a curve through the points, across and then along
    const cr = (S: Float32Array, a0: number, a1: number, a2: number, a3: number, t: number, D: Float32Array, o: number) => { const t2 = t * t, t3 = t2 * t, w0 = -0.5 * t3 + t2 - 0.5 * t, w1 = 1.5 * t3 - 2.5 * t2 + 1, w2 = -1.5 * t3 + 2 * t2 + 0.5 * t, w3 = 0.5 * t3 - 0.5 * t2; for (let j = 0; j < 3; j++) D[o + j] = S[a0 + j] * w0 + S[a1 + j] * w1 + S[a2 + j] * w2 + S[a3 + j] * w3; };
    for (let r = 0; r < rows; r++) for (let q = 0; q < C; q++) { const k = Math.min(cols - 2, Math.floor(q / sc)), t = q / sc - k, g = (j: number) => (r * cols + Math.min(cols - 1, Math.max(0, j))) * 3; cr(S, g(k - 1), g(k), g(k + 1), g(k + 2), t, T, (r * C + q) * 3); }
    for (let r = 0; r < R; r++) { const k = Math.min(rows - 2, Math.floor(r / sr)), t = r / sr - k, r0 = Math.max(0, k - 1), r3 = Math.min(rows - 1, k + 2); for (let q = 0; q < C; q++) cr(T, (r0 * C + q) * 3, (k * C + q) * 3, ((k + 1) * C + q) * 3, (r3 * C + q) * 3, t, Q, (r * C + q) * 3); }
    const facing = () => { for (let r = 0; r < R; r++) for (let q = 0; q < C; q++) { const i0 = (r * C + (q ? q - 1 : 0)) * 3, i1 = (r * C + (q < C - 1 ? q + 1 : q)) * 3, j0 = ((r ? r - 1 : 0) * C + q) * 3, j1 = ((r < R - 1 ? r + 1 : r) * C + q) * 3, ax = Q[i1] - Q[i0], ay = Q[i1 + 1] - Q[i0 + 1], az = Q[i1 + 2] - Q[i0 + 2], bx = Q[j1] - Q[j0], by = Q[j1 + 1] - Q[j0 + 1], bz = Q[j1 + 2] - Q[j0 + 2], x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax, l = Math.sqrt(x * x + y * y + z * z) || 1, k = (r * C + q) * 3; N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; } };
    facing(); if (this.fold) { for (let r = 0; r < R; r++) for (let q = 0; q < C; q++) { const f = this.fold(q / (C - 1), r / (R - 1)), k = (r * C + q) * 3; Q[k] += N[k] * f; Q[k + 1] += N[k + 1] * f; Q[k + 2] += N[k + 2] * f; } facing(); }
    p.needsUpdate = nr.needsUpdate = true;
  }
}
