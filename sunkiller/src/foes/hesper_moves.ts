// What Hesper does with two and a half metres of lance. The big swings are motion capture (tools/anim/acting.py, DUEL): a bat, a golf
// club, an axe, all swung by people who meant it. The rest is drawn here: how she stands with it, how she meets a blow, the thrusts.
import type { Move } from '../anim/pose';

/** side on, low, the point at your throat. She could stand like this all day */
export const GUARD: Move = { loop: true, alive: 1.0, drag: 0.06, keys: [
  { t: 0, p: [0, -0.15, -0.02], r: [4, -46, 0], c: [6, -30, 0], h: [0, 0, 0], R: ['w', -0.17, 0.94, -0.14, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.40, 8], fr: [0.16, -0.36, 66] },
  { t: 1.6, p: [0, -0.17, 0.01], r: [5, -46, 0], c: [7, -30, 0], h: [1, 0, 0], R: ['w', -0.17, 0.92, -0.12, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.40, 8], fr: [0.16, -0.36, 66] },
  { t: 3.2, p: [0, -0.15, -0.02], r: [4, -46, 0], c: [6, -30, 0], h: [0, 0, 0], R: ['w', -0.17, 0.94, -0.14, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.40, 8], fr: [0.16, -0.36, 66] }] };
/** a thrust with the whole body behind it: back foot, hip, shoulder, hand. The point arrives at 0.42 */
export const THRUST: Move = { alive: 0.4, drag: 0.05, keys: [
  { t: 0, p: [0, -0.15, -0.02], r: [4, -46, 0], c: [6, -30, 0], h: [0, 0, 0], R: ['w', -0.17, 0.94, -0.14, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.40, 8], fr: [0.16, -0.36, 66] },
  { t: 0.26, p: [0, -0.20, -0.16], r: [2, -62, 0], c: [2, -48, 0], h: [2, 0, 0], R: ['w', -0.20, 1.02, -0.46, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.36, 8, 0.05], fr: [0.16, -0.36, 66] },
  { t: 0.42, p: [0, -0.33, 0.46], r: [16, -10, 0], c: [14, 16, 0], h: [-6, 0, 0], R: ['w', -0.06, 1.06, 0.92, 'dddfff/i', 'grip', 'bo'], fl: [0.10, 0.94, 4], fr: [0.16, -0.36, 56, 0, 30], e: 'fast' },
  { t: 0.56, p: [0, -0.34, 0.50], r: [17, -6, 0], c: [15, 20, 0], h: [-6, 0, 0], R: ['w', -0.05, 1.05, 0.98, 'dddfff/i', 'grip', 'bo'], fl: [0.10, 0.94, 4], fr: [0.16, -0.36, 54, 0, 34] },
  { t: 0.92, p: [0, -0.18, 0.10], r: [5, -40, 0], c: [7, -24, 0], h: [0, 0, 0], R: ['w', -0.16, 0.96, 0.06, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.52, 8, 0.04], fr: [0.16, -0.32, 62] },
  { t: 1.15, p: [0, -0.15, 0.06], r: [4, -46, 0], c: [6, -30, 0], h: [0, 0, 0], R: ['w', -0.17, 0.94, -0.06, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.48, 8], fr: [0.16, -0.28, 66] }] };
/** the shaft held across over her head, both hands wide, a blow coming down on it */
export const BAR: Move = { alive: 0.5, drag: 0.05, keys: [
  { t: 0, p: [0, -0.15, -0.02], r: [4, -46, 0], c: [6, -30, 0], h: [0, 0, 0], R: ['w', -0.17, 0.94, -0.14, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.40, 8], fr: [0.16, -0.36, 66] },
  { t: 0.20, p: [0, -0.24, -0.08], r: [2, -16, 0], c: [-4, -6, 0], h: [-14, 0, 0], R: ['w', -0.40, 1.60, 0.28, 'uui/f', 'grip', 'do'], fl: [0.13, 0.36, 10], fr: [0.17, -0.34, 40], e: 'fast' },
  { t: 0.42, p: [0, -0.40, -0.10], r: [6, -14, 0], c: [2, -5, 0], h: [-20, 0, 0], R: ['w', -0.40, 1.38, 0.26, 'uui/f', 'grip', 'do'], fl: [0.14, 0.40, 10], fr: [0.18, -0.38, 40] },
  { t: 0.90, p: [0, -0.34, -0.10], r: [5, -14, 0], c: [0, -5, 0], h: [-18, 0, 0], R: ['w', -0.40, 1.46, 0.26, 'uui/f', 'grip', 'do'], fl: [0.14, 0.40, 10], fr: [0.18, -0.38, 40] }] };
/** the staff at rest beside her; she lets it fall, once, and the stone rings; then it comes down into her hands and is pointing at you. The butt strikes at 0.42, the point is there at 1.28 */
export const WAKES: Move = { alive: 0.8, drag: 0.05, keys: [
  { t: 0, p: [0, -0.01, 0], r: [0, -8, 0], c: [0, -6, 0], h: [0, 4, 0], R: ['w', -0.32, 1.12, 0.18, 'ffu/i', 'grip', 'bo'], L: ['b', 0.10, 0.02, 0.02, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 10], fr: [0.12, -0.02, 14] },
  { t: 0.24, p: [0, 0.0, 0], r: [-1, -10, 0], c: [-3, -8, 0], h: [2, 5, 0], R: ['w', -0.33, 1.30, 0.20, 'ffu/i', 'grip', 'bo'], L: ['b', 0.10, 0.02, 0.02, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 10], fr: [0.12, -0.02, 14] },
  { t: 0.42, p: [0, -0.035, 0.01], r: [3, -8, 0], c: [4, -5, 0], h: [4, 4, 0], R: ['w', -0.32, 1.06, 0.20, 'ffu/i', 'grip', 'bo'], L: ['b', 0.12, 0.03, 0.03, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 10], fr: [0.12, -0.02, 14], e: 'fast' },
  { t: 0.72, p: [0, -0.03, 0.01], r: [2, -12, 0], c: [3, -8, 0], h: [2, 4, 0], R: ['w', -0.32, 1.09, 0.18, 'ffu/i', 'grip', 'bo'], L: ['b', 0.12, 0.03, 0.03, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 10], fr: [0.12, -0.02, 14] },
  { t: 1.02, p: [0, -0.10, -0.06], r: [2, -34, 0], c: [2, -24, 0], h: [1, 2, 0], R: ['w', -0.34, 1.26, 0.02, 'f/i', 'grip', 'bo'], fl: [0.10, 0.20, 9, 0.05], fr: [0.16, -0.20, 40] },
  { t: 1.28, p: [0, -0.18, 0.00], r: [6, -46, 0], c: [8, -30, 0], h: [0, 0, 0], R: ['w', -0.17, 0.92, -0.12, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.42, 8], fr: [0.16, -0.34, 66], e: 'fast' },
  { t: 1.62, p: [0, -0.15, -0.02], r: [4, -46, 0], c: [6, -30, 0], h: [0, 0, 0], R: ['w', -0.17, 0.94, -0.14, 'dddff/i', 'grip', 'bo'], fl: [0.10, 0.40, 8], fr: [0.16, -0.36, 66] }] };
