// What a staged fight is made of.
// `Stunt` is somebody who runs, dashes, leaps, slides and is thrown, each handing its speed on to the next: the root is decided just
// before the body is worked out, whatever speed he had is carried over, and nothing starts from standing still.
// `cutIn` is a blade going into something: a breath before it, held frames, light, a wound that stays open.
// `crash` is something huge coming down. `edge` is the blade being out: its light on the ground, the ribbon behind it.
import * as THREE from 'three/webgpu';
import type { Cut } from './cut';
import type { Game } from '../game/game';
import type { Actor } from '../chars/actor';
import type { Giant } from '../chars/giant';
import type { Move } from '../anim/pose';
import type { Track } from '../anim/animator';
import { LIB, hipsAt, hipsYaw, type Clip } from '../anim/clip';
import { basisRot } from '../anim/rig';
import { look } from '../render/post';
import { GOLD, arriveLight, leaveLight, quake, slam, wound } from '../vfx/acts';
import type { Trail } from '../vfx/fx';
import { V } from './kit';
import { clamp, damp, ease, lerp, rad, sstep, wrapPi, type EaseName } from '../core/math';

const A = V(), B = V(), UP = V(0, 1, 0), h0 = { x: 0, y: 0, z: 0 }, h1 = { x: 0, y: 0, z: 0 };
type Spot = [number, number] | (() => THREE.Vector3);
/** says where he is at a moment of the scene, and which way he faces (radians, world) */
export type Place = (t: number, out: THREE.Vector3) => number;

/** the swings of the library, as they are felt from where the swing begins, facing ahead: when the edge arrives, where (left, ahead, up) and which way it is going */
export const SWINGS = {
  /** a step in, from low on the right to high on the left */ rise: { clip: 'Sword_Regular_A', t: 0.250, at: [-0.10, 2.05], y: 1.35, along: [0.64, 0.75, 0.12] },
  /** flat, from left to right, on the spot */ flat: { clip: 'Sword_Regular_B', t: 0.252, at: [0.0, 1.45], y: 1.25, along: [-0.97, 0.22, 0.08] },
  /** a low cut, then he spins off the ground and brings it down from above */ fall: { clip: 'Sword_Regular_C', t: 0.660, at: [0.0, 2.95], y: 1.5, along: [0.06, -0.95, 0.30] },
} as const;
export type Swing = keyof typeof SWINGS;

/** bent flat over the front foot, the blade trailing: held while he crosses ten metres in five pictures */
export const RUSH: Move = { alive: 0.2, drag: 0.02, step: false, keys: [
  { t: 0, p: [0, -0.34, 0.20], r: [40, -14, 0], c: [66, -26, 0], h: [6, 10, 0], R: ['b', 0.40, 0.22, -0.46, 'bo/d', 'fist', 'bou'], L: ['c', 0.20, -0.06, 0.34, 'fi/i', 'claw', 'dob'], fl: [0.10, 0.62, 0, 0.02, -8], fr: [0.12, -0.70, 8, 0.10, 58] },
  { t: 0.12, e: 'fast', p: [0, -0.42, 0.28], r: [48, -18, 0], c: [78, -32, 0], h: [2, 12, 0], R: ['b', 0.42, 0.34, -0.48, 'bo/d', 'fist', 'bou'], L: ['c', 0.26, -0.10, 0.28, 'fi/i', 'claw', 'dob'], fl: [0.10, 0.74, 0, 0.02, -10], fr: [0.12, -0.80, 8, 0.14, 66] },
  { t: 0.5, p: [0, -0.41, 0.28], r: [47, -17, 0], c: [76, -30, 0], h: [3, 12, 0], R: ['b', 0.42, 0.35, -0.46, 'bo/d', 'fist', 'bou'], L: ['c', 0.27, -0.11, 0.27, 'fi/i', 'claw', 'dob'], fl: [0.10, 0.74, 0, 0.02, -10], fr: [0.12, -0.80, 8, 0.14, 66] }] };

/** sliding backwards, as low as he can get, one hand on the ground, the blade held out behind him and his eyes on whatever did that */
export const SKID: Move = { alive: 0.3, drag: 0.03, step: false, keys: [
  { t: 0, p: [0, -0.40, -0.10], r: [22, 24, 0], c: [44, 34, 4], h: [-6, 4, 0], L: ['w', 0.42, 0.05, 0.50, 'fd/d', 'spread', 'oub'], R: ['c', 0.50, 0.10, -0.20, 'bo/d', 'fist', 'bou'], fl: [0.16, 0.44, 8, 0.02, 0], fr: [0.40, -0.52, 46, 0.02, 14] },
  { t: 0.14, e: 'fast', p: [0.02, -0.50, -0.16], r: [28, 28, 0], c: [54, 40, 6], h: [-14, 2, 0], L: ['w', 0.44, 0.04, 0.46, 'fd/d', 'spread', 'oub'], R: ['c', 0.54, 0.16, -0.26, 'bo/d', 'fist', 'bou'], fl: [0.18, 0.46, 8, 0.02, 0], fr: [0.46, -0.58, 50, 0.02, 14] },
  { t: 0.60, p: [0.02, -0.46, -0.06], r: [30, 22, 0], c: [50, 30, 4], h: [-16, -2, 0], L: ['w', 0.42, 0.06, 0.48, 'fd/d', 'spread', 'oub'], R: ['c', 0.50, 0.06, -0.28, 'bo/d', 'fist', 'bou'], fl: [0.18, 0.46, 8, 0.02, 0], fr: [0.42, -0.58, 40, 0.02, 24] },
  { t: 0.90, p: [0, -0.40, 0.12], r: [34, 6, 0], c: [58, 4, 0], h: [-10, 0, 0], L: ['w', 0.38, 0.10, 0.52, 'fd/d', 'spread', 'oub'], R: ['c', 0.44, -0.10, -0.30, 'bd/i', 'fist', 'bou'], fl: [0.14, 0.50, 4, 0.02, 0], fr: [0.26, -0.60, 20, 0.02, 40] }] };

/** a leap onto something that has to be killed from above: both fists over his head, the point downward; then all of him goes into it. The blade must be turned round (`blade.flip`); it lands at 0.74 */
export const SPIKE: Move = { alive: 0, drag: 0.02, step: false, tumble: true, keys: [
  { t: 0, p: [0, 0, 0], r: [4, 0, 0], c: [-6, 0, 0], h: [6, 0, 0], R: ['h', 0.12, 0.18, 0.10, 'u/i', 'fist', 'ofu'], L: ['h', 0.05, 0.26, 0.08, 'u/i', 'fist', 'ofu'], fl: [0.10, 0.24, 0, 0.56, -6], fr: [0.12, -0.46, 6, 0.24, 54] },
  { t: 0.24, p: [0, 0, 0], r: [-14, 0, 0], c: [-34, 0, 0], h: [6, 0, 0], R: ['h', 0.10, 0.24, -0.10, 'ub/i', 'fist', 'ofu'], L: ['h', 0.03, 0.31, -0.09, 'ub/i', 'fist', 'ofu'], fl: [0.11, -0.24, 0, 0.50, 54], fr: [0.13, -0.54, 6, 0.58, 86] },
  { t: 0.62, p: [0, 0, 0], r: [-2, 0, 0], c: [-26, 0, 0], h: [30, 0, 0], R: ['h', 0.10, 0.26, -0.08, 'ub/i', 'fist', 'ofu'], L: ['h', 0.03, 0.33, -0.07, 'ub/i', 'fist', 'ofu'], fl: [0.13, -0.12, 4, 0.52, 40], fr: [0.15, -0.44, 8, 0.56, 74] },
  { t: 0.74, e: 'fast', p: [0, -0.36, 0], r: [34, 0, 0], c: [60, 0, 0], h: [34, 0, 0], R: ['w', -0.02, 0.62, 0.50, 'ffu/i', 'fist', 'oub'], L: ['w', 0.02, 0.72, 0.50, 'ffu/i', 'fist', 'oub'], fl: [0.22, 0.10, 14, 0.02, 0], fr: [0.24, -0.22, 18, 0.02, 30] },
  { t: 1.0, p: [0, -0.44, 0], r: [38, 0, 0], c: [66, 0, 0], h: [30, 0, 0], R: ['w', -0.02, 0.52, 0.50, 'ffu/i', 'fist', 'oub'], L: ['w', 0.02, 0.62, 0.50, 'ffu/i', 'fist', 'oub'], fl: [0.22, 0.10, 14, 0.02, 0], fr: [0.24, -0.24, 18, 0.02, 34] },
  { t: 1.5, p: [0, -0.44, 0], r: [38, 0, 0], c: [66, 0, 0], h: [30, 0, 0], R: ['w', -0.02, 0.52, 0.50, 'ffu/i', 'fist', 'oub'], L: ['w', 0.02, 0.62, 0.50, 'ffu/i', 'fist', 'oub'], fl: [0.22, 0.10, 14, 0.02, 0], fr: [0.24, -0.24, 18, 0.02, 34] }] };

/** both fists on a hilt that sticks out of something, and that something is trying to get rid of him */
export const HANG: Move = { alive: 0.1, drag: 0.05, step: false, tumble: true, keys: [
  { t: 0, p: [0, -0.2, 0], r: [20, 0, 0], c: [26, 0, 0], h: [-10, 0, 0], R: ['c', 0.05, 0.26, 0.44, 'uf/i', 'fist', 'dof'], L: ['c', 0.05, 0.36, 0.42, 'uf/i', 'fist', 'dof'], fl: [0.14, -0.12, 6, 0.10, 40], fr: [0.16, -0.36, 10, 0.14, 60] },
  { t: 0.16, p: [0, 0, 0], r: [-14, 8, 4], c: [-6, 6, 4], h: [-24, 0, 0], R: ['c', 0.06, 0.50, 0.20, 'u/i', 'fist', 'ofd'], L: ['c', 0.03, 0.56, 0.20, 'u/i', 'fist', 'ofd'], fl: [0.12, -0.10, 6, -0.16, 60], fr: [0.15, -0.26, 10, -0.12, 70] },
  { t: 0.42, p: [0, 0, 0], r: [-34, -10, -8], c: [-18, -4, -6], h: [-26, 0, 0], R: ['c', 0.06, 0.50, 0.18, 'u/i', 'fist', 'ofd'], L: ['c', 0.03, 0.56, 0.18, 'u/i', 'fist', 'ofd'], fl: [0.16, -0.46, 6, 0.04, 74], fr: [0.20, -0.70, 14, 0.12, 90] },
  { t: 0.7, p: [0, 0, 0], r: [-46, -14, -10], c: [-24, -6, -8], h: [-20, 0, 0], R: ['c', 0.06, 0.50, 0.18, 'u/i', 'fist', 'ofd'], L: ['c', 0.10, 0.40, 0.24, 'uo/f', 'spread', 'ofd'], fl: [0.18, -0.60, 6, 0.24, 84], fr: [0.24, -0.82, 14, 0.34, 100] }] };

/** in the air, all of him drawn back like a bow, the blade in both hands behind his head; then it comes down and he goes with it */
export const DIVE: Move = { alive: 0, drag: 0.03, step: false, tumble: true, keys: [
  { t: 0, p: [0, 0, 0], r: [-8, 0, 0], c: [-20, 0, 0], h: [-6, 0, 0], R: ['h', 0.10, 0.22, -0.06, 'ub/i', 'fist', 'ofu'], L: ['h', 0.04, 0.20, -0.02, 'ub/i', 'fist', 'ofu'], fl: [0.10, -0.20, 0, 0.26, 40], fr: [0.12, -0.44, 6, 0.44, 66] },
  { t: 0.45, p: [0, 0, 0], r: [-14, 0, 0], c: [-32, 0, 0], h: [-2, 0, 0], R: ['h', 0.09, 0.20, -0.14, 'ub/i', 'fist', 'ofu'], L: ['h', 0.02, 0.18, -0.10, 'ub/i', 'fist', 'ofu'], fl: [0.10, -0.32, 0, 0.34, 56], fr: [0.12, -0.56, 6, 0.58, 80] },
  { t: 0.95, p: [0, 0, 0], r: [-4, 0, 0], c: [-26, 0, 0], h: [16, 0, 0], R: ['h', 0.09, 0.21, -0.12, 'ub/i', 'fist', 'ofu'], L: ['h', 0.02, 0.19, -0.08, 'ub/i', 'fist', 'ofu'], fl: [0.10, -0.30, 0, 0.36, 60], fr: [0.12, -0.50, 6, 0.54, 78] },
  { t: 1.10, e: 'fast', p: [0, 0, 0], r: [30, 0, 0], c: [58, 0, 0], h: [-6, 0, 0], R: ['c', 0.03, -0.10, 0.50, 'fd/i', 'fist', 'odo'], L: ['c', 0.03, -0.16, 0.42, 'fd/i', 'fist', 'odo'], fl: [0.12, 0.26, 0, 0.42, -10], fr: [0.12, -0.10, 4, 0.36, 20] },
  { t: 1.6, p: [0, 0, 0], r: [34, 0, 0], c: [62, 0, 0], h: [-4, 0, 0], R: ['c', 0.03, -0.20, 0.46, 'fd/i', 'fist', 'odo'], L: ['c', 0.03, -0.26, 0.38, 'fd/i', 'fist', 'odo'], fl: [0.12, 0.28, 0, 0.40, -10], fr: [0.12, -0.10, 4, 0.34, 20] }] };

/** running with the blade let down behind him so that its tip drags along the ground: laid over the run, right arm only */
export const TRAIL: Move = { dur: 0.7, loop: true, alive: 0.2, drag: 0, keys: [
  { t: 0, c: [16, -20, 0], R: ['c', 0.36, -0.44, -0.24, 'dddf/o', 'fist', 'obu'] }, { t: 0.35, c: [16, -20, 0], R: ['c', 0.38, -0.42, -0.28, 'dddf/o', 'fist', 'obu'] }, { t: 0.7, c: [16, -20, 0], R: ['c', 0.36, -0.44, -0.24, 'dddf/o', 'fist', 'obu'] }] };

/** thrown up by something enormous: folded over it, everything trailing below him; then the turn takes him, and he finds himself in the air */
export const TOSSED: Move = { alive: 0, drag: 0.05, step: false, tumble: true, keys: [
  { t: 0, p: [0, 0, 0], r: [20, 0, 0], c: [44, -8, 6], h: [30, 0, 0], L: ['c', 0.30, -0.34, 0.26, 'df/i', 'spread', 'obu'], R: ['c', 0.34, -0.30, 0.22, 'df/i', 'fist', 'obu'], fl: [0.13, 0.10, 6, -0.02, 30], fr: [0.16, -0.12, 10, -0.02, 44] },
  { t: 0.22, p: [0, 0, 0], r: [-30, 10, 0], c: [-22, 14, 6], h: [-14, 6, 0], L: ['c', 0.46, -0.10, 0.10, 'od/d', 'spread', 'bou'], R: ['c', 0.50, -0.16, 0.02, 'od/d', 'fist', 'bou'], fl: [0.14, 0.34, 6, 0.34, 10], fr: [0.17, 0.02, 10, 0.20, 40] },
  { t: 0.55, p: [0, 0, 0], r: [-150, 20, 0], c: [-140, 24, 4], h: [-120, 20, 0], L: ['c', 0.44, 0.12, 0.14, 'ou/f', 'spread', 'bou'], R: ['c', 0.48, 0.02, 0.06, 'ou/f', 'fist', 'bou'], fl: [0.12, 0.10, 6, 1.10, -120], fr: [0.16, 0.26, 10, 0.86, -100] },
  { t: 0.90, p: [0, 0, 0], r: [-300, 8, 0], c: [-296, 6, 0], h: [-300, 4, 0], L: ['c', 0.40, 0.02, 0.24, 'of/d', 'spread', 'bou'], R: ['c', 0.44, 0.10, 0.02, 'ou/f', 'fist', 'bod'], fl: [0.12, -0.34, 6, 0.44, -290], fr: [0.16, 0.10, 10, 0.56, -300] },
  { t: 1.15, p: [0, 0, 0], r: [-368, 0, 0], c: [-380, 0, 0], h: [-366, 0, 0], R: ['h', 0.10, 0.22, -0.06, 'ub/i', 'fist', 'ofu'], L: ['h', 0.04, 0.20, -0.02, 'ub/i', 'fist', 'ofu'], fl: [0.10, -0.20, 0, 0.26, -320], fr: [0.12, -0.44, 6, 0.44, -294] }] };

/** a smooth line through some places, measured, so that somebody can run along it at a steady speed */
class Line {
  private p: THREE.Vector3[] = []; private s: number[] = [0]; length = 0; private n = 0; constructor(P: THREE.Vector3[]) { this.set(P); }
  private at(P: THREE.Vector3[], f: number, out: THREE.Vector3) { const n = P.length, i = clamp(Math.floor(f), 0, n - 2), k = f - i, g = (j: number) => P[clamp(j, 0, n - 1)], a = i > 0 ? g(i - 1) : B.copy(g(0)).multiplyScalar(2).sub(g(1)).clone(), b = g(i), c = g(i + 1), d = i + 2 < n ? g(i + 2) : B.copy(g(n - 1)).multiplyScalar(2).sub(g(n - 2)).clone(), k2 = k * k, k3 = k2 * k; return out.set(0, 0, 0).addScaledVector(a, -0.5 * k3 + k2 - 0.5 * k).addScaledVector(b, 1.5 * k3 - 2.5 * k2 + 1).addScaledVector(c, -1.5 * k3 + 2 * k2 + 0.5 * k).addScaledVector(d, 0.5 * k3 - 0.5 * k2); }
  set(P: THREE.Vector3[]) { const N = (this.n = (P.length - 1) * 14); let x = 0; for (let i = 0; i <= N; i++) { const q = (this.p[i] ??= V()); this.at(P, (i / N) * (P.length - 1), q); if (i) x += q.distanceTo(this.p[i - 1]); this.s[i] = x; } this.length = x; return this; }
  /** the place `x` metres along it (past the ends it goes straight on) and the way it runs there */
  get(x: number, out: THREE.Vector3, dir?: THREE.Vector3) { const N = this.n, s = this.s, p = this.p; let lo = 0, hi = N; if (x <= 0) hi = 1; else if (x >= this.length) lo = N - 1; else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= x) lo = m; else hi = m; } const k = (x - s[lo]) / Math.max(1e-6, s[lo + 1] - s[lo]); out.lerpVectors(p[lo], p[lo + 1], k); if (dir) { const a = p[Math.max(0, lo - (k < 0.5 ? 1 : 0))], b = p[Math.min(N, lo + 1 + (k < 0.5 ? 0 : 1))]; dir.subVectors(b, a).normalize(); } return out; }
}

export interface ActOpts {
  /** the part of the clip that is used */ at?: number; to?: number; speed?: number; fade?: number; /** degrees, in the scene */ yaw?: number; /** the clip is held to the scene: [moment, second of the clip] …, smooth in between */ clock?: [number, number][];
  /** where he is when the part ends */ land?: Spot; /** the edge must be here (world) at this moment of the clip, when it is at this place (left, ahead) of the clip */ aim?: { t: number; at: readonly [number, number]; on: () => THREE.Vector3 };
  /** extra height between two moments of the clip */ air?: [number, number]; up?: number; /** false: tumbling, sliding, flying: no foot holds */ feet?: boolean; /** it hits him: what he was doing is over at once */ dead?: boolean; /** take over at the height his hips have now, and fall from there */ high?: boolean; melt?: number;
}

/** a smooth line through [moment, value] …, that never goes back on itself; before the first and after the last it goes on as it was going */
export function through(K: [number, number][]) {
  const n = K.length, d = K.slice(1).map((k, i) => (k[1] - K[i][1]) / (k[0] - K[i][0])), s = K.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (t: number) => { if (t <= K[0][0]) return K[0][1] + (t - K[0][0]) * s[0]; if (t >= K[n - 1][0]) return K[n - 1][1] + (t - K[n - 1][0]) * s[n - 1]; let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], u = clamp((t - K[i][0]) / h), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * K[i][1] + (u3 - 2 * u2 + u) * h * s[i] + (3 * u2 - 2 * u3) * K[i + 1][1] + (u3 - u2) * h * s[i + 1]; };
}

export class Stunt {
  private f: Place | null = null; private tr: Track | null = null; private when: (t: number) => number = (t) => t; private off = V(); private vel = V(); private hl = 0.09; private last = V(); /** how fast he really goes, m/s */ v = V(); private seen = false; private more: ((t: number, dt: number) => void) | null = null; /** the body tipped: to its left, ahead */ private tip = new THREE.Vector2(); private n = 0;
  constructor(public c: Cut, public g: Game, public a: Actor) { c.actors.add(a); c.drives.push((dt) => this.drive(dt)); c.clean.push(() => this.rest()); }
  /** the floor of the real place */ floor(x: number, z: number, y: number) { const h = this.g.world?.ground(x, z, y + 2.2); return h !== undefined && Number.isFinite(h) && h > -50 ? h : y; }
  /** nobody carries him any more */ rest() { this.f = null; this.tr = null; this.more = null; const a = this.a; a.tilt.set(0, 0); if (a.feet.air) { a.feet.air = false; a.feet.reset(); } }
  /** where he is put by hand (a cut away from it) */ put(x: number, z: number, yaw = 0, y?: number) { this.rest(); const p = this.c.w(x, 0, z); this.c.put(this.a, x, 0, z, yaw); this.a.root.position.y = this.floor(p.x, p.z, p.y) + (y ?? 0); this.a.root.updateMatrixWorld(true); this.v.set(0, 0, 0); this.off.set(0, 0, 0); this.vel.set(0, 0, 0); this.last.copy(this.a.root.position); this.seen = true; return this; }

  /** (inside an event) he has been running for a while when we first see him: cloth, hair and stride already going */
  into(x: number, z: number, yaw: number, speed: number, sec = 0.8) { const { a, c } = this; this.put(x, z, yaw); a.anim.clear(); a.loco.speed = speed; a.loco.dir = 0; const to = a.root.position.clone(), d = V(Math.sin(a.root.rotation.y), 0, Math.cos(a.root.rotation.y)), n = Math.round(sec * 60); a.root.position.addScaledVector(d, -speed * sec); a.root.updateMatrixWorld(true); a.settle(); a.tilt.set(0, 0.10); const ev = a.anim.onEvent, st = a.loco.step; /* the run-up nobody sees is not heard either */ a.anim.onEvent = undefined; a.loco.step = undefined; for (let i = 1; i <= n; i++) { a.root.position.copy(to).addScaledVector(d, speed * (i / 60 - sec)); a.update(1 / 60); } a.anim.onEvent = ev; a.loco.step = st; this.v.copy(d).multiplyScalar(speed); this.last.copy(a.root.position); void c; return this; }

  private drive(dt: number) {
    const r = this.a.root; if (!this.f) { if (dt > 1e-6 && this.seen) this.v.copy(r.position).sub(this.last).divideScalar(dt); this.last.copy(r.position); this.seen = true; return; }
    const t = this.c.t, yaw = this.f(t, A); if (dt > 1e-7) { const y = 1.3863 / this.hl, e = Math.exp(-y * dt), o = this.off, v = this.vel; for (const k of ['x', 'y', 'z'] as const) { const j = v[k] + o[k] * y; o[k] = e * (o[k] + j * dt); v[k] = e * (v[k] - j * y * dt); } }
    r.position.copy(A).add(this.off); r.rotation.y = yaw; if (dt > 1e-6) this.v.copy(r.position).sub(this.last).divideScalar(dt); this.last.copy(r.position);
    if (this.tr) this.tr.t = Math.max(0, this.when(t)) - dt * this.tr.speed; this.more?.(t, dt); this.a.tilt.set(damp(this.a.tilt.x, this.tip.x, 10, dt), damp(this.a.tilt.y, this.tip.y, 10, dt));
  }
  /** from now on `make(from)` says where he is. The place and the speed he had are carried over and melt away */
  private take(t0: number, yaw: number, make: (from: THREE.Vector3) => Place, o: { dead?: boolean; melt?: number; up?: number } = {}) {
    const a = this.a, r = a.root, tp = this.c.t - Math.max(this.c.sd, 1e-4), h = 1 / 240; a.swivel(yaw, o.up ?? 0); const f = make(r.position.clone()); f(t0, A); f(t0 + h, B); B.sub(A).divideScalar(h); A.addScaledVector(B, tp - t0); this.off.copy(r.position).sub(A); this.vel.copy(this.v); if (o.dead) this.vel.set(0, 0, 0); else this.vel.sub(B).clampLength(0, 18); this.hl = o.melt ?? 0.09; this.f = f; this.last.copy(r.position); this.more = null; this.tr = null; this.tip.set(0, 0); this.n++; a.loco.speed = 0;
  }
  private hold(on: boolean) { const F = this.a.feet; if (F.air === !on) return; F.air = !on; if (on) F.reset(); }
  private spot(s: Spot) { return typeof s === 'function' ? s() : this.c.w(s[0], 0, s[1]); }

  /** a performance that travels: it goes where the body goes, bent so that it ends (or strikes) where it must */
  act(t: number, clip: string | Clip | Move, o: ActOpts = {}) {
    const { c, a } = this, t0 = t + c.shift; c.at(t, () => {
      const k: Clip = typeof clip === 'string' ? LIB[clip] : 'keys' in clip ? a.clip(clip, 'stunt') : clip; if (!k) throw new Error('no clip ' + clip); const H = a.body.hipH, line = o.clock ? through(o.clock.map(([x, v]) => [x + c.shift, v])) : null, at = line ? line(t0) : o.at ?? 0, to = o.aim?.t ?? o.to ?? k.dur, sp = o.speed ?? 1, when = line ? (t: number) => line(Math.max(t, t0)) : (t: number) => at + Math.max(0, t - t0) * sp; a.swivel(a.root.rotation.y); const P0 = a.root.position.clone(), s0 = hipsAt(k, at, H, { x: 0, y: 0, z: 0 }), s1 = hipsAt(k, to, H, { x: 0, y: 0, z: 0 }), L = o.aim ? o.aim.on() : o.land ? this.spot(o.land) : null;
      // how far the performer goes, plus how far ahead of them the edge is when it lands
      const dx = s1.x - s0.x + (o.aim ? o.aim.at[0] - s1.x : 0), dz = s1.z - s0.z + (o.aim ? o.aim.at[1] - s1.z : 0), yaw = o.yaw !== undefined ? c.anchor.rotation.y + rad(o.yaw) : L && Math.hypot(dx, dz) > 0.35 ? Math.atan2(L.x - P0.x, L.z - P0.z) - Math.atan2(dx, dz) : a.root.rotation.y + a.anim.faced - hipsYaw(k, at);
      const cs = Math.cos(yaw), sn = Math.sin(yaw), Ex = L ? L.x - P0.x - (dx * cs + dz * sn) : 0, Ez = L ? L.z - P0.z - (dz * cs - dx * sn) : 0, N = Math.max(2, Math.ceil((to - at) * 60)), acc = [0]; { let px = s0.x, pz = s0.z; for (let i = 1; i <= N; i++) { hipsAt(k, at + ((to - at) * i) / N, H, h1); acc.push(acc[i - 1] + Math.hypot(h1.x - px, h1.z - pz)); px = h1.x; pz = h1.z; } }
      const share = (ct: number) => { const u = clamp((ct - at) / Math.max(1e-4, to - at)); if (acc[N] < 0.25) return ease('io', u); const f = u * N, i = Math.min(N - 1, Math.floor(f)); return lerp(acc[i], acc[i + 1], f - i) / acc[N]; }, air = (ct: number) => { if (!o.up) return 0; const [x, y] = o.air ?? [at, to], u = clamp((ct - x) / (y - x)); return 4 * o.up * u * (1 - u); };
      const up = o.high ? a.anim.high - (s0.y - a.anim.floor(k)) : 0; this.take(t0, yaw, (P) => (t, out) => { const ct = when(t), e = share(ct); hipsAt(k, ct, H, h0); const x = h0.x - s0.x, z = h0.z - s0.z; out.set(P.x + x * cs + z * sn + Ex * e, 0, P.z + z * cs - x * sn + Ez * e); out.y = this.floor(out.x, out.z, P.y - up) + air(ct); return yaw; }, { dead: o.dead, melt: o.melt, up });
      this.hold(o.feet !== false); this.tr = a.play(k, { root: true, at, speed: sp, fade: o.fade ?? 0.18 }); this.when = when;
    }); return this;
  }
  /** one of the library's swings, stepped so that the edge arrives at `on` exactly at `t` */
  swing(t: number, kind: Swing, on: () => THREE.Vector3, o: { speed?: number; from?: number; fade?: number; yaw?: number; feet?: boolean; up?: number; air?: [number, number] } = {}) { const s = SWINGS[kind], sp = o.speed ?? 1, from = o.from ?? 0; return this.act(t - (s.t - from) / sp, s.clip, { at: from, speed: sp, fade: o.fade ?? 0.10, yaw: o.yaw, feet: o.feet, up: o.up, air: o.air, aim: { t: s.t, at: s.at, on } }); }
  /** runs through these places and is still running at the last one, which he reaches at t1. Places may be on something that moves, and high up */
  run(t0: number, t1: number, through: [number, number][] | (() => THREE.Vector3[]), o: { fade?: number; lean?: number; /** m/s off the mark; the speed he has, unless told */ v0?: number; /** seconds to come up to speed */ push?: number; melt?: number } = {}) {
    const { c, a } = this, live = typeof through === 'function', on = t0; t0 += c.shift; t1 += c.shift; c.at(on, () => {
      a.swivel(a.root.rotation.y); const P0 = a.root.position.clone(), pts = live ? through() : [P0, ...through.map(([x, z]) => c.w(x, 0, z))], line = new Line(pts), D = V(); line.get(0, A, D); const T = t1 - t0, tau = o.push ?? 0.16, L = line.length, vin = o.v0 ?? Math.max(0, this.v.x * D.x + this.v.z * D.z), E = 1 - Math.exp(-T / tau), v = (L - vin * tau * E) / Math.max(0.02, T - tau * E), far = (t: number) => { const s = Math.max(0, t - t0); return v * s - (v - vin) * tau * (1 - Math.exp(-s / tau)); }, fast = (t: number) => v - (v - vin) * Math.exp(-Math.max(0, t - t0) / tau);
      const place: Place = (t, out) => { if (live) line.set((through as () => THREE.Vector3[])()); line.get(far(t), out, D); if (!live) out.y = this.floor(out.x, out.z, P0.y); return Math.atan2(D.x, D.z); }; this.take(t0, Math.atan2(D.x, D.z), () => place, { melt: o.melt }); this.hold(true); a.anim.carry(o.fade ?? 0.2);
      let y1 = NaN; const d1 = V(), q = V(); if (live) { const was = a.ground, fit = a.feet.fit; this.n++; const mine = this.n; a.ground = (x, z) => { /* the ridge he runs along, wherever on it a foot comes down */ line.get(far(c.t), q, d1); const k = (x - q.x) * d1.x + (z - q.z) * d1.z, m = Math.max(0.25, d1.x * d1.x + d1.z * d1.z); line.get(far(c.t) + k / m, q); return q.y; }; a.feet.fit = 1; c.drives.push(() => { if (this.n !== mine && a.ground !== was) { a.ground = was; a.feet.fit = fit; } }); }
      this.more = (t, dt) => { const s = fast(t); a.loco.speed = Math.hypot(this.v.x, this.v.y, this.v.z) > 0.1 ? s : 0; a.loco.dir = 0; const yaw = a.root.rotation.y, w = Number.isNaN(y1) || dt < 1e-5 ? 0 : wrapPi(yaw - y1) / dt; y1 = yaw; this.tip.set(clamp((s * w) / 9.8, -0.5, 0.5) * 0.75, (o.lean ?? 0.10) + clamp((v - s) * 0.03, -0.1, 0.16)); };
    }); return this;
  }
  /** gone from here, there before the eye catches up: a line of light, what he looked like on the way hanging in the air */
  dash(t0: number, t1: number, to: Spot, o: { move?: Move | string; at?: number; ghosts?: number; bare?: boolean; keep?: number } = {}) {
    const { c, a, g } = this, T = t1 - t0, n = o.ghosts ?? 4, on = t0; t0 += c.shift; let D = 0; const dir = V(), chest = () => a.worldPos('chest', V()); c.at(on, () => {
      a.swivel(a.root.rotation.y); const P = a.root.position.clone(), L = this.spot(to); dir.set(L.x - P.x, 0, L.z - P.z); D = dir.length(); dir.normalize(); const keep = o.keep ?? 0.35, yaw = Math.atan2(dir.x, dir.z); if (!o.bare) leaveLight(g.fx, { chest: chest(), feet: P.clone(), dir: dir.clone(), len: Math.min(D, 6) });
      this.take(t0, yaw, () => (t, out) => { const k = clamp((t - t0) / T), u = lerp(1 - (1 - k) * (1 - k), k, keep); out.copy(P).addScaledVector(dir, u * D); out.y = this.floor(out.x, out.z, P.y); return yaw; }, { melt: 0.05 }); this.hold(false); if (typeof o.move === 'string') a.play(o.move, { root: true, fade: 0.05, at: o.at ?? 0 }); else a.play(o.move ?? RUSH, { root: true, fade: 0.05, at: o.at ?? 0 });
    }); const skins = a.skins.filter((x) => (x as any).isSkinnedMesh && /^(body|hair|face)$/.test(x.name)) as THREE.SkinnedMesh[]; for (let i = 0; i < n; i++) c.at(on + (T * (i + 0.35)) / n, () => { g.fx.ghost(skins, { life: 0.30 + 0.05 * i, i: 1.15, color: '#ffb648', drift: dir.clone().multiplyScalar(0.7) }); });
    c.sfx(on, 'dodge', { v: 0.8 }); if (!o.bare) c.at(t1, () => { arriveLight(g.fx, { chest: chest(), feet: a.root.position.clone(), dir: dir.clone() }); }); return this;
  }
  /** through the air: a throw or a leap, `up` metres over the straight line at its highest. The place is where his feet would be, in the scene */
  fly(t0: number, t1: number, to: [number, number, number] | (() => THREE.Vector3), o: { clip?: string | Clip | Move; at?: number; speed?: number; fade?: number; up?: number; yaw?: number; dead?: boolean; melt?: number; e?: EaseName } = {}) {
    const { c, a } = this, on = t0; t0 += c.shift; t1 += c.shift; c.at(on, () => {
      a.swivel(a.root.rotation.y); const L = typeof to === 'function' ? to() : c.w(...to), P0 = a.root.position, yaw = o.yaw !== undefined ? c.anchor.rotation.y + rad(o.yaw) : Math.atan2(L.x - P0.x, L.z - P0.z), T = t1 - t0, up = o.up ?? 1.5;
      this.take(t0, yaw, (P) => (t, out) => { const k = (t - t0) / T, u = o.e ? ease(o.e, clamp(k)) : k; out.lerpVectors(P, L, Math.max(0, u)); out.y += 4 * up * Math.max(0, k) * (1 - k); return yaw; }, { dead: o.dead, melt: o.melt }); this.hold(false); if (o.clip) { const m = o.clip; a.play(m as any, { root: true, fade: o.fade ?? 0.12, at: o.at ?? 0, speed: o.speed ?? 1 }); }
    }); return this;
  }
  /** anything else that says where he is */ by(t0: number, make: (from: THREE.Vector3) => Place, o: { clip?: string | Clip | Move; at?: number; speed?: number; fade?: number; feet?: boolean; dead?: boolean; melt?: number; yaw?: number } = {}) { const { c, a } = this, on = t0; t0 += c.shift; c.at(on, () => { a.swivel(a.root.rotation.y); this.take(t0, o.yaw !== undefined ? c.anchor.rotation.y + rad(o.yaw) : a.root.rotation.y, make, o); this.hold(o.feet !== false); if (o.clip) a.play(o.clip as any, { root: true, fade: o.fade ?? 0.12, at: o.at ?? 0, speed: o.speed ?? 1 }); }); return this; }
  /** he has hold of something (a place that moves, in the world): his right fist stays on it, the rest of him goes where that takes him. `yaw` in radians, world */
  grip(t0: number, on: () => THREE.Vector3, yaw: () => number, o: { clip?: string | Clip | Move; at?: number; speed?: number; fade?: number; melt?: number } = {}) { const { a } = this, d = V(), h = () => a.worldPos('handR', V(), V(-0.06, 0.02, 0)); return this.by(t0, () => { d.copy(h()).sub(a.root.position); let y0 = a.root.rotation.y; return (_t, out) => { const y = yaw(), k = wrapPi(y - y0), q = h().sub(a.root.position); q.applyAxisAngle(UP, k); d.lerp(q, 0.55); y0 = y; out.copy(on()).sub(d); return y; }; }, { feet: false, melt: 0.07, ...o }); }
  /** let go of him: he stays where he is */ free(t: number) { this.c.at(t, () => this.rest()); return this; }
}

/** the giant's clip is held to the scene: [moment, second of the clip] …, smooth in between. Whoever starts the clip does so at the first of them */
export function clock(c: Cut, m: Giant, ...keys: [number, number][]) {
  const K = keys.map(([t, v]) => [t + c.shift, v]), n = K.length, d = K.slice(1).map((k, i) => (k[1] - K[i][1]) / (k[0] - K[i][0])), s = K.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : (2 * d[i - 1] * d[i]) / Math.max(1e-6, d[i - 1] + d[i]))), at = (t: number) => { let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], u = clamp((t - K[i][0]) / h), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * K[i][1] + (u3 - 2 * u2 + u) * h * s[i] + (3 * u2 - 2 * u3) * K[i + 1][1] + (u3 - u2) * h * s[i + 1]; };
  c.first.push((dt) => { if (dt > 1e-6 && c.t >= K[0][0] && c.t <= K[n - 1][0] + dt) m.speed = clamp((at(c.t) - m.t) / dt, 0, 8); }); return c.at(keys[n - 1][0] + 0.02, () => { m.speed = clamp(s[n - 1], 0.3, 1.5); });
}

/** the blade is out between these moments: its light runs over the ground and over whoever is near; a ribbon follows it in the windows named */
export function edge(c: Cut, g: Game, t0: number, t1: number, o: { len?: number; power?: number; i?: number; r?: number; trail?: [number, number][]; life?: number; draw?: number } = {}) {
  const b = g.blade, a = V(), z = V(), mid = () => { b.ends(a, z); return a.clone().lerp(z, 0.62); }; let on = false; c.at(t0, () => { on = true; b.fill.value = 1.3; b.hot.value = 0; b.show(o.draw ? 0.02 : o.len ?? 1, o.power ?? 1); g.fx.light({ p: mid, color: '#ffb04a', i: o.i ?? 1.5, r: o.r ?? 5.5, life: Math.max(0.1, t1 - t0) + 2, haze: 0.05, curve: () => (on ? 0.9 + 0.1 * Math.sin(c.t * 33) : 0), while: () => on } as any); }); if (o.draw) c.tween(t0, t0 + o.draw, (u) => b.show(u * (o.len ?? 1), (o.power ?? 1) * (1.8 - 0.8 * u)), 'out3');
  c.at(t1, () => { on = false; }); c.clean.push(() => { on = false; }); for (const [x, y] of o.trail ?? []) { let tr: Trail | null = null; c.at(x, () => { tr = g.fx.trail((p, q) => b.ends(p, q), o.life ?? 0.20, '#ffae38', 3); }).at(y, () => { if (tr) tr.on = false; }); c.clean.push(() => { if (tr) tr.on = false; }); } return c;
}

/** the edge goes into something, at `t`: the breath before it, the held frames, what flies, what stays */
export function cutIn(c: Cut, g: Game, t: number, o: { p: () => THREE.Vector3; along: () => THREE.Vector3; /** away from the skin */ out: () => THREE.Vector3; m?: Giant; bone?: string; len?: number; k?: number; big?: boolean; hold?: number; snd?: string; swing?: string | null; /** seconds between the edge going in and the held frames (what flies has opened by then) */ late?: number }) {
  const big = !!o.big, k = o.k ?? 1; if (o.swing !== null) c.sfx(t - 0.10, o.swing ?? 'swing3', { v: 0.9 }); c.at(t, () => {
    const p = o.p(), al = o.along().normalize(), out = o.out().normalize(), W = g.world, y = W ? W.ground(p.x, p.z, p.y + 0.5) : NaN; wound(g.fx, { p, along: al, out, big, k, floor: Number.isFinite(y) ? y : undefined }); if (o.m && o.bone) { o.m.scar(o.bone, p, al, out, o.len ?? 2.2 * k); const w = o.m.glow; w.flash.value = 1; w.at.value.set(p.x, p.y, p.z, 0.9 * k); let f = 0; g.fx.later.push((dt) => { f += dt; w.flash.value = Math.max(0, 1 - f / 0.34); return f > 0.36; }); }
    look.radial.value = big ? 0.16 : 0.08; }); c.tween(t, t + 0.16, (u) => { look.radial.value = (big ? 0.16 : 0.08) * (1 - u); }, 'out'); c.stop(t + (o.late ?? 0.012), o.hold ?? (big ? 0.13 : 0.08)).punch(t, big ? 0.13 : 0.08, big ? 0.6 : 0.4).kick(t, big ? 2.2 : 1.2, big ? 0.6 : 0.4, 22).sfx(t, o.snd ?? 'hit_heavy', { v: big ? 1 : 0.85 }); if (big) c.sfx(t + 0.01, 'impact_big', { v: 0.7 }); return c;
}

/** light on steel: for a tenth of a second the two of them are one star. Sparks go both ways along the edges, his gold, hers nearly white */
export function clang(c: Cut, g: Game, t: number, p: () => THREE.Vector3, o: { /** the way the harder blow was going */ dir?: () => THREE.Vector3; k?: number; big?: boolean; hold?: number; kick?: number; snd?: string | null; cold?: string[] } = {}) {
  const k = o.k ?? 1, big = !!o.big, cold = o.cold ?? ['#fffaf0', '#ffe7b8']; c.at(t, () => {
    const q = p(), d = (o.dir ? o.dir() : V(0, 1, 0)).normalize(), W = g.world, y = W ? W.ground(q.x, q.z, q.y + 0.5) : NaN, floor = Number.isFinite(y) && y > -50 ? y : undefined;
    g.fx.flare({ p: q.clone(), size: 1.5 * k, life: big ? 0.26 : 0.17, color: '#fff0cc', i: 2.3, spikes: 4, streak: 1.5, core: 0.75, near: 0.5 }); if (big) g.fx.flare({ p: q.clone(), style: 'sun', size: 1.7 * k, spikes: 22, life: 0.24, i: 1.5 }); g.fx.warp({ kind: 'ring', p: q.clone(), r: [0.08, (big ? 2.6 : 1.25) * k], life: big ? 0.4 : 0.24, k: big ? 0.8 : 0.45, w: 0.32 }); g.fx.light({ p: q.clone(), color: '#ffe2ae', i: (big ? 3.6 : 2.2) * k, r: big ? 9 : 6, life: big ? 0.3 : 0.18, haze: 0.12, pri: 2 });
    for (const [n, w, col, v] of [[20, 1, GOLD, 12], [13, -1, cold, 9]] as [number, number, string[], number][]) g.fx.burst({ n: Math.round(n * k * (big ? 1.8 : 1)), p: q, r: 0.03, dir: d.clone().multiplyScalar(w).add(V(0, 0.25, 0)).normalize(), cone: 0.55, speed: [2.5, v * Math.sqrt(k)], life: [0.16, 0.62], size: [0.006, 0.015], color: col, bright: 6, spr: 'streak', stretch: 1.25, drag: 2.4, grav: 10, cool: 1, floor });
    g.fx.burst({ n: Math.round(7 * k), p: q, r: 0.06, dir: V(0, 1, 0), cone: 1, speed: [0.4, 2.2], life: [0.5, 1.3], size: [0.010, 0.022], color: GOLD, bright: 3, spr: 'dot', drag: 1.8, grav: 2.4, cool: 1, floor }); if (floor !== undefined && q.y - floor < 2.2) g.fx.dust({ p: V(q.x, floor + 0.05, q.z), r: 0.7 * k, n: Math.round(5 * k), size: 0.30, life: 0.9, dark: '#1a1b26', light: '#6a6a78', alpha: 0.5 }); look.radial.value = big ? 0.13 : 0.06;
  }).tween(t, t + 0.15, (u) => { look.radial.value = (big ? 0.13 : 0.06) * (1 - u); }, 'out').stop(t + 0.018, o.hold ?? (big ? 0.12 : 0.07)).punch(t, big ? 0.11 : 0.06, big ? 0.55 : 0.35).kick(t, (o.kick ?? (big ? 2 : 1.2)), big ? 0.55 : 0.36, 20); if (o.snd !== null) { c.sfx(t, o.snd ?? 'parry', { v: 0.75 + 0.2 * Math.min(1, k) }); if (big) c.sfx(t, 'impact_big', { v: 0.6 }).sfx(t + 0.01, 'clang', { v: 0.7 }); } return c;
}

/** something huge comes down: the ground gives, a wall of dust runs outward, stones as big as heads go up */
export function crash(c: Cut, g: Game, t: number, at: () => THREE.Vector3, r: number, o: { wave?: [number, number]; life?: number; v?: number; shake?: number; hold?: number; near?: () => THREE.Vector3; stones?: number; snd?: string | null; /** as heavy as the giant itself: the ground goes up like a crown; 0..1 = how much light comes up with it */ quake?: number } = {}) {
  const S = o.shake ?? 1; c.at(t, () => { const p = at(), W = g.world, y = W ? W.ground(p.x, p.z, p.y + 3) : NaN; if (Number.isFinite(y) && y > -50) p.y = y; slam(g.fx, p, r, { wave: o.wave ?? [r * 0.5, r * 3.6], life: o.life ?? 0.7, to: o.near?.() }); if (o.quake !== undefined) quake(g.fx, p, r, { warm: o.quake, to: o.near?.() }); g.fx.blast(p, r * 6, 1.1, 26); g.fx.rubble({ p: p.clone().setY(p.y + 0.35), n: o.stones ?? 14, size: [0.07, 0.30], speed: [4, 12], dir: UP, cone: 0.75, r: r * 0.55, heat: 0, life: [2, 3.4] });
    for (let i = 0; i < 9; i++) { const an = (i / 9) * 6.283 + 0.3, d = V(Math.cos(an), 0.28, Math.sin(an)); g.fx.dust({ p: p.clone().addScaledVector(d, r * 0.7), r: r * 0.4, n: 4, size: 0.34 * Math.sqrt(r), life: 1.5, dir: d.multiplyScalar(r * 2.6), dark: '#1a1d27', light: '#5b6373', delay: 0.02 }); } }).kick(t, 3.2 * S, 0.9, 16).stop(t + 0.012, o.hold ?? 0.06); if (o.snd !== null) c.sfx(t, o.snd ?? 'mourner_slam', { v: o.v ?? 1 }).sfx(t + 0.02, 'sub_drop', { v: 0.6 * S }).sfx(t + 0.10, 'rock_fall', { v: 0.5 * S }); return c;
}

/** he runs and lets the blade drag: his hand is held where the point really cuts along the ground, whatever his hips and shoulders do. Play `TRAIL` with it for the fist; end it before he swings */
export function drag(c: Cut, g: Game, a: Actor, t0: number, t1: number, { out = 0.20, inn = 0.08, off = 0.14 } = {}) {
  const pos = V(), rot = new THREE.Quaternion(), d = V(), f = V(), h = V(), B0 = V(-0.408, 0, 0.913), F0 = V(-1, 0, 0), pole = V(-0.5, -0.2, -1), L = 1.34, s0 = c.shift; let on = false;
  c.drives.push(() => {
    const t = c.t - s0, w = Math.min(clamp((t - t0) / inn), clamp((t1 - t) / off)); if (w <= 0) { if (on) { delete a.hands.R; on = false; } return; } on = true;
    a.worldPos('hips', h); a.root.worldToLocal(h); const sway = Math.sin((t - t0) * 9) * 0.02, W = g.world; pos.set(h.x - 0.36, h.y - 0.02 + sway, h.z - 0.20); d.set(-out, 0, -1).normalize(); let y = 0; if (W) { const q = a.root.localToWorld(pos.clone().addScaledVector(d, 1.05)), k = W.ground(q.x, q.z, q.y + 1); if (Number.isFinite(k)) y = k - a.root.position.y; }
    const fall = clamp(pos.y - y - 0.015, 0.2, L * 0.96); d.multiplyScalar(Math.sqrt(L * L - fall * fall)).setY(-fall).normalize(); f.set(-0.25, -1, 0.25).addScaledVector(d, -f.dot(d)).normalize(); basisRot(B0, F0, d, f, rot); a.hands.R = { pos, rot, w, pole };
  }); return c;
}
/** the tip drags along the ground: sparks, and a line that stays hot behind it */
export function scrape(c: Cut, g: Game, t0: number, t1: number, k = 1) {
  const p = V(), q = V(), last = V(); let run = 0; return c.at(t0, () => { g.blade.ends(p, last); run = 0; }).tween(t0, t1, () => {
    g.blade.ends(p, q); const W = g.world, y = W ? W.ground(q.x, q.z, q.y + 1.5) : q.y; if (!Number.isFinite(y)) return; const d = q.distanceTo(last), low = q.y - y; if (d < 1e-4) return; const dir = q.clone().sub(last).setY(0).normalize(); if (low < 0.35) { const at = V(q.x, y + 0.03, q.z); run += d; g.fx.burst({ n: Math.min(9, Math.round(2 + d * 26 * k)), p: at, r: 0.05, dir: dir.clone().multiplyScalar(-0.7).add(UP).normalize(), cone: 0.55, speed: [2, 8.5], life: [0.16, 0.6], size: [0.006, 0.014], color: GOLD, bright: 6, spr: 'streak', stretch: 1.1, drag: 2, grav: 10, cool: 1, floor: y }); g.fx.burst({ n: 1, p: at, r: 0.06, dir: UP, cone: 0.6, speed: [0.3, 1.1], life: [0.5, 1.1], size: [0.05, 0.13], grow: 2.2, color: '#5d6474', add: 0, bright: 1, alpha: 0.35, spr: 'smoke', drag: 1.4, grav: -0.3 }); if (run > 0.62) { run = 0; g.fx.mark({ kind: 'gash', p: at.clone().addScaledVector(dir, -0.35), r: 0.62, yaw: Math.atan2(dir.x, dir.z), life: 5, hot: 2.0, i: 1.2 }); } } last.copy(q);
  }, 'linear');
}

/** the world tears past: lines at the edges, the picture drawn toward its middle */
export function haste(c: Cut, t0: number, t1: number, k = 1) { return c.at(t0, () => { look.lines.value = 0.42 * k; look.linesR.value = 0.34; look.radial.value = 0.14 * k; }).tween(t0, t1, (u) => { look.lines.value = 0.42 * k * (1 - u * u); look.radial.value = 0.14 * k * (1 - u); }, 'linear').at(t1, () => { look.lines.value = 0; look.radial.value = 0; }); }
export { sstep };
