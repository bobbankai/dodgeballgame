// The end of the prologue. A boy borrows a little warmth from the sun for his sister, and cannot let go.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Sunstair } from '../world/sunstair';
import type { Kids } from './lastlight';
import { post, staff } from './lastlight';
import { CelMaterial } from '../render/cel';
import { V, blow, calm, clasp, faceOf, mist, open, palm, reach, stand, stroll, touch, track, weep } from './kit';
import type { Move } from '../anim/pose';
import { Bead, LETTERS, type Letter } from '../chars/beads';
import { look } from '../render/post';
import { clamp, ease, lerp } from '../core/math';


// ─────────────────────────────────────────── the sun ───────────────────────────────────────────

/** one says hello to the sun the way one was brought up to: straight, heels together, and down. Then the difficult part */
export const BOW: Move = { alive: 0.8, drag: 0.07, keys: [
  { t: 0, p: [0, 0, 0], r: [0, 0, 0], c: [2, 8, 0], h: [-10, 10, 0], L: ['b', 0.22, -0.02, 0.05, 'd/b', 'relax', 'b'], R: ['b', 0.20, -0.03, 0.04, 'd/i', 'relax', 'b'], fl: [0.09, 0.02, 6], fr: [0.09, -0.02, 8] },
  { t: 0.5, p: [0, 0.006, 0], r: [-2, 0, 0], c: [-6, 0, 0], h: [-16, 0, 0], L: ['b', 0.17, -0.07, 0.00, 'd/i', 'flat', 'b'], R: ['b', 0.17, -0.07, 0.00, 'd/i', 'flat', 'b'], fl: [0.07, 0, 8], fr: [0.07, 0, 8] },
  { t: 1.05, p: [0, -0.01, -0.075], r: [29, 0, 0], c: [44, 0, 0], h: [54, 0, 0], L: ['b', 0.17, -0.09, 0.10, 'd/i', 'flat', 'b'], R: ['b', 0.17, -0.09, 0.10, 'd/i', 'flat', 'b'], fl: [0.07, 0, 8], fr: [0.07, 0, 8] },
  { t: 1.62, p: [0, -0.01, -0.08], r: [30, 0, 0], c: [46, 0, 0], h: [50, 0, 0], L: ['b', 0.17, -0.09, 0.10, 'd/i', 'flat', 'b'], R: ['b', 0.17, -0.09, 0.10, 'd/i', 'flat', 'b'], fl: [0.07, 0, 8], fr: [0.07, 0, 8] },
  { t: 2.2, p: [0, 0.004, 0], r: [-1, 0, 0], c: [-2, 0, 0], h: [-20, 0, 3], L: ['b', 0.14, 0.00, 0.13, 'fi/d', 'relax', 'do'], R: ['b', 0.14, -0.01, 0.13, 'fi/d', 'relax', 'do'], fl: [0.07, 0, 8], fr: [0.07, 0, 8] },
  { t: 2.75, p: [0, 0, 0], r: [1, 0, 0], c: [5, 0, 0], h: [-6, 3, 7], L: ['b', 0.045, 0.07, 0.19, 'i/b', 'cup', 'do'], R: ['b', 0.035, 0.05, 0.20, 'i/b', 'cup', 'do'], fl: [0.07, 0, 8], fr: [0.08, 0, 10] },
  { t: 3.5, p: [0, 0, 0], r: [1, 0, 0], c: [4, -2, 0], h: [-15, -2, 5], L: ['b', 0.040, 0.08, 0.19, 'i/b', 'cup', 'do'], R: ['b', 0.040, 0.06, 0.20, 'i/b', 'cup', 'do'], fl: [0.07, 0, 8], fr: [0.08, 0, 10] },
  { t: 4.05, p: [0.01, 0, 0], r: [0, 9, 0], c: [3, 27, 2], h: [4, 44, 5], L: ['c', 0.30, -0.20, 0.17, 'of/u', 'open', 'do'], R: ['b', 0.06, 0.07, 0.18, 'i/b', 'cup', 'do'], fl: [0.08, 0, 14], fr: [0.08, 0, 6] },
  { t: 4.8, p: [0.01, 0, 0], r: [0, 9, 0], c: [3, 28, 2], h: [5, 45, 7], L: ['c', 0.31, -0.21, 0.17, 'of/u', 'open', 'do'], R: ['b', 0.06, 0.07, 0.18, 'i/b', 'cup', 'do'], fl: [0.08, 0, 14], fr: [0.08, 0, 6] },
  { t: 5.4, p: [0, 0, 0], r: [0, 0, 0], c: [0, -3, 0], h: [-15, 0, 8], L: ['b', 0.19, -0.02, 0.07, 'd/b', 'relax', 'b'], R: ['c', 0.03, 0.02, 0.30, 'fu/i', 'pinch', 'do'], fl: [0.07, 0, 8], fr: [0.07, 0, 8] },
  { t: 6.3, p: [0, 0, 0], r: [0, 0, 0], c: [-1, -1, 0], h: [-19, 2, 11], L: ['b', 0.19, -0.02, 0.07, 'd/b', 'relax', 'b'], R: ['c', 0.02, 0.05, 0.31, 'u/i', 'pinch', 'do'], fl: [0.07, 0, 8], fr: [0.07, 0, 8] },
  { t: 7.0, p: [0, 0, 0], r: [0, 0, 0], c: [2, 4, 0], h: [-12, 4, 2], L: ['b', 0.22, 0.00, 0.05, 'd/b', 'relax', 'b'], R: ['b', 0.20, -0.02, 0.05, 'd/i', 'relax', 'b'], fl: [0.07, 0, 8], fr: [0.07, 0, 8] }] };
/** a hand laid on something enormous; the rest of him leaning after it */
export const HOLDON: Move = { loop: true, alive: 0.9, drag: 0.06, keys: [
  { t: 0, p: [0, -0.02, 0.03], r: [3, -4, 0], c: [7, 8, 0], h: [-4, 6, 3], L: ['b', 0.26, 0.00, 0.02, 'd/b', 'relax', 'b'], R: ['c', 0.06, 0.08, 0.44, 'u/f', 'flat', 'do'], fl: [0.10, 0.12, 4], fr: [0.11, -0.12, 14, 0, 8] },
  { t: 2.0, p: [0, -0.014, 0.04], r: [4, -4, 0], c: [9, 8, 0], h: [-6, 6, 4], L: ['b', 0.26, 0.00, 0.02, 'd/b', 'relax', 'b'], R: ['c', 0.06, 0.08, 0.44, 'u/f', 'flat', 'do'], fl: [0.10, 0.12, 4], fr: [0.11, -0.12, 14, 0, 10] },
  { t: 4.0, p: [0, -0.02, 0.03], r: [3, -4, 0], c: [7, 8, 0], h: [-4, 6, 3], L: ['b', 0.26, 0.00, 0.02, 'd/b', 'relax', 'b'], R: ['c', 0.06, 0.08, 0.44, 'u/f', 'flat', 'do'], fl: [0.10, 0.12, 4], fr: [0.11, -0.12, 14, 0, 8] }] };
/** warmth arriving all at once in someone who has been cold for eleven days: up on her toes, two giggles, and then her own fingers, all ten of them */
export const TICKLE: Move = { alive: 0.8, drag: 0.05, keys: [
  { t: 0, p: [0, 0, 0], r: [0, 0, 0], c: [3, 0, 0], h: [-6, -6, 0], L: ['b', 0.20, -0.03, 0.05, 'd/i', 'relax', 'b'], R: ['b', 0.24, 0.02, 0.06, 'd/i', 'relax', 'b'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] },
  { t: 0.18, e: 'fast', p: [0, 0.035, -0.01], r: [-3, 0, -3], c: [-9, -4, -6], h: [8, -6, 8], L: ['c', 0.15, -0.14, 0.17, 'fu/i', 'spread', 'do'], R: ['b', 0.24, 0.03, 0.06, 'd/i', 'relax', 'b'], fl: [0.09, 0.02, 8, 0, 26], fr: [0.09, -0.02, 8, 0, 28], sl: [14, 0], sr: [14, 0] },
  { t: 0.55, p: [0, -0.035, 0], r: [4, 0, 2], c: [17, 3, 3], h: [20, -4, -7], L: ['c', 0.05, -0.02, 0.15, 'u/i', 'cup', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8], sl: [12, 0], sr: [12, 0] },
  { t: 0.76, p: [0, -0.02, 0], r: [3, 0, 2], c: [11, 3, 3], h: [12, -5, -7], L: ['c', 0.05, -0.02, 0.15, 'u/i', 'cup', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8], sl: [9, 0], sr: [9, 0] },
  { t: 0.98, p: [0, -0.035, 0], r: [4, 0, 2], c: [18, 3, 3], h: [20, -5, -7], L: ['c', 0.05, -0.02, 0.15, 'u/i', 'cup', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8], sl: [12, 0], sr: [12, 0] },
  { t: 1.25, p: [0, -0.015, 0], r: [2, 0, 1], c: [9, 3, 2], h: [8, -5, -5], L: ['c', 0.06, -0.03, 0.17, 'u/i', 'cup', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8], sl: [5, 0], sr: [5, 0] },
  { t: 1.85, p: [0, 0, 0], r: [0, 0, 0], c: [2, 5, 0], h: [6, 8, -4], L: ['h', 0.07, -0.07, 0.24, 'u/b', 'spread', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] },
  { t: 2.25, p: [0, 0, 0], r: [0, 0, 0], c: [2, 5, 0], h: [6, 8, -4], L: ['h', 0.07, -0.07, 0.24, 'u/b', 'cup', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] },
  { t: 2.6, p: [0, 0, 0], r: [0, 0, 0], c: [1, 5, 0], h: [5, 8, -3], L: ['h', 0.07, -0.06, 0.24, 'u/b', 'spread', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] },
  { t: 2.9, p: [0, 0, 0], r: [0, 0, 0], c: [1, 5, 0], h: [5, 7, -2], L: ['h', 0.07, -0.06, 0.24, 'u/b', 'cup', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] },
  { t: 3.2, p: [0, 0.004, 0], r: [0, 0, 0], c: [0, 5, 0], h: [3, 7, 0], L: ['h', 0.08, -0.05, 0.25, 'u/b', 'spread', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] },
  { t: 3.8, p: [0, 0.004, 0], r: [0, 0, 0], c: [-2, 3, 0], h: [0, 5, 3], L: ['h', 0.09, -0.05, 0.25, 'u/f', 'spread', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] },
  { t: 5.0, p: [0, 0, 0], r: [0, 0, 0], c: [0, -4, 0], h: [-10, -26, 3], L: ['c', 0.14, -0.10, 0.22, 'fu/i', 'open', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] },
  { t: 7.0, p: [0, 0, 0], r: [0, 0, 0], c: [0, -4, 0], h: [-10, -26, 3], L: ['c', 0.14, -0.10, 0.22, 'fu/i', 'open', 'do'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] }] };
/** "let go": all of her weight on his hand, and it isn't enough */
export const TUG: Move = { alive: 0.9, drag: 0.06, keys: [
  { t: 0, p: [0, 0, 0], r: [0, 0, 0], c: [3, -4, 0], h: [-4, -14, 0], L: ['c', 0.14, -0.10, 0.22, 'fu/i', 'open', 'do'], R: ['b', 0.24, 0.02, 0.08, 'd/i', 'relax', 'b'], fl: [0.09, 0.02, 8], fr: [0.09, -0.02, 8] },
  { t: 0.5, p: [0, -0.01, -0.03], r: [-2, -4, 0], c: [2, -10, 0], h: [-8, -20, 4], L: ['c', 0.12, -0.12, 0.20, 'fu/i', 'cup', 'do'], fl: [0.10, 0.04, 4], fr: [0.10, -0.12, 18] },
  { t: 1.4, p: [0, -0.05, -0.11], r: [-13, -8, 0], c: [-13, -14, 0], h: [-6, -28, 4], L: ['c', 0.02, -0.18, 0.24, 'fi/d', 'grip', 'do'], fl: [0.10, 0.10, 0], fr: [0.11, -0.24, 24] },
  { t: 1.75, p: [0, -0.03, -0.06], r: [-7, -8, 0], c: [-5, -14, 0], h: [-6, -28, 4], L: ['c', 0.02, -0.18, 0.24, 'fi/d', 'grip', 'do'], fl: [0.10, 0.10, 0], fr: [0.11, -0.24, 24] },
  { t: 2.15, p: [0, -0.08, -0.16], r: [-18, -8, 0], c: [-19, -14, 0], h: [-8, -30, 6], L: ['c', 0.02, -0.18, 0.24, 'fi/d', 'grip', 'do'], fl: [0.10, 0.10, 0], fr: [0.11, -0.24, 24] },
  { t: 3.2, p: [0, -0.06, -0.13], r: [-14, -8, 0], c: [-14, -14, 0], h: [-6, -30, 6], L: ['c', 0.02, -0.18, 0.24, 'fi/d', 'grip', 'do'], fl: [0.10, 0.10, 0], fr: [0.11, -0.24, 24] }] };
/** it has him: a look, a tug, both hands, and all of his weight, twice */
export const STUCK: Move = { alive: 0.8, drag: 0.05, keys: [
  { t: 0, p: [0, -0.02, 0.03], r: [3, -4, 0], c: [7, 8, 0], h: [-4, 6, 3], L: ['b', 0.26, 0.00, 0.02, 'd/b', 'relax', 'b'], R: ['c', 0.06, 0.08, 0.44, 'u/f', 'flat', 'do'], fl: [0.10, 0.12, 4], fr: [0.11, -0.12, 14, 0, 8] },
  { t: 0.35, e: 'fast', p: [0, -0.03, -0.04], r: [-6, -4, 0], c: [-8, 4, 0], h: [4, -8, 0], L: ['b', 0.28, 0.08, 0.10, 'fd/i', 'spread', 'ob'], R: ['c', 0.06, 0.08, 0.46, 'u/f', 'flat', 'do'], fl: [0.12, 0.16, 4], fr: [0.12, -0.10, 14] },
  { t: 0.75, p: [0, -0.03, 0], r: [0, -4, 0], c: [4, -6, 0], h: [10, -12, 0], L: ['c', 0.02, -0.02, 0.34, 'fi/d', 'grip', 'do'], R: ['c', 0.06, 0.08, 0.44, 'u/f', 'flat', 'do'], fl: [0.12, 0.22, 4], fr: [0.13, -0.08, 14] },
  { t: 1.15, e: 'fast', p: [0, -0.12, -0.17], r: [-20, -4, 0], c: [-26, -4, 0], h: [-16, -6, 0], L: ['c', 0.02, -0.02, 0.36, 'fi/d', 'grip', 'do'], R: ['c', 0.06, 0.10, 0.47, 'u/f', 'flat', 'do'], fl: [0.12, 0.26, 4, 0, -8], fr: [0.13, -0.02, 14] },
  { t: 1.75, p: [0, -0.05, -0.06], r: [-6, -4, 0], c: [2, -6, 0], h: [16, -10, 0], L: ['c', 0.02, -0.02, 0.35, 'fi/d', 'grip', 'do'], R: ['c', 0.06, 0.08, 0.44, 'u/f', 'flat', 'do'], fl: [0.12, 0.26, 4], fr: [0.13, -0.02, 14] },
  { t: 2.2, e: 'fast', p: [0, -0.15, -0.21], r: [-25, -2, 0], c: [-32, 0, 4], h: [-24, 8, 6], L: ['c', 0.02, -0.02, 0.36, 'fi/d', 'grip', 'do'], R: ['c', 0.06, 0.10, 0.47, 'u/f', 'flat', 'do'], fl: [0.12, 0.28, 4, 0, -10], fr: [0.13, 0.02, 14] },
  { t: 3.0, p: [0, -0.13, -0.18], r: [-21, -2, 0], c: [-26, 0, 4], h: [-16, 12, 6], L: ['c', 0.02, -0.02, 0.36, 'fi/d', 'grip', 'do'], R: ['c', 0.06, 0.10, 0.47, 'u/f', 'flat', 'do'], fl: [0.12, 0.28, 4, 0, -8], fr: [0.13, 0.02, 14] },
  { t: 3.8, p: [0, -0.07, -0.10], r: [-10, 0, 0], c: [-8, 10, 2], h: [0, 24, 4], L: ['c', 0.03, -0.02, 0.35, 'fi/d', 'grip', 'do'], R: ['c', 0.06, 0.08, 0.45, 'u/f', 'flat', 'do'], fl: [0.12, 0.26, 4], fr: [0.13, 0, 14] },
  { t: 12, p: [0, -0.06, -0.09], r: [-9, 0, 0], c: [-7, 12, 2], h: [4, 30, 4], L: ['c', 0.03, -0.02, 0.35, 'fi/d', 'grip', 'do'], R: ['c', 0.06, 0.08, 0.45, 'u/f', 'flat', 'do'], fl: [0.12, 0.26, 4], fr: [0.13, 0, 14] }] };
/** she has made up her mind. A hand on the sun, up on her toes; she looks at him all the while. Then both arms, and everything she has */
export const INSTEAD: Move = { alive: 0.8, drag: 0.06, keys: [
  { t: 0, p: [0, -0.02, -0.04], r: [-4, -4, 0], c: [4, -8, 0], h: [6, -10, 0], L: ['c', 0.08, -0.06, 0.14, 'u/i', 'cup', 'do'], R: ['c', 0.08, -0.08, 0.14, 'u/i', 'cup', 'do'], fl: [0.10, 0.08, 4], fr: [0.11, -0.14, 18] },
  { t: 0.9, p: [0, -0.01, 0], r: [0, 0, 0], c: [2, 0, 0], h: [0, 0, 0], L: ['c', 0.08, -0.06, 0.16, 'u/i', 'cup', 'do'], R: ['c', 0.08, -0.08, 0.14, 'u/i', 'cup', 'do'], fl: [0.09, 0.04, 6], fr: [0.09, -0.04, 10] },
  { t: 1.9, p: [0, 0.03, 0.05], r: [3, -6, 0], c: [6, -10, 0], h: [-4, -20, 0], L: ['c', 0.02, 0.14, 0.42, 'u/f', 'flat', 'do'], R: ['c', 0.10, -0.12, 0.16, 'fu/i', 'relax', 'do'], fl: [0.08, 0.06, 6, 0, 20], fr: [0.09, -0.03, 10, 0, 24] },
  { t: 3.0, p: [0, 0.03, 0.05], r: [3, -10, 0], c: [4, -20, 0], h: [-10, -52, 6], L: ['c', 0.10, 0.12, 0.40, 'u/f', 'flat', 'do'], R: ['c', 0.16, -0.06, 0.20, 'fu/i', 'open', 'do'], fl: [0.08, 0.06, 6, 0, 18], fr: [0.09, -0.03, 10, 0, 22] },
  { t: 4.75, p: [0, 0.03, 0.05], r: [3, -10, 0], c: [4, -22, 0], h: [-12, -56, 9], L: ['c', 0.10, 0.12, 0.40, 'u/f', 'flat', 'do'], R: ['c', 0.16, -0.06, 0.20, 'fu/i', 'open', 'do'], fl: [0.08, 0.06, 6, 0, 18], fr: [0.09, -0.03, 10, 0, 22] },
  { t: 5.05, p: [0, -0.03, 0], r: [4, -40, 0], c: [10, -80, 0], h: [6, -96, 0], L: ['c', 0.14, -0.02, 0.14, 'u/f', 'flat', 'do'], R: ['c', 0.10, -0.02, 0.12, 'u/f', 'flat', 'do'], fl: [0.11, 0.10, -30], fr: [0.10, -0.12, -40] },
  { t: 5.25, e: 'fast', p: [0, -0.04, -0.06], r: [14, -90, 0], c: [26, -130, 0], h: [10, -140, 0], L: ['c', 0.10, 0.04, 0.46, 'u/f', 'flat', 'do'], R: ['c', 0.10, 0.04, 0.46, 'u/f', 'flat', 'do'], fl: [0.02, 0.10, -90], fr: [0.16, -0.16, -120, 0, 20] },
  { t: 5.8, p: [0, 0.02, -0.02], r: [0, -150, 0], c: [2, -165, 0], h: [-4, -172, 0], L: ['c', 0.20, 0.06, 0.40, 'f/d', 'spread', 'do'], R: ['c', 0.16, 0.10, 0.44, 'f/d', 'spread', 'do'], fl: [-0.06, -0.06, -160, 0.02, 30], fr: [0.02, 0.05, -170, 0.03, 34] }] };
/** the light has her, and holds her up. One hand still out to him */
export const TAKEN: Move = { alive: 1.4, drag: 0.10, step: false, keys: [
  { t: 0, p: [0, 0.03, 0], r: [-2, 0, 0], c: [2, 0, 0], h: [0, 0, 0], L: ['c', 0.18, 0.06, 0.42, 'f/d', 'spread', 'do'], R: ['c', 0.14, 0.10, 0.46, 'f/d', 'spread', 'do'], fl: [0.08, 0.02, 8, 0.04, 34], fr: [0.09, -0.02, 10, 0.05, 40] },
  { t: 0.7, p: [0, 0.16, 0], r: [-10, 0, 3], c: [-14, 4, 4], h: [-4, 0, 0], L: ['c', 0.40, 0.14, 0.20, 'of/d', 'spread', 'b'], R: ['c', 0.12, 0.12, 0.47, 'f/d', 'spread', 'do'], fl: [0.08, 0.08, 8, 0.18, 44], fr: [0.10, -0.06, 10, 0.16, 52] },
  { t: 1.8, p: [0, 0.32, 0], r: [-13, 0, 4], c: [-20, 6, 5], h: [-8, -4, 4], L: ['c', 0.44, 0.20, 0.06, 'ou/f', 'open', 'b'], R: ['c', 0.14, 0.12, 0.46, 'f/d', 'open', 'do'], fl: [0.08, 0.12, 8, 0.32, 48], fr: [0.10, -0.10, 10, 0.28, 58] },
  { t: 3.6, p: [0, 0.46, 0], r: [-15, 0, 4], c: [-26, 8, 5], h: [-24, -4, 4], L: ['c', 0.45, 0.24, 0.02, 'ou/f', 'relax', 'b'], R: ['c', 0.24, 0.10, 0.40, 'f/d', 'relax', 'do'], fl: [0.08, 0.10, 8, 0.46, 50], fr: [0.10, -0.12, 10, 0.42, 62] },
  { t: 9, p: [0, 0.60, 0], r: [-17, 0, 4], c: [-30, 8, 5], h: [-34, -4, 4], L: ['c', 0.45, 0.26, 0.00, 'ou/f', 'relax', 'b'], R: ['c', 0.36, 0.10, 0.26, 'fo/d', 'relax', 'do'], fl: [0.08, 0.10, 8, 0.60, 52], fr: [0.10, -0.12, 10, 0.56, 64] }] };
/** on the stone, up on one arm, the other as long as he can make it */
export const REACHES: Move = { alive: 0.9, drag: 0.06, step: false, keys: [
  { t: 0, p: [0, -0.86, 0], r: [-66, 0, 0], c: [-52, 0, 0], h: [-22, 0, 0], L: ['c', 0.34, -0.04, 0.20, 'of/d', 'relax', 'do'], R: ['w', -0.36, 0.05, -0.30, 'ob/d', 'spread', 'b'], fl: [0.15, 0.66, 10], fr: [0.17, 0.50, -8] },
  { t: 0.42, e: 'fast', p: [0, -0.85, 0.02], r: [-32, 0, 0], c: [-8, 16, 0], h: [-2, 2, 0], L: ['c', 0.06, 0.10, 0.47, 'f/d', 'spread', 'do'], R: ['w', -0.32, 0.05, -0.26, 'ob/d', 'spread', 'b'], fl: [0.15, 0.62, 10], fr: [0.17, 0.42, -8] },
  { t: 1.1, p: [0, -0.84, 0.05], r: [-24, 0, 0], c: [4, 20, 0], h: [-6, 0, 0], L: ['c', 0.04, 0.12, 0.49, 'f/d', 'spread', 'do'], R: ['w', -0.32, 0.05, -0.24, 'ob/d', 'spread', 'b'], fl: [0.15, 0.60, 10], fr: [0.17, 0.40, -8] },
  { t: 1.7, p: [0, -0.84, 0.03], r: [-27, 0, 0], c: [0, 18, 0], h: [-6, 0, 0], L: ['c', 0.05, 0.11, 0.48, 'f/d', 'open', 'do'], R: ['w', -0.32, 0.05, -0.24, 'ob/d', 'spread', 'b'], fl: [0.15, 0.60, 10], fr: [0.17, 0.40, -8] },
  { t: 2.3, p: [0, -0.84, 0.06], r: [-22, 0, 0], c: [7, 21, 0], h: [-8, 0, 0], L: ['c', 0.04, 0.13, 0.49, 'f/d', 'spread', 'do'], R: ['w', -0.32, 0.05, -0.24, 'ob/d', 'spread', 'b'], fl: [0.15, 0.60, 10], fr: [0.17, 0.40, -8] },
  { t: 9, p: [0, -0.84, 0.05], r: [-24, 0, 0], c: [4, 20, 0], h: [-8, 0, 0], L: ['c', 0.05, 0.10, 0.48, 'f/d', 'open', 'do'], R: ['w', -0.32, 0.05, -0.24, 'ob/d', 'spread', 'b'], fl: [0.15, 0.60, 10], fr: [0.17, 0.40, -8] }] };
/** an arm across his eyes; and what comes down on it. It lands at 0.90 s */ export const CINDER_AT = 0.90;
export const CINDER: Move = { alive: 0.5, drag: 0.05, step: false, keys: [
  { t: 0, p: [0, -0.84, 0.05], r: [-24, 0, 0], c: [4, 20, 0], h: [-8, 0, 0], L: ['c', 0.10, 0.02, 0.44, 'f/d', 'open', 'do'], R: ['w', -0.32, 0.05, -0.24, 'ob/d', 'spread', 'b'], fl: [0.15, 0.60, 10], fr: [0.17, 0.40, -8] },
  { t: 0.36, p: [0, -0.85, 0], r: [-34, 0, 0], c: [-18, -4, 0], h: [14, 14, 0], L: ['w', 0.34, 0.05, -0.28, 'ob/d', 'spread', 'b'], R: ['h', -0.03, 0.05, 0.25, 'ui/f', 'spread', 'do'], fl: [0.15, 0.58, 10], fr: [0.17, 0.40, -8] },
  { t: 0.86, p: [0, -0.85, 0], r: [-36, 0, 0], c: [-22, -4, 0], h: [16, 16, 0], L: ['w', 0.34, 0.05, -0.28, 'ob/d', 'spread', 'b'], R: ['h', -0.04, 0.05, 0.24, 'ui/f', 'spread', 'do'], fl: [0.15, 0.56, 10], fr: [0.17, 0.42, -8] },
  { t: 0.98, e: 'fast', p: [0, -0.86, -0.03], r: [-56, 0, 0], c: [-54, -26, 6], h: [-46, -20, 0], L: ['w', 0.36, 0.05, -0.34, 'ob/d', 'spread', 'b'], R: ['c', 0.46, 0.12, 0.14, 'ou/f', 'spread', 'ob'], fl: [0.16, 0.60, 14, 0.06, 10], fr: [0.18, 0.44, -8, 0.05, 6] },
  { t: 1.35, p: [0, -0.87, -0.03], r: [-60, 0, 0], c: [-50, -20, 4], h: [-38, -24, 0], L: ['c', 0.22, -0.04, 0.24, 'fi/i', 'spread', 'do'], R: ['c', 0.36, 0.02, 0.24, 'fu/i', 'claw', 'do'], fl: [0.16, 0.52, 14], fr: [0.18, 0.36, -8] },
  { t: 1.75, p: [0, -0.86, 0], r: [-38, 0, 0], c: [8, -10, 0], h: [36, -16, 0], L: ['b', -0.06, 0.24, 0.16, 'i/b', 'grip', 'do'], R: ['b', 0.02, 0.20, 0.22, 'iu/b', 'claw', 'do'], fl: [0.15, 0.46, 10], fr: [0.16, 0.36, -8] },
  { t: 2.4, p: [0, -0.86, 0], r: [-34, 0, 0], c: [22, -12, 0], h: [50, -14, 4], L: ['b', -0.06, 0.24, 0.16, 'i/b', 'grip', 'do'], R: ['b', 0.02, 0.20, 0.20, 'iu/b', 'claw', 'do'], fl: [0.15, 0.44, 10], fr: [0.16, 0.36, -8] },
  { t: 4, p: [0, -0.86, 0], r: [-34, 0, 0], c: [24, -12, 0], h: [52, -14, 4], L: ['b', -0.06, 0.24, 0.16, 'i/b', 'grip', 'do'], R: ['b', 0.02, 0.20, 0.20, 'iu/b', 'claw', 'do'], fl: [0.15, 0.44, 10], fr: [0.16, 0.36, -8] }] };
/** afterwards. On his knees, the arm held against him like something that is not his; and at last he looks */
export const ALONE: Move = { alive: 1.0, drag: 0.09, step: false, keys: [
  { t: 0, p: [0, -0.60, 0], r: [8, 0, 0], c: [36, -6, 0], h: [54, -6, 4], L: ['b', -0.05, 0.20, 0.18, 'i/b', 'grip', 'do'], R: ['b', 0.03, 0.14, 0.24, 'iu/b', 'claw', 'do'], fl: [0.11, -0.44, 4, 0.02, 140], fr: [0.11, -0.46, 4, 0.02, 140] },
  { t: 2.2, p: [0, -0.60, 0], r: [8, 0, 0], c: [38, -6, 0], h: [57, -6, 4], L: ['b', -0.05, 0.20, 0.18, 'i/b', 'grip', 'do'], R: ['b', 0.03, 0.14, 0.24, 'iu/b', 'claw', 'do'], fl: [0.11, -0.44, 4, 0.02, 140], fr: [0.11, -0.46, 4, 0.02, 140] },
  { t: 4.6, p: [0, -0.59, 0], r: [4, 0, 0], c: [16, -2, 0], h: [-14, 0, 2], L: ['b', -0.05, 0.18, 0.18, 'i/b', 'grip', 'do'], R: ['b', 0.03, 0.12, 0.24, 'iu/b', 'claw', 'do'], fl: [0.11, -0.44, 4, 0.02, 140], fr: [0.11, -0.46, 4, 0.02, 140] },
  { t: 9.5, p: [0, -0.59, 0], r: [4, 0, 0], c: [14, -1, 0], h: [-18, 0, 3], L: ['b', -0.05, 0.18, 0.18, 'i/b', 'grip', 'do'], R: ['b', 0.03, 0.12, 0.24, 'iu/b', 'claw', 'do'], fl: [0.11, -0.44, 4, 0.02, 140], fr: [0.11, -0.46, 4, 0.02, 140] },
  { t: 18, p: [0, -0.60, 0], r: [5, 0, 0], c: [19, -1, 0], h: [-14, 0, 3], L: ['b', -0.05, 0.18, 0.18, 'i/b', 'grip', 'do'], R: ['b', 0.03, 0.12, 0.24, 'iu/b', 'claw', 'do'], fl: [0.11, -0.44, 4, 0.02, 140], fr: [0.11, -0.46, 4, 0.02, 140] }] };

/** the guard at the foot of the last flight. The light goes; she looks up at where it was, and then at the only one there is */
export const LAST: Move = { alive: 1.0, drag: 0.09, keys: [
  { t: 0, p: [0.02, -0.02, -0.02], r: [-3, 2, -2], c: [-9, 4, 0], h: [-30, 4, 2], L: ['c', 0.16, 0.06, 0.30, 'uf/f', 'spread', 'do'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 0.9, p: [0.02, -0.03, -0.05], r: [-3, 2, -2], c: [-8, 5, 0], h: [-28, 5, 3], L: ['c', 0.17, 0.00, 0.27, 'uf/f', 'open', 'do'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 2.1, p: [0.01, -0.03, -0.02], r: [0, 2, -2], c: [1, 6, 0], h: [-14, 7, 3], L: ['b', 0.18, 0.02, 0.10, 'df/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 3.0, p: [0.0, -0.02, 0], r: [1, -4, -2], c: [4, -10, 1], h: [-6, -26, -2], L: ['b', 0.17, 0.00, 0.08, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 4.6, p: [0.0, -0.02, 0], r: [1, -5, -2], c: [5, -12, 1], h: [-3, -29, -3], L: ['b', 0.17, 0.00, 0.08, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] }] };

/** the day the sun went out */
export function sunbreak(g: Game, W: Sunstair, K: Kids) {
  const { boy, girl, guard, ride } = K, sun = W.sun, c = open(g, 'sunbreak', V(0, 24.8, 114), 0), S = c.w(0, 5.6, 7), him = () => faceOf(boy), her = () => faceOf(girl);
  const skin = (x: number, y: number) => 7 - Math.sqrt(56.25 - (y - 5.6) ** 2 - x * x), C0 = c.w(-0.11, 1.05, skin(-0.11, 1.05)), G0 = c.w(0.16, 0.97, skin(0.16, 0.97)); let q = 0, draw = 0, T1 = -1;
  // one thread, four letters: they belong to nobody now
  const beads = LETTERS.map((l) => { const b = new Bead(l, 0.024); b.group.visible = false; W.group.add(b.group); return b; }), cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.05, 0.01, 0), V(-0.03, -0.012, 0.01), V(0, 0.012, 0), V(0.03, -0.008, -0.012), V(0.055, 0.014, 0)]), 40, 0.0016, 6), new CelMaterial({ kind: 'world', color: '#c4482c', detail: 0.1 })); cord.visible = false; cord.frustumCulled = false; W.group.add(cord);
  c.clean.push(() => { boy.parted = 1; for (const b of beads) b.group.removeFromParent(); cord.removeFromParent(); sun.hide = false; });

  c.at(0, () => {
    if (ride.on) ride.free(); K.P.mover.halt(); for (const a of [boy, girl]) { a.anim.clear(); a.hands = {}; a.show(true); a.look.at = null; } boy.loco.fwd = ['HandInHandA', 'WalkM']; girl.loco.fwd = ['HandInHandB', 'WalkM']; stand(c, g, boy, -0.20, -5.5, 0); stand(c, g, girl, 0.20, -5.5, 0); boy.loco.speed = girl.loco.speed = 0.8; sun.whole(); sun.touch = C0; g.stage.setMood(W.moods.gold);
    boy.feel('awe', 0.5, 0); girl.feel('awe', 0.7, 0); for (const a of [boy, girl]) a.settle();
  });
  // ── two of them, and it
  c.shot(0, { p: [[0.95, 0.30, -11.6], [0.60, 0.62, -9.7]], l: [[0.05, 2.7, 0], [0.0, 3.1, 0]], fov: [42, 40], hand: 0.06, e: 'io', sh: 14, sc: [0, 1, -3] });
  c.sfx(0.05, 'sun_hum', { v: 0.55, loop: true, dur: 45.2, id: 'sun' }); c.music(0, 'prologue', { fade: 1.5, v: 0.75 });
  stroll(c, g, 0.02, 4.9, boy, [-0.20, -1.35], { ramp: 0.75 }); stroll(c, g, 0.02, 4.9, girl, [0.20, -1.35], { ramp: 0.75 }); clasp(c, 0.01, 10.1, boy, 'L', girl, 'R', { in: 0, out: 0.35 });
  track(c, 0.3, 8.1, boy, () => S, 0.9, 0.12, 4); track(c, 0.1, 8.7, girl, () => S, 1, 0.15, 4);
  // ── "it's so big"
  c.at(5.2, () => { sun.hide = true; }); c.shot(5.2, { p: [[0.16, 0.92, 1.35], [0.08, 0.98, 0.95]], l: [[0.03, 1.02, -1.35], [0.02, 1.05, -1.35]], fov: [35, 31], hand: 0.16, ap: 0.05, range: 0.5, sh: 4, e: 'io', key: [38, 26], keyMul: 0.85 });
  c.line(5.9, 'p30', girl).feel(5.7, girl, 'awe', 1, 0.3).feel(8.2, boy, 'smile', 0.7, 0.4).feel(8.9, girl, 'smile', 0.8, 0.4).feel(9.6, boy, 'resolve', 0.4, 0.3); track(c, 8.1, 9.5, boy, her, 0.9, 0.1, 7); track(c, 8.7, 10.6, girl, him, 0.9, 0.1, 7); track(c, 9.5, 14.4, boy, () => S, 0.5, 0.05, 6);
  // ── manners
  c.at(10.0, () => { sun.hide = false; }); stroll(c, g, 10.02, 10.75, boy, [-0.10, -0.80], { ramp: 0.3 }); c.play(10.55, boy, BOW, { fade: 0.3 }); track(c, 10.6, 14.6, girl, him, 0.8, 0.05, 5);
  c.shot(10.0, { p: [[-3.9, 0.82, -1.5], [-3.45, 0.90, -1.15]], l: [[0, 1.02, -0.10], [0, 1.02, -0.05]], fov: [33, 30], hand: 0.12, ap: 0.03, range: 1.0, sh: 5, e: 'io', focus: () => boy.worldPos('chest') });
  c.sfx(11.45, 'cloth', { v: 0.25 }); c.line(11.6, 'p31', boy).feel(11.4, boy, 'neutral', 1, 0.3).feel(12.6, boy, 'sad', 0.35, 0.3).feel(14.3, boy, 'sad', 0.8, 0.3).feel(15.8, boy, 'plead', 0.8, 0.3); track(c, 14.4, 15.5, boy, her, 0.8, 0.05, 8); track(c, 15.5, 17.4, boy, () => S, 0.7, 0.05, 7); track(c, 14.6, 17.4, girl, () => S, 0.8, 0.1, 5);
  // ── a hand
  const L00 = sun.light.pos.clone(); c.at(17.4, () => { boy.anim.free(0.35); sun.light.pos.copy(C0).add(c.o(0.10, 0.12, 0.75)); }).clean.push(() => { sun.light.pos.copy(L00); g.stage.ambMul = 1; }); c.look(17.3, 17.4, 'vol', 0.22, 'linear').look(33.9, 37.4, 'exposure', 0.80, 'io').look(40.1, 41.6, 'exposure', 0.70, 'io'); stroll(c, g, 17.35, 18.75, boy, [0.02, 0.58], { ramp: 0.45 }); stroll(c, g, 17.30, 18.85, girl, [0.46, 0.44], { ramp: 0.45, yaw: 0 }); clasp(c, 17.35, 34.75, boy, 'L', girl, 'R', { in: 0.6, out: 0.18 }); c.play(18.7, boy, HOLDON, { fade: 0.4, loop: true });
  const hold = () => V().copy(C0).add(c.o(0, -0.040, -0.020)); reach(c, 18.05, 45.42, boy, 'R', hold, { in: 1.12, out: 0.02, rot: () => palm(boy, 'u/f', 'R').premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), c.anchor.rotation.y - boy.root.rotation.y)), fingers: 'flat', pole: c.d(-0.6, -1, -0.1) });
  c.shot(17.4, { p: [[-0.80, 1.30, -0.42], [-0.58, 1.24, 0.18]], l: [[-0.06, 1.00, 0.55], [-0.10, 1.05, 1.02]], fov: [36, 27], hand: 0.18, ap: 0.09, range: 0.3, sh: 3, e: 'io', ambMul: 0.55, focus: () => C0 });
  track(c, 17.4, 20.5, boy, () => C0, 0.7, 0.05, 6); track(c, 17.4, 21.9, girl, () => C0, 0.9, 0.1, 6); c.feel(17.6, boy, 'brave', 0.6, 0.4).feel(18.4, girl, 'fear', 0.3, 0.4); c.music(17.2, 'icarus', { fade: 3.5, v: 0.8 });
  c.sfx(19.12, 'sun_tickle', { v: 0.9 }).sfx(19.15, 'shimmer', { v: 0.4 }).tween(19.12, 19.7, (u) => { sun.palm.value = u; }, 'out');
  c.at(19.14, () => { const n = c.d(0, 0.62, -0.78); g.fx.warp({ kind: 'ring', p: C0, r: [0.02, 0.8], life: 1.1, k: 0.5, up: n }); g.fx.light({ p: C0.clone().add(c.o(0, 0, -0.18)), color: '#ffc46a', i: 1.6, r: 2.2, life: 3 }); g.fx.burst({ n: 14, p: C0, dir: n, cone: 0.9, speed: [0.1, 0.6], life: [0.8, 1.8], size: [0.004, 0.010], color: ['#ffd98a', '#ffb040'], bright: 1.6, drag: 1.6, swirl: 0.6, spr: 'spark' }); boy.feel('awe', 0.9, 0.25); });
  // ── from the other side of the glass: it runs up his arm, through him, and out of his other hand into her
  c.at(20.4, () => { sun.hide = true; }); c.shot(20.4, { p: [[0.20, 1.02, 2.95], [0.17, 1.00, 2.60]], l: [[0.20, 0.90, 0.5], [0.22, 0.88, 0.5]], fov: [36, 34], hand: 0.15, ap: 0.03, range: 0.7, sh: 3, e: 'io', key: [30, 24], keyMul: 0.9 });
  c.tween(19.2, 22.15, (u) => { boy.pour('handR', 0.02 + 0.98 * u, 1); }, 'linear').tween(22.15, 25.5, (u) => { boy.glow.pour.value.w = 1.0 + 0.6 * u; boy.glow.pourK.value = 1 - 0.55 * u; }, 'io'); c.tween(22.05, 23.7, (u) => { girl.pour('handR', 0.02 + 1.25 * u, 1); }, 'out').tween(23.7, 27.5, (u) => { girl.glow.pour.value.w = 1.27 + 0.5 * u; girl.glow.pourK.value = 1 - 0.7 * u; }, 'io');
  c.at(20.45, () => { for (let i = 0; i < 5; i++) g.fx.ring({ p: C0, r: [0.03, 0.55], life: 1.3, color: '#ffd08a', i: 0.9, w: 0.10, up: c.d(0, 0.25, -1), delay: i * 0.62 }); });
  c.play(22.1, girl, TICKLE, { fade: 0.12 }); c.line(22.35, 'p32', girl).sfx(22.1, 'glint', { v: 0.4 }).feel(22.1, girl, 'shock', 0.6, 0.08).feel(22.45, girl, 'laugh', 1, 0.2).feel(21.2, boy, 'smile', 0.6, 0.3).feel(22.6, boy, 'joy', 0.9, 0.3); track(c, 20.5, 23.7, boy, her, 0.9, 0.12, 7);
  c.tween(22.1, 24.4, (u) => { if (girl.hair) girl.hair.lift = 0.22 * u; }, 'io');
  // ── ten fingers
  c.shot(24.0, { p: [[0.05, 0.02, 0.64], [0.02, 0.03, 0.56]], l: [[0.015, 0.01, 0.05], [0.015, 0.01, 0.05]], on: girl.bone('head'), lag: 0.18, fov: [31, 28], hand: 0.18, ap: 0.10, range: 0.24, sh: 3, e: 'io', key: [34, 22], keyMul: 0.85 });
  c.line(23.95, 'p33', boy).feel(23.8, girl, 'joy', 0.7, 0.3).feel(25.6, girl, 'joy', 1, 0.3); track(c, 23.9, 26.0, girl, () => girl.worldPos('middle1L'), 0.75, 0.03, 9); track(c, 26.0, 28.9, girl, him, 0.9, 0.08, 7);
  // ── just a little more
  c.shot(26.35, { p: [[0.36, -0.02, 0.56], [0.26, 0.01, 0.47]], l: [[0, 0.05, 0.05], [0, 0.055, 0.05]], on: boy.bone('head'), lag: 0.18, fov: [29, 26], hand: 0.2, ap: 0.12, range: 0.18, sh: 3, e: 'in', key: [-34, 20], keyMul: 0.95 });
  c.feel(26.3, boy, 'joy', 1, 0.2).feel(27.2, boy, 'resolve', 0.55, 0.5).feel(28.2, boy, 'awe', 0.6, 0.4); track(c, 23.7, 26.9, boy, her, 0.8, 0.1, 7); track(c, 26.9, 31.6, boy, () => C0, 0.9, 0.05, 6); weep(c, 24.2, 26.4, boy, 0, 0, 0.7);
  c.tween(26.6, 29.1, (u) => { sun.palm.value = 1 + 0.15 * u; sun.heat.value = 1 + 0.10 * u; }, 'in').look(28.6, 28.7, 'exposure', 0.78, 'linear').sfx(27.4, 'riser', { v: 0.35 });
  // ── one crack
  c.at(28.7, () => { sun.hide = false; }); c.shot(28.7, { p: [[-0.72, 1.22, 0.16], [-0.62, 1.20, 0.30]], l: [[-0.06, 1.10, 1.03], [-0.04, 1.13, 1.03]], fov: [40, 36], hand: 0.05, ap: 0.05, range: 0.5, sh: 2, e: 'out', ambMul: 0.6, focus: () => C0 });
  c.sfx(29.2, 'sun_crack', { v: 1, rate: 1.25 }).music(29.15, null, { fade: 0.12 }).at(29.2, () => { g.audio.hush(1, 0.12); g.audio.stopSfx('sun', 0.15); c.jolt(0.35, 0.3, 26); boy.feel('shock', 0.7, 0.05); girl.feel('neutral', 1, 0.15); }).tween(29.18, 29.34, (u) => { sun.crack.value = 0.022 * u; }, 'out').tween(29.34, 31.0, (u) => { sun.crack.value = 0.022 + 0.05 * u; }, 'in').sfx(30.3, 'sun_crack', { v: 0.35, rate: 1.7 });
  // ── "let go"
  c.play(30.9, girl, TUG, { fade: 0.35 }); c.shot(31.0, { p: [[-0.40, 0.00, 0.50], [-0.33, 0.02, 0.44]], l: [[0, 0.03, 0.05], [0, 0.04, 0.05]], on: girl.bone('head'), lag: 0.14, fov: [30, 27], hand: 0.25, ap: 0.12, range: 0.18, sh: 3, e: 'io', key: [-20, 16], keyMul: 0.8, ambMul: 0.7 });
  track(c, 28.9, 32.1, girl, () => C0, 1, 0.05, 9); track(c, 32.1, 36.4, girl, him, 1, 0.1, 8); c.line(31.3, 'p34', girl).feel(31.0, girl, 'fear', 0.35, 0.3).feel(32.3, girl, 'fear', 0.8, 0.4); track(c, 31.6, 33.6, boy, her, 0.6, 0.05, 6);
  c.sfx(31.9, 'heart', { v: 0.7 }).sfx(33.0, 'heart', { v: 0.85 }).tween(31, 34.1, (u) => { sun.crack.value = 0.072 + 0.128 * u; }, 'linear');
  // ── "I can't"
  c.play(33.75, boy, STUCK, { fade: 0.15 }); track(c, 33.6, 36.0, boy, () => C0, 0.9, 0.05, 10); c.line(34.5, 'p35', boy).feel(33.8, boy, 'fear', 0.8, 0.15).feel(35.3, boy, 'pain', 0.7, 0.25).feel(36.6, boy, 'fear', 1, 0.3);
  c.shot(34.1, { p: [[-1.30, 0.92, 0.22], [-1.12, 0.98, 0.34]], l: [[-0.02, 1.06, 0.62], [-0.02, 1.06, 0.66]], fov: [37, 33], roll: [3, 5], hand: 0.45, ap: 0.04, range: 0.5, sh: 3, e: 'io', key: [40, 10], keyMul: 0.7, ambMul: 0.5, rimMul: 0.3 });
  c.at(33.8, () => { g.audio.hush(0, 0.5); }).sfx(33.8, 'rumble', { v: 0.6, loop: true, dur: 20.6, id: 'rum' }).sfx(33.85, 'riser_long', { v: 0.75 }).music(34.0, 'nadir', { fade: 1.2, v: 0.8 }).sfx(34.9, 'sun_crack', { v: 0.8 }).sfx(35.95, 'sun_crack', { v: 0.9, rate: 0.9 }).kick(34.9, 0.5, 0.4).kick(35.95, 0.7, 0.4);
  c.tween(34.1, 37.5, (u) => { sun.crack.value = 0.20 + 0.30 * u; sun.heat.value = 1.10 + 0.25 * u; draw = 0.45 * u; }, 'in').at(33.8, () => g.stage.setMood(W.moods.breaking, 6)).tween(33.8, 36, (u) => { boy.pour('handR', 0.30 + 0.14 * u, 1.1 + 0.9 * u); }, 'io');
  // ── all of it
  c.shot(37.5, { p: [[-8.6, 0.75, -9.4], [-7.6, 1.1, -8.3]], l: [[0.6, 4.4, 3], [0.5, 4.7, 3]], fov: [54, 49], hand: 0.3, shake: 0.25, e: 'io', sh: 14, sc: [0, 1, 0], ambMul: 0.7 });
  c.tween(37.5, 40.2, (u) => { sun.crack.value = 0.50 + 0.32 * u; sun.heat.value = 1.35 + 0.25 * u; draw = 0.45 + 0.55 * u; }, 'io').sfx(37.55, 'sun_crack', { v: 1, rate: 0.75 }).sfx(38.5, 'sun_crack', { v: 1, rate: 0.62 }).sfx(39.4, 'stone_break', { v: 0.6 }).kick(37.6, 1.0, 0.6).kick(38.5, 1.4, 0.7);
  // ── she looks at it, and at him; and stops being afraid
  c.play(39.9, girl, INSTEAD, { fade: 0.3 }); c.at(40.0, () => { stand(c, g, girl, 0.50, 0.30, 0); }); c.shot(40.2, { p: [[-0.36, 0.00, 0.46], [-0.29, 0.02, 0.38]], l: [[0, 0.035, 0.05], [0, 0.04, 0.05]], on: girl.bone('head'), lag: 0.12, fov: [28, 26], hand: 0.35, ap: 0.14, range: 0.16, sh: 3, e: 'io', key: [-26, 14], keyMul: 0.8, ambMul: 0.6 });
  c.at(40.2, () => { sun.hide = true; }); track(c, 36.4, 40.75, girl, () => C0, 1, 0, 9); track(c, 40.75, 41.35, girl, him, 1, 0, 9); track(c, 41.35, 42.7, girl, () => G0, 0.9, 0, 8); track(c, 42.7, 45.0, girl, him, 1, 0.05, 6); c.feel(40.1, girl, 'fear', 1, 0).feel(40.8, girl, 'sad', 0.8, 0.3).feel(41.3, girl, 'brave', 0.9, 0.35); weep(c, 40.2, 41.5, girl, 0, 0, 1); weep(c, 43.4, 45.2, girl, 0.25, 0.62, 1);
  // ── a smaller hand
  stroll(c, g, 41.0, 41.9, girl, [0.25, 0.82], { ramp: 0.25, yaw: 0 }); reach(c, 41.45, 45.0, girl, 'L', () => V().copy(G0).add(c.o(0, -0.034, -0.018)), { in: 0.75, out: 0.2, rot: () => palm(girl, 'u/f', 'L').premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), c.anchor.rotation.y - girl.root.rotation.y)), fingers: 'flat', pole: c.d(0.6, -1, -0.1) });
  c.shot(41.7, { p: [[0.08, 1.00, 2.05], [0.05, 1.01, 1.88]], l: [[0.03, 1.00, 0.9], [0.03, 1.00, 0.9]], fov: [27, 24], hand: 0.15, ap: 0.16, range: 0.10, sh: 2, e: 'io', focus: () => G0, key: [16, 12], keyMul: 0.8, ambMul: 0.6, rimMul: 0.35 });
  c.sfx(42.22, 'sun_tickle', { v: 0.6, rate: 0.7 }).at(42.2, () => { g.fx.warp({ kind: 'ring', p: G0, r: [0.02, 0.6], life: 0.9, k: 0.5, up: c.d(0, 0.62, -0.78) }); }).tween(42.2, 45.3, (u) => { girl.pour('handL', 0.03 + 0.5 * u, 1.2 + 0.8 * u); boy.glow.pourK.value = 2 - 1.2 * u; }, 'io');
  // ── "it's okay"
  track(c, 36.0, 43.2, boy, () => C0, 0.6, 0.05, 7); track(c, 43.2, 45.4, boy, her, 1, 0.1, 9); c.feel(42.9, boy, 'shock', 0.7, 0.2).feel(44.0, boy, 'grief', 0.8, 0.5); weep(c, 42.9, 44.5, boy, 0.5, 0.3, 1);
  c.line(43.1, 'p36', girl).feel(42.8, girl, 'tender', 1, 0.3).feel(44.3, girl, 'smile', 0.7, 0.5); c.at(43.0, () => { stand(c, g, boy, -0.04, 0.72, 0); stand(c, g, girl, 0.31, 0.80, 0); }).shot(43.0, { p: [[-0.66, 1.02, 1.96], [-0.54, 1.03, 1.74]], l: [[0.13, 1.05, 0.78], [0.17, 1.04, 0.80]], fov: [30, 26], hand: 0.25, ap: 0.09, range: 0.22, sh: 3, e: 'io', near: 0.05, focus: her, key: [-24, 14], keyMul: 0.85, ambMul: 0.6, rimMul: 0.35 });
  c.tween(40.2, 45.3, (u) => { sun.crack.value = 0.82 + 0.14 * u; }, 'linear').tween(42.0, 45.3, (u) => { sun.palm.value = 1.15 + 1.2 * u; }, 'in');
  // ── and she pushes
  c.at(45.36, () => { sun.hide = false; stand(c, g, boy, 0.02, 0.58, 0); stand(c, g, girl, 0.25, 0.82, 0); }).at(45.25, () => { girl.feel('resolve', 0.8, 0.05); }).impact(45.40, [[1, 0.05, '#3a0d02', '#fff3d0']]); c.shot(45.36, { p: [[0.98, 0.42, -2.75], [0.90, 0.50, -2.95]], l: [[0.02, 0.86, 0.7], [0.06, 1.00, 0.8]], fov: [40, 38], hand: 0.2, ap: 0.0, sh: 5, e: 'out' });
  c.at(45.42, () => { delete boy.hands.R; delete boy.hands.L; boy.look.at = null; boy.play('FallBack', { fade: 0.06, at: 0.02 }); boy.feel('shock', 1, 0.05); boy.glow.pourK.value = 0; sun.palm.value = 0; g.audio.stopSfx('rum', 0.4); g.audio.hush(1, 0.25); const p = V().copy(C0).add(c.o(0.1, -0.05, -0.1)); g.fx.warp({ kind: 'ring', p, r: [0.1, 5], life: 1.0, k: 1.2 }); g.fx.flare({ p, size: 2.6, life: 1.2, color: '#ffe6b0', i: 2.2, style: 'sun', near: 0.2 }); g.fx.light({ p, color: '#ffd28a', i: 5, r: 9, life: 5 }); g.fx.burst({ n: 40, p, dir: c.d(0, 0.35, -1), cone: 0.9, speed: [1.5, 6], life: [0.7, 1.6], size: [0.008, 0.024], color: ['#ffd98a', '#ffa030', '#fff0c8'], bright: 2, drag: 1.2, stretch: 2.5, spr: 'spark' }); });
  c.go(45.42, 46.6, boy, [-0.05, 0, -1.45], undefined, 'out').music(45.38, null, { fade: 0.1 }).sfx(45.40, 'choir_hit', { v: 0.9 }).sfx(45.42, 'impact_big', { v: 0.8 }).kick(45.42, 1.6, 0.8).slow(45.52, 47.4, 0.30).look(45.40, 45.95, 'flash', 0, 'out', 0.8);
  c.at(45.75, () => { girl.anim.clear(); girl.hands = {}; girl.root.rotation.y = c.anchor.rotation.y + Math.PI; girl.play(TAKEN, { fade: 0 }); girl.feet.air = true; girl.feel('tender', 0.9, 0.1); girl.look.at = null; }); track(c, 45.8, 54, girl, him, 0.7, 0.05, 6);
  c.at(45.8, () => { girl.glow.spiritCol.value.set('#ffd68c'); girl.glow.edge.value.set('#ffc45a'); }).tween(45.8, 54.2, (u) => { girl.glow.spirit.value = Math.min(1, u * 1.5); girl.pour('handL', 0.6 + 2 * u, 2); if (girl.hair) girl.hair.lift = 0.22 + 0.5 * u; }, 'linear');
  // ── O. R. L. I.
  const pass = [48.05, 48.62, 49.22, 49.86]; c.at(47.4, () => { K.beads.group.visible = false; beads.forEach((b) => { b.group.visible = true; b.lit.value = 0.35; }); cord.visible = true; }); c.shot(47.4, { p: [[0.06, 0.96, -1.35], [0.07, 1.00, -1.28]], l: [[0.14, 1.18, 0.9], [0.14, 1.24, 0.9]], fov: [34, 33], hand: 0.05, ap: 0.55, range: 0.055, focus: 0.175, near: 0.03, sh: 5, peek: false });
  const m4 = new THREE.Matrix4(), e = new THREE.Euler(), q4 = new THREE.Quaternion(), flat = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), D = [[-0.030, 0.012, -1], [0.034, 0.020, 1], [-0.034, -0.014, -1], [0.026, -0.018, 1]];
  c.tween(47.4, 50.4, (_, k) => { const t = 47.4 + 3 * k, cam = g.stage.cam; m4.copy(cam.matrixWorld); beads.forEach((b, i) => { const s = t - pass[i], z = s < 0 ? 0.172 + 1.05 * Math.pow(-s / 1.4, 1.5) : 0.172 - 0.07 * s, w = 1 + Math.max(0, s) * 5 + Math.max(0, -s) * 0.6, d = D[i], x = d[0] * w + d[2] * 0.05 * Math.max(0, s) * (1 + 4 * s), y = d[1] * w + 0.03 * s; b.group.position.set(x, y, -Math.max(0.05, z)).applyMatrix4(m4); e.set(s * 1.5 * d[2], s * 2.1, s * 0.9 * -d[2]); b.group.quaternion.setFromRotationMatrix(m4).multiply(q4.setFromEuler(e)).multiply(flat); b.lit.value = 0.25 + 0.75 * Math.exp(-s * s * 9); }); const s = t - 48.9; cord.position.set(0.055 * Math.sin(s * 0.9), 0.045 - 0.028 * s, -0.40 + 0.09 * s).applyMatrix4(m4); cord.quaternion.setFromRotationMatrix(m4).multiply(q4.setFromEuler(e.set(s * 0.8, s * 0.5, 0.4 + s * 0.7))); }, 'linear');
  pass.forEach((t, i) => c.sfx(t - 0.06, 'chime', { v: 0.55, rate: [1, 1.1225, 1.3348, 1.4983][i] })); c.sfx(47.42, 'glass', { v: 0.25, rate: 1.6 }).slow(47.4, 50.35, 0.35);
  // ── "Orli"
  c.at(50.4, () => { beads.forEach((b) => { b.group.visible = false; }); cord.visible = false; boy.anim.clear(); stand(c, g, boy, -0.05, -1.85, 0); boy.play(REACHES, { fade: 0 }); boy.settle(); g.audio.hush(0.5, 0.3); }); c.line(50.62, 'p37', boy).feel(50.4, boy, 'shock', 1, 0).feel(51.4, boy, 'grief', 1, 0.3); track(c, 50.4, 54.6, boy, () => girl.worldPos('chest'), 0.8, 0, 9); weep(c, 50.4, 52.4, boy, 0.9, 0.7, 1);
  c.shot(50.4, { p: [[-0.42, 0.50, -0.62], [-0.32, 0.50, -0.78]], l: [() => him().add(c.o(0.02, 0.0, 0)), () => him().add(c.o(0.02, 0.01, 0))], fov: [38, 34], hand: 0.35, ap: 0.07, range: 0.28, sh: 3, e: 'io', focus: him, key: [-24, 22], keyMul: 0.9 }); c.sfx(50.45, 'wind_gust', { v: 0.6 });
  // ── everything it ever gave, back
  c.shot(52.55, { p: [[0.55, 0.52, -5.4], [0.42, 0.62, -4.9]], l: [[0, 2.5, 3], [0, 1.9, 3]], fov: [46, 52], hand: 0.12, e: 'in', sh: 8, sc: [0, 1, 0] }); c.sfx(52.5, 'reverse', { v: 1 }).sfx(52.6, 'riser', { v: 0.7 });
  c.tween(52.55, 54.15, (u) => { sun.suck.value = u; draw = 1 + 1.6 * u; sun.heat.value = 1.60 + 1.0 * u; sun.dim.value = 0.55 * u; }, 'in').tween(54.0, 54.3, (u) => { sun.heat.value = 2.60 * (1 - u) + 0.05; sun.dim.value = 0.55 + 0.45 * u; girl.glow.opacity.value = 1 - u; }, 'in').at(54.3, () => { girl.show(false); draw = 0; g.audio.hush(1, 0.05); }).look(54.0, 54.3, 'exposure', 0.10, 'in').tween(53.0, 54.25, (u) => { girl.glow.dissolve.value = u; }, 'in');
  // ── nothing at all, for as long as it takes to breathe in. Then
  const B0 = 54.95; c.at(B0, () => { look.exposure.value = 1; sun.T.value = 0; sun.suck.value = 0; sun.heat.value = 2.2; sun.dim.value = 0; T1 = 0; g.stage.setMood(W.moods.night, 3.2); g.audio.hush(0, 0.05); boy.play(CINDER, { fade: 0.2, speed: 0.2 }); g.fx.blast(S.clone().setY(24.8), 90, 1.4, 26); });
  c.impact(B0, [[1, 0.06, '#000000', '#ffffff'], [2, 0.05, '#000000', '#ffd9a0'], [1, 0.07, '#190300', '#ffffff']]).look(B0 + 0.18, B0 + 1.1, 'flash', 0, 'out', 0.95).sfx(B0, 'impact_big', { v: 1 }).sfx(B0, 'sun_shatter', { v: 1 }).sfx(B0 + 0.05, 'boom', { v: 0.9, rate: 0.7 }).sfx(B0 + 0.5, 'rumble', { v: 0.8 }).kick(B0, 5, 1.6); c.shot(B0, { p: [[0.42, 0.62, -4.9], [0.36, 0.60, -5.3]], l: [[0, 3.2, 3], [0, 3.6, 3]], fov: [58, 54], hand: 0.3, e: 'out', sh: 8, sc: [0, 1, 0] });
  c.tween(B0, B0 + 1.05, (u) => { sun.T.value = 0.30 * u; }, 'linear');
  // ── the whole sky of it
  const B1 = B0 + 1.05, B2 = B1 + 2.75; c.shot(B1, { p: [[-31, 2.5, -56], [-33, 3.6, -60]], l: [[2, 4.5, 4], [2, 6.5, 4]], fov: [35, 37], hand: 0.05, shake: 0.4, e: 'out', sh: 30, sc: [0, 0, 0] }); c.tween(B1, B2, (_, k) => { sun.T.value = 0.30 + 2.0 * k; }, 'linear');
  c.at(B1, () => { /* it stays short of the lens: a front, not a slab */ for (const [r, l, w, d] of [[56, 1.7, 0.020, 0], [38, 1.3, 0.012, 0.16]]) g.fx.ring({ p: S, r: [8, r], life: l, color: '#ffd9a0', i: 2.8, w, n: 2, up: c.d(0.10, 1, -0.06), e: 'out3', delay: d }); g.fx.burst({ n: 260, p: S, ring: 9, speed: [0, 5], out: 34, life: [0.7, 1.9], size: [0.10, 0.34], spr: 'spark', stretch: 1.4, bright: 6, cool: 0.9, drag: 0.9, grav: 1.2, color: ['#ffe2ae', '#ffb24a', '#ff7a24'] }); g.fx.warp({ kind: 'ring', p: S, r: [8, 60], life: 1.6, k: 1.2 }); }).sfx(B1 + 0.15, 'rock_fall', { v: 0.6 }).look(B1, B1 + 0.9, 'flash', 0, 'out', 0.35);
  // ── and one small piece of it
  const H = B2 + 0.95; c.at(B2, () => { boy.anim.clear(); stand(c, g, boy, -0.05, -1.85, 0); boy.play(CINDER, { fade: 0, at: 0.0, speed: CINDER_AT / 0.95 }); boy.settle(); boy.feel('fear', 1, 0); }); c.shot(B2, { p: [[-0.95, 0.34, -0.72], [-0.88, 0.36, -0.80]], l: [[-0.08, 0.50, -1.95], [-0.10, 0.44, -1.98]], fov: [40, 38], roll: [-4, -6], hand: 0.4, sh: 3, e: 'io', key: [-30, 34], keyMul: 2.2 });
  c.at(B2, () => { const p = c.w(-3.5, 7.5, 5), hit = V(); let t = 0; const n = H - B2; g.fx.later.push((dt) => { t += dt; return t < n + 0.02; }); const at = () => { boy.worldPos('lowerArmR', hit); const k = clamp(t / n); return hit.lerp(p, 1 - k * k); }; g.fx.trail(at, 0.28, '#ff8a2a', 3.2); g.fx.light({ p: at, color: '#ff9a40', i: 2.6, r: 4, life: n }); g.fx.emit(60, n, () => ({ n: 1, p: at(), r: 0.02, speed: [0.1, 0.5], life: [0.3, 0.7], size: [0.010, 0.022], color: ['#ffb04a', '#ff7a1c'], bright: 2, drag: 1.5, spr: Math.random() < 0.5 ? 'ember' : 'spark' })); });
  c.at(H, () => { boy.feel('pain', 1, 0.03); const p = boy.worldPos('lowerArmR'); g.fx.flare({ p, size: 0.9, life: 0.45, color: '#ffcf80', i: 2.6, style: 'star', near: 0.2 }); g.fx.burst({ n: 34, p, dir: c.d(0, 0.7, -0.4), cone: 1.2, speed: [1, 4.5], life: [0.4, 1.0], size: [0.008, 0.02], color: ['#ffd070', '#ff8a2a'], bright: 2.2, drag: 1.6, grav: 4, stretch: 2, spr: 'spark' }); g.fx.light({ p, color: '#ff9a40', i: 4, r: 4, life: 1.6 }); boy.glow.pourCol.value.set('#ff6a1e'); }).impact(H, [[1, 0.05, '#120202', '#ffb060'], [2, 0.045, '#120202', '#ffffff']]).sfx(H, 'hit_heavy', { v: 0.9 }).sfx(H + 0.03, 'fire_whoosh', { v: 0.7 }).kick(H, 2.4, 0.5).tween(H, H + 0.7, (u) => { boy.pour('handR', 0.10 + 0.30 * u, 2.4); }, 'out');
  c.tween(B2, B2 + 2.6, (_, k) => { sun.T.value = 2.3 + 2.3 * k; }, 'linear');
  // ── the dark goes out over the world
  const N0 = B2 + 2.6, N1 = N0 + 5.2; c.shot(N0, { p: [[24, 25, -48], [20, 30, -56]], l: [[0, 0, 6], [0, -3, 10]], fov: [46, 50], hand: 0.05, e: 'io', sh: 30, sc: [0, 0, 0] }); c.tween(N0, N1, (_, k) => { sun.T.value = 4.6 + 5.2 * k; }, 'linear').at(B0, () => { W.sea.night.value.set(0, 121, 0, 1); }).tween(B0, N0, (_, k) => { W.sea.night.value.z = 30 * k; }, 'linear').tween(N0, N1, (u) => { W.sea.night.value.z = 30 + 640 * u * u; }, 'linear');
  c.at(N0 + 0.7, () => { const from = c.w(0, 1.2, 1); [[-0.9, 0.5], [0.75, 0.9], [-0.25, 1.35], [1.05, -0.2]].forEach(([dx, dz], i) => { let t = -i * 0.16; const v = c.d(dx, 0, dz).multiplyScalar(26 + i * 3), p = V(), at = () => { const s = Math.max(0, t); return p.copy(from).addScaledVector(v, s).add(V(0, 15 * s - 9 * s * s, 0)); }; const tr = g.fx.trail(at, 0.5, '#ffd27a', 2.6); g.fx.later.push((dt) => { t += dt; const on = t < 3.0; if (!on) (tr as any).on = false; return on; }); }); }).sfx(N0 + 0.75, 'shimmer', { v: 0.5 }).sfx(N0 + 0.1, 'whoosh_big', { v: 0.5, rate: 0.6 }).sfx(N0 + 1.6, 'wind_gust', { v: 0.7 }); c.music(N0 + 0.8, 'memory', { fade: 3.5, v: 0.75 });
  // ── the only lamp there is
  const L0 = N1, L1 = L0 + 4.2; let lamp = 0; c.at(L0, () => { guard.show(true); guard.anim.clear(); guard.hands = {}; stand(c, g, guard, -0.55, -27.4, 0); guard.play(LAST, { fade: 0 }); staff(guard, 0); guard.settle(); guard.feel('shock', 0.6, 0); for (const l of W.lamps) l.light(false, true); lamp = 1; g.fx.light({ p: () => guard.lance!.tip.getWorldPosition(V()).add(V(0, -0.36, 0)), color: '#ffb258', i: 1.5, r: 5, life: 12, while: () => lamp > 0 }); }); c.shot(L0, { p: [[0.42, -3.10, -25.2], [0.30, -3.12, -25.5]], l: [[-0.46, -3.22, -27.4], [-0.46, -3.20, -27.4]], fov: [33, 30], hand: 0.12, ap: 0.05, range: 0.4, sh: 4, e: 'io', focus: () => faceOf(guard), key: [70, 30], keyMul: 0.5 });
  track(c, L0, L1 - 1.3, guard, () => S, 0.8, 0.1, 5); track(c, L1 - 1.3, L1, guard, () => guard.lance!.tip.getWorldPosition(V()).add(V(0, -0.36, 0)), 0.6, 0.05, 4); c.feel(L0 + 1.3, guard, 'fear', 0.6, 0.6).feel(L0 + 2.9, guard, 'grief', 0.6, 0.6).sfx(L0 + 0.2, 'wind_gust', { v: 0.45 }).sfx(L0 + 1.0, 'chain', { v: 0.3 });
  // ── and him
  const A0 = L1, A1 = A0 + 9.6; c.at(A0, () => { lamp = 0; sun.dead(); boy.anim.clear(); stand(c, g, boy, -0.05, -1.85, 0); boy.play(ALONE, { fade: 0 }); boy.settle(); boy.feel('grief', 1, 0); boy.look.at = null; boy.parted = 0; guard.show(false); post(g, K); guard.show(false); }); weep(c, A0, A0 + 3.4, boy, 0.95, 0.8, 1); c.feel(A0 + 3.6, boy, 'sad', 1, 1.0);
  c.shot(A0, { p: [[-0.52, 0.58, -1.05], [-0.44, 0.60, -1.12]], l: [() => him().add(c.o(0, -0.02, 0)), () => him().add(c.o(0, 0, 0))], fov: [34, 31], hand: 0.15, ap: 0.07, range: 0.3, sh: 3, e: 'io', focus: him, key: [-50, 20], keyMul: 1.1 });
  c.shot(A0 + 3.3, { p: [[0.55, 0.75, -5.2], [0.45, 1.15, -8.2], [0.30, 2.2, -13.5]], l: [[0, 1.6, 1], [0, 2.7, 3], [0, 4.3, 5]], fov: [34, 36], hand: 0.08, e: 'io', sh: 8, sc: [0, 1, -2] }, 14);
  c.at(A0, () => { let t = 0; g.fx.later.push((dt) => { t += dt; return t < 16; }); g.fx.light({ p: () => boy.worldPos('lowerArmR').add(V(0, 0.08, 0)), color: '#ff7a2a', i: 0.9, r: 2.6, life: 18, while: () => c.t < A1 + 7 }); g.fx.emit(26, 16, () => ({ n: 1, p: c.w(0, 2.4, -2), box: V(5, 1.6, 5), speed: [0.02, 0.1], life: [3, 5], size: [0.010, 0.022], color: ['#6d7388', '#3b4052'], add: 0, alpha: 0.9, grav: 0.10, swirl: 0.25, drag: 0.8, spr: 'ash', fadeIn: 0.2 })); g.fx.emit(9, 16, () => ({ n: 1, p: boy.worldPos('lowerArmR'), r: 0.05, dir: V(0, 1, 0), cone: 0.4, speed: [0.1, 0.4], life: [0.8, 1.6], size: [0.005, 0.011], color: ['#ff9a3c', '#ff6a1e'], bright: 2, drag: 0.6, swirl: 0.5, cool: 2, spr: 'ember' })); });
  c.line(A0 + 1.9, 'p38').line(A0 + 5.6, 'p39');
  // ── the name of it
  c.at(A1, () => { g.title.set({ main: 'THE BOY WHO KILLED THE SUN', size: 150, spacing: 10 }, 0, 0.16, 1.14); }).tween(A1 + 0.05, A1 + 1.5, (u) => g.title.show(u), 'out').sfx(A1, 'impact_big', { v: 0.6, rate: 0.7 }).sfx(A1 + 0.02, 'choir_hit', { v: 0.7 }).music(A1 - 0.4, 'title', { fade: 1.2, v: 0.9 }).tween(A1 + 5.0, A1 + 5.9, (u) => g.title.show(1, u), 'in').look(A1 + 5.0, A1 + 6.4, 'fade', 1, 'in');

  // the air: at first it only wants to be near; by the end it takes everything that is not held down
  c.world = (dt) => { q += dt; const k = draw, w = k * (0.8 + 0.2 * Math.sin(q * 9) + 0.15 * Math.sin(q * 23)), d = c.d(0, 0.10, 1); for (const a of [boy, girl]) if (k > 0) blow(a, d, w * 16, k * 0.35 + (a === girl && c.t > 45 ? 0.3 : 0)); guard.update(guard.root.visible ? dt : 0); };
  c.at(34.4, () => { g.fx.emit(70, 19.6, () => { const a = Math.random() * 6.283, r = 3 + Math.random() * 6, to = S.clone().add(V(Math.sin(a) * 3, -4.3 + Math.random() * 4, -5.6)); return { n: draw > 0.02 ? 1 + Math.round(draw) : 0, p: c.w(Math.sin(a) * r, 0.1 + Math.random() * 3.5, -2 - Math.random() * 7), to, pull: 1, speed: 0, life: [1.1, 2.0], size: [0.012, 0.034], color: ['#ffcf4a', '#ffe9b8', '#ffb040', '#fff4d8'], bright: 1.2, spr: (['petal', 'dot', 'spark'] as const)[Math.floor(Math.random() * 3)], spin: [-6, 6], swirl: 0.3 }; }); });
  c.at(A1 + 6.45, () => {}); c.end = () => { calm(boy, girl, guard); for (const a of [boy, girl]) { a.anim.clear(); a.glow.pourK.value = 0; a.glow.pour.value.w = 0; a.glow.pourCol.value.set('#ffb648'); } girl.glow.spirit.value = girl.glow.dissolve.value = 0; girl.glow.opacity.value = 1; girl.feet.air = false; if (girl.hair) girl.hair.lift = 0; g.title.hide(); look.exposure.value = 1; g.audio.hush(0, 0.3); g.audio.stopSfx('sun', 0.3); g.audio.stopSfx('rum', 0.3); void T1; };
  return c;
}
