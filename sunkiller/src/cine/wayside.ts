// By the way: three small things on the stair that nobody has to do. A bird that does not answer, one more candle, a bell.
// They are here so that there is something to lose.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Sunstair } from '../world/sunstair';
import type { Kids } from './lastlight';
import type { Cut } from './cut';
import type { Move } from '../anim/pose';
import { V, calm, faceOf, mist, open, stand, touch, track } from './kit';
import { LADEN } from './lastlight';
import { rad, sstep } from '../core/math';

/** down on one knee with her on his back, a hand free for a moment */
export const LOW: Move = { alive: 0.8, drag: 0.07, keys: [
  { t: 0 }, { t: 0.78, p: [0.02, -0.52, 0.04], r: [8, 0, 0], c: [13, -6, 0], h: [4, -8, 0], fl: [0.10, 0.30, 6, 0, 0], fr: [0.11, -0.36, 12, 0, 60] },
  { t: 3.0, p: [0.02, -0.53, 0.05], r: [9, 0, 0], c: [15, -7, 0], h: [0, -8, 0], fl: [0.10, 0.30, 6, 0, 0], fr: [0.11, -0.36, 12, 0, 60] }, { t: 4.2, p: [0.02, -0.52, 0.04], r: [8, 0, 0], c: [11, -5, 0], h: [-12, -10, 2], fl: [0.10, 0.30, 6, 0, 0], fr: [0.11, -0.36, 12, 0, 60] }] };
/** up on his toes for the rope, and down with all his weight, and hers */
export const PULL: Move = { alive: 0.8, drag: 0.07, keys: [
  { t: 0 }, { t: 0.55, p: [0, 0.035, 0.03], r: [-3, 0, 0], c: [2, -6, 0], h: [-26, -6, 0], fl: [0.08, 0.06, 6, 0, -14], fr: [0.09, -0.04, -8, 0, -18] }, { t: 0.72, p: [0, 0.04, 0.03], r: [-3, 0, 0], c: [2, -7, 0], h: [-28, -6, 0], fl: [0.08, 0.06, 6, 0, -14], fr: [0.09, -0.04, -8, 0, -18] },
  { t: 1.02, p: [0, -0.20, 0.0], r: [10, 0, 0], c: [26, -8, 0], h: [2, -6, 0], fl: [0.10, 0.08, 6, 0, 0], fr: [0.11, -0.06, -8, 0, 0], e: 'fast' }, { t: 1.55, p: [0, -0.03, 0.0], r: [-2, 0, 0], c: [6, -4, 0], h: [-24, -4, 0], fl: [0.10, 0.08, 6], fr: [0.11, -0.06, -8] }, { t: 2.4 }] };

/** both of them put down somewhere, standing, she on his back */
function begin(c: Cut, g: Game, K: Kids, x: number, z: number, yaw: number, sag = 0.1) { const { boy, girl, ride } = K; boy.anim.clear(); boy.hands = {}; girl.hands = {}; boy.loco.fwd = LADEN; boy.loco.speed = 0; if (!ride.on) ride.mount(); ride.sag = sag; ride.busy = {}; stand(c, g, boy, x, z, yaw); boy.settle(); girl.settle(); }
/** and afterwards they are standing there still */
function done(g: Game, K: Kids) { const { boy, girl, ride } = K; calm(boy, girl); boy.anim.free(0.3); ride.busy = {}; if (!ride.on) ride.mount(); K.P.tp(boy.pos.clone(), (boy.root.rotation.y * 180) / Math.PI); void g; }

/** "Say hello to it." */
export function bird(g: Game, W: Sunstair, K: Kids) {
  const { boy, girl } = K, B = W.bird, b0 = B.home.clone(), c = open(g, 'bird', V(b0.x - 0.86, 3.3, b0.z - 0.30), 90), it = () => B.root.position.clone().add(V(0, 0.10, 0)), him = () => faceOf(boy), her = () => faceOf(girl), T = 10.2;
  c.at(0, () => { begin(c, g, K, 0, 0, -12); boy.feel('smile', 0.25, 0); girl.feel('awe', 0.45, 0); B.put(b0, rad(-86)); B.watch = girl.worldPos('head'); }); track(c, 0, 7.6, boy, it, 0.9, 0.05, 6); track(c, 0, 7.6, girl, it, 1, 0.05, 7);
  // from the bird's side of it: two faces, cheek to cheek, being very polite
  c.shot(0, { p: [[-0.98, 1.02, 1.62], [-0.90, 1.02, 1.50]], l: [[-0.06, 1.10, 0.05], [-0.06, 1.12, 0.05]], fov: [31, 28], hand: 0.18, ap: 0.09, range: 0.28, sh: 3, e: 'io', focus: her, key: [18, 18], keyMul: 0.85, near: 0.05 });
  c.line(0.45, 'p41', boy).line(1.95, 'p42', girl).feel(1.7, girl, 'resolve', 0.35, 0.3).feel(2.7, girl, 'awe', 0.6, 0.4); c.at(2.9, () => { B.watch = girl.worldPos('head'); });
  // it thinks about that
  c.shot(3.45, { p: [[-0.58, 1.34, -0.80], [-0.54, 1.30, -0.62]], l: [() => it(), () => it()], fov: [30, 25], hand: 0.18, ap: 0.10, range: 0.16, sh: 3, e: 'io', focus: it, near: 0.05 });
  c.at(3.95, () => { B.hop(b0.clone().add(V(-0.10, 0, 0.10))); }).sfx(4.0, 'step_stone', { v: 0.12, rate: 2.4 }).at(4.35, () => { B.hop(b0.clone().add(V(-0.13, 0, 0.22))); }).sfx(4.4, 'step_stone', { v: 0.10, rate: 2.6 }).sfx(4.75, 'chirp', { v: 0.7 }); c.line(5.35, 'p43', girl).feel(5.2, girl, 'neutral', 0.6, 0.3);
  // "It's shy."
  c.shot(6.75, { p: [[-0.66, 1.17, 0.96], [-0.58, 1.20, 0.84]], l: [[-0.06, 1.14, 0.03], [-0.06, 1.17, 0.03]], fov: [33, 31], hand: 0.2, ap: 0.09, range: 0.24, sh: 3, e: 'io', focus: her, key: [18, 18], keyMul: 0.85, near: 0.04 });
  c.line(6.95, 'p44', boy).feel(6.8, boy, 'smile', 0.7, 0.3).sfx(8.02, 'chirp', { v: 0.55, rate: 1.1 }).at(8.12, () => { B.fly(V(0.62, 0.42, 0.72)); g.fx.burst({ n: 5, p: it(), r: 0.05, dir: V(0, 1, 0), cone: 1.2, speed: [0.3, 0.9], life: [1.4, 2.4], size: [0.018, 0.032], color: ['#fff6ea', '#8fa3c4'], add: 0, alpha: 1, bright: 1, grav: 0.35, drag: 2.2, swirl: 0.5, spr: 'feather', spin: [1, 4] }); }).sfx(8.12, 'wings', { v: 0.5, rate: 1.6 });
  const after = (lim: number) => { const o = V(); return () => { const p = it(), h = her(); o.subVectors(p, h); const r = Math.hypot(o.x, o.z), y = Math.min(o.y, r * lim); return p.set(h.x + o.x, h.y + y, h.z + o.z); }; }; track(c, 8.15, T, boy, after(0.34), 1, 0.12, 9); track(c, 8.15, T, girl, after(0.42), 1, 0.12, 10); c.feel(8.25, girl, 'joy', 0.9, 0.22).feel(8.5, boy, 'smile', 0.9, 0.4); void him;
  c.at(T, () => {}); c.end = () => { B.root.visible = false; B.state = 'gone'; done(g, K); }; return c;
}

/** one more candle */
export function candle(g: Game, W: Sunstair, K: Kids) {
  const { boy, girl, ride } = K, w = W.wicks[4], YAW = 62, d = V(Math.sin(rad(YAW)), 0, Math.cos(rad(YAW))), c = open(g, 'candle', V(w.p.x, 6.6, w.p.z).addScaledVector(d, -0.50), YAW), tip = () => w.p.clone().add(V(0, 0.055, 0)), her = () => faceOf(girl), T = 8.6; let lit = -9;
  c.at(0, () => { begin(c, g, K, 0, 0, 0); boy.feel('tired', 0.3, 0); girl.feel('tired', 0.4, 0); W.flames.set(w.i, 0); }).play(0.05, boy, LOW, { fade: 0.3 }); track(c, 0, 5.0, boy, tip, 0.9, 0.05, 7); track(c, 0.2, 5.2, girl, tip, 0.9, 0.05, 6);
  c.world = (dt) => { if (lit < -1) return; lit += dt; for (const x of W.wicks) W.flames.set(x.i, x === w ? Math.min(0.95, lit * 1.5) : 0.8 + 1.0 * Math.exp(-((lit - 0.45 - x.p.distanceTo(w.p) * 0.6) ** 2) / 0.06)); };
  // from among the flames, looking up
  c.shot(0, { p: [[-1.02, 0.56, 1.14], [-0.88, 0.50, 1.00]], l: [[0.02, 0.80, 0.14], [0.03, 0.60, 0.20]], fov: [48, 44], hand: 0.18, ap: 0.05, range: 0.4, sh: 3, e: 'io', focus: her, keyMul: 0.7, ambMul: 0.8, near: 0.05 });
  c.at(0.45, () => { ride.busy.R = true; }); touch(c, 0.5, 2.35, boy, 'R', tip, { in: 0.6, out: 0.75, fingers: 'pinch', pole: V(-0.7, -0.6, -0.2) }); c.at(2.4, () => { ride.busy.R = false; });
  c.at(1.42, () => { lit = 0; W.flames.set(w.i, 0.05); g.fx.light({ p: tip, color: '#ffae58', i: 0.46, r: 1.8, life: 7, haze: 0.05, curve: (u) => sstep(0, 0.08, u) * (0.86 + 0.14 * Math.sin(u * 61)) }); g.fx.burst({ n: 12, p: tip(), r: 0.01, dir: V(0, 1, 0), cone: 0.9, speed: [0.2, 0.9], life: [0.3, 0.7], size: [0.003, 0.007], spr: 'spark', bright: 5, cool: 0.6, grav: 1.2, drag: 2 }); }).sfx(1.38, 'lamp_on', { v: 0.32, rate: 1.7 }).sfx(1.95, 'chime', { v: 0.4 });
  c.feel(1.6, girl, 'awe', 0.8, 0.35).feel(1.7, boy, 'smile', 0.45, 0.5).line(2.75, 'p45', girl).feel(2.6, girl, 'sad', 0.45, 0.4); track(c, 5.2, T, girl, () => c.w(-0.15, 3.2, 3.2), 0.9, 0.05, 3);
  // and there is somebody standing over them with her arms up, holding nothing yet
  c.shot(4.45, { p: [[-1.05, 0.34, -1.95], [-1.15, 0.30, -2.55]], l: [[0.05, 1.10, 0.9], [0.30, 2.75, 1.9]], fov: [52, 60], hand: 0.12, sh: 9, e: 'io' }); c.line(4.65, 'p46', boy).feel(4.6, boy, 'smile', 0.8, 0.3).feel(5.6, girl, 'smile', 0.7, 0.5); c.at(5.4, () => { boy.anim.free(0.8); }); track(c, 5.6, T, boy, () => c.w(-0.1, 3.4, 3.2), 0.8, 0.05, 3);
  c.at(T, () => {}); c.end = () => { for (const x of W.wicks) W.flames.set(x.i, 0.85); done(g, K); }; return c;
}

/** the pilgrims' bell */
export function bell(g: Game, W: Sunstair, K: Kids) {
  const { boy, girl, ride } = K, Q = V(-7.9, 13.3, 58.2), YAW = -20, d = V(Math.sin(rad(YAW)), 0, Math.cos(rad(YAW))), c = open(g, 'bell', Q.clone().addScaledVector(d, -0.40).add(V(Math.cos(rad(YAW)), 0, -Math.sin(rad(YAW))).multiplyScalar(-0.09)), YAW), rope = () => W.rope(), her = () => faceOf(girl), T = 10.4, top = () => V(-7.9, 16.3, 58.2);
  c.at(0, () => { begin(c, g, K, 0, 0, 0); boy.feel('resolve', 0.5, 0); girl.feel('awe', 0.5, 0); }).play(0.12, boy, PULL, { fade: 0.25 }); track(c, 0, 2.6, boy, top, 0.8, 0.1, 6); track(c, 0, 2.6, girl, top, 1, 0.1, 6);
  // on his toes
  c.shot(0, { p: [[-0.62, 0.50, 1.16], [-0.56, 0.44, 1.02]], l: [[-0.05, 1.16, 0.05], [-0.05, 1.30, 0.05]], fov: [50, 53], hand: 0.2, ap: 0.03, range: 0.6, sh: 4, e: 'io', focus: her, key: [22, 20], keyMul: 0.9, near: 0.05 });
  c.at(0.15, () => { ride.busy.L = true; }); touch(c, 0.2, 2.05, boy, 'L', rope, { in: 0.42, out: 0.5, fingers: 'grip', len: 0.0, tip: 'hand', pole: V(0.8, -0.3, -0.1) }); c.at(2.1, () => { ride.busy.L = false; });
  c.tween(0.62, 1.02, (u) => { W.bell.tug = 0.16 * u; }, 'io').at(1.02, () => { W.bell.ring(1.15); }).tween(1.10, 1.7, (u) => { W.bell.tug = 0.16 * (1 - u); }, 'out').sfx(0.9, 'creak', { v: 0.6 });
  // and the whole sky answers
  c.shot(1.40, { p: [[0.70, 0.26, 2.42], [0.78, 0.22, 2.50]], l: [[0.04, 1.75, 0.2], [0.05, 2.5, 0.2], [0.15, 4.4, 0.2], [0.10, 5.2, 0.2]], fov: [60, 68], hand: 0.2, sh: 7, e: 'io' });
  c.sfx(1.52, 'bell', { v: 1 }).kick(1.52, 0.35, 0.8).at(1.56, () => { W.pigeons.burst(); g.fx.warp({ kind: 'ring', p: top(), r: [0.4, 9], life: 1.1, k: 0.7 }); g.fx.burst({ n: 26, p: top().add(V(0, 0.7, 0)), box: V(1.2, 0.2, 0.3), dir: V(0, 1, 0), cone: 1.3, speed: [0.3, 1.6], life: [2.4, 5], size: [0.03, 0.06], color: ['#fff6ea', '#e9d9c4'], add: 0, alpha: 1, bright: 1, grav: 0.28, drag: 1.8, swirl: 0.7, spr: 'feather', spin: [1, 4] }); }).sfx(1.58, 'wings', { v: 1 }).sfx(1.75, 'wings', { v: 0.7, rate: 0.85 }).at(2.9, () => { W.bell.ring(0.25); }).sfx(3.45, 'bell', { v: 0.45, rate: 1.0 });
  // she laughs, for the first time in eleven days. (They have stepped past the rope: it swings behind them now)
  const Z = 1.15; c.at(4.05, () => { stand(c, g, boy, 0, Z, 0); boy.settle(); ride.mount(); });
  c.shot(4.15, { p: [[-0.62, 1.12, Z + 1.00], [-0.54, 1.16, Z + 0.84]], l: [[-0.06, 1.15, Z + 0.03], [-0.06, 1.18, Z + 0.03]], fov: [34, 31], hand: 0.22, ap: 0.09, range: 0.26, sh: 3, e: 'io', focus: her, key: [62, 18], keyMul: 0.6, near: 0.04 });
  c.feel(3.9, girl, 'laugh', 1, 0.2).feel(4.3, boy, 'joy', 0.7, 0.4).feel(5.9, girl, 'smile', 0.8, 0.4).line(6.0, 'p47', girl).feel(6.9, boy, 'resolve', 0.5, 0.25).line(7.15, 'p48', boy).feel(8.6, girl, 'joy', 0.7, 0.4).feel(9.0, boy, 'smile', 0.6, 0.5); mist(c, 5.2, boy, 0.8); mist(c, 6.75, boy, 0.6);
  track(c, 2.6, 5.7, girl, () => c.w(-0.9, 2.5, 3.2 + (c.t > 4.05 ? Z : 0)), 1, 0.12, 5); track(c, 2.6, 6.9, boy, () => c.w(-0.7, 2.2, 3.2 + (c.t > 4.05 ? Z : 0)), 0.8, 0.1, 5); track(c, 5.7, T, girl, () => c.w(-0.12, 1.12, Z + 0.95), 0.8, 0, 6); track(c, 6.9, T, boy, () => c.w(0.9, 1.25, 2.2 + Z), 0.7, 0.05, 6);
  c.at(T, () => {}); c.end = () => { done(g, K); }; return c;
}
