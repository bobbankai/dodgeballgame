// Faces. Emotions are mixes of brow, eye and mouth shapes. Brows lead, eyes follow, the mouth comes last. Blinks, eye
// darts and breathing never stop, lips follow the recorded voice, and the gaze is separate from the head.
import * as THREE from 'three/webgpu';
import { Rng, clamp, damp, noise1, rad } from '../core/math';

type M = Record<string, number>;
export const EMOTION = {
  neutral: {}, calm: { EYE_Fun: 0.12, MTH_Fun: 0.08 }, resolve: { BRW_Angry: 0.6, EYE_Angry: 0.35, MTH_Close: 0.25 }, anger: { BRW_Angry: 1, EYE_Angry: 0.85, MTH_Angry: 0.75 }, rage: { BRW_Angry: 1, EYE_Angry: 0.55, EYE_Spread: 0.45, MTH_A: 0.62, MTH_Angry: 0.8 },
  fear: { BRW_Sorrow: 0.7, BRW_Surprised: 0.5, EYE_Spread: 0.75, EYE_Surprised: 0.45, MTH_I: 0.18, MTH_Sorrow: 0.4 }, shock: { BRW_Surprised: 1, EYE_Surprised: 0.85, EYE_Spread: 0.5, MTH_O: 0.42 }, sad: { BRW_Sorrow: 0.8, EYE_Sorrow: 0.5, MTH_Sorrow: 0.5 }, /* wide open and asking */ plead: { BRW_Sorrow: 1, BRW_Surprised: 0.3, EYE_Spread: 0.35, MTH_Sorrow: 0.4 }, grief: { BRW_Sorrow: 1, EYE_Sorrow: 0.75, EYE_Close: 0.22, MTH_Sorrow: 0.85, MTH_I: 0.25 },
  cry: { BRW_Sorrow: 1, EYE_Close: 0.72, MTH_I: 0.42, MTH_Sorrow: 0.65 }, smile: { BRW_Fun: 0.35, EYE_Fun: 0.45, MTH_Fun: 0.82 }, /* open eyes with the lower lids pushed up; half-shut ones look sleepy */ joy: { BRW_Joy: 0.8, BRW_Surprised: 0.2, EYE_Fun: 0.85, MTH_Joy: 0.8 }, laugh: { BRW_Joy: 1, EYE_Joy: 1, MTH_Joy: 1 }, tender: { BRW_Sorrow: 0.34, EYE_Fun: 0.28, MTH_Fun: 0.42 }, brave: { BRW_Sorrow: 0.6, EYE_Sorrow: 0.25, MTH_Fun: 0.36 },
  /* teeth together and the corners pulled down (a mouth that is only wide looks like a grin), one eye squeezed shut and the other fighting it (two half-shut ones look smug) */ pain: { BRW_Angry: 0.7, BRW_Sorrow: 0.7, EYE_Close_R: 1.1, EYE_Close_L: 0.4, EYE_Angry: 1, MTH_I: 0.2, MTH_Angry: 1.1, MTH_Sorrow: 0.9 }, tired: { BRW_Sorrow: 0.22, EYE_Sorrow: 0.35, EYE_Close: 0.2 }, cold: { BRW_Angry: 0.28, EYE_Close: 0.16, MTH_Close: 0.2 }, awe: { BRW_Surprised: 0.65, EYE_Spread: 0.4, EYE_Surprised: 0.25, MTH_O: 0.2 }, asleep: { EYE_Close: 1, BRW_Sorrow: 0.12 }, shut: { EYE_Close: 1, BRW_Angry: 0.15 }, wince: { EYE_Close_L: 1.05, EYE_Close_R: 0.6, EYE_Angry: 0.6, BRW_Angry: 0.8, BRW_Sorrow: 0.4, MTH_I: 0.15, MTH_Angry: 0.9, MTH_Sorrow: 0.5 },
} satisfies Record<string, M>;
export type Emotion = keyof typeof EMOTION;
const LAG = (k: string) => (k[0] === 'B' ? 1.35 : k[0] === 'E' ? 1.1 : 0.8);
export interface Speech { t: number; dur: number; env: ArrayLike<number>; vis: string }
const SEE: Record<string, string> = { a: 'A', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I', w: 'U' };

export class Face {
  meshes: THREE.Mesh[] = []; cur: M = {}; private goal: M = {}; private speed = 7; private over: M = {}; blinkT = 1.6; private blink = 0; auto = true; private rng = new Rng(7); private dart = new THREE.Vector2(); private dartT = 0; gaze = new THREE.Vector2(); private g = new THREE.Vector2(); speech: Speech | null = null; private open = 0; private vis: M = { A: 0, I: 0, U: 0, E: 0, O: 0 }; private names: Set<string>; alive = 1; emotion: Emotion = 'neutral'; pupil = 1;
  constructor(root: THREE.Object3D, private eyes: (THREE.Object3D | undefined)[]) { this.names = new Set(); root.traverse((o: any) => { if (o.isMesh && o.morphTargetDictionary) { this.meshes.push(o); for (const k of Object.keys(o.morphTargetDictionary)) this.names.add(k); } }); for (const n of this.names) this.cur[n] = 0; }
  set(e: Emotion, amt = 1, time = 0.35) { this.emotion = e; const m = EMOTION[e] as M; this.goal = {}; for (const k in m) this.goal[k] = m[k] * amt; this.speed = time <= 0 ? 1e6 : 2.6 / time; }
  /** hold a single shape by hand (null releases it) */ shape(k: string, x: number | null) { if (x === null) delete this.over[k]; else this.over[k] = x; }
  doBlink() { this.blink = 0.0001; }
  say(s: Speech | null) { this.speech = s; }
  update(dt: number, time: number) {
    // lips
    let want = 0; let vow = ''; if (this.speech) { const s = this.speech; s.t += dt; if (s.t >= s.dur) this.speech = null; else { const x = (s.t / s.dur) * s.env.length, i = Math.floor(x), e0 = s.env[i] ?? 0, e1 = s.env[i + 1] ?? 0; want = clamp((e0 + (e1 - e0) * (x - i)) * 1.15); vow = SEE[s.vis[Math.floor((s.t / s.dur) * s.vis.length)]] ?? 'A'; } }
    this.open = damp(this.open, want, want > this.open ? 34 : 22, dt); for (const k in this.vis) this.vis[k] = damp(this.vis[k], k === vow ? this.open : 0, 18, dt);
    // blinks and darts
    if (this.auto) { this.blinkT -= dt; if (this.blinkT <= 0) { this.blink = 0.0001; this.blinkT = this.rng.next() < 0.16 ? 0.22 : this.rng.range(1.7, 5.2); } this.dartT -= dt; if (this.dartT <= 0) { this.dartT = this.rng.range(0.4, 2.2); this.dart.set(this.rng.range(-1, 1) * 1.6, this.rng.range(-1, 1) * 0.9); } }
    let bl = 0; if (this.blink > 0) { this.blink += dt; const x = this.blink / 0.19; bl = x < 0.32 ? x / 0.32 : x < 0.5 ? 1 : Math.max(0, 1 - (x - 0.5) / 0.5); if (x >= 1) this.blink = 0; }
    for (const k in this.cur) { const g = this.over[k] ?? this.goal[k] ?? 0; this.cur[k] = damp(this.cur[k], g, this.speed * LAG(k), dt); }
    const talk = clamp(this.open * 1.6), shut = bl * (1 - Math.max(this.cur.EYE_Joy ?? 0, 0) * 0.7), out = (k: string) => { let x = this.cur[k]; if (k.startsWith('MTH_')) { const w = k.slice(4); x *= 1 - talk * (w.length === 1 ? 0.9 : 0.45); if (this.vis[w] !== undefined) x += this.vis[w] * (w === 'A' ? 0.72 : 0.62); } if (k.startsWith('BRW_')) x += noise1(time * 0.7, k.length) * 0.035 * this.alive + (k === 'BRW_Surprised' ? talk * 0.1 : 0); if (k === 'EYE_Close') x = Math.max(x, shut); else if (k === 'EYE_Close_L' || k === 'EYE_Close_R') x = Math.min(x, 1 - Math.max(clamp(this.cur.EYE_Close ?? 0), shut)); /* a lid never closes twice */ return clamp(x); };
    for (const m of this.meshes) { const D = m.morphTargetDictionary!, I = m.morphTargetInfluences!; for (const k in D) I[D[k]] = out(k); }
    this.g.x = damp(this.g.x, this.gaze.x + (this.auto ? this.dart.x : 0), 30, dt); this.g.y = damp(this.g.y, this.gaze.y + (this.auto ? this.dart.y : 0), 30, dt); for (const e of this.eyes) if (e) e.rotation.set(rad(clamp(this.g.y, -9, 9)), rad(clamp(this.g.x, -13, 13)), 0, 'YXZ');
  }
}
/** a rough mouth-shape track from the written line: its vowels in order */
export const visemes = (text: string) => { const v = text.toLowerCase().replace(/[^a-z ]/g, '').replace(/[aeiouyw]+/g, (m) => m[0]).replace(/[^aeiouyw]/g, ''); return v || 'a'; };
