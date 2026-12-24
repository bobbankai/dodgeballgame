// Clips on one shared skeleton: sampled, cross-faded, layered, and written straight to the bones.
import * as THREE from 'three/webgpu';
import { grab, grabJson } from '../core/net';
export const NB = 22;
/** `c`: how shut the left and the right hand are, and how straight each first finger stays. `rest`: neck and head as they are when nothing is acted (a look is laid under what the head does then). `low`: not on its feet. `to`: a way into another resting pose, and which. */
export type Clip = { name: string; n: number; fps: number; dur: number; loop: boolean; p: Float32Array; q: Int16Array; c: Uint8Array; ev: any; rest?: Float32Array; low?: boolean; sp?: number; to?: string };
export const CLIPS: Record<string, Clip> = {}; export let BONES: string[] = []; export let HIP = 1;
export const BI: Record<string, number> = {};
let loading: Promise<void> | null = null;
export const loadClips = (base = 'anims/clips') => loading ??= readClips(base).catch(e => { loading = null; throw e; });
async function readClips(base: string) {
  const [j, b] = await Promise.all([grabJson(base + '.json'), grab(base + '.bin')]); BONES = j.bones; HIP = j.hip; BONES.forEach((n, i) => BI[n] = i);
  for (const [name, c] of Object.entries<any>(j.clips)) { let o = c.o; const p = new Float32Array(b, o, c.n * 3); o += c.n * 12; const q = new Int16Array(b, o, c.n * NB * 4); o += c.n * NB * 8; const h = new Uint8Array(b, o, c.n * 2), c4 = new Uint8Array(c.n * 4); for (let i = 0; i < c.n; i++) { c4[i * 4] = h[i * 2]; c4[i * 4 + 1] = h[i * 2 + 1]; } CLIPS[name] = { name, n: c.n, fps: c.f, dur: c.d, loop: !!c.l, p, q, c: c4, ev: c.e || {} }; }
}
export type Pose = { q: Float32Array; p: Float32Array; c: Float32Array };
export const pose = (): Pose => { const q = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) q[i * 4 + 3] = 1; return { q, p: new Float32Array(3), c: new Float32Array(4) }; };
const K = 1 / 32767;
export function sample(c: Clip, t: number, o: Pose) {
  let f = t * c.fps; const N = c.n - 1; if (c.loop) { f %= N; if (f < 0) f += N; } else f = Math.min(Math.max(f, 0), N); const i = Math.min(f | 0, N - 1), u = f - i, v = 1 - u; const a = i * NB * 4, b = a + NB * 4, q = c.q, Q = o.q;
  for (let k = 0; k < NB * 4; k += 4) { const x = q[a + k] * v + q[b + k] * u, y = q[a + k + 1] * v + q[b + k + 1] * u, z = q[a + k + 2] * v + q[b + k + 2] * u, w = q[a + k + 3] * v + q[b + k + 3] * u; const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w + 1e-9); Q[k] = x * l; Q[k + 1] = y * l; Q[k + 2] = z * l; Q[k + 3] = w * l; }
  for (let k = 0; k < 3; k++) o.p[k] = c.p[i * 3 + k] * v + c.p[i * 3 + 3 + k] * u; for (let k = 0; k < 4; k++) o.c[k] = (c.c[i * 4 + k] * v + c.c[i * 4 + 4 + k] * u) / 255; void K; return o;
}
export function mix(a: Pose, b: Pose, w: number, mask?: Float32Array) {
  const A = a.q, B = b.q; for (let i = 0; i < NB; i++) { const m = mask ? w * mask[i] : w; if (m <= 0) continue; const k = i * 4; const d = A[k] * B[k] + A[k + 1] * B[k + 1] + A[k + 2] * B[k + 2] + A[k + 3] * B[k + 3], s = d < 0 ? -m : m, r = 1 - m; const x = A[k] * r + B[k] * s, y = A[k + 1] * r + B[k + 1] * s, z = A[k + 2] * r + B[k + 2] * s, q = A[k + 3] * r + B[k + 3] * s, l = 1 / Math.sqrt(x * x + y * y + z * z + q * q + 1e-9); A[k] = x * l; A[k + 1] = y * l; A[k + 2] = z * l; A[k + 3] = q * l; }
  const m = mask ? w * mask[0] : w; for (let k = 0; k < 3; k++) a.p[k] += (b.p[k] - a.p[k]) * m; for (let k = 0; k < 4; k++) a.c[k] += (b.c[k] - a.c[k]) * (mask ? w * mask[k & 1 ? 13 : 9] : w); return a;
}
export const UPPER = new Float32Array(NB), ARM_R = new Float32Array(NB), ARM_L = new Float32Array(NB), HEAD = new Float32Array(NB);
export function masks() { const s = (m: Float32Array, o: any) => { for (const k in o) m[BI[k]] = o[k]; }; s(UPPER, { spine: .4, chest: .8, upperChest: 1, neck: 1, head: 1, leftShoulder: 1, leftUpperArm: 1, leftLowerArm: 1, leftHand: 1, rightShoulder: 1, rightUpperArm: 1, rightLowerArm: 1, rightHand: 1 }); s(ARM_R, { rightShoulder: 1, rightUpperArm: 1, rightLowerArm: 1, rightHand: 1 }); s(ARM_L, { leftShoulder: 1, leftUpperArm: 1, leftLowerArm: 1, leftHand: 1 }); s(HEAD, { neck: 1, head: 1 }); }
export type Track = { clip: Clip; t: number; speed: number; w: number; fade: number; loop: boolean; done: boolean; loco?: { set: Clip[]; x: number; rate: number; ph: number }; /** A blow: when its cuts begin and end. It winds up, falls faster than it was made, and rests for a moment where it has landed (unless the next one is already on its way: `eager`). `rate`: how fast it runs just now. */ beat?: number[][]; rest?: number; eager?: boolean; rate?: number };
const beat = (k: Track) => { const t = k.t; for (const [a, b] of k.beat!) { if (t < a - .07) return .95; if (t < b) return 1.6; if (t < b + (k.rest ?? .06)) return k.eager ? 1.2 : .36; } return 1.16; };
const T1 = pose(), T2 = pose(), T3 = pose(), R0 = [0, 0, 0], R1 = [0, 0, 0], R2 = [0, 0, 0]; const copy = (a: Pose, b: Pose) => { a.q.set(b.q); a.p.set(b.p); a.c.set(b.c); }; const clampV = (x: number, m: number) => x > m ? m : x < -m ? -m : x;
/** The turn that takes b to a, as an axis scaled by its angle. */
const rel = (A: Float32Array, B: Float32Array, i: number, o: number[]) => { const k = i * 4, ax = A[k], ay = A[k + 1], az = A[k + 2], aw = A[k + 3], bx = -B[k], by = -B[k + 1], bz = -B[k + 2], bw = B[k + 3]; let x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const s = Math.sqrt(x * x + y * y + z * z), g = s < 1e-6 ? 2 : 2 * Math.atan2(s, w) / s; o[0] = x * g; o[1] = y * g; o[2] = z * g; };
/** How far forward a thigh is swung, and the rhythm of a whole stride. */
const lift = (q: Float32Array | Int16Array, b: number, o = 0) => { const k = o + b * 4, n = q instanceof Int16Array ? 1 / 32767 : 1, x = q[k] * n, w = q[k + 3] * n; return -2 * Math.atan2(x, w); }; const gaits = new Map<Clip, { a: number; m: number; f: number }>();
const STEPS = /^(walk|k_run|jog|sprint|march|umbrella_walk|n_run|h_run|y_walk|o_walk|t_step)/;
const gait = (c: Clip) => { let g = gaits.get(c); if (!g) { const N = c.n - 1; let m = 0, x = 0, y = 0; for (let i = 0; i < N; i++) { const d = lift(c.q, 14, i * NB * 4) - lift(c.q, 18, i * NB * 4), t = i / N * Math.PI * 2; m += d / N; x += d * Math.cos(t) * 2 / N; y += d * Math.sin(t) * 2 / N; } gaits.set(c, g = { a: Math.hypot(x, y), m, f: Math.atan2(-y, x) }); } return g; };
export class Animator {
  /** Neck and head before any acting (see `Clip.rest`), as they stand now. */ rest = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]); private r1 = new Float32Array(8); private fresh = true;
  /** An arm that carries something keeps the pose it carries it in, whatever the body does. */ private arm: { clip: Clip; mask: Float32Array; t: number }[] = []; private armW: number[] = []; private armOn: boolean[] = [];
  carryArm(name: string | null, mask: Float32Array = ARM_R, now = false) { const i = this.arm.findIndex(a => a.mask === mask); if (!name) { if (i >= 0) { this.armOn[i] = false; if (now) this.armW[i] = 0; } return; } const c = CLIPS[name]; if (!c) return; if (i >= 0) { this.arm[i].clip = c; this.armOn[i] = true; if (now) this.armW[i] = 1; } else { this.arm.push({ clip: c, mask, t: 0 }); this.armW.push(now ? 1 : 0); this.armOn.push(true); } }
  noArms(now = false) { for (let i = 0; i < this.arm.length; i++) { this.armOn[i] = false; if (now) this.armW[i] = 0; } }
  tracks: Track[] = []; over: Track[] = []; overMask: Float32Array = UPPER; overW = 0; overOut = false; out = pose(); time = 0; private last = ''; private p1 = pose(); private p2 = pose(); private pdt = 1 / 60; private cut = 0; private seen = 0; private hl = .05; private rx = new Float32Array(NB * 3); private rv = new Float32Array(NB * 3); private hx = new Float32Array(5); private hv = new Float32Array(5); private live = false;
  get cur() { return this.tracks[this.tracks.length - 1]; } get name() { return this.last; }
  play(name: string, o: { fade?: number; speed?: number; t?: number; loop?: boolean; restart?: boolean; /** Paced like a blow (see `Track.beat`), resting so long. */ blow?: number } = {}) {
    const c = CLIPS[name]; if (!c) { console.warn('no clip', name); return this.cur; } if (this.last === name && !o.restart && this.cur && !this.cur.loco && (this.cur.loop || !this.cur.done)) { if (o.speed !== undefined) this.cur.speed = o.speed; return this.cur; }
    this.last = name; const k: Track = { clip: c, t: o.t ?? (STEPS.test(name) ? this.stride(c) * c.dur : 0), speed: o.speed ?? 1, w: this.tracks.length ? 0 : 1, fade: Math.max(o.fade ?? .12, .001), loop: o.loop ?? c.loop, done: false }; if (o.blow !== undefined && c.ev?.hit) { k.beat = c.ev.hit2 ? [c.ev.hit, c.ev.hit2] : [c.ev.hit]; k.rest = o.blow; k.rate = 1; } this.enter(k); return k;
  }
  /** A short change of move carries its momentum over; a long one is a slow cross-fade. */
  private enter(k: Track) { if (this.seen > 1 && k.fade < .3 && k.fade > .002) { k.w = 1; this.tracks.length = 0; this.tracks.push(k); this.cut = k.fade; } else { if (k.fade <= .002) { this.live = false; this.cut = 0; } this.tracks.push(k); if (this.tracks.length > 5) this.tracks.shift(); } }
  /** Walk, run, sprint as one track with a shared stride: x picks between neighbours. */
  loco(names: string[], x: number, rate = 1, fade = .15) {
    const key = 'loco:' + names.join(); if (this.last !== key) { this.last = key; const set = names.map(n => CLIPS[n]); this.enter({ clip: set[0], t: 0, speed: 1, w: this.tracks.length ? 0 : 1, fade, loop: true, done: false, loco: { set, x, rate, ph: this.stride(set[0], this.cur) } }); }
    const l = this.cur.loco!; l.x = x; l.rate = rate; return this.cur;
  }
  overlay(name: string | null, o: { fade?: number; speed?: number; mask?: Float32Array } = {}) { if (!name) { this.overOut = true; return; } const c = CLIPS[name]; if (!c) return; this.overMask = o.mask || UPPER; this.over = [{ clip: c, t: 0, speed: o.speed ?? 1, w: 0, fade: o.fade ?? .15, loop: c.loop, done: false }]; this.overOut = false; }
  update(dt: number) {
    for (const k of this.tracks) {
      k.w = Math.min(1, k.w + dt / k.fade); if (k.loco) { const l = k.loco, i = Math.min(l.set.length - 1, Math.max(0, Math.floor(l.x))), j = Math.min(l.set.length - 1, i + 1), f = l.x - i, d = l.set[i].dur * (1 - f) + l.set[j].dur * f; l.ph = (l.ph + dt * l.rate / d) % 1; } else { k.t += dt * k.speed * (k.beat ? k.rate = beat(k) : 1); if (k.t >= k.clip.dur) { if (k.loop) k.t %= k.clip.dur; else { k.t = k.clip.dur; k.done = true; } } }
    }
    let top = 0; for (let i = this.tracks.length - 1; i > 0; i--) if (this.tracks[i].w >= 1) { top = i; break; } if (top) this.tracks.splice(0, top);
    const o = this.out; if (dt > 0 || this.cut) { copy(this.p2, this.p1); copy(this.p1, o); } const R = this.r1; this.tracks.forEach((k, i) => { const e = k.w * k.w * (3 - 2 * k.w), P = i ? T1 : o; this.eval(k, P); const r = k.loco ? null : k.clip.rest; for (const q of [0, 4]) { const G = r || P.q, g = r ? q : 16 + q; let d = 0; if (i) for (let j = 0; j < 4; j++) d += R[q + j] * G[g + j]; for (let j = 0; j < 4; j++) { const v = d < 0 ? -G[g + j] : G[g + j]; R[q + j] = i ? R[q + j] + (v - R[q + j]) * e : v; } } if (i) mix(o, T1, e); });
    if (this.cut) { const k = this.cur, h = 1 / 60; this.eval(k, T1); if (k.loco) { const l = k.loco, ph = l.ph; l.ph = (ph + h * l.rate / l.set[0].dur) % 1; this.eval(k, T3); l.ph = ph; } else { const t = k.t; k.t = Math.min(k.clip.dur, t + h * k.speed); this.eval(k, T3); k.t = t; } this.carry(T1, T3, h); this.hl = this.cut * .36; this.cut = 0; this.live = true; }
    if (this.live) this.settle(o, dt); if (dt > 0) { this.pdt = dt; this.seen++; }
    this.settleRest(dt); for (let i = this.arm.length - 1; i >= 0; i--) { const a = this.arm[i]; this.armW[i] += ((this.armOn[i] ? 1 : 0) - this.armW[i]) * (1 - Math.exp(-dt * 9)); if (this.armW[i] < .004) { if (!this.armOn[i]) { this.arm.splice(i, 1); this.armW.splice(i, 1); this.armOn.splice(i, 1); } continue; } a.t = (a.t + dt) % Math.max(.1, a.clip.dur); sample(a.clip, a.t, T1); mix(o, T1, Math.min(1, this.armW[i] * 1.004), a.mask); }
    const v = this.over[0]; if (v) { if (this.overOut || (!v.loop && v.t > v.clip.dur - v.fade)) { this.overW -= dt / v.fade; if (this.overW <= 0) { this.overW = 0; this.over.length = 0; } } else this.overW = Math.min(1, this.overW + dt / v.fade); v.t += dt * v.speed; if (v.t > v.clip.dur && v.loop) v.t %= v.clip.dur; if (this.over.length) { sample(v.clip, v.t, T1); const keep = [o.p[0], o.p[1], o.p[2]]; mix(o, T1, this.overW, this.overMask); if (this.overMask[0] === 0) { o.p[0] = keep[0]; o.p[1] = keep[1]; o.p[2] = keep[2]; } } }
    return o;
  }
  /** Never a jump in it: heads would jump too. */
  private settleRest(dt: number) { const a = this.rest, b = this.r1; for (const o of [0, 4]) { const s = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1, k = this.fresh ? 1 : 1 - Math.exp(-dt * 11); let l = 0; for (let j = 0; j < 4; j++) { a[o + j] += (b[o + j] * s - a[o + j]) * k; l += a[o + j] ** 2; } l = 1 / Math.sqrt(l + 1e-9); for (let j = 0; j < 4; j++) a[o + j] *= l; } this.fresh = false; }
  /** How far, and how fast, the body was from where the new move starts. */
  private carry(a: Pose, b: Pose, h: number) {
    const A = this.p1.q, P = this.p2.q; for (let i = 0; i < NB; i++) { rel(A, a.q, i, R0); rel(A, P, i, R1); rel(b.q, a.q, i, R2); for (let k = 0; k < 3; k++) { this.rx[i * 3 + k] = R0[k]; this.rv[i * 3 + k] = clampV(R1[k] / this.pdt - R2[k] / h, 14); } }
    for (let k = 0; k < 3; k++) { this.hx[k] = this.p1.p[k] - a.p[k]; this.hv[k] = clampV((this.p1.p[k] - this.p2.p[k]) / this.pdt - (b.p[k] - a.p[k]) / h, 2.5); } for (let k = 0; k < 2; k++) { this.hx[3 + k] = this.p1.c[k] - a.c[k]; this.hv[3 + k] = 0; }
  }
  /** What is left of that fades on a curve with no corner in it. */
  private settle(o: Pose, dt: number) {
    const y = 2 * Math.LN2 / Math.max(this.hl, .004), E = Math.exp(-y * dt); let m = 0; const f = (X: Float32Array, W: Float32Array, i: number) => { const j = W[i] + X[i] * y; X[i] = E * (X[i] + j * dt); W[i] = E * (W[i] - j * y * dt); const a = Math.abs(X[i]); if (a > m) m = a; };
    for (let i = 0; i < NB * 3; i++) f(this.rx, this.rv, i); for (let i = 0; i < 5; i++) f(this.hx, this.hv, i); if (m < .0012) { this.live = false; return; }
    const Q = o.q, X = this.rx; for (let i = 0; i < NB; i++) { const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2], a = Math.sqrt(x * x + y * y + z * z); if (a < 1e-5) continue; const s = Math.sin(a / 2) / a, bx = x * s, by = y * s, bz = z * s, bw = Math.cos(a / 2), k = i * 4, qx = Q[k], qy = Q[k + 1], qz = Q[k + 2], qw = Q[k + 3]; Q[k] = bw * qx + bx * qw + by * qz - bz * qy; Q[k + 1] = bw * qy - bx * qz + by * qw + bz * qx; Q[k + 2] = bw * qz + bx * qy - by * qx + bz * qw; Q[k + 3] = bw * qw - bx * qx - by * qy - bz * qz; }
    for (let k = 0; k < 3; k++) o.p[k] += this.hx[k]; for (let k = 0; k < 2; k++) o.c[k] = Math.max(0, Math.min(1, o.c[k] + this.hx[3 + k]));
  }
  /** Which moment of a stride matches the legs as they stand now, so a run picks up on the foot that is already forward. */
  private stride(c: Clip, _from?: Track) { const s = gait(c), d = lift(this.out.q, 14) - lift(this.out.q, 18); if (this.seen < 2 || s.a < .05) return 0; const u = Math.max(-1, Math.min(1, (d - s.m) / s.a)), f = u >= 0 ? Math.acos(u) : Math.PI + Math.acos(-u); return ((f - s.f) / (2 * Math.PI) % 1 + 1) % 1; }
  private eval(k: Track, o: Pose) { if (!k.loco) return sample(k.clip, k.t, o); const l = k.loco, i = Math.min(l.set.length - 1, Math.max(0, Math.floor(l.x))), j = Math.min(l.set.length - 1, i + 1), f = Math.min(1, Math.max(0, l.x - i)); sample(l.set[i], l.ph * l.set[i].dur, o); if (f > .001) mix(o, sample(l.set[j], l.ph * l.set[j].dur, T2), f); return o; }
}
void THREE;
