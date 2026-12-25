// Lastlight: the last evening there was. A boy, a girl on his back, a hundred and thirty steps, and the sun.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Sunstair } from '../world/sunstair';
import type { Extra } from '../chars/cast';
import type { Ride } from '../chars/ride';
import type { Bracelet } from '../chars/beads';
import type { Player } from '../game/player';
import { V, open, stand, stroll } from './kit';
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
  c.line(8.8, 'p02', boy).feel(8.7, boy, 'smile', 0.45, 0.3).gaze(8.3, girl, by(-0.1, 0.20, 1.1), 0.7, 0, 9).feel(9.9, girl, 'resolve', 0.35, 0.3).gaze(9.9, girl, by(0.26, 0.20, 0.7), 0.8, 0, 5).line(10.2, 'p03', girl).line(13.1, 'p04', boy).feel(13.0, boy, 'smile', 0.8, 0.35).feel(13.9, girl, 'smile', 0.6, 0.6).gaze(13.9, girl, () => W.sun.at, 0.8, 0.1, 3).gaze(8.4, boy, () => W.sun.at, 0.5, 0.05, 4);
  // up there
  c.shot(16.1, { p: [[-0.85, 0.85, -2.3], [-0.45, 1.55, -3.3], [0.1, 1.95, -4.0]], l: [[0.1, 1.75, 6], [0, 2.15, 6], [0, 2.0, 6]], on: boy.root, lag: 0.15, fov: [44, 48], hand: 0.2, e: 'io', sh: 9 });
  c.at(19.7, () => { ride.sag = 0.5; ride.hitch(); }).feel(20.6, boy, 'resolve', 0.4, 0.4);
  c.at(22.0, () => {}); void up; c.end = () => { boy.loco.speed = 0; boy.look.at = girl.look.at = null; look.fade.value = 0; };
  return c;
}
