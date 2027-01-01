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
// head, hands) by `drag` seconds, then each part is a mass on a spring chasing its keys: it leans into a move, overshoots
// and settles. A foot that changes place between two keys takes a step there. Limbs are solved every frame, then baked.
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
export interface Move { keys: Key[]; dur?: number; loop?: boolean; drag?: number; alive?: number; fps?: number; ev?: [number, string][]; /** how loosely the body follows its keys: 1 = overshoots and settles like flesh, 0 = exactly as keyed */ soft?: number; /** false: feet glide between keys instead of stepping (skids) */ step?: boolean; /** knees go with the pelvis, not with the ground: somersaults */ tumble?: boolean }

/** curls in degrees [index, middle, ring, little] x [knuckle, middle, tip], spread, thumb: its root turned about [the arm, up, ahead], then bend and tip. The closed
 * ones were worked out against the hand's own shape (tools/chars/hands.py): the thumb lies on the fingers or round the handle and never goes through them */
const F: Record<string, { c: number[][]; s: number; th: number[] }> = {
  flat: { c: [[2, 4, 3], [2, 4, 3], [3, 5, 3], [4, 6, 4]], s: 3, th: [4, 2, -2, 5, 5] },
  relax: { c: [[16, 22, 12], [22, 28, 15], [27, 32, 18], [30, 34, 20]], s: 3, th: [18, 8, -8, 12, 12] },
  /** hands of someone running: closed, not clenched */ run: { c: [[34, 58, 30], [40, 64, 34], [44, 66, 36], [48, 66, 38]], s: 2, th: [30, 20, -6, 24, 20] },
  open: { c: [[-8, 6, 4], [-6, 5, 4], [-6, 6, 4], [-8, 8, 5]], s: 13, th: [-11, -4, 5, 2, -4] },
  spread: { c: [[-16, 14, 14], [-12, 12, 12], [-12, 14, 14], [-14, 18, 16]], s: 19, th: [-18, -7, 9, 4, 8] },
  claw: { c: [[-14, 52, 40], [-10, 55, 42], [-8, 56, 42], [-8, 58, 44]], s: 14, th: [5, 2, -3, 30, 34] },
  fist: { c: [[84, 100, 62], [88, 103, 64], [90, 103, 64], [90, 100, 60]], s: 0, th: [65, 11, 2, 27, 36] },
  grip: { c: [[56, 72, 44], [62, 78, 46], [66, 80, 46], [68, 80, 46]], s: 1, th: [33, 8, -11, 49, 12] },
  hold: { c: [[34, 42, 24], [38, 46, 26], [42, 48, 28], [44, 50, 28]], s: 5, th: [30, 16, -6, 10, 10] },
  cup: { c: [[20, 30, 20], [22, 32, 20], [24, 34, 22], [26, 36, 24]], s: 4, th: [18, 8, -10, 10, 10] },
  point: { c: [[0, 4, 3], [70, 88, 55], [76, 90, 56], [78, 90, 56]], s: 1, th: [65, 18, 2, 16, 34] },
  /** the small salute */ two: { c: [[4, 8, 5], [6, 10, 6], [72, 88, 54], [74, 88, 54]], s: 1, th: [65, 34, 5, 13, 31] },
  pinch: { c: [[52, 62, 42], [34, 36, 20], [26, 30, 18], [20, 26, 16]], s: 6, th: [13, 28, -15, 6, -4] },
  pray: { c: [[0, 2, 2], [0, 2, 2], [0, 2, 2], [0, 2, 2]], s: 0, th: [2, 22, -6, 4, 4] },
  /** round somebody else's hands */ wrap: { c: [[14, 18, 10], [16, 20, 12], [18, 22, 12], [20, 24, 14]], s: 2, th: [26, 18, -8, 14, 14] },
  /** somebody's fingers lie on these, the thumb over them */ carry: { c: [[8, 16, 12], [10, 18, 12], [12, 20, 14], [16, 24, 16]], s: 2, th: [34, 16, -8, 16, 14] },
};
export const fingerPreset = (name: string) => F[name] ?? F.relax;
const fvec = (n: string) => { const f = fingerPreset(n); return [...f.c.flat(), f.s, ...f.th]; }; const fmem = new Map<string, number[]>();
/** a preset as numbers for setFingers */ export const fingersOf = (n: string) => fmem.get(n) ?? (fmem.set(n, fvec(n)), fmem.get(n)!);

const e0 = new THREE.Euler(0, 0, 0, 'YXZ'), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), mid = new THREE.Vector3();
/** pitch forward, yaw left, roll left (degrees) */
export const euler = (v: ArrayLike<number>, out: THREE.Quaternion) => out.setFromEuler(e0.set(rad(v[0]), rad(v[1]), rad(-(v[2] ?? 0)), 'YXZ'));
export function dir(s: string, side: Side, out: THREE.Vector3) { out.set(0, 0, 0); const o = side === 'L' ? 1 : -1; for (const k of s) { if (k === 'f') out.z++; else if (k === 'b') out.z--; else if (k === 'u') out.y++; else if (k === 'd') out.y--; else if (k === 'o') out.x += o; else if (k === 'i') out.x -= o; } return out.normalize(); }
const REST: Record<Side, [THREE.Vector3, THREE.Vector3]> = { L: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)], R: [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)] };
/** 'fingers/palm' -> rotation of the hand */
export const handDir = (fingers: THREE.Vector3, palm: THREE.Vector3, side: Side, out: THREE.Quaternion) => basisRot(REST[side][0], REST[side][1], fingers, palm, out);
export function handRot(o: string, side: Side, out: THREE.Quaternion) { const [f, p] = o.split('/'); return basisRot(REST[side][0], REST[side][1], dir(f, side, a), dir(p, side, b), out); }

/** write one hand's fingers into a pose */
export function setFingers(pose: Pose, s: Side, v: ArrayLike<number>) {
  const g = s === 'L' ? 1 : -1, q = pose.q; const put = (n: string, x: number, y: number, z: number) => { q0.setFromEuler(e0.set(rad(x), rad(y), rad(z), 'YZX')); q0.toArray(q as any, B[n + s] * 4); };
  for (let k = 0; k < 4; k++) { const n = FINGERS[k + 1], sp = (1.2 - k) * v[12] * 0.7; for (let j = 0; j < 3; j++) put(n + (j + 1), 0, j === 0 ? -g * sp : 0, -g * v[k * 3 + j]); }
  put('thumb1', v[13], g * v[14], g * v[15]); for (const [n, a] of [['thumb2', v[16]], ['thumb3', v[17]]] as [string, number][]) { const h = Math.sin(rad(a) / 2); q0.set(0.492 * h, 0.782 * g * h, -0.383 * g * h, Math.cos(rad(a) / 2)).toArray(q as any, B[n + s] * 4); } // the thumb's own hinge
}

/** a mass on a spring: f = how quick (Hz), z = how damped, r = how eagerly it starts */
class Mass {
  y: number[] | null = null; private v: number[] = []; private x: number[] = []; private k1: number; private k2: number; private k3: number;
  constructor(f: number, z: number, r: number) { this.k1 = z / (Math.PI * f); this.k2 = 1 / Math.pow(2 * Math.PI * f, 2); this.k3 = (r * z) / (2 * Math.PI * f); }
  step(x: ArrayLike<number>, dt: number) { const n = x.length; if (!this.y) { this.y = Array.from(x); this.v = this.y.map(() => 0); this.x = this.y.slice(); return this.y; } const N = 4, h = dt / N; for (let i = 0; i < n; i++) { const xd = (x[i] - this.x[i]) / dt; for (let s = 1; s <= N; s++) { const xi = this.x[i] + xd * h * s; this.v[i] += (h * (xi + this.k3 * xd - this.y[i] - this.k1 * this.v[i])) / this.k2; this.y[i] += h * this.v[i]; } this.x[i] = x[i]; } return this.y; }
}
/** the same, for a rotation */
class MassQ {
  y: THREE.Quaternion | null = null; private w = new THREE.Vector3(); private x = new THREE.Quaternion(); private k1: number; private k2: number; private k3: number; private a = new THREE.Vector3(); private b = new THREE.Vector3(); private q = new THREE.Quaternion();
  constructor(f: number, z: number, r: number) { this.k1 = z / (Math.PI * f); this.k2 = 1 / Math.pow(2 * Math.PI * f, 2); this.k3 = (r * z) / (2 * Math.PI * f); }
  private log(a: THREE.Quaternion, b: THREE.Quaternion, o: THREE.Vector3) { const q = this.q.copy(b).conjugate().premultiply(a); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const s = Math.hypot(q.x, q.y, q.z), k = s < 1e-7 ? 2 : (2 * Math.atan2(s, q.w)) / s; return o.set(q.x * k, q.y * k, q.z * k); }
  step(x: THREE.Quaternion, dt: number) { if (!this.y) { this.y = x.clone(); this.x.copy(x); return this.y; } const xd = this.log(x, this.x, this.a).divideScalar(dt), N = 4, h = dt / N; for (let s = 1; s <= N; s++) { this.log(x, this.y, this.b).addScaledVector(xd, this.k3 - h * (N - s)).addScaledVector(this.w, -this.k1); this.w.addScaledVector(this.b, h / this.k2); const t = this.w.length() * h; if (t > 1e-8) this.y.premultiply(this.q.setFromAxisAngle(this.b.copy(this.w).normalize(), t)); } this.y.normalize(); this.x.copy(x); return this.y; }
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
const WR0 = rad(72), WR1 = rad(88), wq = new THREE.Quaternion(), wd = new THREE.Quaternion(), wx = new THREE.Vector3(), wn = new THREE.Vector3();
/** a wrist never folds further than a wrist can, whatever the keys ask for on the way: past 72 degrees it stiffens, at 88 it stops */
function wrist(pose: Pose, s: Side) {
  const i = B['hand' + s] * 4, g = s === 'L' ? 1 : -1; wq.fromArray(pose.q as any, i); wx.set(g, 0, 0).applyQuaternion(wq); const bend = Math.acos(Math.max(-1, Math.min(1, wx.x * g))); if (bend <= WR0) return;
  wn.set(g, 0, 0).cross(wx); if (wn.lengthSq() < 1e-8) return; wd.setFromAxisAngle(wn.normalize(), WR0 + (WR1 - WR0) * Math.tanh((bend - WR0) / (WR1 - WR0)) - bend); wq.premultiply(wd).toArray(pose.q as any, i);
}

export function bakeMove(m: Move, body: Body, name = 'move'): Clip {
  const K = m.keys, dur = m.dur ?? K[K.length - 1].t, fps = m.fps ?? 60, n = Math.max(2, Math.round(dur * fps) + 1), drag = m.drag ?? 0.035, fk = new Fk(body), pose = new Pose(), hipH = body.hipH, sc = hipH / 1.043; // moves are authored on the hero
  const ch = (get: (k: Key) => number[] | undefined, def: number[]): Ch => { const o: Ch = { t: [], v: [], e: [] }; for (const k of K) { const v = get(k); if (v) { o.t.push(k.t); o.v.push(v); o.e.push(k.e ?? 'auto'); } } if (!o.t.length) { o.t.push(0); o.v.push(def); o.e.push('auto'); } if (m.loop && o.t[o.t.length - 1] < dur - 1e-6) { o.t.push(dur); o.v.push(o.v[0]); o.e.push('auto'); } return o; };
  const pad = (v: number[] | undefined, l: number) => (v ? Array.from({ length: l }, (_, i) => v[i] ?? 0) : undefined);
  const cp = ch((k) => k.p, [0, 0, 0]), cr = ch((k) => pad(k.r, 3), [0, 0, 0]), cc = ch((k) => pad(k.c, 3), [0, 0, 0]), chd = ch((k) => pad(k.h, 3), [0, 0, 0]);
  const hand = (s: Side) => { const keys: { t: number; h: Hand; e: string }[] = []; let or = 'd/i', fi = 'relax', el = DEF_ELBOW; for (const k of K) { const h = k[s]; const g = k[s === 'L' ? 'gl' : 'gr']; if (g) fi = g; if (h) { or = h[4] ?? or; fi = h[5] ?? fi; el = h[6] ?? el; keys.push({ t: k.t, h: [h[0], h[1], h[2], h[3], or, fi, el], e: k.e ?? 'auto' }); } } if (!keys.length) keys.push({ t: 0, h: ['c', 0.17, -0.56, 0.06, 'dddf/i', fi, el], e: 'auto' }); if (m.loop && keys[keys.length - 1].t < dur - 1e-6) keys.push({ ...keys[0], t: dur }); return keys; };
  const hands = { L: hand('L'), R: hand('R') }, fing = (s: Side): Ch => { let cur: string | undefined; const o: Ch = { t: [], v: [], e: [] }; for (const k of K) { const g = k[s === 'L' ? 'gl' : 'gr'] ?? k[s]?.[5]; if (g && (g !== cur || k === K[K.length - 1])) { if (cur && o.t.length && k.t - o.t[o.t.length - 1] > 0.3) { o.t.push(Math.max(o.t[o.t.length - 1] + 0.01, k.t - 0.22)); o.v.push(fvec(cur)); o.e.push('auto'); } o.t.push(k.t); o.v.push(fvec(g)); o.e.push('auto'); cur = g; } } if (!o.t.length) { o.t.push(0); o.v.push(fvec('relax')); o.e.push('auto'); } return o; };
  const fch = { L: fing('L'), R: fing('R') }, foot = { L: ch((k) => pad(k.fl, 5), [0.09, 0, 6, 0, 0]), R: ch((k) => pad(k.fr, 5), [0.09, 0, 6, 0, 0]) }, knee = { L: ch((k) => (k.kl !== undefined ? [k.kl] : undefined), [8]), R: ch((k) => (k.kr !== undefined ? [k.kr] : undefined), [8]) }, shr = { L: ch((k) => pad(k.sl, 2), [0, 0]), R: ch((k) => pad(k.sr, 2), [0, 0]) };
  const Q = new Float32Array(n * NB * 4), P = new Float32Array(n * 3), v: number[] = [], prev = new Float32Array(NB * 4), hp = { L: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, R: { p: new THREE.Vector3(), q: new THREE.Quaternion() } }, tmp = new THREE.Vector3(), qk = Array.from({ length: 4 }, () => new THREE.Quaternion());
  const soft = m.soft ?? 1, K1 = (f: number) => f * (1 + (1 - soft) * 2.6), M = { p: new Mass(K1(5.2), 0.9, 1.6), r: new Mass(K1(4.6), 0.78, 1.5), c: new Mass(K1(3.9), 0.62, 1.3), h: new Mass(K1(3.1), 0.60, 1.1), hp: { L: new Mass(K1(4.6), 0.64, 1.4), R: new Mass(K1(4.6), 0.64, 1.4) }, hq: { L: new MassQ(K1(3.9), 0.56, 1.1), R: new MassQ(K1(3.9), 0.56, 1.1) } }, dt1 = 1 / fps, flow = (x: Mass, v: number[]) => (soft > 0 ? x.step(v, dt1) : v);
  // a foot steps from key to key: planted, up and over, planted
  const footAt = (s: Side, t: number, out: number[]) => {
    const C = foot[s], O = foot[s === 'L' ? 'R' : 'L'], N = C.t.length; spline(C, t, out); if (m.step === false || N < 2 || t <= C.t[0] || t >= C.t[N - 1]) return out; let k = 0; while (C.t[k + 1] < t) k++; const A = C.v[k], D = C.v[k + 1], t0 = C.t[k], L = C.t[k + 1] - t0, dist = Math.hypot(D[0] - A[0], D[1] - A[1]), tw = Math.abs(D[2] - A[2]); if ((dist < 0.025 && tw < 9) || A[3] > 0.02 || D[3] > 0.02 || C.e[k + 1] === 'hold') return out;
    const j = O.t.findIndex((x, i) => i + 1 < O.t.length && Math.abs(x - t0) < 0.02 && Math.abs(O.t[i + 1] - t0 - L) < 0.02), P0 = j >= 0 ? O.v[j] : null, P1 = j >= 0 ? O.v[j + 1] : null, od = P0 && P1 ? Math.hypot(P1[0] - P0[0], P1[1] - P0[1]) : 0, both = od >= 0.025; let want = Math.min(L, 0.24 + dist * 0.42 + tw * 0.0012), ta = t0 + Math.max(0, (L - want) * 0.55); if (both && L > 0.3) { want = Math.min(want, L * 0.54); ta = dist > od || (dist === od && s === 'L') ? t0 + L * 0.02 : t0 + L * 0.98 - want; }
    const u = Math.min(1, Math.max(0, (t - ta) / want)), e = u * u * u * (u * (u * 6 - 15) + 10), pi = Math.PI, big = Math.min(1, dist / 0.35 + tw / 90); for (let i = 0; i < 5; i++) out[i] = A[i] + (D[i] - A[i]) * e; if (L < 0.16) return out; out[3] += Math.sin(pi * u) * Math.sin(pi * Math.min(1, u * 1.15 + 0.02)) * (0.022 + dist * 0.2 + tw * 0.0004); out[4] += big * (u < 0.55 ? Math.sin((u / 0.55) * pi) * 24 : -Math.sin(((u - 0.55) / 0.45) * pi) * 9) * (1 - Math.min(1, Math.max(A[4], D[4]) / 30)); return out;
  };
  for (let f = m.loop ? 1 - n : 0; f < n; f++) {
    const t = m.loop ? (((f / fps) % dur) + dur) % dur : f / fps, w = (x: number) => (m.loop ? (((t - x) % dur) + dur) % dur : t - x), al = m.alive ?? 0.35, nz = (s: number, k = 0.45) => (m.loop ? Math.sin((t / dur) * 6.2831853 * Math.max(1, Math.round(dur * k)) + s * 2.1) * 0.6 : noise1(t * k * 1.7, s)) * al; pose.reset();
    // trunk
    spline(cp, t, v); let y = flow(M.p, v); pose.p.set(y[0] * sc, hipH + y[1] * sc + nz(1) * 0.004, y[2] * sc); spline(cr, t, v); y = flow(M.r, v); euler([y[0] + nz(2) * 0.7, y[1] + nz(3) * 0.8, y[2] + nz(4) * 0.6], q0); q0.toArray(pose.q as any, 0); fk.run(pose, 0, 1);
    spline(cc, w(drag), v); y = flow(M.c, v); euler([y[0] + nz(5) * 0.9, y[1] + nz(6) * 1.0, y[2] + nz(7) * 0.7], q1); q2.copy(q0).invert().multiply(q1); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); // spread over three spine bones
    q1.identity().slerp(q2, 0.36).toArray(pose.q as any, B.spine * 4); q1.identity().slerp(q2, 0.34).toArray(pose.q as any, B.chest * 4); q1.identity().slerp(q2, 0.30).toArray(pose.q as any, B.upperChest * 4); fk.run(pose, 1, 4);
    spline(chd, w(drag * 1.6), v); y = flow(M.h, v); euler([y[0] + nz(8) * 1.4, y[1] + nz(9) * 1.8, y[2] + nz(10) * 1.2], q1); fk.rot('upperChest', q0); q2.copy(q0).invert().multiply(q1); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); q1.identity().slerp(q2, 0.42); q1.toArray(pose.q as any, B.neck * 4); q0.copy(q1).invert().multiply(q2).toArray(pose.q as any, B.head * 4); fk.run(pose, 4, 6);
    // legs
    for (const s of ['L', 'R'] as Side[]) {
      const g = s === 'L' ? 1 : -1; footAt(s, t, v); const [fx, fz, yaw, lift, heel] = v; euler([heel, g * yaw, 0], q0); euler([0, g * yaw, 0], q1); // pivot on the ball (or the heel)
      a.copy(body.ball); a.y = -body.ankle; if (heel < 0) a.z = -0.05 * sc; b.copy(a).applyQuaternion(q1); c.copy(a).negate().applyQuaternion(q0); tmp.set(g * fx * sc, body.ankle + lift * sc, fz * sc).add(b).add(c); spline(knee[s], w(0), v); d.set(0, 0, 1).applyQuaternion(q1.setFromAxisAngle(b.set(0, 1, 0), rad(g * (yaw + v[0]))));
      fk.bone(pose, B['upperLeg' + s]); b.subVectors(tmp, fk.pos(B['upperLeg' + s], a)).normalize(); if (m.tumble) d.applyQuaternion(q2.fromArray(pose.q as any, 0)); else d.y += 0.02 - 0.65 * Math.min(1, Math.max(0, (-b.dot(d) - 0.08) / 0.4)); /* the further the foot is behind him, the more the knee points at the floor: kneeling, it never flips over */ fk.leg(pose, s, tmp, d, q0); const toe = heel > 0 && lift < 0.05 ? -Math.min(heel, 55) : heel > 0 ? Math.min(heel * 0.2, 14) : 0; euler([toe, 0, 0], q1).toArray(pose.q as any, B['toes' + s] * 4); fk.bone(pose, B['toes' + s]);
    }
    // arms: shoulders first, because the chest frame sits between them
    const origin = () => { fk.bone(pose, B.shoulderL); fk.bone(pose, B.upperArmL); fk.bone(pose, B.shoulderR); fk.bone(pose, B.upperArmR); fk.pos(B.upperArmL, a); fk.pos(B.upperArmR, b); mid.copy(a).add(b).multiplyScalar(0.5); };
    for (const s of ['L', 'R'] as Side[]) { q0.identity().toArray(pose.q as any, B['shoulder' + s] * 4); } origin(); const cq = fk.rot('upperChest', new THREE.Quaternion()), hq = fk.rot('hips', new THREE.Quaternion()), eq = fk.rot('head', new THREE.Quaternion()), cm = mid.clone(), hpv = fk.pos('hips', new THREE.Vector3()), ev = fk.pos('head', new THREE.Vector3());
    const place = (s: Side, th: number) => {
      const keys = hands[s], g = s === 'L' ? 1 : -1, o = hp[s === 'L' ? 'R' : 'L'];
      const at = (k: number): number[] => { const h = keys[k].h; tmp.set(h[0] === 'w' ? h[1] : g * h[1], h[2], h[3]).multiplyScalar(sc); if (h[0] === 'w') tmp.sub(cm).applyQuaternion(q2.copy(cq).invert()); else if (h[0] === 'b') tmp.applyQuaternion(hq).add(hpv).sub(cm).applyQuaternion(q2.copy(cq).invert()); else if (h[0] === 'h') tmp.applyQuaternion(eq).add(ev).sub(cm).applyQuaternion(q2.copy(cq).invert()); else if (h[0] === 'o') tmp.applyQuaternion(o.q).add(o.p).sub(cm).applyQuaternion(q2.copy(cq).invert()); return [tmp.x, tmp.y, tmp.z]; };
      const rq = (k: number, out: THREE.Quaternion) => { const h = keys[k].h; handRot(h[4]!, s, out); if (h[0] !== 'w') out.premultiply(h[0] === 'b' ? hq : h[0] === 'h' ? eq : h[0] === 'o' ? o.q : cq); return out; };
      const C: Ch = { t: keys.map((k) => k.t), v: [], e: keys.map((k) => k.e) }; spline(C, th, v, at); hp[s].p.set(v[0], v[1], v[2]).applyQuaternion(cq).add(cm);
      // the wrist trails the hand; where it is on its way is worked out on its own clock, so nothing jumps at a key
      const U: Ch = { t: C.t, v: C.t.map((_, i) => [i]), e: C.e }, u: number[] = [], on = (time: number): [number, number, number] => { spline(U, time, u); const i = Math.min(Math.max(0, Math.floor(u[0])), Math.max(0, keys.length - 2)); return [i, Math.min(i + 1, keys.length - 1), Math.min(1, Math.max(0, u[0] - i))]; };
      const [k, kn, x] = on(w(drag * 2.2)), [kp, kq, xp] = on(th); rq(k, qk[0]); rq(kn, qk[1]); hp[s].q.copy(qk[0]).slerp(qk[1], x);
      if (soft > 0) { const free = (i: number) => (keys[i].h[0] === 'c' ? 1 : 0), lo = free(kp) + (free(kq) - free(kp)) * (xp * xp * (3 - 2 * xp)), Y = M.hp[s].step([hp[s].p.x, hp[s].p.y, hp[s].p.z], dt1), YQ = M.hq[s].step(hp[s].q, dt1); if (lo > 0) { hp[s].p.lerp(tmp.set(Y[0], Y[1], Y[2]), lo); hp[s].q.slerp(YQ, lo); } }
      const [e0k, e1k, ex] = on(w(drag * 1.8)); dir(keys[e0k].h[6]!, s, d); dir(keys[e1k].h[6]!, s, c); hp[s].p.x += nz(11 + g) * 0.004; hp[s].p.y += nz(14 + g) * 0.005; return d.lerp(c, ex * ex * (3 - 2 * ex)).normalize().applyQuaternion(cq).clone();
    };
    const first: Side = hands.L.some((k) => k.h[0] === 'o') ? 'R' : 'L', order: Side[] = first === 'L' ? ['L', 'R'] : ['R', 'L'], pole: Record<string, THREE.Vector3> = {};
    for (const s of order) {
      pole[s] = place(s, w(drag * 1.3)); const g = s === 'L' ? 1 : -1; tmp.copy(hp[s].p).sub(cm).applyQuaternion(q2.copy(cq).invert()); const up = Math.max(0, Math.min(1, (tmp.y + 0.1) / 0.5)) * 24 - Math.max(0, -tmp.y - 0.45) * 12, fw = Math.max(-14, Math.min(22, (tmp.z - 0.15) * 38)) + Math.max(0, 0.05 - g * tmp.x) * 40; spline(shr[s], w(drag), v);
      q0.setFromEuler(e0.set(0, rad(-g * (fw + v[1])), rad(g * (up + v[0])), 'YXZ')).toArray(pose.q as any, B['shoulder' + s] * 4); fk.bone(pose, B['shoulder' + s]); fk.bone(pose, B['upperArm' + s]); fk.arm(pose, s, hp[s].p, pole[s], hp[s].q); wrist(pose, s); fk.bone(pose, B['hand' + s]); fk.pos('hand' + s, hp[s].p); spline(fch[s], w(drag * 2), v); for (let i = 1; i < 4; i++) { const u: number[] = []; spline(fch[s], w(drag * 2 + i * 0.017), u); for (let j = 0; j < 3; j++) v[i * 3 + j] = u[i * 3 + j]; } setFingers(pose, s, v);
    }
    if (f < 0) continue;
    // keep every quaternion on the same side as the frame before
    for (let k = 0; k < NB * 4; k += 4) { if (f && prev[k] * pose.q[k] + prev[k + 1] * pose.q[k + 1] + prev[k + 2] * pose.q[k + 2] + prev[k + 3] * pose.q[k + 3] < 0) for (let i = 0; i < 4; i++) pose.q[k + i] *= -1; }
    prev.set(pose.q); Q.set(pose.q, f * NB * 4); P[f * 3] = pose.p.x / hipH; P[f * 3 + 1] = pose.p.y / hipH; P[f * 3 + 2] = pose.p.z / hipH;
  }
  return { name, n, fps, dur, loop: !!m.loop, q: Q, p: P, ev: m.ev };
}
