// What weight does to a body. It leans toward whatever is speeding it up or slowing it down, its hips trail a turn while
// its head leads, its feet stay where they were put down, and they find the ground on stairs and slopes.
import * as THREE from 'three/webgpu';
export type Ground = (x: number, z: number, y: number) => number;
type Leg = { u: number; U: THREE.Vector3; K: THREE.Vector3; A: THREE.Vector3; T: THREE.Vector3; a: number; b: number; on: boolean; x: number; z: number; yaw: number; ox: number; oz: number; oy: number; step: number; gh: number; flat: number; nx: number; nz: number; H: THREE.Vector3; An: THREE.Vector3; Ba: THREE.Vector3; Kn: THREE.Vector3; qF: THREE.Quaternion; qU: THREE.Quaternion; qL: THREE.Quaternion };
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const q0 = Q(), q1 = Q(), q2 = Q(), h2 = V(), n = V(), p = V(), k2 = V(), a2 = V(), t0 = V(), t1 = V(), e = V();
const spring = (s: { x: number; v: number }, to: number, w: number, z: number, dt: number) => { const m = Math.max(1, Math.ceil(dt * w * .7)), h = dt / m; for (let i = 0; i < m; i++) { s.v += ((to - s.x) * w * w - 2 * z * w * s.v) * h; s.x += s.v * h; } };
export class Weight {
  /** How much the body gives to its own speed, and whether its feet hold the ground. */
  k = 1; plant = 1; /** Feet may skid. */ skid = false; ground: Ground | null = null; legs: Leg[] = []; private px = 0; private pz = 0; /** Ground speed, smoothed. */ vx = 0; vz = 0; private yaw = 0; private lx = { x: 0, v: 0 }; private lz = { x: 0, v: 0 }; private tw = { x: 0, v: 0 }; private pel = 0; private first = true; private toe = 0; private w = 0; private s = 1;
  constructor(private B: THREE.Bone[], private root: THREE.Object3D) {
    for (const u of [14, 18]) { const [U, L, F, T] = [B[u], B[u + 1], B[u + 2], B[u + 3]]; this.legs.push({ u, U: U.position.clone(), K: L.position.clone(), A: F.position.clone(), T: T.position.clone(), a: L.position.length(), b: F.position.length(), on: false, x: 0, z: 0, yaw: 0, ox: 0, oz: 0, oy: 0, step: 1, gh: 0, flat: 0, nx: 0, nz: 0, H: V(), An: V(), Ba: V(), Kn: V(), qF: Q(), qU: Q(), qL: Q() }); }
    const l = this.legs[0]; this.toe = B[0].position.y + l.U.y + l.K.y + l.A.y + l.T.y; let o: THREE.Object3D | null = B[0].parent; while (o && o !== root) { this.s *= o.scale.x; o = o.parent; }
  }
  reset() { this.first = true; }
  /** Call after the pose is on the bones and before their matrices are built. */
  update(dt: number) {
    const B = this.B, R = this.root, y = R.rotation.y, P = R.position, s = this.s * R.scale.x, c = Math.cos(y), S = Math.sin(y), hp = B[0].position, hq = B[0].quaternion;
    if (this.first || Math.hypot(P.x - this.px, P.z - this.pz) > 1.7) { this.first = false; this.px = P.x; this.pz = P.z; this.yaw = y; this.vx = this.vz = 0; for (const q of [this.lx, this.lz, this.tw]) q.x = q.v = 0; this.pel = 0; for (const l of this.legs) { l.on = false; l.ox = l.oz = l.oy = 0; l.step = 1; l.gh = this.ground ? clamp(this.ground(P.x, P.z, P.y) - P.y, -.1, .1) * 0 : 0; } }
    // where the clip wants the feet, before anything leans
    for (const l of this.legs) { l.H.copy(l.U).applyQuaternion(hq).add(hp); l.qU.copy(hq).multiply(B[l.u].quaternion); l.Kn.copy(l.K).applyQuaternion(l.qU).add(l.H); l.qL.copy(l.qU).multiply(B[l.u + 1].quaternion); l.An.copy(l.A).applyQuaternion(l.qL).add(l.Kn); l.qF.copy(l.qL).multiply(B[l.u + 2].quaternion); l.Ba.copy(l.T).applyQuaternion(l.qF).add(l.An); }
    if (dt > 1e-5) {
      const kv = 1 - Math.exp(-dt * 20), nx = this.vx + ((P.x - this.px) / dt - this.vx) * kv, nz = this.vz + ((P.z - this.pz) / dt - this.vz) * kv; const ax = (nx - this.vx) / dt, az = (nz - this.vz) / dt; this.vx = nx; this.vz = nz; const m = Math.hypot(ax, az) * .0085, g = m > .17 ? .17 / m : 1; spring(this.lx, ax * .0085 * g * this.k, 12.5, .52, dt); spring(this.lz, az * .0085 * g * this.k, 12.5, .52, dt); spring(this.tw, clamp(wrap(y - this.yaw) / dt * .045, -.5, .5) * this.k, 13, .6, dt);
    }
    this.px = P.x; this.pz = P.z; this.yaw = y; const lx = this.lx.x * c - this.lz.x * S, lz = this.lx.x * S + this.lz.x * c, L = Math.hypot(lx, lz), tw = this.tw.x;
    if (L > 1e-4) { n.set(lz / L, 0, -lx / L); q0.setFromAxisAngle(n, L); hp.applyQuaternion(q0); hq.premultiply(q0); q1.setFromAxisAngle(n, -L * .5); B[5].quaternion.premultiply(q1); }
    if (Math.abs(tw) > 1e-4) { q0.setFromAxisAngle(UP, -tw * .55); hq.premultiply(q0); q0.setFromAxisAngle(UP, tw * .20); for (let i = 1; i < 4; i++) B[i].quaternion.premultiply(q0); q0.setFromAxisAngle(UP, tw * .30); B[4].quaternion.premultiply(q0); B[5].quaternion.premultiply(q0); }
    // the feet
    const on = !!this.ground && this.plant > 0; this.w = damp(this.w, on ? 1 : 0, on ? 16 : 22, dt); if (this.w < .004) { for (const l of this.legs) { l.on = false; l.ox = l.oz = l.oy = 0; l.gh = 0; l.step = 1; } this.pel = 0; if (L < .002 && Math.abs(tw) < .002) return; }
    let want = 9;
    for (const l of this.legs) {
      const fl = l.Ba.y - this.toe, bx = P.x + (l.Ba.x * c + l.Ba.z * S) * s, bz = P.z + (-l.Ba.x * S + l.Ba.z * c) * s; e.set(0, 0, 1).applyQuaternion(l.qF); const fy = y + Math.atan2(e.x, e.z), down = on && !this.skid && fl < .034 && e.y > -.8, near = on && fl < .034; if (l.step < 1) l.step = Math.min(1, l.step + dt / .17);
      if (down && !l.on && l.step >= 1) { l.on = true; l.x = bx + l.ox; l.z = bz + l.oz; l.yaw = fy + l.oy; }
      if (l.on) { const ex = l.x - bx, ez = l.z - bz, ey = wrap(l.yaw - fy), D = Math.hypot(ex, ez); if (!down) l.on = false; else if (D > .30 * s || Math.abs(ey) > .72) { l.on = false; l.step = 0; } else { l.ox = ex; l.oz = ez; l.oy = ey; } }
      if (!l.on) { const k = Math.exp(-dt * (l.step < 1 ? 15 : 13)); l.ox *= k; l.oz *= k; l.oy *= k; }
      let gy = 0; if (this.ground) { const x = bx + l.ox, z = bz + l.oz, h = this.ground(x, z, P.y); gy = clamp(h - P.y, -.42, .42); if (near) { const E = .11; l.nx = damp(l.nx, clamp((this.ground(x + E, z, P.y) - this.ground(x - E, z, P.y)) / (2 * E), -.7, .7), 14, dt); l.nz = damp(l.nz, clamp((this.ground(x, z + E, P.y) - this.ground(x, z - E, P.y)) / (2 * E), -.7, .7), 14, dt); } } l.gh = damp(l.gh, gy, near ? 20 : 12, dt); l.flat = damp(l.flat, near ? 1 : 0, 14, dt); want = Math.min(want, l.gh / s);
    }
    want = clamp(want, -.4, .10) * this.w;
    // sit lower rather than let a leg over-reach
    for (const l of this.legs) { this.goal(l, c, S, s, a2); h2.copy(l.U).applyQuaternion(hq).add(hp); const R2 = ((l.a + l.b) * .9975) ** 2 - (h2.x - a2.x) ** 2 - (h2.z - a2.z) ** 2, dy = h2.y + want - a2.y, m = Math.sqrt(Math.max(R2, .02)); if (dy > m) want -= Math.min(dy - m, .22); }
    this.pel = damp(this.pel, want, 15, dt); hp.y += this.pel;
    q2.copy(hq).invert();
    for (const l of this.legs) {
      this.goal(l, c, S, s, a2); h2.copy(l.U).applyQuaternion(hq).add(hp); n.copy(a2).sub(h2); let D = n.length(); n.multiplyScalar(1 / Math.max(D, 1e-5)); D = clamp(D, Math.abs(l.a - l.b) + .02, (l.a + l.b) * .9992); a2.copy(h2).addScaledVector(n, D);
      // the knee keeps bending the way the clip bent it
      t0.copy(l.An).sub(l.H).normalize(); p.copy(l.Kn).sub(l.H); p.addScaledVector(t0, -p.dot(t0)); if (p.lengthSq() < 2e-5) p.set(0, 0, 1).applyQuaternion(l.qF).setY(0); q0.setFromUnitVectors(t0, n); p.applyQuaternion(q0); p.addScaledVector(n, -p.dot(n)).normalize(); const ca = clamp((l.a * l.a + D * D - l.b * l.b) / (2 * l.a * D), -1, 1); k2.copy(h2).addScaledVector(n, l.a * ca).addScaledVector(p, l.a * Math.sqrt(1 - ca * ca));
      t0.copy(l.Kn).sub(l.H).normalize(); t1.copy(k2).sub(h2).normalize(); q0.setFromUnitVectors(t0, t1); l.qU.premultiply(q0); t0.copy(l.An).sub(l.Kn).normalize(); t1.copy(a2).sub(k2).normalize(); q0.setFromUnitVectors(t0, t1); l.qL.premultiply(q0);
      q0.setFromAxisAngle(UP, l.oy * this.w); l.qF.premultiply(q0); const f = l.flat * this.w; if (f > .01 && Math.abs(l.nx) + Math.abs(l.nz) > .01) { const gx = l.nx * c - l.nz * S, gz = l.nx * S + l.nz * c; t0.set(-gx * f, 1, -gz * f).normalize(); q0.setFromUnitVectors(UP, t0); l.qF.premultiply(q0); }
      const U = this.B[l.u].quaternion, K = this.B[l.u + 1].quaternion, F = this.B[l.u + 2].quaternion; U.copy(q2).multiply(l.qU); K.copy(l.qU).invert().multiply(l.qL); F.copy(l.qL).invert().multiply(l.qF);
    }
  }
  /** Where an ankle should be, in the body's own space. */
  private goal(l: Leg, c: number, S: number, s: number, o: THREE.Vector3) { const w = this.w; o.copy(l.An).sub(l.Ba); if (l.oy) { q0.setFromAxisAngle(UP, l.oy * w); o.applyQuaternion(q0); } o.add(l.Ba); o.x += (l.ox * c - l.oz * S) / s * w; o.z += (l.ox * S + l.oz * c) / s * w; o.y += (l.gh / s + (l.step < 1 ? Math.sin(Math.PI * l.step) * .055 : 0)) * w; return o; }
}
const ST = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, AXZ = new THREE.Vector3(0, 0, 1), PR = V(), PS = V(), P7 = V(), O = V(), A = V(), AL = V(), PL = V(), G = V(), W = V(), WR = V(), E1 = V(), E2 = V(), Q6 = Q(), QR = Q(), Q9 = Q(), Q13 = Q(), I = Q(), qa = Q(), qb = Q();
/** Two hands on one hilt. The clips bring the left hand to the grip, but never quite: here it takes hold of it, wherever the blow has come near enough, and lets go again when the arm leaves.
 *  Where the arm is too short the shoulder comes forward, and what is still missing the sword gives by coming a little nearer. */
export class Hilt {
  w = 0; constructor(private B: THREE.Bone[], private R: THREE.Object3D, private L: THREE.Object3D) {}
  /** `lo`, `hi`: where along the hilt the lower hand may close (metres from the upper one), `shut`: how closed the left hand is. After the pose is on the bones, before their matrices are built. */
  update(dt: number, lo: number, hi: number, shut: number) {
    const B = this.B; let want = 0; if (shut > .4) {
      // both arms as seen from the breastbone
      QR.copy(B[10].quaternion); PS.copy(B[11].position).applyQuaternion(QR).add(B[10].position); Q13.copy(QR).multiply(B[11].quaternion); PR.copy(B[12].position).applyQuaternion(Q13).add(PS); Q13.multiply(B[12].quaternion); PR.add(E1.copy(B[13].position).applyQuaternion(Q13)); Q13.multiply(B[13].quaternion); O.copy(this.R.position).applyQuaternion(Q13).add(PR); A.copy(AXZ).applyQuaternion(Q13);
      Q6.copy(B[6].quaternion); P7.copy(B[7].position).applyQuaternion(Q6).add(B[6].position); Q9.copy(Q6).multiply(B[7].quaternion); W.copy(B[8].position).applyQuaternion(Q9).add(P7); Q9.multiply(B[8].quaternion); W.add(E1.copy(B[9].position).applyQuaternion(Q9)); Q9.multiply(B[9].quaternion); AL.copy(AXZ).applyQuaternion(Q9); PL.copy(this.L.position).applyQuaternion(Q9).add(W);
      const k = clamp(G.copy(PL).sub(O).dot(A), lo, hi); G.copy(O).addScaledVector(A, k); want = ST(.4, .7, shut) * (1 - ST(.10, .17, G.distanceTo(PL))) * ST(.62, .88, AL.dot(A));
    }
    this.w = damp(this.w, want, want > this.w ? 22 : 16, dt); const w = this.w; if (w < .01 || shut <= .4) return;
    I.identity().slerp(qa.setFromUnitVectors(AL, A), w); Q9.premultiply(I); W.copy(PL).lerp(G, w).sub(E1.copy(this.L.position).applyQuaternion(Q9)); const full = B[8].position.length() + B[9].position.length();
    if (W.distanceTo(P7) > full * .985) { // the shoulder follows the arm
      const C = B[6].position; E1.copy(P7).sub(C); E2.copy(W).sub(C); const r = E1.length(), M = E2.length(), f0 = E1.angleTo(E2), f1 = Math.acos(clamp((M * M + r * r - (full * .985) ** 2) / (2 * M * r), -1, 1)); if (f0 > f1) { qa.setFromAxisAngle(E1.cross(E2).normalize(), Math.min(.42, f0 - f1) * w); Q6.premultiply(qa); B[6].quaternion.copy(Q6); P7.copy(B[7].position).applyQuaternion(Q6).add(C); }
      const left = W.distanceTo(P7) - full * .997; if (left > 0) { E1.copy(P7).sub(W).normalize().multiplyScalar(Math.min(left, .07)); W.add(E1); this.arm(11, QR, PS, WR.copy(PR).add(E1), Q13); }
    }
    this.arm(7, Q6, P7, W, Q9);
  }
  hw = 0;
  /** A hand laid on the sword at the hip lies exactly there, however the hips have moved under it. `shut`: how closed the right hand is. */
  home(dt: number, saya: THREE.Object3D, shut: number) {
    const B = this.B; PL.set(0, 0, -.058).applyQuaternion(saya.quaternion).add(saya.position); Q9.copy(saya.quaternion); for (let i = 1; i < 4; i++) { qa.copy(B[i].quaternion).invert(); PL.sub(B[i].position).applyQuaternion(qa); Q9.premultiply(qa); } AL.copy(AXZ).applyQuaternion(Q9); // the hilt as seen from the breastbone
    QR.copy(B[10].quaternion); PS.copy(B[11].position).applyQuaternion(QR).add(B[10].position); Q13.copy(QR).multiply(B[11].quaternion); PR.copy(B[12].position).applyQuaternion(Q13).add(PS); Q13.multiply(B[12].quaternion); PR.add(E1.copy(B[13].position).applyQuaternion(Q13)); Q13.multiply(B[13].quaternion); O.copy(this.R.position).applyQuaternion(Q13).add(PR); A.copy(AXZ).applyQuaternion(Q13);
    const want = ST(.1, .6, shut) * (1 - ST(.08, .16, O.distanceTo(PL))) * ST(.72, .92, AL.dot(A)), w = this.hw = damp(this.hw, want, 14, dt); if (w < .01) return;
    I.identity().slerp(qa.setFromUnitVectors(A, AL), w); Q13.premultiply(I); W.copy(O).lerp(PL, w).sub(E1.copy(this.R.position).setY(this.R.position.y - .004) /* worn with its edge upwards it is thicker this way */.applyQuaternion(Q13)); this.arm(11, QR, PS, W, Q13);
  }
  /** One arm: its wrist to `to`, its hand turned as `hand`; the elbow keeps bending the way it bent. `turn`, `from`: the shoulder blade and the joint it carries. */
  private arm(u: number, turn: THREE.Quaternion, from: THREE.Vector3, to: THREE.Vector3, hand: THREE.Quaternion) {
    const B = this.B, a = B[u + 1].position.length(), b = B[u + 2].position.length(); qa.copy(turn).multiply(B[u].quaternion); E1.copy(B[u + 1].position).applyQuaternion(qa).add(from); qb.copy(qa).multiply(B[u + 1].quaternion); E2.copy(B[u + 2].position).applyQuaternion(qb).add(E1); n.copy(to).sub(from); const D = clamp(n.length(), Math.abs(a - b) + .02, (a + b) * .998); n.normalize();
    t0.copy(E2).sub(from).normalize(); p.copy(E1).sub(from); p.addScaledVector(t0, -p.dot(t0)); if (p.lengthSq() < 2e-5) p.set(0, -1, 0); q0.setFromUnitVectors(t0, n); p.applyQuaternion(q0); p.addScaledVector(n, -p.dot(n)).normalize(); const c = clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1); k2.copy(from).addScaledVector(n, a * c).addScaledVector(p, a * Math.sqrt(1 - c * c)); a2.copy(from).addScaledVector(n, D);
    t0.copy(E1).sub(from).normalize(); t1.copy(k2).sub(from).normalize(); qa.premultiply(q0.setFromUnitVectors(t0, t1)); t0.copy(E2).sub(E1).normalize(); t1.copy(a2).sub(k2).normalize(); qb.premultiply(q0.setFromUnitVectors(t0, t1));
    B[u].quaternion.copy(q1.copy(turn).invert()).multiply(qa); B[u + 1].quaternion.copy(qa.invert()).multiply(qb); B[u + 2].quaternion.copy(qb.invert()).multiply(hand);
  }
}
