// Skeleton maths on flat arrays. Every bone is unrotated in the T-pose, character space is +Z forward, +X the
// character's left, +Y up. A pose is 52 local quaternions and the position of the hips.
import * as THREE from 'three/webgpu';

const body = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'], sides = ['L', 'R'];
export const BONES: string[] = [...body]; const PN: Record<string, string> = { spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck' };
for (const s of sides) for (const [a, p] of [['shoulder', 'upperChest'], ['upperArm', 'shoulder' + s], ['lowerArm', 'upperArm' + s], ['hand', 'lowerArm' + s]]) { BONES.push(a + s); PN[a + s] = p; }
for (const s of sides) for (const [a, p] of [['upperLeg', 'hips'], ['lowerLeg', 'upperLeg' + s], ['foot', 'lowerLeg' + s], ['toes', 'foot' + s]]) { BONES.push(a + s); PN[a + s] = p; }
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'] as const;
for (const s of sides) for (const f of FINGERS) for (const k of [1, 2, 3]) { BONES.push(f + k + s); PN[f + k + s] = k === 1 ? 'hand' + s : f + (k - 1) + s; }
export const NB = BONES.length; export const B: Record<string, number> = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const PARENT = Int8Array.from(BONES.map((b) => (PN[b] ? B[PN[b]] : -1)));
export type Side = 'L' | 'R';

type A = Float32Array;
/** o = a * b (quaternions inside arrays) */
export const qmul = (o: A, oi: number, a: A, ai: number, b: A, bi: number) => {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
/** o = inverse(a) * b */
export const qrel = (o: A, oi: number, a: A, ai: number, b: A, bi: number) => {
  const ax = -a[ai], ay = -a[ai + 1], az = -a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
/** o = shortest blend of a and b */
export const qblend = (o: A, oi: number, a: A, ai: number, b: A, bi: number, t: number) => {
  let bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3]; const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3]; let d = ax * bx + ay * by + az * bz + aw * bw; if (d < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; d = -d; }
  let u = 1 - t, v = t; if (d < 0.97) { const th = Math.acos(Math.min(1, d)), s = 1 / Math.sin(th); u = Math.sin(u * th) * s; v = Math.sin(t * th) * s; }
  const x = ax * u + bx * v, y = ay * u + by * v, z = az * u + bz * v, w = aw * u + bw * v, k = 1 / (Math.hypot(x, y, z, w) || 1); o[oi] = x * k; o[oi + 1] = y * k; o[oi + 2] = z * k; o[oi + 3] = w * k;
};

/** rotation vector of a * inverse(b), the short way round */
export const qdiff = (o: A, oi: number, a: A, ai: number, b: A, bi: number) => {
  const bx = -b[bi], by = -b[bi + 1], bz = -b[bi + 2], bw = b[bi + 3], ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3]; let x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz; if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z), k = s < 1e-7 ? 2 : (2 * Math.atan2(s, w)) / s; o[oi] = x * k; o[oi + 1] = y * k; o[oi + 2] = z * k;
};
/** q = exp(v) * q */
export const qturn = (q: A, qi: number, vx: number, vy: number, vz: number) => {
  const t = Math.hypot(vx, vy, vz); if (t < 1e-7) return; const s = Math.sin(t / 2) / t, ax = vx * s, ay = vy * s, az = vz * s, aw = Math.cos(t / 2), bx = q[qi], by = q[qi + 1], bz = q[qi + 2], bw = q[qi + 3]; q[qi] = aw * bx + ax * bw + ay * bz - az * by; q[qi + 1] = aw * by - ax * bz + ay * bw + az * bx; q[qi + 2] = aw * bz + ax * by - ay * bx + az * bw; q[qi + 3] = aw * bw - ax * bx - ay * by - az * bz;
};

export class Pose { q: A = new Float32Array(NB * 4); p = new THREE.Vector3(); constructor() { this.reset(); } reset() { this.q.fill(0); for (let i = 3; i < this.q.length; i += 4) this.q[i] = 1; this.p.set(0, 0, 0); return this; } copy(o: Pose) { this.q.set(o.q); this.p.copy(o.p); return this; } }

/** a character's proportions */
export class Body {
  off: A = new Float32Array(NB * 3); rest: A = new Float32Array(NB * 3); hipH = 1; armU: Record<Side, number> = { L: 0, R: 0 }; armL: Record<Side, number> = { L: 0, R: 0 }; legU: Record<Side, number> = { L: 0, R: 0 }; legL: Record<Side, number> = { L: 0, R: 0 }; ankle = 0.08; ball = new THREE.Vector3(0, 0, 0.12);
  constructor(rest: ArrayLike<number>) {
    this.rest.set(rest as any); for (let i = 0; i < NB; i++) { const p = PARENT[i]; for (let k = 0; k < 3; k++) this.off[i * 3 + k] = rest[i * 3 + k] - (p >= 0 ? rest[p * 3 + k] : 0); }
    this.hipH = rest[1]; const L = (n: string) => Math.hypot(this.off[B[n] * 3], this.off[B[n] * 3 + 1], this.off[B[n] * 3 + 2]); for (const s of sides as Side[]) { this.armU[s] = L('lowerArm' + s); this.armL[s] = L('hand' + s); this.legU[s] = L('lowerLeg' + s); this.legL[s] = L('foot' + s); }
    this.ankle = rest[B.footL * 3 + 1]; this.ball.set(0, rest[B.toesL * 3 + 1] - this.ankle, rest[B.toesL * 3 + 2] - rest[B.footL * 3 + 2]);
  }
  static from(find: (n: string) => THREE.Object3D | undefined) { const r = new Float32Array(NB * 3), v = new THREE.Vector3(); BONES.forEach((b, i) => { const o = find(b); if (o) { o.getWorldPosition(v); v.toArray(r, i * 3); } }); return new Body(r); }
}

const Ma = new THREE.Matrix4(), Mb = new THREE.Matrix4(), x0 = new THREE.Vector3(), y0 = new THREE.Vector3(), z0 = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
/** the rotation taking direction d0 (with side axis h0) onto d1 (with h1) */
export function basisRot(d0: THREE.Vector3, h0: THREE.Vector3, d1: THREE.Vector3, h1: THREE.Vector3, out: THREE.Quaternion) {
  const mk = (m: THREE.Matrix4, d: THREE.Vector3, h: THREE.Vector3) => { x0.copy(d).normalize(); y0.copy(h).addScaledVector(x0, -h.dot(x0)); if (y0.lengthSq() < 1e-8) y0.set(x0.y, x0.z, x0.x).addScaledVector(x0, -(x0.x * x0.y + x0.y * x0.z + x0.z * x0.x)); y0.normalize(); z0.crossVectors(x0, y0); m.makeBasis(x0, y0, z0); };
  mk(Ma, d0, h0); mk(Mb, d1, h1); return out.setFromRotationMatrix(Mb.multiply(Ma.transpose()));
}

/** forward kinematics of one pose, plus the solvers that edit it */
export class Fk {
  R: A = new Float32Array(NB * 4); P: A = new Float32Array(NB * 3);
  constructor(public body: Body) {}
  private t: A = new Float32Array(4);
  bone(pose: Pose, i: number) {
    const p = PARENT[i], R = this.R, P = this.P, o = this.body.off, j = i * 3, k = i * 4;
    if (p < 0) { R.set(pose.q.subarray(0, 4), 0); P[0] = pose.p.x; P[1] = pose.p.y; P[2] = pose.p.z; return; }
    qmul(R, k, R, p * 4, pose.q, k); const x = R[p * 4], y = R[p * 4 + 1], z = R[p * 4 + 2], w = R[p * 4 + 3], vx = o[j], vy = o[j + 1], vz = o[j + 2], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    P[j] = P[p * 3] + vx + w * tx + y * tz - z * ty; P[j + 1] = P[p * 3 + 1] + vy + w * ty + z * tx - x * tz; P[j + 2] = P[p * 3 + 2] + vz + w * tz + x * ty - y * tx;
  }
  run(pose: Pose, from = 0, to = NB) { for (let i = from; i < to; i++) this.bone(pose, i); return this; }
  pos(n: string | number, out: THREE.Vector3) { const i = (typeof n === 'number' ? n : B[n]) * 3; return out.set(this.P[i], this.P[i + 1], this.P[i + 2]); }
  rot(n: string | number, out: THREE.Quaternion) { const i = (typeof n === 'number' ? n : B[n]) * 4; return out.set(this.R[i], this.R[i + 1], this.R[i + 2], this.R[i + 3]); }
  /** set a bone's rotation in character space */
  setWorld(pose: Pose, i: number, q: THREE.Quaternion) { q.toArray(this.t as any); qrel(pose.q, i * 4, this.R, PARENT[i] * 4, this.t, 0); this.bone(pose, i); }

  private S = new THREE.Vector3(); private D = new THREE.Vector3(); private N = new THREE.Vector3(); private E = new THREE.Vector3(); private U = new THREE.Vector3(); private W = new THREE.Vector3(); private H = new THREE.Vector3(); private r0 = new THREE.Vector3(); private h0 = new THREE.Vector3();
  /** two-bone reach. `a`,`b`,`c` = upper, lower, end bone; pole = where the joint points; restPole likewise in the T-pose */
  reach(pose: Pose, a: number, b: number, c: number, target: THREE.Vector3, pole: THREE.Vector3, restPole: THREE.Vector3, end?: THREE.Quaternion, twist = 0.5, maxStretch = 0.9995) {
    const o = this.body.off, l1 = Math.hypot(o[b * 3], o[b * 3 + 1], o[b * 3 + 2]), l2 = Math.hypot(o[c * 3], o[c * 3 + 1], o[c * 3 + 2]); this.bone(pose, a); const S = this.pos(a, this.S), D = this.D.subVectors(target, S); let L = D.length(); if (L < 1e-5) return; D.divideScalar(L); L = Math.min(Math.max(L, Math.abs(l1 - l2) + 0.02), (l1 + l2) * maxStretch);
    const N = this.N.copy(pole).addScaledVector(D, -pole.dot(D)); if (N.lengthSq() < 1e-6) N.set(D.y, D.z, D.x).addScaledVector(D, -(D.x * D.y + D.y * D.z + D.z * D.x)); N.normalize(); const ca = Math.min(1, Math.max(-1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L))), sa = Math.sqrt(1 - ca * ca);
    const E = this.E.copy(S).addScaledVector(D, l1 * ca).addScaledVector(N, l1 * sa), U = this.U.subVectors(E, S).normalize(), W = this.W.copy(S).addScaledVector(D, L).sub(E).normalize(), H = this.H.crossVectors(U, N).negate().normalize();
    const rest = (i: number) => { this.r0.set(o[i * 3], o[i * 3 + 1], o[i * 3 + 2]).normalize(); this.h0.crossVectors(this.r0, restPole).negate().normalize(); };
    rest(b); basisRot(this.r0, this.h0, U, H, qa); this.setWorld(pose, a, qa); this.bone(pose, b); rest(c); basisRot(this.r0, this.h0, W, H, qa);
    if (end && twist > 0) { // share the wrist's twist with the forearm
      qb.copy(qa).invert().multiply(end); const d = qb.x * this.r0.x + qb.y * this.r0.y + qb.z * this.r0.z; let an = 2 * Math.atan2(d, qb.w); if (an > Math.PI) an -= 2 * Math.PI; if (an < -Math.PI) an += 2 * Math.PI; qa.multiply(qb.setFromAxisAngle(this.r0, an * twist));
    }
    this.setWorld(pose, b, qa); this.bone(pose, c); if (end) this.setWorld(pose, c, end);
  }
  private n0 = new THREE.Vector3(); private n1 = new THREE.Vector3(); private d0 = new THREE.Vector3(); private d1 = new THREE.Vector3(); private e0 = new THREE.Vector3(); private w0 = new THREE.Vector3(); private h1 = new THREE.Vector3(); private u0 = new THREE.Vector3();
  /** move the end of a limb without rebuilding the limb: the joint keeps bending the way it already bends and every bone keeps its own
   *  twist, so when the target is where the end already is nothing changes at all. `pole` (0..1 by `pw`) can pull the joint round */
  adjust(pose: Pose, a: number, b: number, c: number, target: THREE.Vector3, rest: THREE.Vector3, end?: THREE.Quaternion, pole?: THREE.Vector3, pw = 0, maxStretch = 0.9985) {
    const o = this.body.off, l1 = Math.hypot(o[b * 3], o[b * 3 + 1], o[b * 3 + 2]), l2 = Math.hypot(o[c * 3], o[c * 3 + 1], o[c * 3 + 2]), S = this.pos(a, this.S), E = this.pos(b, this.e0), W = this.pos(c, this.w0), D0 = this.d0.subVectors(W, S), D1 = this.d1.subVectors(target, S); let L = D1.length(); const L0 = D0.length(); if (L < 1e-5 || L0 < 1e-5) return; D0.normalize(); D1.divideScalar(L); const top = (l1 + l2) * maxStretch, soft = Math.min(top - 1e-4, Math.max(L0, top * 0.955)); if (L > soft) L = soft + (top - soft) * (1 - Math.exp(-(L - soft) / (top - soft))); /* never snaps straight */ L = Math.max(L, Math.abs(l1 - l2) + 0.02);
    // which way the joint points now: measured where it is bent, from the bone itself where it is almost straight
    const N0 = this.n0.subVectors(E, S); N0.addScaledVector(D0, -N0.dot(D0)); this.rot(a, qa); this.r0.copy(rest).applyQuaternion(qa); this.r0.addScaledVector(D0, -this.r0.dot(D0)); N0.addScaledVector(this.r0, 0.03); if (N0.lengthSq() < 1e-10) N0.copy(this.r0); N0.normalize();
    qb.setFromUnitVectors(D0, D1); const N1 = this.n1.copy(N0).applyQuaternion(qb); if (pole && pw > 0) { this.h0.copy(pole).addScaledVector(D1, -pole.dot(D1)); if (this.h0.lengthSq() > 1e-8) { this.h0.normalize(); N1.lerp(this.h0, pw); } } N1.addScaledVector(D1, -N1.dot(D1)).normalize();
    const ca = Math.min(1, Math.max(-1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L))), sa = Math.sqrt(1 - ca * ca), H0 = this.h0.crossVectors(D0, N0).normalize(), H1 = this.h1.crossVectors(D1, N1).normalize(), E1 = this.E.copy(S).addScaledVector(D1, l1 * ca).addScaledVector(N1, l1 * sa), U0 = this.u0.subVectors(E, S).normalize(), U1 = this.U.subVectors(E1, S).normalize();
    basisRot(U0, H0, U1, H1, qb); this.rot(b, this.q2); this.rot(a, qa).premultiply(qb); this.setWorld(pose, a, qa); U0.subVectors(W, E).normalize(); U1.copy(S).addScaledVector(D1, L).sub(E1).normalize(); basisRot(U0, H0, U1, H1, qb); this.setWorld(pose, b, this.q2.premultiply(qb)); this.bone(pose, c); if (end) this.setWorld(pose, c, end);
  }
  private q2 = new THREE.Quaternion();
  moveLeg(pose: Pose, s: Side, target: THREE.Vector3, end?: THREE.Quaternion) { this.adjust(pose, B['upperLeg' + s], B['lowerLeg' + s], B['foot' + s], target, Fk.legRest, end); }
  moveArm(pose: Pose, s: Side, target: THREE.Vector3, end?: THREE.Quaternion, pole?: THREE.Vector3, pw = 0) { this.adjust(pose, B['upperArm' + s], B['lowerArm' + s], B['hand' + s], target, Fk.armRest, end, pole, pw); }
  private static armRest = new THREE.Vector3(0, 0, -1); private static legRest = new THREE.Vector3(0, 0, 1);
  arm(pose: Pose, s: Side, target: THREE.Vector3, pole: THREE.Vector3, end?: THREE.Quaternion) { this.reach(pose, B['upperArm' + s], B['lowerArm' + s], B['hand' + s], target, pole, Fk.armRest, end); }
  leg(pose: Pose, s: Side, target: THREE.Vector3, pole: THREE.Vector3, end?: THREE.Quaternion) { this.reach(pose, B['upperLeg' + s], B['lowerLeg' + s], B['foot' + s], target, pole, Fk.legRest, end, 0, 0.998); }
}
