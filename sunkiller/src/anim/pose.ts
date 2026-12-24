// The pose language. A move is a list of key poses written the way an animator describes them:
//
//   { t: .4, p: [0,-.18,.05], r: [0,25,0], c: [12,-20,0], h: [5,10,0], L: ['c', .1,-.1,.4, 'fu/i', 'fist'], fl: [.2,.3,20] }
//
//   p   hips, metres from standing        r / c / h   hips, chest, head: [pitch forward, yaw left, roll left] in
//                                                      character space, so a face can stay on the enemy while the body winds up
//   L,R hand: [space, x, y, z, 'fingers/palm', fingers preset, elbow]. Spaces: 'c' chest (origin between the
//       shoulders), 'b' hips, 'h' head, 'w' the clip's own floor (planted), 'o' the other hand.
//       In every space but 'w', x is OUTWARD on that hand's side, so the same numbers mirror.
//       Directions are letters: f b u d, i(nward) o(utward); 'ffu' leans more forward than up.
//   fl,fr foot: [x, z, yaw, lift, heel] planted on the floor (x is outward); heel > 0 rolls onto the ball, < 0 onto the heel
//   e   how the key is reached: 'auto' (eases), 'fast' (arrives at full speed), 'lin', 'hold'
//
// Every channel is its own clamped spline, so keys may leave channels out. Parts trail each other (hips, chest, arms,
// head, hands) by `drag` seconds, which is where the weight comes from. Limbs are solved every frame, then baked.
import * as THREE from 'three/webgpu';
import { B, Body, FINGERS, Fk, NB, Pose, basisRot, type Side } from './rig';
import type { Clip } from './clip';
import { noise1, rad } from '../core/math';

export type Hand = [space: 'c' | 'b' | 'h' | 'w' | 'o', x: number, y: number, z: number, orient?: string, fingers?: string, elbow?: string];
export interface Key {
  t: number; p?: [number, number, number]; r?: number[]; c?: number[]; h?: number[]; L?: Hand; R?: Hand; fl?: number[]; fr?: number[];
  /** fingers only */ gl?: string; gr?: string; /** knees outward, degrees */ kl?: number; kr?: number; /** shrug: [up, forward] degrees */ sl?: number[]; sr?: number[];
  e?: 'auto' | 'fast' | 'lin' | 'hold';
}
export interface Move { keys: Key[]; dur?: number; loop?: boolean; drag?: number; alive?: number; fps?: number; ev?: [number, string][] }

/** curls in degrees [index, middle, ring, little] x [knuckle, middle, tip], spread, thumb [across, bend, tip] */
const F: Record<string, { c: number[][]; s: number; th: number[] }> = {
  flat: { c: [[2, 4, 3], [2, 4, 3], [3, 5, 3], [4, 6, 4]], s: 3, th: [5, 5, 5] },
  relax: { c: [[16, 22, 12], [22, 28, 15], [27, 32, 18], [30, 34, 20]], s: 3, th: [18, 14, 14] },
  open: { c: [[-8, 6, 4], [-6, 5, 4], [-6, 6, 4], [-8, 8, 5]], s: 13, th: [-12, 2, -4] },
  spread: { c: [[-16, 14, 14], [-12, 12, 12], [-12, 14, 14], [-14, 18, 16]], s: 19, th: [-20, 4, 8] },
  claw: { c: [[-14, 52, 40], [-10, 55, 42], [-8, 56, 42], [-8, 58, 44]], s: 14, th: [6, 30, 34] },
  fist: { c: [[74, 92, 58], [80, 96, 60], [82, 96, 60], [82, 94, 58]], s: 0, th: [44, 34, 46] },
  grip: { c: [[56, 72, 44], [62, 78, 46], [66, 80, 46], [68, 80, 46]], s: 1, th: [40, 24, 30] },
  hold: { c: [[34, 42, 24], [38, 46, 26], [42, 48, 28], [44, 50, 28]], s: 5, th: [28, 18, 18] },
  cup: { c: [[20, 30, 20], [22, 32, 20], [24, 34, 22], [26, 36, 24]], s: 4, th: [22, 12, 10] },
  point: { c: [[0, 4, 3], [70, 88, 55], [76, 90, 56], [78, 90, 56]], s: 1, th: [42, 34, 40] },
  pinch: { c: [[46, 44, 22], [34, 36, 20], [26, 30, 18], [20, 26, 16]], s: 6, th: [38, 14, 12] },
  pray: { c: [[0, 2, 2], [0, 2, 2], [0, 2, 2], [0, 2, 2]], s: 0, th: [-6, 2, 2] },
};
export const fingerPreset = (name: string) => F[name] ?? F.relax;
const NF = 16; // 12 curls, spread, 3 thumb
const fvec = (n: string) => { const f = fingerPreset(n); return [...f.c.flat(), f.s, ...f.th]; };

const e0 = new THREE.Euler(0, 0, 0, 'YXZ'), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), mid = new THREE.Vector3();
/** pitch forward, yaw left, roll left (degrees) */
export const euler = (v: ArrayLike<number>, out: THREE.Quaternion) => out.setFromEuler(e0.set(rad(v[0]), rad(v[1]), rad(-(v[2] ?? 0)), 'YXZ'));
export function dir(s: string, side: Side, out: THREE.Vector3) { out.set(0, 0, 0); const o = side === 'L' ? 1 : -1; for (const k of s) { if (k === 'f') out.z++; else if (k === 'b') out.z--; else if (k === 'u') out.y++; else if (k === 'd') out.y--; else if (k === 'o') out.x += o; else if (k === 'i') out.x -= o; } return out.normalize(); }
const REST: Record<Side, [THREE.Vector3, THREE.Vector3]> = { L: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)], R: [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)] };
/** 'fingers/palm' -> rotation of the hand */
export function handRot(o: string, side: Side, out: THREE.Quaternion) { const [f, p] = o.split('/'); return basisRot(REST[side][0], REST[side][1], dir(f, side, a), dir(p, side, b), out); }

/** write one hand's fingers into a pose */
export function setFingers(pose: Pose, s: Side, v: ArrayLike<number>) {
  const g = s === 'L' ? 1 : -1, q = pose.q; const put = (n: string, x: number, y: number, z: number) => { q0.setFromEuler(e0.set(rad(x), rad(y), rad(z), 'YZX')); q0.toArray(q as any, B[n + s] * 4); };
  for (let k = 0; k < 4; k++) { const n = FINGERS[k + 1], sp = (1.2 - k) * v[12] * 0.7; for (let j = 0; j < 3; j++) put(n + (j + 1), 0, j === 0 ? -g * sp : 0, -g * v[k * 3 + j]); }
  put('thumb1', v[13] * 0.9, g * v[13] * 0.35, -g * v[13] * 0.45); put('thumb2', v[14] * 0.25, g * v[14] * 0.9, -g * v[14] * 0.2); put('thumb3', v[15] * 0.25, g * v[15] * 0.9, -g * v[15] * 0.2);
}

interface Ch { t: number[]; v: number[][]; e: string[] }
/** monotone cubic through the neighbouring keys: no overshoot, natural ease at every extreme */
function spline(ch: Ch, t: number, out: number[], get: (k: number) => ArrayLike<number> = (k) => ch.v[k]) {
  const n = ch.t.length; if (t <= ch.t[0] || n === 1) return copy(get(0), out); if (t >= ch.t[n - 1]) return copy(get(n - 1), out); let k = 0; while (ch.t[k + 1] < t) k++;
  const t0 = ch.t[k], h = ch.t[k + 1] - t0, u = (t - t0) / h, m = ch.e[k + 1]; if (m === 'hold') return copy(get(k), out); const A = get(k), D = get(k + 1); if (m === 'lin') { for (let i = 0; i < D.length; i++) out[i] = A[i] + (D[i] - A[i]) * u; return out; }
  const Z = k > 0 && ch.e[k] !== 'hold' ? get(k - 1) : null, Y = k + 2 < n && ch.e[k + 2] !== 'hold' ? get(k + 2) : null, hz = k > 0 ? t0 - ch.t[k - 1] : 1, hy = k + 2 < n ? ch.t[k + 2] - ch.t[k + 1] : 1, u2 = u * u, u3 = u2 * u, fastIn = m === 'fast', fastOut = ch.e[k] === 'fast';
  for (let i = 0; i < D.length; i++) {
    const s = (D[i] - A[i]) / h, tan = (s0: number, s1: number, h0: number, h1: number) => { if (s0 * s1 <= 0) return 0; const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; return (w1 + w2) / (w1 / s0 + w2 / s1); };
    let m0 = Z ? tan((A[i] - Z[i]) / hz, s, hz, h) : 0, m1 = Y ? tan(s, (Y[i] - D[i]) / hy, h, hy) : 0; if (fastIn) { m1 = s * 2.4; m0 = Math.abs(m0) > Math.abs(s) ? s : m0 * 0.5; } if (fastOut) m0 = Z ? m0 * 0.35 : 0;
    out[i] = (2 * u3 - 3 * u2 + 1) * A[i] + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * D[i] + (u3 - u2) * h * m1;
  }
  return out;
}
const copy = (v: ArrayLike<number>, o: number[]) => { for (let i = 0; i < v.length; i++) o[i] = v[i]; return o; };
const DEF_ELBOW = 'ddbo';

export function bakeMove(m: Move, body: Body, name = 'move'): Clip {
  const K = m.keys, dur = m.dur ?? K[K.length - 1].t, fps = m.fps ?? 60, n = Math.max(2, Math.round(dur * fps) + 1), drag = m.drag ?? 0.035, fk = new Fk(body), pose = new Pose(), hipH = body.hipH, sc = hipH / 1.043; // moves are authored on the hero
  const ch = (get: (k: Key) => number[] | undefined, def: number[]): Ch => { const o: Ch = { t: [], v: [], e: [] }; for (const k of K) { const v = get(k); if (v) { o.t.push(k.t); o.v.push(v); o.e.push(k.e ?? 'auto'); } } if (!o.t.length) { o.t.push(0); o.v.push(def); o.e.push('auto'); } if (m.loop && o.t[o.t.length - 1] < dur - 1e-6) { o.t.push(dur); o.v.push(o.v[0]); o.e.push('auto'); } return o; };
  const pad = (v: number[] | undefined, l: number) => (v ? Array.from({ length: l }, (_, i) => v[i] ?? 0) : undefined);
  const cp = ch((k) => k.p, [0, 0, 0]), cr = ch((k) => pad(k.r, 3), [0, 0, 0]), cc = ch((k) => pad(k.c, 3), [0, 0, 0]), chd = ch((k) => pad(k.h, 3), [0, 0, 0]);
  const hand = (s: Side) => { const keys: { t: number; h: Hand; e: string }[] = []; let or = 'd/i', fi = 'relax', el = DEF_ELBOW; for (const k of K) { const h = k[s]; const g = k[s === 'L' ? 'gl' : 'gr']; if (g) fi = g; if (h) { or = h[4] ?? or; fi = h[5] ?? fi; el = h[6] ?? el; keys.push({ t: k.t, h: [h[0], h[1], h[2], h[3], or, fi, el], e: k.e ?? 'auto' }); } } if (!keys.length) keys.push({ t: 0, h: ['c', 0.17, -0.56, 0.06, 'dddf/i', fi, el], e: 'auto' }); if (m.loop && keys[keys.length - 1].t < dur - 1e-6) keys.push({ ...keys[0], t: dur }); return keys; };
  const hands = { L: hand('L'), R: hand('R') }, fing = (s: Side): Ch => { let cur: string | undefined; const o: Ch = { t: [], v: [], e: [] }; for (const k of K) { const g = k[s === 'L' ? 'gl' : 'gr'] ?? k[s]?.[5]; if (g && (g !== cur || k === K[K.length - 1])) { if (cur && o.t.length && k.t - o.t[o.t.length - 1] > 0.3) { o.t.push(Math.max(o.t[o.t.length - 1] + 0.01, k.t - 0.22)); o.v.push(fvec(cur)); o.e.push('auto'); } o.t.push(k.t); o.v.push(fvec(g)); o.e.push('auto'); cur = g; } } if (!o.t.length) { o.t.push(0); o.v.push(fvec('relax')); o.e.push('auto'); } return o; };
  const fch = { L: fing('L'), R: fing('R') }, foot = { L: ch((k) => pad(k.fl, 5), [0.09, 0, 6, 0, 0]), R: ch((k) => pad(k.fr, 5), [0.09, 0, 6, 0, 0]) }, knee = { L: ch((k) => (k.kl !== undefined ? [k.kl] : undefined), [8]), R: ch((k) => (k.kr !== undefined ? [k.kr] : undefined), [8]) }, shr = { L: ch((k) => pad(k.sl, 2), [0, 0]), R: ch((k) => pad(k.sr, 2), [0, 0]) };
  const Q = new Float32Array(n * NB * 4), P = new Float32Array(n * 3), v: number[] = [], prev = new Float32Array(NB * 4), hp = { L: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, R: { p: new THREE.Vector3(), q: new THREE.Quaternion() } }, tmp = new THREE.Vector3(), qk = Array.from({ length: 4 }, () => new THREE.Quaternion());
  for (let f = 0; f < n; f++) {
    const t = f / fps, w = (x: number) => (m.loop ? (((t - x) % dur) + dur) % dur : t - x), al = m.alive ?? 0.35, nz = (s: number, k = 0.45) => (m.loop ? Math.sin((t / dur) * 6.2831853 * Math.max(1, Math.round(dur * k)) + s * 2.1) * 0.6 : noise1(t * k * 1.7, s)) * al; pose.reset();
    // trunk
    spline(cp, t, v); pose.p.set(v[0] * sc, hipH + v[1] * sc + nz(1) * 0.004, v[2] * sc); spline(cr, t, v); euler([v[0] + nz(2) * 0.7, v[1] + nz(3) * 0.8, v[2] + nz(4) * 0.6], q0); q0.toArray(pose.q as any, 0); fk.run(pose, 0, 1);
    spline(cc, w(drag), v); euler([v[0] + nz(5) * 0.9, v[1] + nz(6) * 1.0, v[2] + nz(7) * 0.7], q1); q2.copy(q0).invert().multiply(q1); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); // spread over three spine bones
    q1.identity().slerp(q2, 0.36).toArray(pose.q as any, B.spine * 4); q1.identity().slerp(q2, 0.34).toArray(pose.q as any, B.chest * 4); q1.identity().slerp(q2, 0.30).toArray(pose.q as any, B.upperChest * 4); fk.run(pose, 1, 4);
    spline(chd, w(drag * 1.6), v); euler([v[0] + nz(8) * 1.4, v[1] + nz(9) * 1.8, v[2] + nz(10) * 1.2], q1); fk.rot('upperChest', q0); q2.copy(q0).invert().multiply(q1); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); q1.identity().slerp(q2, 0.42); q1.toArray(pose.q as any, B.neck * 4); q0.copy(q1).invert().multiply(q2).toArray(pose.q as any, B.head * 4); fk.run(pose, 4, 6);
    // legs
    for (const s of ['L', 'R'] as Side[]) {
      const g = s === 'L' ? 1 : -1; spline(foot[s], w(0), v); const [fx, fz, yaw, lift, heel] = v; euler([heel, g * yaw, 0], q0); euler([0, g * yaw, 0], q1); // pivot on the ball (or the heel)
      a.copy(body.ball); a.y = -body.ankle; if (heel < 0) a.z = -0.05 * sc; b.copy(a).applyQuaternion(q1); c.copy(a).negate().applyQuaternion(q0); tmp.set(g * fx * sc, body.ankle + lift * sc, fz * sc).add(b).add(c); spline(knee[s], w(0), v); d.set(0, 0, 1).applyQuaternion(q1.setFromAxisAngle(b.set(0, 1, 0), rad(g * (yaw + v[0])))); d.y += 0.02;
      for (const i of [B['upperLeg' + s]]) fk.bone(pose, i); fk.leg(pose, s, tmp, d, q0); const toe = heel > 0 && lift < 0.05 ? -Math.min(heel, 55) : heel > 0 ? Math.min(heel * 0.2, 14) : 0; euler([toe, 0, 0], q1).toArray(pose.q as any, B['toes' + s] * 4); fk.bone(pose, B['toes' + s]);
    }
    // arms: shoulders first, because the chest frame sits between them
    const origin = () => { fk.bone(pose, B.shoulderL); fk.bone(pose, B.upperArmL); fk.bone(pose, B.shoulderR); fk.bone(pose, B.upperArmR); fk.pos(B.upperArmL, a); fk.pos(B.upperArmR, b); mid.copy(a).add(b).multiplyScalar(0.5); };
    for (const s of ['L', 'R'] as Side[]) { q0.identity().toArray(pose.q as any, B['shoulder' + s] * 4); } origin(); const cq = fk.rot('upperChest', new THREE.Quaternion()), hq = fk.rot('hips', new THREE.Quaternion()), eq = fk.rot('head', new THREE.Quaternion()), cm = mid.clone(), hpv = fk.pos('hips', new THREE.Vector3()), ev = fk.pos('head', new THREE.Vector3());
    const place = (s: Side, th: number) => {
      const keys = hands[s], g = s === 'L' ? 1 : -1, o = hp[s === 'L' ? 'R' : 'L'];
      const at = (k: number): number[] => { const h = keys[k].h; tmp.set(h[0] === 'w' ? h[1] : g * h[1], h[2], h[3]).multiplyScalar(sc); if (h[0] === 'w') tmp.sub(cm).applyQuaternion(q2.copy(cq).invert()); else if (h[0] === 'b') tmp.applyQuaternion(hq).add(hpv).sub(cm).applyQuaternion(q2.copy(cq).invert()); else if (h[0] === 'h') tmp.applyQuaternion(eq).add(ev).sub(cm).applyQuaternion(q2.copy(cq).invert()); else if (h[0] === 'o') tmp.applyQuaternion(o.q).add(o.p).sub(cm).applyQuaternion(q2.copy(cq).invert()); return [tmp.x, tmp.y, tmp.z]; };
      const rq = (k: number, out: THREE.Quaternion) => { const h = keys[k].h; handRot(h[4]!, s, out); if (h[0] !== 'w') out.premultiply(h[0] === 'b' ? hq : h[0] === 'h' ? eq : h[0] === 'o' ? o.q : cq); return out; };
      const C: Ch = { t: keys.map((k) => k.t), v: [], e: keys.map((k) => k.e) }; spline(C, th, v, at); hp[s].p.set(v[0], v[1], v[2]).applyQuaternion(cq).add(cm);
      let k = 0; while (k < keys.length - 2 && C.t[k + 1] < th) k++; const kn = Math.min(k + 1, keys.length - 1); rq(k, qk[0]); rq(kn, qk[1]); const u: number[] = []; const U: Ch = { t: C.t, v: C.t.map((_, i) => [i]), e: C.e }; spline(U, w(drag * 2.2), u); const x = Math.min(1, Math.max(0, u[0] - k)); hp[s].q.copy(qk[0]).slerp(qk[1], x);
      dir(keys[k].h[6]!, s, d); dir(keys[kn].h[6]!, s, c); hp[s].p.x += nz(11 + g) * 0.004; hp[s].p.y += nz(14 + g) * 0.005; return d.lerp(c, x).normalize().applyQuaternion(cq).clone();
    };
    const first: Side = hands.L.some((k) => k.h[0] === 'o') ? 'R' : 'L', order: Side[] = first === 'L' ? ['L', 'R'] : ['R', 'L'], pole: Record<string, THREE.Vector3> = {};
    for (const s of order) {
      pole[s] = place(s, w(drag * 1.3)); const g = s === 'L' ? 1 : -1; tmp.copy(hp[s].p).sub(cm).applyQuaternion(q2.copy(cq).invert()); const up = Math.max(0, Math.min(1, (tmp.y + 0.1) / 0.5)) * 24 - Math.max(0, -tmp.y - 0.45) * 12, fw = Math.max(-14, Math.min(22, (tmp.z - 0.15) * 38)) + Math.max(0, 0.05 - g * tmp.x) * 40; spline(shr[s], w(drag), v);
      q0.setFromEuler(e0.set(0, rad(-g * (fw + v[1])), rad(g * (up + v[0])), 'YXZ')).toArray(pose.q as any, B['shoulder' + s] * 4); fk.bone(pose, B['shoulder' + s]); fk.bone(pose, B['upperArm' + s]); fk.arm(pose, s, hp[s].p, pole[s], hp[s].q); fk.pos('hand' + s, hp[s].p); spline(fch[s], w(drag * 2), v); setFingers(pose, s, v);
    }
    // keep every quaternion on the same side as the frame before
    for (let k = 0; k < NB * 4; k += 4) { if (f && prev[k] * pose.q[k] + prev[k + 1] * pose.q[k + 1] + prev[k + 2] * pose.q[k + 2] + prev[k + 3] * pose.q[k + 3] < 0) for (let i = 0; i < 4; i++) pose.q[k + i] *= -1; }
    prev.set(pose.q); Q.set(pose.q, f * NB * 4); P[f * 3] = pose.p.x / hipH; P[f * 3 + 1] = pose.p.y / hipH; P[f * 3 + 2] = pose.p.z / hipH;
  }
  void NF; return { name, n, fps, dur, loop: !!m.loop, q: Q, p: P, ev: m.ev };
}
