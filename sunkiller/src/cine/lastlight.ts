// Lastlight: the last evening there was. A boy, a girl on his back, a hundred and thirty steps, and the sun.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Sunstair } from '../world/sunstair';
import type { Extra } from '../chars/cast';
import type { Ride } from '../chars/ride';
import type { Bracelet } from '../chars/beads';
import type { Player } from '../game/player';
import { V, faceOf, mist, open, palm, reach, stand, stroll, touch, track } from './kit';
import type { Move } from '../anim/pose';
import { LETTERS, type Letter } from '../chars/beads';
import { look } from '../render/post';

/** everyone who climbs the stair, and what they carry */
export interface Kids { boy: Extra; girl: Extra; guard: Extra; P: Player; ride: Ride; beads: Bracelet }
/** how a boy walks who carries his sister */ export const LADEN = ['CarryWalk', 'WalkM', 'Stride'];

/** "Are we there yet?" */
export function climb(g: Game, W: Sunstair, K: Kids) {
  const { boy, girl, ride } = K, c = open(g, 'climb', V(0, 0, 0), 0), up = () => girl.worldPos('head', V(), V(0, 0.06, 0.05));
  c.at(0, () => { g.stage.setMood(W.moods.gold); boy.anim.clear(); boy.loco.fwd = LADEN; boy.loco.speed = 0.9; stand(c, g, boy, 0, -22.4, 0); boy.settle(); girl.settle(); ride.sag = 0; look.fade.value = 1; boy.feel('tired', 0.45, 0); girl.feel('tired', 0.5, 0); });
  c.look(0.3, 2.6, 'fade', 0); c.at(0.9, () => { void g.hud.chapter('Prologue', 'Lastlight'); }); c.music(0.2, 'prologue', { fade: 2.5 });
  stroll(c, g, 0.02, 21.6, boy, [0, -2.6], { yaw: 0, ramp: 0.7 });
  // two specks on a stair, and what they are climbing to
  c.shot(0, { p: [[-15.5, 6.8, -31], [-9.5, 0.6, -39], [-1.5, -5.4, -41], [0.9, -6.5, -38.6]], l: [[2.5, -1.5, -13], [1.5, 0.6, -12], [0.3, 2.2, -8], [0, 2.9, -5]], fov: [35, 31], hand: 0.05, e: 'io', sh: 26, sc: [0, -5, -20] });
  // boots on stone, and a pair of boots that are not walking
  c.shot(5.3, { p: [[1.32, 0.22, -0.95], [1.16, 0.30, -0.72]], l: [[0.0, 0.34, 0.25], [0.0, 0.42, 0.25]], on: boy.root, fov: [35, 33], hand: 0.3, ap: 0.05, range: 0.6, sh: 5 });
  c.line(6.5, 'p01', girl);
  // the two of them: still in the shade of the stair, until the light comes down over the last step and finds her first
  const by = (x: number, y: number, z: number) => () => boy.worldPos('head', V(), V(x, y, z));
  c.shot(8.3, { p: [[-0.30, 1.16, 1.62], [-0.16, 1.22, 1.30]], l: [[-0.05, 1.16, 0.0], [-0.05, 1.23, 0.0]], on: boy.root, lag: 0.12, fov: [32, 30], hand: 0.25, e: 'io', ap: 0.06, range: 0.5, sh: 4, keyMul: 0.8, rimMul: 1.3 });
  c.line(8.8, 'p02', boy).feel(8.7, boy, 'smile', 0.45, 0.3).feel(9.9, girl, 'resolve', 0.35, 0.3).line(10.2, 'p03', girl).line(13.1, 'p04', boy).feel(13.0, boy, 'smile', 0.8, 0.35).feel(13.9, girl, 'smile', 0.6, 0.6).gaze(8.4, boy, () => W.sun.at, 0.5, 0.05, 4);
  track(c, 8.0, 9.9, girl, by(-0.1, 0.20, 1.1), 0.7, 0, 9); track(c, 9.9, 13.9, girl, by(0.22, 0.17, 0.75), 0.8, 0, 5); track(c, 13.9, 22, girl, () => W.sun.at, 0.8, 0.1, 3);
  // up there
  c.shot(16.1, { p: [[-0.85, 0.85, -2.3], [-0.45, 1.55, -3.3], [0.1, 1.95, -4.0]], l: [[0.1, 1.75, 6], [0, 2.15, 6], [0, 2.0, 6]], on: boy.root, lag: 0.15, fov: [44, 48], hand: 0.2, e: 'io', sh: 9 });
  c.at(19.7, () => { ride.sag = 0.5; ride.hitch(); }).feel(20.6, boy, 'resolve', 0.4, 0.4);
  c.at(22.0, () => {}); void up; c.end = () => { boy.loco.speed = 0; boy.look.at = girl.look.at = null; look.fade.value = 0; };
  return c;
}

/** on the bench, boots off the ground, looking at two hands that have stopped being hers */
export const BENCH: Move = { alive: 0.7, drag: 0.08, step: false, keys: [
  { t: 0, p: [0, 0, 0], r: [-3, 0, 0], c: [17, 0, 2], h: [34, 0, 4], L: ['b', 0.035, 0.170, 0.335, 'fi/u', 'relax', 'od'], R: ['b', 0.035, 0.170, 0.345, 'fi/u', 'relax', 'od'], fl: [0.10, 0.40, 3, 0.42, 22], fr: [0.11, 0.36, -3, 0.43, 16], kl: 4, kr: 4, sl: [6, 8], sr: [6, 8] },
  { t: 2.4, p: [0, 0, 0], r: [-3, 0, 0], c: [19, 0, 3], h: [37, 0, 5], L: ['b', 0.035, 0.175, 0.335, 'fi/u', 'relax', 'od'], R: ['b', 0.035, 0.175, 0.345, 'fi/u', 'relax', 'od'], fl: [0.10, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [7, 9], sr: [7, 9] },
  { t: 5.4, p: [0, 0, 0], r: [-3, 0, 0], c: [15, 0, 1], h: [22, 0, 0], L: ['b', 0.035, 0.180, 0.345, 'fi/u', 'relax', 'od'], R: ['b', 0.035, 0.175, 0.350, 'fi/u', 'relax', 'od'], fl: [0.10, 0.39, 3, 0.42, 22], fr: [0.11, 0.37, -3, 0.43, 18], kl: 4, kr: 4, sl: [6, 8], sr: [6, 8] },
  { t: 9.4, p: [0, 0, 0], r: [-3, 0, 0], c: [14, 0, 0], h: [30, 6, 0], L: ['b', 0.020, 0.200, 0.335, 'fi/d', 'relax', 'od'], R: ['b', 0.060, 0.170, 0.330, 'fi/d', 'relax', 'od'], fl: [0.10, 0.36, 3, 0.42, 26], fr: [0.11, 0.40, -3, 0.43, 14], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 14.2, p: [0, 0, 0], r: [-3, 0, 0], c: [11, 0, 0], h: [12, 2, 3], L: ['b', 0.020, 0.200, 0.335, 'fi/d', 'relax', 'od'], R: ['b', 0.060, 0.170, 0.330, 'fi/d', 'relax', 'od'], fl: [0.10, 0.41, 3, 0.42, 14], fr: [0.11, 0.34, -3, 0.43, 28], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 17.0, p: [0, 0, 0], r: [-3, 0, 0], c: [14, 0, 0], h: [29, 6, 0], L: ['b', 0.020, 0.200, 0.335, 'fi/d', 'relax', 'od'], R: ['b', 0.060, 0.170, 0.330, 'fi/d', 'relax', 'od'], fl: [0.10, 0.35, 3, 0.42, 28], fr: [0.11, 0.41, -3, 0.43, 12], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 20.6, p: [0, 0, 0], r: [-3, 0, 0], c: [10, 0, 0], h: [8, 0, 4], L: ['b', 0.020, 0.200, 0.335, 'fi/d', 'relax', 'od'], R: ['b', 0.060, 0.170, 0.330, 'fi/d', 'relax', 'od'], fl: [0.10, 0.40, 3, 0.42, 16], fr: [0.11, 0.37, -3, 0.43, 24], kl: 4, kr: 4, sl: [6, 8], sr: [6, 8] },
  { t: 24.0, p: [0, 0, 0], r: [-3, 0, 0], c: [15, 0, 0], h: [26, 0, 2], L: ['b', 0.020, 0.200, 0.335, 'fi/d', 'relax', 'od'], R: ['b', 0.060, 0.170, 0.330, 'fi/d', 'relax', 'od'], fl: [0.10, 0.37, 3, 0.42, 22], fr: [0.11, 0.38, -3, 0.43, 20], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 27.2, p: [0, 0, 0.02], r: [2, 0, 0], c: [24, 0, 0], h: [24, 0, 0], L: ['b', 0.020, 0.200, 0.335, 'fi/d', 'relax', 'od'], R: ['b', 0.060, 0.170, 0.330, 'fi/d', 'relax', 'od'], fl: [0.10, 0.37, 3, 0.42, 22], fr: [0.11, 0.37, -3, 0.43, 22], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 33.0, p: [0, 0, 0.02], r: [2, 0, 0], c: [25, 0, 0], h: [25, 0, 0], L: ['b', 0.020, 0.200, 0.335, 'fi/d', 'relax', 'od'], R: ['b', 0.060, 0.170, 0.330, 'fi/d', 'relax', 'od'], fl: [0.10, 0.36, 3, 0.42, 22], fr: [0.11, 0.38, -3, 0.43, 22], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] }] };
/** down on one knee in front of her, so that they are the same height */
export const KNEEL: Move = { alive: 0.8, drag: 0.08, step: false, keys: [
  { t: 0, p: [0, -0.53, 0], r: [10, 0, 0], c: [20, 0, 0], h: [6, 0, 0], L: ['b', 0.10, 0.10, 0.34, 'f/i', 'relax', 'od'], R: ['b', 0.10, 0.10, 0.34, 'f/i', 'relax', 'od'], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 3.0, p: [0, -0.53, 0], r: [10, 0, 0], c: [23, 0, 0], h: [10, 0, 0], L: ['b', 0.10, 0.10, 0.34, 'f/i', 'relax', 'od'], R: ['b', 0.10, 0.10, 0.34, 'f/i', 'relax', 'od'], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 5.4, p: [0, -0.52, 0.02], r: [9, 0, 0], c: [18, 0, 0], h: [-6, 0, 2], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 8.2, p: [0, -0.53, 0.03], r: [14, 0, 0], c: [40, 0, 0], h: [46, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 9.4, p: [0, -0.53, 0.03], r: [14, 0, 0], c: [41, 0, 0], h: [47, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 10.6, p: [0, -0.52, 0.01], r: [10, 0, 0], c: [22, 0, 0], h: [22, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 14.4, p: [0, -0.52, 0.0], r: [8, 0, 0], c: [15, 0, 0], h: [-7, 0, -3], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 17.2, p: [0, -0.52, 0.0], r: [9, 0, 0], c: [20, 0, 0], h: [18, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 20.8, p: [0, -0.52, 0.0], r: [8, 0, 0], c: [15, 0, 0], h: [-8, 0, -3], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 24.6, p: [0, -0.52, 0.0], r: [8, 0, 0], c: [16, 0, 0], h: [-7, 0, -1], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 27.4, p: [0, -0.47, 0.06], r: [6, 0, 0], c: [12, 0, 0], h: [6, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 60] },
  { t: 33.0, p: [0, -0.47, 0.06], r: [6, 0, 0], c: [13, 0, 0], h: [7, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 60] }] };

/** "My hands went away again" */
export function beads(g: Game, W: Sunstair, K: Kids) {
  const { boy, girl, ride, beads: B } = K, c = open(g, 'beads', V(-2.6, 10, 43.6), 0), T = 34.4, hers = (s: 'L' | 'R') => girl.worldPos('hand' + s, V(), V(s === 'L' ? 0.03 : -0.03, 0, 0)), mid = () => hers('L').add(hers('R')).multiplyScalar(0.5), bead = (l: Letter) => () => B.beads[l].group.getWorldPosition(V()).add(V(0, 0.008, 0)), at = (x: number, y: number, z: number) => () => mid().add(c.o(x, y, z));
  c.at(0, () => {
    ride.free(); boy.anim.clear(); girl.anim.clear(); boy.hands = {}; girl.hands = {}; stand(c, g, girl, -0.33, 0, 90, 0.005); stand(c, g, boy, 0.40, 0, -90); girl.feet.air = true; girl.play(BENCH, { fade: 0 }); boy.play(KNEEL, { fade: 0 }); boy.feel('tender', 0.6, 0); girl.feel('sad', 0.6, 0); boy.settle(); girl.settle(); boy.breath = 1.5;
  });
  c.music(0.1, 'memory', { fade: 3, v: 0.8 });
  // small, on a long stair, with the day going
  c.shot(0, { p: [[1.7, 0.34, -4.7], [1.25, 0.36, -4.1]], l: [[0.1, 1.25, 0], [0.05, 1.12, 0]], fov: [38, 35], hand: 0.12, e: 'io', sh: 8 });
  c.line(1.2, 'p09', girl);
  // ten fingers that do not answer
  c.shot(3.5, { p: at(0.16, 0.24, -0.34), l: at(0, 0.0, 0), fov: [26, 24], hand: 0.25, ap: 0.11, range: 0.12, sh: 3 });
  reach(c, 4.1, 9.9, boy, 'L', at(0.045, -0.030, 0.045), { in: 0.8, out: 0.6, rot: () => palm(boy, 'fi/iu', 'L'), fingers: 'cup' }); reach(c, 4.3, 9.7, boy, 'R', at(0.050, 0.035, -0.040), { in: 0.8, out: 0.6, rot: () => palm(boy, 'fi/id', 'R'), fingers: 'hold' }); c.sfx(4.8, 'cloth', { v: 0.25 });
  // "They're right here"
  c.shot(5.3, { p: [[-0.62, 1.06, -0.42], [-0.58, 1.05, -0.36]], l: [[0.32, 0.86, 0], [0.32, 0.84, 0]], fov: [31, 29], hand: 0.2, ap: 0.10, range: 0.25, sh: 3 });
  c.line(5.6, 'p10', boy).feel(5.4, boy, 'tender', 1, 0.4).feel(6.4, girl, 'neutral', 0.6, 0.6); c.at(8.4, () => { g.audio.sfx('breath', { v: 0.5, rate: 0.85 }); }); mist(c, 8.5, boy, 0.8);
  // O, R, L, I
  const read = (t: number, L: [Letter, number][], out: number) => { const p = V(), q = V(); let k = 0; c.at(t - 0.5, () => { p.copy(bead(L[0][0])()); k = 0; }); touch(c, t - 0.5, out, boy, 'R', () => p, { in: 0.5, out: 0.5, rot: () => palm(boy, 'fdi/di', 'R') }); c.tween(t - 0.5, out, (_, u) => { const now = t - 0.5 + u * (out - t + 0.5); while (k + 1 < L.length && now > t + L[k + 1][1] - 0.16) k++; const lift = Math.sin(Math.PI * Math.min(1, Math.max(0, (now - (t + L[k][1] - 0.16)) / 0.2))) * (k ? 0.010 : 0); q.copy(bead(L[k][0])()); q.y += 0.004 + lift; p.lerp(q, 0.34); }, 'linear'); for (const [l, d] of L) c.tween(t + d - 0.05, t + d + 0.7, (u) => { B.beads[l].lit.value = Math.sin(Math.PI * Math.min(1, u * 1.0)) * 0.35; }, 'linear').sfx(t + d, 'bead', { v: 0.16, rate: 0.9 + 0.1 * LETTERS.indexOf(l) }); };
  const wrist = (x: number, y: number, z: number) => () => B.group.getWorldPosition(V()).add(c.o(x, y, z));
  reach(c, 9.9, 26.0, boy, 'L', at(0.03, -0.035, 0.03), { in: 0.7, out: 0.8, rot: () => palm(boy, 'fi/iu', 'L'), fingers: 'cup' });
  c.shot(9.9, { p: [wrist(0.02, 0.20, -0.27), wrist(0.01, 0.17, -0.22)], l: [wrist(0.01, 0, 0), wrist(0.005, 0.003, 0)], fov: [25, 22], hand: 0.2, ap: 0.16, range: 0.035, e: 'io', sh: 2 }); read(10.4, [['O', 0.06], ['R', 0.92], ['L', 1.82], ['I', 2.72]], 14.0); c.line(10.4, 'p11', girl);
  c.shot(13.75, { p: [[0.50, 0.92, -0.42], [0.47, 0.93, -0.38]], l: [[-0.30, 0.94, 0], [-0.30, 0.95, 0]], fov: [27, 25], hand: 0.2, ap: 0.11, range: 0.2, sh: 3 }); c.feel(13.9, girl, 'smile', 0.7, 0.4).gaze(14.0, girl, () => faceOf(boy), 0.7, 0.05, 6);
  c.shot(15.1, { p: [[-0.66, 1.08, -0.36], [-0.63, 1.07, -0.33]], l: [[0.32, 0.87, 0], [0.32, 0.87, 0]], fov: [29, 28], hand: 0.2, ap: 0.10, range: 0.25, sh: 3 }); c.line(15.3, 'p12', boy).feel(15.2, boy, 'smile', 0.7, 0.3).at(16.9, () => { girl.look.at = null; });
  c.shot(17.1, { p: [wrist(0.05, 0.18, -0.24), wrist(0.03, 0.16, -0.21)], l: [wrist(0.005, 0.002, 0), wrist(0.0, 0.003, 0)], fov: [24, 22], hand: 0.2, ap: 0.16, range: 0.035, e: 'io', sh: 2 }); read(17.5, [['L', 0.08], ['I', 0.96], ['O', 2.22], ['R', 2.9]], 21.0); c.line(17.5, 'p13', girl);
  c.shot(20.75, { p: [[0.46, 0.94, -0.36], [0.42, 0.96, -0.30]], l: [[-0.30, 0.95, 0], [-0.30, 0.96, 0]], fov: [26, 24], hand: 0.2, ap: 0.12, range: 0.18, sh: 3 }); c.gaze(20.6, girl, () => faceOf(boy), 0.9, 0.05, 7).feel(20.8, girl, 'joy', 0.75, 0.25);
  c.shot(22.6, { p: [[1.35, 0.95, -1.05], [1.22, 0.93, -0.98]], l: [[-0.12, 0.84, 0.02], [-0.12, 0.84, 0.02]], fov: [30, 28], hand: 0.15, ap: 0.05, range: 0.5, sh: 3 }); c.line(22.8, 'p14', girl).feel(23.2, girl, 'neutral', 0.6, 0.7).line(25.4, 'p15', boy).feel(25.3, boy, 'tender', 1, 0.3).feel(26.3, girl, 'smile', 0.7, 0.8);
  // the same height, and the sun between them
  c.at(27.0, () => { boy.look.at = girl.look.at = null; boy.feel('asleep', 0.9, 0.7); girl.feel('asleep', 0.9, 0.9); girl.feel('smile', 0.4, 0.9); });
  c.shot(27.1, { p: [[0.02, 0.36, -2.75], [0.0, 0.37, -2.25]], l: [[0.02, 0.93, 0], [0.01, 0.93, 0]], fov: [31, 29], hand: 0.08, e: 'io', ap: 0.05, range: 1.2, sh: 4 });
  // and up again
  c.at(31.9, () => { boy.anim.clear(); girl.anim.clear(); girl.look.at = boy.look.at = null; stand(c, g, boy, 1.9, 0, 0); ride.mount(); ride.sag = 1; boy.settle(); girl.settle(); boy.feel('resolve', 0.6, 0); girl.feel('smile', 0.4, 0); }).at(32.4, () => { ride.hitch(); }).sfx(32.45, 'cloth', { v: 0.4 }).sfx(32.7, 'breath', { v: 0.4, rate: 1.2 });
  c.shot(31.9, { p: [[1.45, 0.92, 1.95], [1.55, 1.04, 1.8]], l: [[1.88, 1.06, 0], [1.88, 1.18, 0]], fov: [33, 32], hand: 0.2, ap: 0.05, range: 0.6, sh: 4 });
  c.music(31.6, 'prologue', { fade: 3 }); c.at(T, () => {}); c.end = () => { boy.anim.clear(); girl.feet.air = true; boy.hands = {}; girl.hands = {}; boy.look.at = girl.look.at = null; if (!ride.on) { stand(c, g, boy, 1.9, 0, 0); ride.mount(); } ride.sag = 0; for (const l of LETTERS) B.beads[l].lit.value = 0; K.P.tp(boy.pos.clone(), 0); };
  return c;
}
