// Plays clips on a body: cross-fades, masked upper-body layers, additive flinches and speed-driven walking.
import { B, NB, BONES, Pose, qblend, qmul, qrel, type Body } from './rig';
import { LIB, sampleClip, type Clip } from './clip';
import { clamp, damp } from '../core/math';

export type MaskName = 'full' | 'upper' | 'arms' | 'armL' | 'armR' | 'head' | 'handL' | 'handR' | 'trunk';
const mk = (f: (b: string) => number) => Float32Array.from(BONES.map(f)); const isArm = (b: string, s: string) => b.endsWith(s) && !/Leg|foot|toes/.test(b);
export const MASK: Record<MaskName, Float32Array> = {
  full: mk(() => 1), upper: mk((b) => (/Leg|foot|toes|hips/.test(b) ? 0 : b === 'spine' ? 0.45 : b === 'chest' ? 0.8 : 1)), arms: mk((b) => (isArm(b, 'L') || isArm(b, 'R') ? 1 : 0)), armL: mk((b) => (isArm(b, 'L') ? 1 : 0)), armR: mk((b) => (isArm(b, 'R') ? 1 : 0)),
  head: mk((b) => (b === 'neck' || b === 'head' ? 1 : 0)), trunk: mk((b) => (/spine|hest|neck|head/.test(b) ? 1 : 0)), handL: mk((b) => (/(hand|thumb|index|middle|ring|little)\d?L$/.test(b) ? 1 : 0)), handR: mk((b) => (/(hand|thumb|index|middle|ring|little)\d?R$/.test(b) ? 1 : 0)),
};
export interface PlayOpts { fade?: number; speed?: number; at?: number; loop?: boolean; mask?: MaskName; weight?: number; layer?: 'base' | 'over' | 'add'; /** fade out by itself when a one-shot ends (over/add layers) */ out?: number; end?: () => void }
export class Track {
  t: number; w = 0; dead = false; ended = false; speed: number; loop: boolean; mask?: Float32Array; target: number; rate: number; prevT = 0; stopping = false;
  constructor(public clip: Clip, public o: PlayOpts) { this.t = this.prevT = o.at ?? 0; this.speed = o.speed ?? 1; this.loop = o.loop ?? clip.loop; this.mask = o.mask && o.mask !== 'full' ? MASK[o.mask] : undefined; this.target = o.weight ?? 1; const f = o.fade ?? 0.2; this.rate = f > 0 ? 1 / f : 1e9; if (f <= 0) this.w = this.target; }
  get done() { return !this.loop && this.t >= this.clip.dur; }
  stop(fade = 0.2) { this.stopping = true; this.target = 0; this.rate = fade > 0 ? 1 / fade : 1e9; }
}
const sm = (x: number) => x * x * (3 - 2 * x), ref = new Pose(), T4 = new Float32Array(4), ID = Float32Array.of(0, 0, 0, 1);

/** idle, walk, jog and sprint kept in step with each other and with the ground */
export class Loco {
  speed = 0; phase = 0; idleT = 0; idle = 'Idle'; walk = 'Walk'; jog = 'Jog_Fwd'; run = 'Sprint'; v = [0, 1.45, 3.5, 6.3]; stride = [1, 1.45, 2.9, 4.3]; private a = new Pose(); private b = new Pose(); step?: (side: 'L' | 'R', speed: number) => void; private last = 0;
  sample(dt: number, out: Pose, hipH: number) {
    const s = this.speed, k = s < this.v[1] ? 0 : s < this.v[2] ? 1 : 2, u = clamp((s - this.v[k]) / (this.v[k + 1] - this.v[k])), names = [this.idle, this.walk, this.jog, this.run], str = (k === 0 ? this.stride[1] : this.stride[k] + (this.stride[k + 1] - this.stride[k]) * u) * (hipH / 1.0);
    this.phase = (this.phase + (dt * s) / str) % 1; this.idleT += dt; if (s > 0.4) { const h = Math.floor(this.phase * 2 + 0.25); if (h !== this.last) { this.last = h; this.step?.(h % 2 ? 'L' : 'R', s); } }
    const at = (n: string, p: Pose) => { const c = LIB[n]; sampleClip(c, n === this.idle ? this.idleT : this.phase * c.dur, p, hipH, true); }; at(names[k], this.a); at(names[k + 1], this.b); for (let i = 0; i < NB * 4; i += 4) qblend(out.q, i, this.a.q, i, this.b.q, i, u); out.p.copy(this.a.p).lerp(this.b.p, u); out.p.x *= 0.4; out.p.z = 0;
  }
}

export class Animator {
  pose = new Pose(); base: Track[] = []; over: Track[] = []; loco?: Loco; locoW = 1; onEvent?: (e: string) => void; private s = new Pose(); private r = new Pose();
  constructor(private body: Body) {}
  play(clip: Clip | string, o: PlayOpts = {}): Track { const c = typeof clip === 'string' ? LIB[clip] : clip; if (!c) throw new Error('no clip ' + clip); const t = new Track(c, o); if ((o.layer ?? 'base') === 'base') { this.base.push(t); if (t.w >= 1 && !t.mask) this.base = [t]; } else this.over.push(t); return t; }
  /** go back to walking / standing */ free(fade = 0.25) { for (const t of this.base) t.stop(fade); }
  stopOver(fade = 0.2) { for (const t of this.over) t.stop(fade); }
  clear() { this.base = []; this.over = []; }
  get top() { return this.base[this.base.length - 1]; }
  private advance(t: Track, dt: number) {
    t.prevT = t.t; t.t += dt * t.speed; if (t.clip.ev) for (const [et, e] of t.clip.ev) if (et > t.prevT && et <= t.t) this.onEvent?.(e); if (t.loop) { if (t.t >= t.clip.dur) t.t %= t.clip.dur; } else if (t.t >= t.clip.dur && !t.ended) { t.ended = true; t.o.end?.(); if (t.o.out !== undefined) t.stop(t.o.out); }
    const d = t.target - t.w; t.w += Math.sign(d) * Math.min(Math.abs(d), dt * t.rate); if (t.stopping && t.w <= 0) t.dead = true;
  }
  update(dt: number) {
    const P = this.pose, S = this.s, H = this.body.hipH; if (this.loco) this.loco.sample(dt, P, H); else if (!this.base.length) P.reset().p.set(0, H, 0);
    const mix = (t: Track, w: number) => { const m = t.mask; for (let i = 0; i < NB; i++) { const k = m ? m[i] * w : w; if (k > 0.0005) qblend(P.q, i * 4, P.q, i * 4, S.q, i * 4, k); } if (!m) P.p.lerp(S.p, w); };
    for (let i = 0; i < this.base.length; i++) { const t = this.base[i]; this.advance(t, dt); if (t.dead) continue; sampleClip(t.clip, t.t, S, H, t.loop); if (i === 0 && !this.loco && !t.stopping) P.copy(S); else mix(t, sm(clamp(t.w))); }
    let full = -1; this.base.forEach((t, i) => { if (t.w >= 1 && !t.mask && !t.stopping) full = i; }); this.base = this.base.filter((t, i) => !t.dead && i >= full);
    for (const t of this.over) {
      this.advance(t, dt); if (t.dead) continue; sampleClip(t.clip, t.t, S, H, t.loop); const w = sm(clamp(t.w / (t.o.weight ?? 1))) * (t.o.weight ?? 1);
      if (t.o.layer === 'add') { sampleClip(t.clip, 0, ref, H, t.loop); for (let i = 0; i < NB; i++) { const k = (t.mask ? t.mask[i] : 1) * w; if (k < 0.001) continue; qrel(T4, 0, ref.q, i * 4, S.q, i * 4); qblend(T4, 0, ID, 0, T4, 0, k); qmul(P.q, i * 4, P.q, i * 4, T4, 0); } if (!t.mask) { P.p.addScaledVector(S.p, w).addScaledVector(ref.p, -w); } } else mix(t, w);
    }
    this.over = this.over.filter((t) => !t.dead); void this.r; void B; void damp; return P;
  }
}
