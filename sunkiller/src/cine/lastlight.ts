// Lastlight: the last evening there was. A boy, a girl on his back, a hundred and thirty steps, and the sun.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Sunstair } from '../world/sunstair';
import { carry, type Extra } from '../chars/cast';
import type { Ride } from '../chars/ride';
import type { Bracelet } from '../chars/beads';
import type { Player } from '../game/player';
import { V, calm, faceOf, mist, open, palm, reach, stand, stroll, touch, track, weep } from './kit';
import type { Move } from '../anim/pose';
import { LETTERS, type Letter } from '../chars/beads';
import { look } from '../render/post';
import { RIDE } from '../chars/ride';
import { clamp, ease, lerp } from '../core/math';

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
  c.shot(8.3, { p: [[-0.30, 1.16, 1.62], [-0.16, 1.22, 1.30]], l: [[-0.05, 1.16, 0.0], [-0.05, 1.23, 0.0]], on: boy.root, lag: 0.12, fov: [32, 30], hand: 0.25, e: 'io', ap: 0.06, range: 0.5, sh: 4, side: [85, 26], keyMul: 0.95, ambMul: 0.8, fillMul: 0.55, rimMul: 1.0 });
  c.line(8.8, 'p02', boy).feel(8.7, boy, 'smile', 0.45, 0.3).feel(9.9, girl, 'resolve', 0.35, 0.3).line(10.2, 'p03', girl).line(13.1, 'p04', boy).feel(13.0, boy, 'smile', 0.8, 0.35).feel(13.9, girl, 'smile', 0.6, 0.6).gaze(8.4, boy, () => W.sun.at, 0.5, 0.05, 4);
  track(c, 8.0, 9.9, girl, by(-0.1, 0.20, 1.1), 0.7, 0, 9); track(c, 9.9, 13.9, girl, by(0.22, 0.17, 0.75), 0.8, 0, 5); track(c, 13.9, 22, girl, () => W.sun.at, 0.8, 0.1, 3);
  // up there
  c.shot(16.1, { p: [[-0.85, 0.85, -2.6], [-0.45, 1.05, -3.7], [0.1, 1.15, -4.5]], l: [[0.1, 1.45, 6], [0, 1.75, 6], [0, 1.95, 6]], on: boy.root, lag: 0.15, fov: [46, 50], hand: 0.2, e: 'io', sh: 9 });
  c.at(19.7, () => { ride.sag = 0.5; ride.hitch(); }).feel(20.6, boy, 'resolve', 0.4, 0.4);
  c.at(22.0, () => {}); void up; c.end = () => { boy.loco.speed = 0; boy.look.at = girl.look.at = null; look.fade.value = 0; if (!ride.on) ride.mount(); ride.sag = 0; /* also when somebody skips it half way up */ const p = W.spots.start.p; K.P.tp(V(p.x, W.ground(p.x, p.z), p.z), 0); };
  return c;
}

/** on the bench, boots off the ground, looking at two hands that have stopped being hers */
export const BENCH: Move = { alive: 0.7, drag: 0.08, step: false, keys: [
  { t: 0, p: [0, 0, 0], r: [-3, 0, 0], c: [17, 0, 2], h: [34, 0, 4], L: ['b', 0.085, 0.15, 0.33, 'fi/u', 'relax', 'od'], R: ['b', 0.075, 0.146, 0.338, 'fi/u', 'relax', 'od'], fl: [0.1, 0.4, 3, 0.42, 22], fr: [0.11, 0.36, -3, 0.43, 16], kl: 4, kr: 4, sl: [6, 8], sr: [6, 8] },
  { t: 2.6, p: [0, 0, 0], r: [-3, 0, 0], c: [19, 0, 3], h: [37, 0, 5], L: ['b', 0.085, 0.152, 0.33, 'fi/u', 'relax', 'od'], R: ['b', 0.075, 0.148, 0.338, 'fi/u', 'relax', 'od'], fl: [0.1, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [7, 9], sr: [7, 9] },
  { t: 3.75, p: [0, 0, 0], r: [-3, 0, 0], c: [21, 0, 3], h: [38, 0, 5], L: ['b', 0.085, 0.16, 0.334, 'fi/u', 'cup', 'od'], R: ['b', 0.075, 0.156, 0.342, 'fi/u', 'cup', 'od'], fl: [0.1, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [9, 10], sr: [9, 10] },
  { t: 4.05, p: [0, 0, 0], r: [-3, 0, 0], c: [21, 0, 3], h: [38, 0, 5], L: ['b', 0.085, 0.158, 0.334, 'fi/u', 'cup', 'od'], R: ['b', 0.075, 0.154, 0.342, 'fi/u', 'cup', 'od'], fl: [0.1, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [9, 10], sr: [9, 10] },
  { t: 4.6, p: [0, 0, 0], r: [-3, 0, 0], c: [18, 0, 2], h: [36, 0, 4], L: ['b', 0.08, 0.15, 0.33, 'fi/u', 'relax', 'od'], R: ['b', 0.08, 0.15, 0.33, 'fi/u', 'relax', 'od'], fl: [0.1, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [6, 8], sr: [6, 8] },
  { t: 5.4, p: [0, 0, 0], r: [-3, 0, 0], c: [16, 0, 1], h: [30, 0, 2], L: ['b', 0.0215, 0.196, 0.312, 'ffu/i', 'pray', 'od'], R: ['b', 0.0215, 0.196, 0.312, 'ffu/i', 'pray', 'od'], fl: [0.1, 0.4, 3, 0.42, 22], fr: [0.11, 0.36, -3, 0.43, 16], kl: 4, kr: 4, sl: [7, 9], sr: [7, 9] },
  { t: 6.2, p: [0, 0, 0], r: [-3, 0, 0], c: [14, 0, 1], h: [20, 0, 0], L: ['b', 0.0215, 0.198, 0.314, 'ffu/i', 'pray', 'od'], R: ['b', 0.0215, 0.198, 0.314, 'ffu/i', 'pray', 'od'], fl: [0.1, 0.4, 3, 0.42, 22], fr: [0.11, 0.36, -3, 0.43, 16], kl: 4, kr: 4, sl: [7, 9], sr: [7, 9] },
  { t: 8.05, p: [0, 0, 0], r: [-3, 0, 0], c: [14, 0, 0], h: [22, 0, 0], L: ['b', 0.0215, 0.198, 0.314, 'ffu/i', 'pray', 'od'], R: ['b', 0.0215, 0.198, 0.314, 'ffu/i', 'pray', 'od'], fl: [0.1, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [7, 9], sr: [7, 9] },
  { t: 8.55, p: [0, 0, 0], r: [-3, 0, 0], c: [13, 0, 0], h: [26, 0, -3], L: ['b', 0.0215, 0.212, 0.33, 'ffu/i', 'pray', 'od'], R: ['b', 0.0215, 0.212, 0.33, 'ffu/i', 'pray', 'od'], fl: [0.1, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [10, 11], sr: [10, 11] },
  { t: 9.8, p: [0, 0, 0], r: [-3, 0, 0], c: [13, 0, 0], h: [25, 0, -4], L: ['b', 0.0215, 0.212, 0.328, 'ffu/i', 'pray', 'od'], R: ['b', 0.0215, 0.212, 0.328, 'ffu/i', 'pray', 'od'], fl: [0.1, 0.4, 3, 0.42, 22], fr: [0.11, 0.36, -3, 0.43, 16], kl: 4, kr: 4, sl: [12, 12], sr: [12, 12] },
  { t: 10.95, p: [0, 0, 0], r: [-3, 0, 0], c: [12, 0, 0], h: [16, 0, -2], L: ['b', 0.0215, 0.210, 0.326, 'ffu/i', 'pray', 'od'], R: ['b', 0.0215, 0.210, 0.326, 'ffu/i', 'pray', 'od'], fl: [0.1, 0.4, 3, 0.42, 22], fr: [0.11, 0.36, -3, 0.43, 16], kl: 4, kr: 4, sl: [7, 9], sr: [7, 9] },
  { t: 11.3, p: [0, 0, 0], r: [-3, 0, 0], c: [13, 0, 0], h: [30, 4, 0], L: ['b', -0.045, 0.262, 0.445, 'f/d', 'relax', 'od'], R: ['b', 0.075, 0.15, 0.33, 'fi/u', 'relax', 'od'], fl: [0.1, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 15.4, p: [0, 0, 0], r: [-3, 0, 0], c: [11, 0, 0], h: [12, 2, 3], L: ['b', -0.045, 0.262, 0.445, 'f/d', 'relax', 'od'], R: ['b', 0.075, 0.15, 0.33, 'fi/u', 'relax', 'od'], fl: [0.1, 0.41, 3, 0.42, 14], fr: [0.11, 0.34, -3, 0.43, 28], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 18.2, p: [0, 0, 0], r: [-3, 0, 0], c: [13, 0, 0], h: [29, 4, 0], L: ['b', -0.045, 0.262, 0.445, 'f/d', 'relax', 'od'], R: ['b', 0.075, 0.15, 0.33, 'fi/u', 'relax', 'od'], fl: [0.1, 0.35, 3, 0.42, 28], fr: [0.11, 0.41, -3, 0.43, 12], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 21.8, p: [0, 0, 0], r: [-3, 0, 0], c: [6, 0, 0], h: [-8, 0, 8], L: ['b', -0.045, 0.262, 0.435, 'f/d', 'relax', 'od'], R: ['b', 0.075, 0.15, 0.33, 'fi/u', 'relax', 'od'], fl: [0.1, 0.4, 3, 0.42, 22], fr: [0.11, 0.36, -3, 0.43, 16], kl: 4, kr: 4, sl: [8, 8], sr: [8, 8] },
  { t: 25.2, p: [0, 0, 0], r: [-3, 0, 0], c: [15, 0, 0], h: [26, 0, 2], L: ['b', -0.045, 0.262, 0.425, 'f/d', 'relax', 'od'], R: ['b', 0.075, 0.15, 0.33, 'fi/u', 'relax', 'od'], fl: [0.1, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 28.4, p: [0, 0, 0.03], r: [5, 0, 0], c: [36, 0, 0], h: [30, 0, 0], L: ['b', -0.045, 0.262, 0.41500000000000004, 'f/d', 'relax', 'od'], R: ['b', 0.075, 0.15, 0.33, 'fi/u', 'relax', 'od'], fl: [0.1, 0.4, 3, 0.42, 22], fr: [0.11, 0.36, -3, 0.43, 16], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] },
  { t: 34.2, p: [0, 0, 0.03], r: [5, 0, 0], c: [37, 0, 0], h: [31, 0, 0], L: ['b', -0.045, 0.262, 0.41500000000000004, 'f/d', 'relax', 'od'], R: ['b', 0.075, 0.15, 0.33, 'fi/u', 'relax', 'od'], fl: [0.1, 0.37, 3, 0.42, 26], fr: [0.11, 0.39, -3, 0.43, 14], kl: 4, kr: 4, sl: [5, 7], sr: [5, 7] }] };
/** down on one knee in front of her, so that they are the same height */
export const KNEEL: Move = { alive: 0.8, drag: 0.08, step: false, keys: [
  { t: 0, p: [0, -0.53, 0], r: [10, 0, 0], c: [20, 0, 0], h: [6, 0, 0], L: ['b', 0.10, 0.10, 0.34, 'f/i', 'relax', 'od'], R: ['b', 0.10, 0.10, 0.34, 'f/i', 'relax', 'od'], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 3.0, p: [0, -0.53, 0], r: [10, 0, 0], c: [24, 0, 0], h: [14, 0, 0], L: ['b', 0.10, 0.10, 0.34, 'f/i', 'relax', 'od'], R: ['b', 0.10, 0.10, 0.34, 'f/i', 'relax', 'od'], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 5.4, p: [0, -0.53, 0.02], r: [10, 0, 0], c: [24, 0, 0], h: [0, 0, 2], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 7.0, p: [0, -0.53, 0.02], r: [10, 0, 0], c: [25, 0, 0], h: [1, 0, 2], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 8.1, p: [0, -0.52, 0.02], r: [9, 0, 0], c: [22, 0, 0], h: [4, 0, 2], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 8.6, p: [0, -0.51, 0.02], r: [10, 0, 0], c: [23, 0, 0], h: [13, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 9.5, p: [0, -0.51, 0.025], r: [10, 0, 0], c: [27, 0, 0], h: [12, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 10.3, p: [0, -0.52, 0.02], r: [9, 0, 0], c: [22, 0, 0], h: [1, 0, 3], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 10.95, p: [0, -0.52, 0.02], r: [9, 0, 0], c: [22, 0, 0], h: [2, 0, 3], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 11.5, p: [0, -0.53, 0.02], r: [11, 0, 0], c: [27, 0, 0], h: [24, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 15.1, p: [0, -0.53, 0.02], r: [11, 0, 0], c: [27, 0, 0], h: [23, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 16, p: [0, -0.53, 0], r: [7, 0, 0], c: [13, 0, 0], h: [-3, 0, -3], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 17.8, p: [0, -0.53, 0], r: [7, 0, 0], c: [14, 0, 0], h: [-2, 0, -2], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 18.6, p: [0, -0.53, 0.02], r: [11, 0, 0], c: [27, 0, 0], h: [23, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 21.6, p: [0, -0.53, 0.02], r: [11, 0, 0], c: [27, 0, 0], h: [21, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 22.6, p: [0, -0.53, 0], r: [7, 0, 0], c: [12, 0, 0], h: [-5, 0, -3], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 26.2, p: [0, -0.53, 0], r: [7, 0, 0], c: [13, 0, 0], h: [-4, 0, -1], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 56] },
  { t: 28.8, p: [0, -0.395, 0.06], r: [7, 0, 0], c: [18, 0, 0], h: [22, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 60] },
  { t: 34.2, p: [0, -0.395, 0.06], r: [7, 0, 0], c: [19, 0, 0], h: [23, 0, 0], fl: [0.17, 0.30, 10], fr: [0.13, -0.42, 8, 0, 60] }] };

/** "My hands went away again" */
export function beads(g: Game, W: Sunstair, K: Kids) {
  const { boy, girl, ride, beads: B } = K, c = open(g, 'beads', V(-2.6, 10, 43.6), 0), T = 35.6, hers = (s: 'L' | 'R') => girl.worldPos('hand' + s, V(), V(s === 'L' ? 0.03 : -0.03, 0, 0)), mid = () => hers('L').add(hers('R')).multiplyScalar(0.5), bead = (l: Letter) => () => B.beads[l].group.getWorldPosition(V()).add(c.o(0.007, 0.007, 0)), at = (x: number, y: number, z: number) => () => mid().add(c.o(x, y, z)), left = (x: number, y: number, z: number) => () => hers('L').add(c.o(x, y, z));
  const his = (x = 0, y = 0, z = 0) => () => boy.worldPos('head', V(), V(0, 0.05, 0.05)).add(c.o(x, y, z)), HIS = { key: [-52, 20] as [number, number], keyMul: 0.95 }; void W;
  c.at(0, () => {
    ride.free(); boy.anim.clear(); girl.anim.clear(); boy.hands = {}; girl.hands = {}; stand(c, g, girl, -0.33, 0, 90, 0.005); stand(c, g, boy, 0.27, 0, -90); girl.feet.air = true; girl.play(BENCH, { fade: 0 }); boy.play(KNEEL, { fade: 0 }); boy.feel('tender', 0.6, 0); girl.feel('sad', 0.6, 0); boy.settle(); girl.settle(); boy.breath = 1.5;
  });
  c.at(11, () => B.roll(0.16)); c.clean.push(() => B.roll(0)); c.music(0.1, 'memory', { fade: 3, v: 0.8 });
  // small, on a long stair, with the day going
  c.shot(0, { p: [[1.7, 0.34, -4.7], [1.25, 0.36, -4.1]], l: [[0.1, 1.25, 0], [0.05, 1.12, 0]], fov: [38, 35], hand: 0.12, e: 'io', sh: 8 });
  c.line(1.2, 'p09', girl);
  // ten fingers: they try, and it does not come to anything
  const EL = V(0.35, -1, 0.35), ER = V(0.35, -1, -0.35); // elbows down: he holds them, he does not grab
  /** outside her hand, across it half way, wherever it is; and to and fro along it while he rubs it warm */
  let rub = 0; const fold = (k: 1 | -1) => () => girl.worldPos('hand' + (k > 0 ? 'R' : 'L'), V()).add(c.o(0.128 + rub * k * 0.011, 0.001, 0.0265 * k));
  for (const [s, k] of [['L', 1], ['R', -1]] as ['L' | 'R', 1 | -1][]) reach(c, k > 0 ? 4.4 : 4.55, 11.15, boy, s, fold(k), { in: 0.8, out: 0.35, rot: () => palm(boy, 'ffu/i', s), fingers: 'wrap', pole: k > 0 ? EL : ER });
  c.tween(9.75, 10.95, (_, u) => { rub = Math.sin(u * Math.PI * 2 * 3) * Math.sin(Math.PI * u) ** 0.5; }, 'linear').at(10.96, () => { rub = 0; }); c.sfx(5.0, 'cloth', { v: 0.25 }).sfx(9.8, 'cloth', { v: 0.16, rate: 1.3 }).sfx(10.2, 'cloth', { v: 0.12, rate: 1.4 }).sfx(10.6, 'cloth', { v: 0.10, rate: 1.35 });
  c.shot(3.4, { p: [[0.12, 1.00, -0.27], [0.09, 0.985, -0.25]], l: [at(0.035, 0.01, 0), at(0.045, 0.015, 0)], roll: [-9, -7], fov: [30, 27], hand: 0.2, ap: 0.08, range: 0.14, e: 'io', sh: 3 });
  // "They're right here"
  c.shot(5.4, { p: [[-0.30, 0.83, -0.60], [-0.28, 0.77, -0.56]], l: [[0.03, 0.775, 0], [0.025, 0.775, 0]], lag: 0.25, fov: [29, 27], hand: 0.2, ap: 0.08, range: 0.25, sh: 3, ...HIS });
  c.line(5.5, 'p10', boy).feel(5.4, boy, 'tender', 1, 0.4).feel(6.4, girl, 'neutral', 0.6, 0.6);
  // he breathes on them, the way you would on a window ...
  c.shot(8.3, { p: [[-0.40, 0.90, -0.40], [-0.37, 0.88, -0.36]], l: [[0.0, 0.765, 0], [-0.005, 0.765, 0]], lag: 0.15, fov: [29, 27], hand: 0.12, ap: 0.09, range: 0.16, sh: 3, ...HIS });
  const blowing = (k: number) => { boy.face!.shape('MTH_U', k > 0 ? 0.95 * k : null); }, lids = (k: number) => { boy.face!.shape('EYE_Close', k > 0 ? 0.7 * k : null); };
  c.at(8.3, () => { boy.face!.auto = false; }).tween(8.3, 8.62, lids).tween(8.48, 8.66, blowing).tween(9.42, 9.62, (u) => blowing(1 - u)).tween(9.85, 10.1, (u) => lids(1 - u)).at(10.11, () => { blowing(0); lids(0); boy.face!.auto = true; }); c.clean.push(() => { blowing(0); lids(0); boy.face!.auto = true; });
  c.at(8.62, () => { g.audio.sfx('breath', { v: 0.5, rate: 0.85 }); }); mist(c, 8.64, boy, 0.9);
  // ... and rubs them, and looks up: better?
  c.shot(9.85, { p: [[-0.10, 0.90, -1.10], [-0.10, 0.89, -0.98]], l: [[-0.075, 0.845, 0], [-0.075, 0.845, 0]], fov: [27, 26], hand: 0.12, ap: 0.05, range: 0.3, e: 'io', sh: 3 });
  c.feel(9.7, girl, 'smile', 0.6, 0.6).gaze(10.25, boy, () => faceOf(girl), 0.8, 0.04, 7).feel(10.2, boy, 'smile', 0.6, 0.35).gaze(10.35, girl, () => faceOf(boy), 0.6, 0.03, 6).at(11.2, () => { boy.look.at = girl.look.at = null; });
  // O, R, L, I: he holds her hand up between them and points
  const read = (t: number, L: [Letter, number][], out: number) => {
    const p = V(), q = V(); let k = 0; c.at(t - 0.5, () => { p.copy(bead(L[0][0])()); k = 0; }); touch(c, t - 0.5, out, boy, 'R', () => p, { in: 0.5, out: 0.5, rot: () => palm(boy, 'fd/d', 'R'), pole: V(0.3, -1, -0.6) });
    c.tween(t - 0.5, out, (_, u) => { const now = t - 0.5 + u * (out - t + 0.5); while (k + 1 < L.length && now > t + L[k + 1][1] - 0.16) k++; const lift = Math.sin(Math.PI * Math.min(1, Math.max(0, (now - (t + L[k][1] - 0.16)) / 0.2))) * (k ? 0.012 : 0); q.copy(bead(L[k][0])()); q.y += lift; p.lerp(q, 0.34); }, 'linear');
    for (const [l, d] of L) c.tween(t + d - 0.05, t + d + 0.8, (u) => { B.beads[l].lit.value = Math.sin(Math.PI * u) * 0.5; }, 'linear').sfx(t + d, 'bead', { v: 0.16, rate: 0.9 + 0.1 * LETTERS.indexOf(l) });
  };
  const wrist = (x: number, y: number, z: number) => () => B.group.getWorldPosition(V()).add(c.o(x, y, z));
  reach(c, 11.16, 28.8, boy, 'L', () => girl.worldPos('handL', V()).add(c.o(0.132, -0.030, 0.004)), { in: 0.12, out: 1.2, rot: () => palm(boy, 'f/u', 'L'), fingers: 'carry', pole: EL }); // her fingers lie on his; the wrist with the beads stays free
  // what she sees, looking down at her own wrist
  c.shot(11.1, { p: [wrist(-0.135, 0.225, -0.075), wrist(-0.115, 0.195, -0.060)], l: [wrist(0.012, 0.006, 0.0), wrist(0.008, 0.004, 0.002)], roll: [16, 13], fov: [30, 26], hand: 0.2, ap: 0.12, range: 0.05, near: 0.14 /* her chin is right beside the lens */, e: 'io', sh: 2 }); read(11.6, [['O', 0.06], ['R', 0.92], ['L', 1.82], ['I', 2.72]], 15.2); c.line(11.6, 'p11', girl);
  c.shot(14.95, { p: [[0.44, 0.92, -0.42], [0.41, 0.93, -0.38]], l: [[-0.28, 0.94, 0], [-0.28, 0.95, 0]], fov: [27, 25], hand: 0.2, ap: 0.11, range: 0.2, sh: 3 }); c.feel(15.1, girl, 'smile', 0.7, 0.4).gaze(15.2, girl, () => faceOf(boy), 0.7, 0.05, 6);
  c.shot(16.3, { p: [[-0.30, 0.84, -0.54], [-0.28, 0.84, -0.50]], l: [his(0, -0.015, 0), his(0, -0.01, 0)], lag: 0.25, fov: [26, 24], hand: 0.2, ap: 0.10, range: 0.25, sh: 3, ...HIS }); c.line(16.5, 'p12', boy).feel(16.4, boy, 'smile', 0.7, 0.3).at(18.1, () => { girl.look.at = null; });
  c.shot(18.3, { p: [wrist(-0.125, 0.205, -0.055), wrist(-0.105, 0.185, -0.045)], l: [wrist(0.010, 0.005, 0.002), wrist(0.007, 0.004, 0.002)], roll: [13, 10], fov: [28, 24], hand: 0.2, ap: 0.12, range: 0.05, near: 0.14, e: 'io', sh: 2 }); read(18.7, [['L', 0.08], ['I', 0.96], ['O', 2.22], ['R', 2.9]], 22.2); c.line(18.7, 'p13', girl);
  c.shot(21.95, { p: [[0.40, 0.84, -0.40], [0.36, 0.86, -0.34]], l: [[-0.28, 0.95, 0], [-0.28, 0.96, 0]], fov: [26, 24], hand: 0.2, ap: 0.12, range: 0.18, sh: 3 }); c.gaze(21.8, girl, () => faceOf(boy), 0.9, 0.05, 7).feel(21.9, girl, 'laugh', 1, 0.22).feel(22.95, girl, 'joy', 0.8, 0.35);
  c.shot(23.8, { p: [[1.30, 0.95, -1.05], [1.17, 0.93, -0.98]], l: [[-0.12, 0.84, 0.02], [-0.12, 0.84, 0.02]], fov: [30, 28], hand: 0.15, ap: 0.05, range: 0.5, sh: 3 }); c.line(24, 'p14', girl).feel(24.4, girl, 'neutral', 0.6, 0.7).line(26.6, 'p15', boy).feel(26.5, boy, 'tender', 1, 0.3).feel(27.5, girl, 'smile', 0.7, 0.8);
  // the same height, and the sun between them
  c.at(28.2, () => { boy.look.at = girl.look.at = null; boy.feel('asleep', 0.9, 0.7); girl.feel('asleep', 0.9, 0.9); girl.feel('smile', 0.4, 0.9); });
  c.shot(28.3, { p: [[-0.10, 0.33, -2.75], [-0.07, 0.50, -1.95]] /* over the bench, the sun's disc right behind their foreheads */, l: [[-0.01, 0.95, 0], [-0.01, 0.95, 0]], fov: [30, 25], hand: 0.08, e: 'io', ap: 0.11, range: 0.45, sh: 4 });
  // and up again, with the rest of the stair in front of them
  c.at(33.1, () => { boy.anim.clear(); girl.anim.clear(); girl.look.at = boy.look.at = null; stand(c, g, boy, 1.9, 0, 0); ride.mount(); ride.sag = 1; boy.settle(); girl.settle(); boy.feel('resolve', 0.6, 0); girl.feel('smile', 0.4, 0); }).at(33.6, () => { ride.hitch(); }).sfx(33.65, 'cloth', { v: 0.4 }).sfx(33.9, 'breath', { v: 0.4, rate: 1.2 });
  c.shot(33.1, { p: [[2.45, 0.34, -2.3], [2.30, 0.55, -2.6]], l: [[1.75, 1.15, 0], [1.7, 1.35, 0]], fov: [36, 38], hand: 0.2, e: 'io', ap: 0.03, range: 1.5, sh: 6 });
  c.music(32.8, 'prologue', { fade: 3 }); c.at(T, () => {}); c.end = () => { boy.anim.clear(); girl.feet.air = true; boy.hands = {}; girl.hands = {}; boy.look.at = girl.look.at = null; if (!ride.on) { stand(c, g, boy, 1.9, 0, 0); ride.mount(); } ride.sag = 0; for (const l of LETTERS) B.beads[l].lit.value = 0; K.P.tp(boy.pos.clone(), 0); };
  return c;
}

/** the end of a shift: at ease, the lance across, a look back over her shoulder, and the way open again */
export const WARD: Move = { alive: 0.8, drag: 0.09, keys: [
  { t: 0, p: [0.025, -0.012, 0], r: [0, 3, -2], c: [2, 2, 1], h: [7, -4, 3], L: ['b', -0.03, 0.06, -0.16, 'i/b', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.07, 24] },
  { t: 1.2, p: [0.025, -0.012, 0], r: [0, 2, -2], c: [2, 0, 1], h: [10, -10, 2], L: ['b', -0.03, 0.06, -0.16, 'i/b', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.07, 24] },
  { t: 1.9, p: [0.03, -0.012, 0], r: [0, 2, -2], c: [2, -7, 1], h: [13, -26, 1], L: ['b', -0.03, 0.06, -0.16, 'i/b', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.07, 24] },
  { t: 2.3, p: [0.045, -0.022, -0.01], r: [0, 3, -2], c: [1, -1, 0], h: [12, -26, 3], L: ['b', 0.12, 0.02, -0.10, 'di/b', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.07, 24] },
  { t: 2.72, e: 'fast', p: [-0.07, -0.045, 0.03], r: [3, -10, 3], c: [6, -20, 4], h: [15, -31, -3], L: ['b', 0.20, 0.02, 0.02, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 3.3, p: [-0.06, -0.03, 0.02], r: [2, -9, 2], c: [4, -17, 3], h: [13, -30, -4], L: ['b', 0.19, 0.0, 0.06, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 4.3, p: [-0.06, -0.03, 0.02], r: [2, -9, 2], c: [7, -18, 3], h: [15, -30, 3], L: ['b', 0.21, 0.10, 0.12, 'df/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 5.05, p: [-0.06, -0.03, 0.02], r: [2, -9, 2], c: [8, -18, 3], h: [17, -30, 4], L: ['b', 0.21, 0.25, 0.27, 'f/d', 'flat', 'dob'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 5.6, p: [-0.06, -0.03, 0.02], r: [2, -9, 2], c: [6, -17, 3], h: [13, -31, 6], L: ['b', 0.32, 0.20, 0.22, 'fo/d', 'open', 'dob'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 6.6, p: [-0.055, -0.03, 0.02], r: [2, -9, 2], c: [4, -16, 3], h: [14, -30, 2], L: ['b', 0.18, 0.0, 0.08, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 9.0, p: [-0.05, -0.03, 0.02], r: [2, -9, 2], c: [5, -17, 3], h: [15, -29, 0], L: ['b', 0.18, 0.0, 0.08, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 11.2, p: [-0.05, -0.03, 0.02], r: [2, -9, 2], c: [5, -16, 2], h: [15, -28, -2], L: ['b', 0.18, 0.0, 0.08, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 12.1, p: [-0.05, -0.03, 0.02], r: [2, -9, 2], c: [6, -16, 2], h: [17, -27, -6], L: ['b', 0.18, 0.0, 0.08, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 12.95, p: [-0.05, -0.03, 0.01], r: [0, -16, 1], c: [1, -44, 1], h: [-3, -84, 0], L: ['b', 0.18, 0.0, 0.06, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 13.9, p: [-0.05, -0.03, 0.01], r: [0, -17, 1], c: [0, -47, 1], h: [-5, -88, 1], L: ['b', 0.18, 0.0, 0.06, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 14.7, p: [-0.05, -0.035, 0.02], r: [1, -10, 2], c: [3, -20, 2], h: [13, -31, 1], L: ['b', 0.18, 0.0, 0.08, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 15.05, p: [-0.075, -0.055, 0.02], r: [2, -11, 3], c: [6, -20, 4], h: [15, -31, 0], L: ['b', 0.19, 0.0, 0.08, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.26, 0.14, 30] },
  { t: 15.5, e: 'fast', p: [0.035, -0.008, -0.01], r: [-1, -3, -2], c: [0, -9, 0], h: [11, -29, 0], L: ['b', 0.18, 0.0, 0.04, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 16.1, p: [0.025, -0.015, 0], r: [0, -3, -2], c: [2, -10, 0], h: [12, -29, 0], L: ['b', 0.18, 0.0, 0.06, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 16.38, p: [0.025, -0.015, 0], r: [0, -3, -2], c: [4, -11, 0], h: [20, -29, 0], L: ['b', 0.18, 0.05, 0.12, 'df/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 17.05, p: [0.01, -0.05, -0.05], r: [9, -12, 0], c: [21, -21, 0], h: [9, -31, 3], L: ['c', 0.075, 0.015, 0.36, 'u/i', 'point', 'do'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 17.30, L: ['c', 0.075, -0.012, 0.375, 'uf/i', 'point', 'do'] }, { t: 17.52, L: ['c', 0.075, 0.018, 0.36, 'u/i', 'point', 'do'] }, { t: 17.80, L: ['c', 0.075, -0.012, 0.375, 'uf/i', 'point', 'do'] },
  { t: 18.05, p: [0.01, -0.052, -0.05], r: [9, -12, 0], c: [22, -21, 0], h: [10, -31, 5], L: ['c', 0.075, 0.016, 0.36, 'u/i', 'point', 'do'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 18.8, p: [0.01, -0.05, -0.05], r: [8, -12, 0], c: [20, -21, 0], h: [10, -31, 5], L: ['c', 0.075, 0.012, 0.35, 'u/i', 'point', 'do'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 19.7, p: [0.03, -0.01, 0], r: [0, -4, -2], c: [2, -12, 0], h: [9, -36, 0], L: ['b', 0.18, 0.0, 0.06, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] }] };
/** two fingers to a small girl who is waving */
export const TWO: Move = { alive: 0.8, drag: 0.08, keys: [
  { t: 0, p: [0.03, -0.01, 0], r: [0, 2, -2], c: [1, 3, 0], h: [-2, 3, 2], L: ['b', 0.18, 0.0, 0.05, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 0.5, p: [0.03, -0.01, 0], r: [0, 2, -2], c: [1, 5, 0], h: [0, 3, 4], L: ['b', 0.20, 0.16, 0.20, 'fu/i', 'two', 'do'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 0.95, p: [0.03, -0.01, 0], r: [0, 2, -2], c: [1, 7, 0], h: [3, 2, 6], L: ['h', 0.125, 0.045, 0.125, 'ui/f', 'two', 'do'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 1.3, p: [0.03, -0.01, 0], r: [0, 2, -2], c: [1, 7, 0], h: [2, 2, 6], L: ['h', 0.125, 0.050, 0.125, 'ui/f', 'two', 'do'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 1.52, e: 'fast', p: [0.03, -0.01, 0.01], r: [1, 2, -2], c: [2, 6, 0], h: [0, 2, 4], L: ['h', 0.165, 0.035, 0.225, 'u/f', 'two', 'd'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 2.1, p: [0.03, -0.01, 0], r: [0, 2, -2], c: [1, 5, 0], h: [-2, 2, 4], L: ['h', 0.160, 0.005, 0.210, 'u/f', 'two', 'd'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] },
  { t: 3.0, p: [0.03, -0.01, 0], r: [0, 2, -2], c: [1, 3, 0], h: [-3, 2, 3], L: ['b', 0.18, 0.02, 0.07, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.05, 24] }] };
/** her post again, with something in her face that was not there before */
export const POST: Move = { alive: 0.9, drag: 0.09, keys: [
  { t: 0, p: [0.025, -0.012, 0], r: [0, 3, -2], c: [2, 5, 1], h: [2, 16, 2], L: ['b', 0.18, 0.0, 0.05, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.07, 24] },
  { t: 0.9, p: [0.025, -0.014, 0], r: [0, 3, -2], c: [3, 3, 1], h: [11, 6, 3], L: ['b', 0.18, 0.0, 0.05, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.07, 24] },
  { t: 2.0, p: [0.02, -0.006, 0], r: [-1, 2, -2], c: [-1, 0, 0], h: [3, -2, 1], L: ['b', 0.18, 0.0, 0.05, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.07, 24] },
  { t: 3.2, p: [0.02, -0.012, 0], r: [0, 2, -2], c: [1, 0, 0], h: [0, -4, 0], L: ['b', 0.18, 0.0, 0.05, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.07, 24] },
  { t: 5.0, p: [0.02, -0.012, 0], r: [0, 2, -2], c: [2, 0, 0], h: [1, -5, 0], L: ['b', 0.18, 0.0, 0.05, 'd/i', 'relax', 'bo'], fl: [0.10, 0.02, 14], fr: [0.13, 0.07, 24] }] };
/** she turns round on his back and waves to whoever let them in */
const WLEG = { fl: [0.27, 0.24, 14, 0.26, 24], fr: [0.27, 0.24, 14, 0.26, 24], kl: 40, kr: 40, sl: [14, 10], sr: [10, 8] } as const;
export const WAVE: Move = { alive: 0.8, drag: 0.07, step: false, keys: [
  { t: 0, p: [0, 0, 0], r: [-6, 0, 0], c: [5, 8, -15], h: [-12, 12, -14], R: ['c', 0.10, -0.02, 0.18, 'fi/d', 'relax', 'dob'], ...(WLEG as any) },
  { t: 0.5, p: [0, 0, 0], r: [-6, -6, 0], c: [4, -30, -6], h: [-4, -72, 2], R: ['c', 0.24, 0.10, 0.02, 'uo/b', 'open', 'dob'], ...(WLEG as any) },
  { t: 0.80, R: ['c', 0.34, 0.20, -0.02, 'uo/b', 'open', 'dob'] }, { t: 1.02, R: ['c', 0.24, 0.24, -0.02, 'ui/b', 'open', 'dob'] }, { t: 1.24, R: ['c', 0.34, 0.20, -0.02, 'uo/b', 'open', 'dob'] },
  { t: 1.3, p: [0, 0, 0], r: [-6, -8, 0], c: [3, -36, -4], h: [-4, -84, 5], ...(WLEG as any) },
  { t: 1.46, R: ['c', 0.24, 0.24, -0.02, 'ui/b', 'open', 'dob'] }, { t: 1.68, R: ['c', 0.34, 0.20, -0.02, 'uo/b', 'open', 'dob'] }, { t: 1.90, R: ['c', 0.24, 0.24, -0.02, 'ui/b', 'open', 'dob'] }, { t: 2.12, R: ['c', 0.33, 0.20, -0.02, 'uo/b', 'open', 'dob'] },
  { t: 2.5, p: [0, 0, 0], r: [-6, -8, 0], c: [3, -34, -4], h: [-3, -80, 4], R: ['c', 0.27, 0.21, 0.0, 'u/b', 'relax', 'dob'], ...(WLEG as any) },
  { t: 3.3, p: [0, 0, 0], r: [-6, 0, 0], c: [5, 6, -14], h: [-10, 6, -12], R: ['c', 0.10, -0.02, 0.18, 'fi/d', 'relax', 'dob'], ...(WLEG as any) }] };

/** how she holds the lance: beside her, or across the way */
const UPRIGHT = { x: -0.27, y: 0.985, z: 0.16, dir: [-0.03, 1, 0.04] as [number, number, number], slide: -0.14 }, ACROSS = { x: -0.45, y: 0.95, z: 0.30, dir: [-0.80, 0.60, 0.02] as [number, number, number], slide: -0.20 };
export const staff = (who: Extra, k: number) => { const m = (a: number, b: number) => lerp(a, b, k), A = UPRIGHT, B = ACROSS, q = k * (Math.PI / 2 - Math.atan2(B.dir[1], -B.dir[0])), s = Math.sin(q), up = Math.cos(q); carry(who, { x: m(A.x, B.x), y: m(A.y, B.y) + 0.05 * Math.sin(Math.PI * k), z: m(A.z, B.z), dir: [m(A.dir[0], 0) - s, up, 0.03], slide: m(A.slide, B.slide) }); };
/** where the guard stands, and how */
export function post(g: Game, K: Kids) { const { guard } = K, w = (g.world as Sunstair).spots.guard; guard.show(true); guard.at(w.p.x, w.p.y, w.p.z, w.yaw); guard.hands = {}; guard.anim.clear(); guard.play(POST, { fade: 0, at: 3.2, speed: 0 }); staff(guard, 0); guard.settle(); }

/** "Pilgrim hours are over, little man" */
export function gate(g: Game, W: Sunstair, K: Kids) {
  const { boy, girl, guard, ride } = K, c = open(g, 'gate', V(0, 20, 86.6), 0), B = [0.38, -1.5] as [number, number], G = [-0.55, 0] as [number, number], her = () => faceOf(guard), him = () => faceOf(boy), small = () => faceOf(girl); void W;
  c.at(0, () => { boy.anim.clear(); boy.hands = {}; girl.hands = {}; boy.loco.fwd = LADEN; if (!ride.on) ride.mount(); ride.sag = 0.35; stand(c, g, boy, B[0] + 0.12, -7.2, 0); guard.show(true); guard.anim.clear(); guard.hands = {}; stand(c, g, guard, G[0], G[1], 180); guard.play(WARD, { fade: 0 }); staff(guard, 0); for (const a of [boy, girl, guard]) a.settle(); boy.feel('tired', 0.35, 0); girl.feel('tired', 0.7, 0); guard.feel('tired', 0.5, 0); });
  // she stands in the middle of the sun, and the way is shut
  c.shot(0, { p: [[-0.46, 0.30, -5.3], [-0.42, 0.34, -4.5]], l: [[0.02, 1.62, 0], [0.02, 1.52, 0]], fov: [38, 38], hand: 0.08, e: 'io', sh: 9 });
  stroll(c, g, 0.02, 3.5, boy, B, { yaw: -14, ramp: 0.6 }); track(c, 0.2, 2.4, boy, () => W.sun.at, 0.6, 0.05, 4); track(c, 2.4, 19.4, boy, her, 0.95, 0.10, 8); track(c, 2.6, 19.0, girl, her, 0.55, 0, 3);
  c.tween(2.34, 2.80, (u) => staff(guard, u), 'out').tween(2.80, 3.2, (u) => staff(guard, 1 - 0.035 * Math.sin(Math.PI * u) * (1 - u)), 'linear').sfx(2.36, 'cloth', { v: 0.3 }).sfx(2.42, 'whoosh_small', { v: 0.35, rate: 0.8 }).sfx(2.74, 'guard_step', { v: 0.55 }).sfx(2.80, 'chain', { v: 0.25 }); c.at(2.80, () => { c.jolt(0.25, 0.3, 16); }); c.feel(2.6, boy, 'shock', 0.35, 0.12).feel(3.2, boy, 'fear', 0.35, 0.4);
  c.shot(3.75, { p: [[-0.22, 0.98, -2.45], [-0.24, 1.02, -2.25]], l: [[-0.44, 1.50, 0], [-0.45, 1.52, 0]], fov: [30, 28], hand: 0.18, ap: 0.05, range: 0.5, sh: 3 });
  c.line(4.0, 'p20', guard).feel(3.8, guard, 'tender', 0.35, 0.4).feel(5.4, guard, 'tired', 0.4, 0.5);
  // eleven days
  c.at(6.5, () => { ride.sag = 0.55; ride.hitch(); }).sfx(6.55, 'cloth', { v: 0.3 }).sfx(6.75, 'breath', { v: 0.35, rate: 1.25 });
  c.shot(6.75, { p: [[-0.50, 1.36, -0.62], [-0.30, 1.32, -0.76]], l: [() => him().add(c.o(0.0, 0.03, 0)), () => him().add(c.o(0.0, 0.035, 0))], fov: [27, 24], hand: 0.2, ap: 0.08, range: 0.26, sh: 3, e: 'io', key: [78, 26], keyMul: 0.95, ambMul: 0.8, fillMul: 0.55 });
  c.line(7.35, 'p21', boy).feel(7.2, boy, 'plead', 0.8, 0.3).feel(8.4, boy, 'plead', 1, 0.5).feel(10.9, boy, 'sad', 0.8, 0.5).feel(8.3, girl, 'cold', 0.8, 0.5).feel(10.2, girl, 'tired', 0.9, 0.6);
  weep(c, 7.4, 9.4, boy, 0, 0, 1); weep(c, 10.15, 11.5, boy, 0.18, 0.62, 1);
  // what she sees; and nobody else on the whole stair to see it
  c.shot(11.55, { p: [[-0.30, 1.50, -1.22], [-0.34, 1.51, -1.06]], l: [[-0.55, 1.575, 0], [-0.55, 1.58, 0]], fov: [26, 24], hand: 0.15, ap: 0.09, range: 0.18, sh: 3, e: 'io', key: [60, 15] });
  c.feel(11.4, guard, 'neutral', 1, 0.3).feel(12.0, guard, 'sad', 0.55, 0.6).feel(13.3, guard, 'tired', 0.6, 0.5).feel(14.4, guard, 'tender', 0.8, 0.5).gaze(11.5, guard, small, 0.5, 0, 6).at(12.45, () => { guard.look.at = null; }).sfx(14.15, 'breath', { v: 0.3, rate: 0.8 }).gaze(14.5, guard, him, 0.4, 0, 6);
  // the line across the sun goes up
  c.shot(14.75, { p: [[-0.42, 0.34, -4.5], [-0.40, 0.36, -4.2]], l: [[0.02, 1.52, 0], [0.02, 1.54, 0]], fov: [38, 37], hand: 0.12, e: 'io', sh: 5 });
  c.tween(15.08, 15.62, (u) => staff(guard, 1 - u), 'io').sfx(15.1, 'cloth', { v: 0.25 }).sfx(15.12, 'whoosh_small', { v: 0.3, rate: 1.0 }).sfx(15.62, 'guard_step', { v: 0.6, rate: 0.85 }).at(15.62, () => { c.jolt(0.3, 0.3, 16); }).feel(15.5, boy, 'awe', 0.5, 0.3);
  c.shot(16.15, { p: [[-0.02, 1.02, -2.32], [-0.05, 1.04, -2.22]], l: [[-0.46, 1.42, -0.1], [-0.45, 1.39, -0.12]], fov: [31, 29], hand: 0.18, ap: 0.05, range: 0.45, sh: 3 });
  c.line(16.2, 'p22', guard).feel(16.1, guard, 'tender', 1, 0.3).feel(18.2, guard, 'smile', 0.5, 0.5);
  // and they are gone
  c.shot(18.95, { p: [[-0.62, 1.30, -0.62], [-0.30, 1.28, -0.02]], l: [() => him().add(c.o(0.0, 0.05, 0)), () => him().add(c.o(0.0, 0.03, 0))], fov: [29, 32], hand: 0.25, ap: 0.06, range: 0.35, sh: 3, key: [78, 26], keyMul: 0.95, ambMul: 0.8, fillMul: 0.55 });
  weep(c, 18.95, 18.96, boy, 0.3, 0.8, 0.8); c.line(19.0, 'p23', boy).feel(18.9, boy, 'joy', 1, 0.2).feel(19.2, girl, 'smile', 0.8, 0.4).at(19.4, () => { boy.look.at = null; }); stroll(c, g, 19.35, 20.5, boy, [0.44, -0.55], { ramp: 0.5 });
  c.at(20.5, () => { stand(c, g, boy, 0.30, 2.3, 0); boy.settle(); girl.settle(); guard.anim.clear(); stand(c, g, guard, G[0], G[1], 62); guard.play(TWO, { fade: 0, speed: 0 }); staff(guard, 0); guard.settle(); boy.feel('smile', 1, 0); }); stroll(c, g, 20.51, 24.15, boy, [0.18, 6.9], { ramp: 0.05 });
  c.at(20.75, () => { ride.loose.R = true; girl.play(WAVE, { fade: 0.25 }); });
  c.shot(20.5, { p: [[-0.42, 0.26, 0.55], [-0.40, 0.30, 0.80]], l: [[0.20, 1.42, 5.0], [0.12, 1.62, 6.0]], fov: [36, 33], hand: 0.15, ap: 0.02, range: 3, sh: 7, focus: () => boy.worldPos('chest') });
  c.at(23.65, () => { guard.play(TWO, { fade: 0 }); guard.feel('smile', 0.5, 0); });
  c.shot(23.7, { p: [[0.42, 1.42, 1.30], [0.36, 1.43, 1.18]], l: [[-0.52, 1.52, 0.02], [-0.52, 1.53, 0.02]], fov: [30, 28], hand: 0.15, ap: 0.06, range: 0.35, sh: 3, e: 'io' }); c.feel(24.45, guard, 'smile', 1, 0.5).sfx(23.95, 'cloth', { v: 0.2 });
  // her post. For the rest of her life she will not have moved from it
  c.at(26.65, () => { ride.loose.R = false; girl.anim.clear(); girl.play(RIDE, { fade: 0, loop: true }); stand(c, g, boy, 0.42, 6.2, 0); boy.settle(); girl.settle(); guard.anim.clear(); stand(c, g, guard, G[0], G[1], 180); guard.play(POST, { fade: 0 }); staff(guard, 0); guard.settle(); }); stroll(c, g, 26.66, 31.75, boy, [0.10, 11.4], { ramp: 0.05 });
  c.shot(26.65, { p: [[-0.12, 1.36, -1.62], [-0.20, 1.40, -1.40]], l: [[-0.30, 1.62, 0], [-0.32, 1.62, 0]], fov: [28, 27], hand: 0.1, ap: 0.06, range: 0.3, sh: 3, e: 'io', focus: her }); c.feel(26.75, guard, 'smile', 0.8, 0).feel(28.75, guard, 'tender', 0.5, 0.9).feel(30.15, guard, 'tired', 0.3, 0.9).sfx(28.15, 'breath', { v: 0.25, rate: 0.75 });
  c.at(31.55, () => {}); c.end = () => { calm(boy, girl); ride.loose = {}; girl.anim.clear(); if (!ride.on) ride.mount(); else girl.play(RIDE, { fade: 0, loop: true }); ride.sag = 0; const p = W.spots.gateIn.p; boy.at(p.x, p.y, p.z, 0); K.P.tp(boy.pos.clone(), 0); boy.settle(); girl.settle(); post(g, K); };
  void clamp; void ease; return c;
}
