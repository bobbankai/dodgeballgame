// Plays clips on a body: cross-fades, masked upper-body layers, additive flinches and speed-driven walking.
import { B, NB, BONES, Fk, Pose, qblend, qdiff, qmul, qrel, qturn, type Body } from './rig';
import { LIB, sampleClip, type Clip } from './clip';
import { floorOf, standOf, type Stand } from './feet';
import { fingersOf, setFingers } from './pose';
import { clamp, wrapPi } from '../core/math';

export type MaskName = 'full' | 'upper' | 'arms' | 'armL' | 'armR' | 'head' | 'handL' | 'handR' | 'trunk';
const mk = (f: (b: string) => number) => Float32Array.from(BONES.map(f)); const isArm = (b: string, s: string) => b.endsWith(s) && !/Leg|foot|toes/.test(b);
export const MASK: Record<MaskName, Float32Array> = {
  full: mk(() => 1), upper: mk((b) => (/Leg|foot|toes|hips/.test(b) ? 0 : b === 'spine' ? 0.45 : b === 'chest' ? 0.8 : 1)), arms: mk((b) => (isArm(b, 'L') || isArm(b, 'R') ? 1 : 0)), armL: mk((b) => (isArm(b, 'L') ? 1 : 0)), armR: mk((b) => (isArm(b, 'R') ? 1 : 0)),
  head: mk((b) => (b === 'neck' || b === 'head' ? 1 : 0)), trunk: mk((b) => (/spine|hest|neck|head/.test(b) ? 1 : 0)), handL: mk((b) => (/(hand|thumb|index|middle|ring|little)\d?L$/.test(b) ? 1 : 0)), handR: mk((b) => (/(hand|thumb|index|middle|ring|little)\d?R$/.test(b) ? 1 : 0)),
};
export interface PlayOpts { fade?: number; speed?: number; at?: number; loop?: boolean; mask?: MaskName; weight?: number; layer?: 'base' | 'over' | 'add'; /** the body travels with the clip: its path is taken out of the pose and handed over in `moved` */ root?: boolean; /** scales that travel */ go?: number; /** fade out by itself when a one-shot ends (over/add layers) */ out?: number; end?: () => void }
export class Track {
  t: number; w = 0; dead = false; ended = false; speed: number; loop: boolean; mask?: Float32Array; target: number; rate: number; prevT = 0; stopping = false; rx = NaN; rz = 0;
  constructor(public clip: Clip, public o: PlayOpts) { this.t = this.prevT = o.at ?? 0; this.speed = o.speed ?? 1; this.loop = o.loop ?? clip.loop; this.mask = o.mask && o.mask !== 'full' ? MASK[o.mask] : undefined; this.target = o.weight ?? 1; const f = o.fade ?? 0.2; this.rate = f > 0 ? 1 / f : 1e9; if (f <= 0) this.w = this.target; }
  get done() { return !this.loop && this.t >= this.clip.dur; }
  stop(fade = 0.2) { this.stopping = true; this.target = 0; this.rate = fade > 0 ? 1 / fade : 1e9; }
}
const sm = (x: number) => x * x * (3 - 2 * x), ref = new Pose(), T4 = new Float32Array(4), ID = Float32Array.of(0, 0, 0, 1), V3a = new Float32Array(3), V3b = new Float32Array(3);

interface Gait { c: Clip; /** hip heights per second */ v: number; stride: number; /** where in the clip the left foot touches down */ off: number }
const HOLD = new Float32Array(15 * 4), LEGS = [B.upperLegL, B.upperLegR, B.lowerLegL, B.lowerLegR, B.footL, B.footR], TWIST: [number, number][] = [[B.spine, 0.3], [B.chest, 0.35], [B.upperChest, 0.35]];
const yawBy = (P: Pose, i: number, a: number) => { const s = Math.sin(a / 2), c = Math.cos(a / 2), q = P.q, k = i * 4, x = q[k], y = q[k + 1], z = q[k + 2], w = q[k + 3]; q[k] = c * x + s * z; q[k + 1] = c * y + s * w; q[k + 2] = c * z - s * x; q[k + 3] = c * w - s * y; };
/** how different two poses' legs are */
export const legGap = (A: Pose, Z: Pose) => { let d = 0; for (const i of LEGS) { const k = i * 4; d += 1 - Math.abs(A.q[k] * Z.q[k] + A.q[k + 1] * Z.q[k + 1] + A.q[k + 2] * Z.q[k + 2] + A.q[k + 3] * Z.q[k + 3]); } return d; };

/** Standing, walking and running: captured gaits, all in step with each other and matched to the ground speed. The hips turn toward
 *  the way the body travels while the chest keeps facing forward, and past a right angle the feet walk backward. */
export class Loco {
  body!: Body; /** ground speed, m/s */ speed = 0; /** travel relative to facing, radians, + to the left */ dir = 0; phase = 0; idleT = 0; idle = 'Idle'; fwd = ['WalkM', 'JogSoft', 'JogM', 'RunM', 'DashM']; back = ['BackM', 'BackJog']; rev = false; yaw = 0; /** sideways sway */ sway = 0.75; /** closes the hands when running */ fists = 1; step?: (side: 'L' | 'R', speed: number) => void; /** set when the source changed: carry the difference over this long */ jump = 0;
  private a = new Pose(); private b = new Pose(); private last = 0; private key = ''; private sets = new Map<string, Gait>(); private still = true;
  private gait(n: string): Gait { let g = this.sets.get(n); if (!g) { const c = LIB[n]; if (!c) throw new Error('no gait ' + n); const v = Math.abs(c.v ?? 1.2), fk = new Fk(this.body), dir = (c.v ?? 1) < 0 ? -1 : 1; let hi = -9, off = 0; for (let i = 0; i < 48; i++) { sampleClip(c, (i / 48) * c.dur, this.a, this.body.hipH, true); fk.run(this.a); const z = (fk.P[B.footL * 3 + 2] - fk.P[2]) * dir; if (z > hi) { hi = z; off = i / 48; } } this.sets.set(n, (g = { c, v, stride: v * c.dur, off })); } return g; }
  private get set() { return this.rev ? this.back : this.fwd; }
  private find(s: number) { const L = this.set; let k = 0; while (k < L.length - 1 && s > this.gait(L[k + 1]).v) k++; return k; }
  private one(n: string, phase: number, p: Pose, H: number) { const g = this.gait(n); sampleClip(g.c, ((phase + g.off) % 1) * g.c.dur, p, H, true); p.p.y -= this.low(g.c); }
  private low(c: Clip) { const H = this.body.hipH; return floorOf(c, this.body, (t, q) => sampleClip(c, t, q, H, false)); }
  private get(s: number, phase: number, idleT: number, out: Pose, H: number) {
    const L = this.set, g0 = this.gait(L[0]); let w: number; const stand = (p: Pose) => { const c = LIB[this.idle]; sampleClip(c, idleT, p, H, c.loop); p.p.y -= this.low(c); };
    if (s < g0.v) { stand(this.a); w = sm(Math.min(1, (s / g0.v) * 1.3)); if (w > 0) this.one(L[0], phase, this.b, H); else this.b.copy(this.a); }
    else { const k = this.find(s); if (k === L.length - 1) { this.one(L[k], phase, this.a, H); this.b.copy(this.a); w = 0; } else { const g = this.gait(L[k]), h = this.gait(L[k + 1]); this.one(L[k], phase, this.a, H); this.one(L[k + 1], phase, this.b, H); w = (s - g.v) / (h.v - g.v); } }
    for (let i = 0; i < NB * 4; i += 4) qblend(out.q, i, this.a.q, i, this.b.q, i, w); out.p.copy(this.a.p).lerp(this.b.p, w); out.p.x *= this.sway;
    const y = this.yaw; if (Math.abs(y) > 0.002) { const u = Math.min(1, (s / g0.v) * 1.3) * y, m = Math.abs(u), t = -Math.sign(u) * (Math.min(m, 0.6) + Math.max(0, m - 0.6) * 0.55); yawBy(out, 0, u); const { x, z } = out.p, c = Math.cos(u), n = Math.sin(u); out.p.x = x * c + z * n; out.p.z = z * c - x * n; for (const [i, k] of TWIST) yawBy(out, i, t * k); }
    const fist = this.fists * clamp((s - 1.7) / 1.2); if (fist > 0.01) for (const d of ['L', 'R'] as const) { const i0 = B['thumb1' + d] * 4, i1 = (B['little3' + d] + 1) * 4; HOLD.set(out.q.subarray(i0, i1)); setFingers(out, d, fingersOf('run')); for (let i = i0; i < i1; i += 4) qblend(out.q, i, HOLD, i - i0, out.q, i, fist); }
  }
  /** ground covered by one full cycle, hip heights */ private cycle(s: number) { const L = this.set, g = this.gait(L[0]); if (s < g.v) return g.stride * (0.5 + 0.5 * Math.min(1, (s / g.v) * 1.3)); const k = this.find(s), a = this.gait(L[k]); if (k === L.length - 1) return a.stride * (1 + 0.25 * Math.min(0.6, s / a.v - 1)); const b = this.gait(L[k + 1]); return a.stride + ((b.stride - a.stride) * (s - a.v)) / (b.v - a.v); }
  /** start the cycle where the legs are closest to a pose */
  sync(P: Pose, H: number) { const s = this.speed / H; if (s < 0.25) return; const o = new Pose(); let lo = 9, best = this.phase; for (let i = 0; i < 32; i++) { this.get(s, i / 32, this.idleT, o, H); const d = legGap(P, o); if (d < lo) { lo = d; best = i / 32; } } this.phase = best; this.last = Math.floor(best * 2 + 0.02); }
  /** settle on which way the feet go; called once a frame before anything is sampled */
  steer(dt: number) {
    let d = wrapPi(this.dir); if (!this.back.length) this.rev = false; else if (this.speed > 0.1) { const m = Math.abs(d); this.rev = m > (this.rev ? 1.45 : 1.85); } if (this.rev) d = wrapPi(d + Math.PI); const key = this.rev + '|' + this.idle + '|' + this.set.join(); if (this.key && key !== this.key) this.jump = 0.24; this.key = key;
    this.yaw = this.jump ? d : wrapPi(this.yaw + wrapPi(d - this.yaw) * (1 - Math.exp(-11 * dt))); const go = this.speed > 0.12 * this.body.hipH; if (go && this.still) { this.phase = this.last % 2 ? 0.31 : 0.81; this.yaw = d; } this.still = !go;
  }
  /** which feet are down at this point of the cycle */
  stand(o: Stand) {
    const s = this.speed / this.body.hipH, L = this.set, a = this.gait(L[0]), bit = (c: Clip, t: number, v: number) => { const K = standOf(c, this.body, v); return K[Math.min(K.length - 1, Math.round((((t % c.dur) + c.dur) % c.dur) * 60))]; }; let k: number; o.v = this.speed;
    if (s < a.v * 0.2) k = bit(LIB[this.idle], this.idleT, 0); else { const i = this.find(s); let g = this.gait(L[i]); if (i < L.length - 1 && s > a.v) { const h = this.gait(L[i + 1]); if ((s - g.v) / (h.v - g.v) > 0.5) g = h; } k = bit(g.c, ((this.phase + g.off) % 1) * g.c.dur, g.v * ((g.c.v ?? 1) < 0 ? -1 : 1)); } o.L = !!(k & 1); o.R = !!(k & 2); return o;
  }
  peek(ahead: number, out: Pose, H: number) { const s = this.speed / H; this.get(s, (this.phase + (ahead * s) / this.cycle(s)) % 1, this.idleT + ahead, out, H); }
  sample(dt: number, out: Pose, H: number) {
    const s = this.speed / H; this.phase = (this.phase + (dt * s) / this.cycle(s)) % 1; this.idleT += dt; if (s > 0.3) { const h = Math.floor(this.phase * 2 + 0.02) % 2; if (h !== this.last) { this.last = h; this.step?.(h ? 'R' : 'L', this.speed); } } this.get(s, this.phase, this.idleT, out, H);
  }
}

/** Full-body motion never cross-fades. When the source changes, the new clip takes over at once and the difference (in
 *  position and in speed) between the old movement and the new one is carried on top and melts away. Joints keep their
 *  momentum through every change, and no foot is ever the average of two feet. */
export class Animator {
  pose = new Pose(); over: Track[] = []; loco?: Loco; locoW = 1; onEvent?: (e: string) => void; private s = new Pose(); private r = new Pose(); private cur: Track | null = null; private req = -1; private has = false; private was = false; /** how far a `root` clip carried the body this frame, character space, metres */ moved = { x: 0, z: 0 };
  private off = new Float32Array(NB * 3); private vel = new Float32Array(NB * 3); private po = new Float32Array(3); private pv = new Float32Array(3); private hl = 0.08; private live = false; private o0 = new Pose(); private o1 = new Pose(); private odt = 1 / 60;
  constructor(private body: Body) {}
  play(clip: Clip | string, o: PlayOpts = {}): Track { const c = typeof clip === 'string' ? LIB[clip] : clip; if (!c) throw new Error('no clip ' + clip); const t = new Track(c, o); if ((o.layer ?? 'base') === 'base') { this.cur = t; t.w = 1; this.req = o.fade ?? 0.2; } else this.over.push(t); return t; }
  /** where to come in: the clip and the moment whose legs are closest to how the body stands right now */
  best(clips: (Clip | string)[], from = 0, to = 0.3, n = 8): { clip: Clip; at: number } { let lo = 9, r = { clip: LIB[clips[0] as string] ?? (clips[0] as Clip), at: from }; for (const x of clips) { const c = typeof x === 'string' ? LIB[x] : x; for (let i = 0; i <= n; i++) { const t = from + ((to - from) * i) / n; sampleClip(c, t, this.s, this.body.hipH, false); const d = legGap(this.o0, this.s) + i * 0.004; if (d < lo) { lo = d; r = { clip: c, at: t }; } } } return r; }
  /** go back to walking / standing */ free(fade = 0.25) { if (this.cur) { this.cur = null; this.req = fade; } }
  stopOver(fade = 0.2) { for (const t of this.over) t.stop(fade); }
  /** the root is about to turn by `dy`, to rise by `up` and to be set under the hips: what the body was doing is kept, as seen from there. Answers where the hips were, from the old root */
  rebase(dy: number, up = 0) { const c = Math.cos(dy), s = Math.sin(dy), x = this.o0.p.x, z = this.o0.p.z; for (const P of [this.o0, this.o1]) { yawBy(P, 0, -dy); const px = P.p.x - x, pz = P.p.z - z; P.p.x = px * c - pz * s; P.p.z = pz * c + px * s; P.p.y -= up; } return { x, z }; }
  /** whatever moves the body next takes over from what it was doing */ carry(fade = 0.25) { this.cur = null; this.req = fade; }
  /** how high the hips were last seen over the root, metres */ get high() { return this.o0.p.y; } /** the lowest a foot comes in a clip: what the animator takes off its height */ floor(c: Clip) { return this.lift(c); }
  /** which way the hips were last seen facing, from the root, radians */ get faced() { const q = this.o0.q; return Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])); }
  /** a hard cut: nothing carries over */ clear() { this.cur = null; this.over = []; this.req = 0; }
  get top(): Track | undefined { return this.cur ?? undefined; } get base(): Track[] { return this.cur ? [this.cur] : []; }
  private advance(t: Track, dt: number) {
    t.prevT = t.t; t.t += dt * t.speed; if (t.clip.ev) for (const [et, e] of t.clip.ev) if (et > t.prevT && et <= t.t) this.onEvent?.(e); if (t.loop) { if (t.t >= t.clip.dur) t.t %= t.clip.dur; } else if (t.t >= t.clip.dur && !t.ended) { t.ended = true; t.o.end?.(); if (t.o.out !== undefined) t.stop(t.o.out); }
    const d = t.target - t.w; t.w += Math.sign(d) * Math.min(Math.abs(d), dt * t.rate); if (t.stopping && t.w <= 0) t.dead = true;
  }
  private lift(c: Clip) { const H = this.body.hipH; return floorOf(c, this.body, (t, q) => sampleClip(c, t, q, H, false)); }
  /** the current source, `ahead` seconds from now, without moving anything */
  private peek(P: Pose, ahead: number) { const H = this.body.hipH, t = this.cur; if (t) { sampleClip(t.clip, t.t + ahead * t.speed, P, H, t.loop); P.p.y -= this.lift(t.clip); if (t.o.root) P.p.x = P.p.z = 0; } else if (this.loco) this.loco.peek(ahead, P, H); else P.reset().p.set(0, H, 0); }
  private st: Stand = { L: true, R: true, v: 0 };
  /** what the feet are meant to be doing this frame */
  stand(dt: number): Stand { const t = this.cur, o = this.st; if (t) { const K = standOf(t.clip, this.body, t.loop ? undefined : 0), k = K[Math.min(K.length - 1, Math.max(0, Math.round((t.loop ? t.t % t.clip.dur : Math.min(t.t, t.clip.dur)) * 60)))]; o.L = !!(k & 1); o.R = !!(k & 2); o.v = t.o.root && dt > 0 ? Math.hypot(this.moved.x, this.moved.z) / dt : t.loop ? Math.abs(t.clip.v ?? 0) * this.body.hipH * t.speed : 0; } else if (this.loco) this.loco.stand(o); else { o.L = o.R = true; o.v = 0; } return o; }
  update(dt: number) {
    const P = this.pose, S = this.s, R = this.r, H = this.body.hipH, off = this.off, vel = this.vel; if (this.cur?.stopping) { this.req = 1 / this.cur.rate; this.cur = null; }
    if (this.loco && dt > 0) { this.loco.steer(dt); if (this.loco.jump) { if (!this.cur && this.req < 0) this.req = this.loco.jump; this.loco.jump = 0; } if (this.req > 0.001 && !this.cur && this.has && this.was) this.loco.sync(this.o0, H); } this.was = !!this.cur;
    if (this.req >= 0 && dt > 0) {
      if (this.req < 0.001 || !this.has) { off.fill(0); vel.fill(0); this.po.fill(0); this.pv.fill(0); this.live = false; }
      else {
        const h = 1 / 90, A = this.o0, Z = this.o1, k = 1 / this.odt, top = 14; this.peek(S, 0); this.peek(R, h); this.hl = Math.max(0.018, this.req * 0.36); this.live = true;
        for (let i = 0; i < NB; i++) { const e = i * 3, q = i * 4; qdiff(off, e, A.q, q, S.q, q); qdiff(V3a, 0, A.q, q, Z.q, q); qdiff(V3b, 0, R.q, q, S.q, q); for (let j = 0; j < 3; j++) vel[e + j] = clamp(V3a[j] * k - V3b[j] / h, -top, top); }
        const a = A.p, z = Z.p, s = S.p, r = R.p; this.po.set([a.x - s.x, a.y - s.y, a.z - s.z]); this.pv.set([clamp((a.x - z.x) * k - (r.x - s.x) / h, -3, 3), clamp((a.y - z.y) * k - (r.y - s.y) / h, -3, 3), clamp((a.z - z.z) * k - (r.z - s.z) / h, -3, 3)]);
      }
      this.req = -1;
    }
    this.moved.x = this.moved.z = 0;
    if (this.cur) {
      const t = this.cur; if (t.o.root && t.rx !== t.rx) { sampleClip(t.clip, t.t, P, H, t.loop); t.rx = P.p.x; t.rz = P.p.z; } this.advance(t, dt); if (this.loco) this.loco.idleT += dt; sampleClip(t.clip, t.t, P, H, t.loop); P.p.y -= this.lift(t.clip); if (t.o.root) { const g = t.o.go ?? 1; this.moved.x = (P.p.x - t.rx) * g; this.moved.z = (P.p.z - t.rz) * g; t.rx = P.p.x; t.rz = P.p.z; P.p.x = P.p.z = 0; }
    } else if (this.loco) this.loco.sample(dt, P, H); else P.reset().p.set(0, H, 0);
    if (this.live && dt > 0) {
      const y = 1.3863 / this.hl, e = Math.exp(-y * dt); let m = 0; const f = (x: Float32Array, v: Float32Array, i: number) => { const j = v[i] + x[i] * y; x[i] = e * (x[i] + j * dt); v[i] = e * (v[i] - j * y * dt); m = Math.max(m, Math.abs(x[i])); }; for (let i = 0; i < NB * 3; i++) f(off, vel, i); for (let i = 0; i < 3; i++) f(this.po, this.pv, i); if (m < 0.0004) this.live = false;
    }
    if (this.live) { for (let i = 0; i < NB; i++) qturn(P.q, i * 4, off[i * 3], off[i * 3 + 1], off[i * 3 + 2]); P.p.x += this.po[0]; P.p.y += this.po[1]; P.p.z += this.po[2]; }
    if (dt > 0) { const x = this.o1; this.o1 = this.o0; this.o0 = x.copy(P); if (!this.has) this.o1.copy(P); this.has = true; this.odt = dt; }
    const mix = (t: Track, w: number) => { const m = t.mask; for (let i = 0; i < NB; i++) { const k = m ? m[i] * w : w; if (k > 0.0005) qblend(P.q, i * 4, P.q, i * 4, S.q, i * 4, k); } if (!m) P.p.lerp(S.p, w); };
    for (const t of this.over) {
      this.advance(t, dt); if (t.dead) continue; sampleClip(t.clip, t.t, S, H, t.loop); const w = sm(clamp(t.w / (t.o.weight ?? 1))) * (t.o.weight ?? 1);
      if (t.o.layer === 'add') { sampleClip(t.clip, 0, ref, H, t.loop); for (let i = 0; i < NB; i++) { const k = (t.mask ? t.mask[i] : 1) * w; if (k < 0.001) continue; qrel(T4, 0, ref.q, i * 4, S.q, i * 4); qblend(T4, 0, ID, 0, T4, 0, k); qmul(P.q, i * 4, P.q, i * 4, T4, 0); } if (!t.mask) { P.p.addScaledVector(S.p, w).addScaledVector(ref.p, -w); } } else mix(t, w);
    }
    this.over = this.over.filter((t) => !t.dead); return P;
  }
}
