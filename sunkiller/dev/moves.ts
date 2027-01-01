// Dev only: every hand-keyed move, by name, for the animation bench.
import type { Move } from '../src/anim/pose';
import { LOW, PULL } from '../src/cine/wayside';
import { DAYBREAK_MOVES } from '../src/cine/daybreak';
import { PLAY_MOVES } from '../src/game/moves';
import { CLIMB, FALL, REEL, SLAM, SWEEP } from '../src/foes/husk';
import { BRACE, RISE, SIT, THROWN } from '../src/cine/above';
import { CARRY, DOZE, RIDE } from '../src/chars/ride';
import { DIVE, RUSH, TOSSED, TRAIL, HANG, SKID, SPIKE } from '../src/cine/fight';
import { PAST, PERCH, RIP, TURN, RISEN } from '../src/cine/storm';
import { READY } from '../src/cine/entrance';
import { ALONE, BOW, CINDER, HOLDON, INSTEAD, LAST, REACHES, STUCK, TAKEN, TICKLE, TUG } from '../src/cine/sunbreak';
import { BENCH, KNEEL, POST, TWO, WARD, WAVE } from '../src/cine/lastlight';
export const MOVES: Record<string, Move> = {
  ...DAYBREAK_MOVES, ...PLAY_MOVES, CLIMB, FALL, REEL, SLAM, SWEEP, BRACE, RISE, SIT, THROWN, CARRY, DOZE, RIDE, LOW, PULL, RUSH, DIVE, TRAIL, TOSSED, HANG, SKID, SPIKE, PAST, PERCH, RIP, RISEN, TURN, ALONE, BOW, CINDER, HOLDON, INSTEAD, LAST, REACHES, STUCK, TAKEN, TICKLE, TUG, READY, BENCH, KNEEL, POST, TWO, WARD, WAVE,
  // calibration
  tHands: { alive: 0, drag: 0, keys: [
    { t: 0, L: ['c', 0.17, 0, 0.42, 'u/f', 'open'], R: ['c', 0.17, 0, 0.42, 'u/f', 'open'], fl: [0.12, 0, 5], fr: [0.12, 0, 5] },
    { t: 1, L: ['c', 0.17, 0, 0.42, 'u/f', 'fist'], R: ['c', 0.17, 0, 0.42, 'u/f', 'fist'] }, { t: 2, L: ['c', 0.17, 0, 0.42, 'u/f', 'point'], R: ['c', 0.17, 0, 0.42, 'u/f', 'claw'] }, { t: 3, L: ['c', 0.17, 0, 0.42, 'u/f', 'grip'], R: ['c', 0.17, 0, 0.42, 'u/f', 'relax'] }, { t: 4, L: ['c', 0.03, -0.08, 0.32, 'fu/i', 'pray'], R: ['c', 0.03, -0.08, 0.32, 'fu/i', 'pray'] }] },
  tStance: { alive: 0, drag: 0, keys: [
    { t: 0 }, { t: 1, p: [0, -0.24, 0], r: [8, -35, 0], c: [14, -30, 0], h: [4, 0, 0], L: ['c', 0.12, -0.12, 0.42, 'fu/i', 'open'], R: ['b', 0.36, 0.06, -0.12, 'bd/i', 'grip'], fl: [0.16, 0.38, 10], fr: [0.22, -0.36, 60] },
    { t: 2, p: [0, -0.62, 0], r: [4, 0, 0], c: [22, 0, 0], h: [30, 0, 0], L: ['w', 0.28, 0.12, 0.35, 'f/d', 'open'], R: ['w', -0.24, 0.08, 0.30, 'f/d', 'fist'], fl: [0.14, 0.32, 8], fr: [0.12, -0.42, 8, 0, 48] },
    { t: 3, p: [0, 0.0, 0], c: [-14, 0, 0], h: [-24, 0, 0], L: ['c', 0.22, 0.5, 0.1, 'u/i', 'spread'], R: ['c', 0.22, 0.5, 0.1, 'u/i', 'spread'], fl: [0.12, 0.05, 8, 0, 20], fr: [0.12, -0.05, 8, 0, 20] },
    { t: 4, p: [0, -0.08, 0], r: [0, 20, 0], c: [6, 40, 0], h: [6, 0, 0], L: ['b', 0.2, 0.0, -0.06, 'd/i', 'relax'], R: ['c', 0.06, 0.02, 0.60, 'f/i', 'point'], fl: [0.12, -0.2, 40], fr: [0.12, 0.25, 0] }] },
};
