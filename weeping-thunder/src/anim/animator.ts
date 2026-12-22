// Clips on one shared skeleton: sampled, cross-faded, layered, and written straight to the bones.
import * as THREE from 'three/webgpu';
import { grab, grabJson } from '../core/net';
export const NB = 22;
export type Clip = { name: string; n: number; fps: number; dur: number; loop: boolean; p: Float32Array; q: Int16Array; c: Uint8Array; ev: any };
export const CLIPS: Record<string, Clip> = {}; export let BONES: string[] = []; export let HIP = 1;
export const BI: Record<string, number> = {};
let loading: Promise<void> | null = null;
export const loadClips = (base = 'anims/clips') => loading ??= readClips(base).catch(e => { loading = null; throw e; });
async function readClips(base: string) {
  const [j, b] = await Promise.all([grabJson(base + '.json'), grab(base + '.bin')]); BONES = j.bones; HIP = j.hip; BONES.forEach((n, i) => BI[n] = i);
  for (const [name, c] of Object.entries<any>(j.clips)) { let o = c.o; const p = new Float32Array(b, o, c.n * 3); o += c.n * 12; const q = new Int16Array(b, o, c.n * NB * 4); o += c.n * NB * 8; CLIPS[name] = { name, n: c.n, fps: c.f, dur: c.d, loop: !!c.l, p, q, c: new Uint8Array(b, o, c.n * 2), ev: c.e || {} }; }
}
export type Pose = { q: Float32Array; p: Float32Array; c: Float32Array };
export const pose = (): Pose => { const q = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) q[i * 4 + 3] = 1; return { q, p: new Float32Array(3), c: new Float32Array(2) }; };
const K = 1 / 32767;
export function sample(c: Clip, t: number, o: Pose) {
  let f = t * c.fps; const N = c.n - 1; if (c.loop) { f %= N; if (f < 0) f += N; } else f = Math.min(Math.max(f, 0), N); const i = Math.min(f | 0, N - 1), u = f - i, v = 1 - u; const a = i * NB * 4, b = a + NB * 4, q = c.q, Q = o.q;
  for (let k = 0; k < NB * 4; k += 4) { const x = q[a + k] * v + q[b + k] * u, y = q[a + k + 1] * v + q[b + k + 1] * u, z = q[a + k + 2] * v + q[b + k + 2] * u, w = q[a + k + 3] * v + q[b + k + 3] * u; const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w + 1e-9); Q[k] = x * l; Q[k + 1] = y * l; Q[k + 2] = z * l; Q[k + 3] = w * l; }
  for (let k = 0; k < 3; k++) o.p[k] = c.p[i * 3 + k] * v + c.p[i * 3 + 3 + k] * u; for (let k = 0; k < 2; k++) o.c[k] = (c.c[i * 2 + k] * v + c.c[i * 2 + 2 + k] * u) / 255; void K; return o;
}
export function mix(a: Pose, b: Pose, w: number, mask?: Float32Array) {
  const A = a.q, B = b.q; for (let i = 0; i < NB; i++) { const m = mask ? w * mask[i] : w; if (m <= 0) continue; const k = i * 4; const d = A[k] * B[k] + A[k + 1] * B[k + 1] + A[k + 2] * B[k + 2] + A[k + 3] * B[k + 3], s = d < 0 ? -m : m, r = 1 - m; const x = A[k] * r + B[k] * s, y = A[k + 1] * r + B[k + 1] * s, z = A[k + 2] * r + B[k + 2] * s, q = A[k + 3] * r + B[k + 3] * s, l = 1 / Math.sqrt(x * x + y * y + z * z + q * q + 1e-9); A[k] = x * l; A[k + 1] = y * l; A[k + 2] = z * l; A[k + 3] = q * l; }
  const m = mask ? w * mask[0] : w; for (let k = 0; k < 3; k++) a.p[k] += (b.p[k] - a.p[k]) * m; const h = mask ? w : w; for (let k = 0; k < 2; k++) a.c[k] += (b.c[k] - a.c[k]) * h; return a;
}
export const UPPER = new Float32Array(NB), ARM_R = new Float32Array(NB), HEAD = new Float32Array(NB);
export function masks() { const s = (m: Float32Array, o: any) => { for (const k in o) m[BI[k]] = o[k]; }; s(UPPER, { spine: .4, chest: .8, upperChest: 1, neck: 1, head: 1, leftShoulder: 1, leftUpperArm: 1, leftLowerArm: 1, leftHand: 1, rightShoulder: 1, rightUpperArm: 1, rightLowerArm: 1, rightHand: 1 }); s(ARM_R, { rightShoulder: 1, rightUpperArm: 1, rightLowerArm: 1, rightHand: 1 }); s(HEAD, { neck: 1, head: 1 }); }
export type Track = { clip: Clip; t: number; speed: number; w: number; fade: number; loop: boolean; done: boolean; loco?: { set: Clip[]; x: number; rate: number; ph: number } };
const T1 = pose(), T2 = pose();
export class Animator {
  tracks: Track[] = []; over: Track[] = []; overMask: Float32Array = UPPER; overW = 0; overOut = false; out = pose(); time = 0; private last = '';
  get cur() { return this.tracks[this.tracks.length - 1]; } get name() { return this.last; }
  play(name: string, o: { fade?: number; speed?: number; t?: number; loop?: boolean; restart?: boolean } = {}) {
    const c = CLIPS[name]; if (!c) { console.warn('no clip', name); return this.cur; } if (this.last === name && !o.restart && this.cur && !this.cur.loco && (this.cur.loop || !this.cur.done)) { if (o.speed !== undefined) this.cur.speed = o.speed; return this.cur; }
    this.last = name; const k: Track = { clip: c, t: o.t || 0, speed: o.speed ?? 1, w: this.tracks.length ? 0 : 1, fade: Math.max(o.fade ?? .12, .001), loop: o.loop ?? c.loop, done: false }; this.tracks.push(k); if (this.tracks.length > 5) this.tracks.shift(); return k;
  }
  /** Walk, run, sprint as one track with a shared stride: x picks between neighbours. */
  loco(names: string[], x: number, rate = 1, fade = .15) {
    const key = 'loco:' + names.join(); if (this.last !== key) { this.last = key; const set = names.map(n => CLIPS[n]); this.tracks.push({ clip: set[0], t: 0, speed: 1, w: this.tracks.length ? 0 : 1, fade, loop: true, done: false, loco: { set, x, rate, ph: 0 } }); if (this.tracks.length > 5) this.tracks.shift(); }
    const l = this.cur.loco!; l.x = x; l.rate = rate; return this.cur;
  }
  overlay(name: string | null, o: { fade?: number; speed?: number; mask?: Float32Array } = {}) { if (!name) { this.overOut = true; return; } const c = CLIPS[name]; if (!c) return; this.overMask = o.mask || UPPER; this.over = [{ clip: c, t: 0, speed: o.speed ?? 1, w: 0, fade: o.fade ?? .15, loop: c.loop, done: false }]; this.overOut = false; }
  update(dt: number) {
    for (const k of this.tracks) {
      k.w = Math.min(1, k.w + dt / k.fade); if (k.loco) { const l = k.loco, i = Math.min(l.set.length - 1, Math.max(0, Math.floor(l.x))), j = Math.min(l.set.length - 1, i + 1), f = l.x - i, d = l.set[i].dur * (1 - f) + l.set[j].dur * f; l.ph = (l.ph + dt * l.rate / d) % 1; } else { k.t += dt * k.speed; if (k.t >= k.clip.dur) { if (k.loop) k.t %= k.clip.dur; else { k.t = k.clip.dur; k.done = true; } } }
    }
    let top = 0; for (let i = this.tracks.length - 1; i > 0; i--) if (this.tracks[i].w >= 1) { top = i; break; } if (top) this.tracks.splice(0, top);
    const o = this.out; this.tracks.forEach((k, i) => { const e = k.w * k.w * (3 - 2 * k.w); this.eval(k, i ? T1 : o); if (i) mix(o, T1, e); });
    const v = this.over[0]; if (v) { if (this.overOut || (!v.loop && v.t > v.clip.dur - v.fade)) { this.overW -= dt / v.fade; if (this.overW <= 0) { this.overW = 0; this.over.length = 0; } } else this.overW = Math.min(1, this.overW + dt / v.fade); v.t += dt * v.speed; if (v.t > v.clip.dur && v.loop) v.t %= v.clip.dur; if (this.over.length) { sample(v.clip, v.t, T1); const keep = [o.p[0], o.p[1], o.p[2]]; mix(o, T1, this.overW, this.overMask); if (this.overMask[0] === 0) { o.p[0] = keep[0]; o.p[1] = keep[1]; o.p[2] = keep[2]; } } }
    return o;
  }
  private eval(k: Track, o: Pose) { if (!k.loco) return sample(k.clip, k.t, o); const l = k.loco, i = Math.min(l.set.length - 1, Math.max(0, Math.floor(l.x))), j = Math.min(l.set.length - 1, i + 1), f = Math.min(1, Math.max(0, l.x - i)); sample(l.set[i], l.ph * l.set[i].dur, o); if (f > .001) mix(o, sample(l.set[j], l.ph * l.set[j].dur, T2), f); return o; }
}
void THREE;
