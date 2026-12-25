// The effects that matter, each written like a move: something is drawn in, it builds, it breaks for two or three frames, it
// carries on, and it leaves something behind. Two hands draw them. The light is a woodcut: rays, straight lines, a drawn sun,
// white only at the very peak, then gold, amber, ember, grey ash. The Hush is spilt ink: crawling fingers, a black heart, a thin
// cold rim, and it never shines. Nothing here plays a sound or hurts anyone; whoever calls it does both on the same beat.
import * as THREE from 'three/webgpu';
import type { Fx } from './fx';
import type { Glow } from '../render/cel';
import { Rng, clamp, ease, lerp, sstep } from '../core/math';

type P = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), R = new Rng(41);
export const GOLD = ['#ffd68a', '#ffb040'], INK = ['#07060c', '#1b1826'], COLD = '#b4c4f2', ASH = ['#8d93a6', '#5d6274'];
const across = (d: P) => (Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(d.z, 0, -d.x).normalize());
const flat = (d: P) => V(d.x, 0, d.z).normalize();

// ───────────────────────────── the sword ─────────────────────────────
/** the edge goes through something. `along` is the way the edge travels, `out` is away from whoever struck, `at` follows the one who was hit */
export function wound(fx: Fx, o: { p: P; at?: () => P; along: P; out: P; big?: boolean; floor?: number }) {
  const big = !!o.big, A = o.along.lengthSq() > 1e-6 ? o.along.clone().normalize() : across(o.out), L = big ? 1.0 : 0.66, at = o.at ?? (() => o.p), way = A.clone().multiplyScalar(0.85).addScaledVector(o.out, 0.65).normalize(), floor = o.floor, p = o.p.clone();
  // the instant: one straight line of light, a small sun where it starts, the ground lit
  fx.beam({ a: p, b: p, w: big ? 0.036 : 0.024, life: big ? 0.18 : 0.14, i: 4.2, color: '#fff0cc', ends: [0.45, 0.45], n: 0.1, follow: (a, b) => { const c = at(); a.copy(c).addScaledVector(A, -L * 0.9); b.copy(c).addScaledVector(A, L * 1.1); } });
  fx.flare({ p, size: big ? 1.15 : 0.62, style: 'sun', spikes: big ? 14 : 9, life: big ? 0.18 : 0.13, i: big ? 1.3 : 1 }); fx.light({ p, i: big ? 2.4 : 1.4, r: big ? 6 : 4.2, life: big ? 0.30 : 0.20, haze: 0.12 }); if (big) fx.warp({ p, r: [0.15, 1.8], life: 0.30, k: 1.2 });
  // what flies, flies the way the edge went
  fx.burst({ n: big ? 32 : 14, p, r: 0.05, dir: way, cone: big ? 0.42 : 0.30, speed: [3.5, big ? 13 : 9.5], life: [0.16, big ? 0.62 : 0.44], size: [0.007, 0.017], color: GOLD, bright: 6, spr: 'streak', stretch: 1.1, drag: 2.6, grav: 9, cool: 1, floor });
  fx.burst({ n: big ? 9 : 4, p, r: 0.08, dir: way, cone: 0.5, speed: [1.5, 6], life: [0.4, 0.9], size: [0.012, 0.028], color: GOLD, bright: 3, spr: 'shard', spin: [4, 14], drag: 1.4, grav: 8, cool: 2, floor });
  // the dark it cut out: drops, then ash that hangs
  fx.burst({ n: big ? 18 : 9, p, r: 0.10, dir: way.clone().addScaledVector(UP, 0.4).normalize(), cone: 0.45, speed: [1.5, big ? 7 : 5.2], life: [0.35, 0.85], size: [0.016, 0.055], color: INK, add: 0, bright: 1, spr: 'dot', stretch: 0.45, drag: 1.1, grav: 9, floor });
  fx.burst({ n: big ? 14 : 6, p, r: 0.18, dir: way, cone: 0.8, speed: [0.2, 1.3], life: [0.7, 1.6], size: [0.010, 0.026], color: INK, add: 0, bright: 1, spr: 'ash', spin: [1, 5], drag: 1.4, grav: -0.35, swirl: 0.5, delay: [0.04, 0.18], fadeIn: 0.2 });
  // it smoulders: embers drip from it, a breath of black smoke, and whoever was struck slides back through the ash
  fx.burst({ n: big ? 16 : 8, p, r: 0.10, dir: way, cone: 0.7, speed: [0.3, 2.2], life: [0.55, big ? 1.5 : 1.1], size: [0.006, 0.014], color: GOLD, bright: 3.6, spr: 'ember', stretch: 0.4, drag: 1.6, grav: 3.2, swirl: 0.3, cool: 2, delay: [0.02, 0.22], floor });
  for (let i = 0, n = big ? 4 : 2; i < n; i++) fx.flip('puff', { p: p.clone().addScaledVector(A, R.range(-0.4, 0.4) * L), v: way.clone().multiplyScalar(R.range(0.2, 0.9)), drag: 2, size: R.range(0.16, 0.30) * (big ? 1.4 : 1), grow: 1.8, life: R.range(0.55, 1.0), dark: '#0b0a11', light: '#3a3547', alpha: 0.55, rise: 0.25, delay: R.range(0.03, 0.15) });
  if (floor !== undefined) fx.dust({ p: V(p.x, floor, p.z).addScaledVector(flat(o.out), 0.2), r: big ? 0.5 : 0.28, n: big ? 9 : 5, size: big ? 0.2 : 0.13, life: 0.85, dir: flat(o.out).multiplyScalar(big ? 1.9 : 1.1), delay: 0.03 }); if (big) fx.blast(V(p.x, floor ?? p.y, p.z), 4, 0.4, 14);
  // and the cut stays lit a moment, spitting
  fx.bolt({ a: () => at().clone().addScaledVector(A, -L * 0.55), b: () => at().clone().addScaledVector(A, L * 0.62), w: big ? 0.013 : 0.009, jag: 0.13, fork: big ? 0.4 : 0.2, life: 0.12, grow: 0.02, dur: big ? 0.42 : 0.24, rate: 13, fine: 4, i: 1.2, delay: 0.05 });
}
/** the edge meets something it cannot cut */
export function turned(fx: Fx, p: P, back: P, floor?: number) { fx.burst({ n: 14, p, dir: back, cone: 0.7, speed: [2, 7], life: [0.2, 0.75], size: [0.005, 0.011], spr: 'streak', stretch: 1, color: '#9fb0cc', bright: 2.6, grav: 9, floor }); fx.warp({ p, r: [0.05, 0.7], life: 0.2, k: 0.7 }); fx.flare({ p, size: 0.34, life: 0.09, style: 'sun', spikes: 11, color: '#cfdcf2', i: 0.7 }); fx.light({ p, color: '#c8d6f4', i: 0.8, r: 3, life: 0.12, haze: 0 }); }
/** the last cut runs into the ground: a line that stays, stone chips, the ash thrown aside */
export function gash(fx: Fx, p: P, dir: P, yaw: number) {
  const f = flat(dir); fx.mark({ kind: 'gash', p, r: 1.25, yaw, life: 5.5, hot: 1.6, i: 1.5 }); fx.burst({ n: 30, p, dir: f.clone().addScaledVector(UP, 0.55).normalize(), cone: 0.40, speed: [3, 11], life: [0.18, 0.62], size: [0.006, 0.015], color: GOLD, spr: 'streak', stretch: 1.2, bright: 6, drag: 2.2, grav: 10, cool: 1, floor: p.y });
  fx.rubble({ p, n: 7, size: [0.018, 0.05], speed: [2, 4.6], dir: f.clone().addScaledVector(UP, 0.9).normalize(), cone: 0.45, r: 0.25, heat: 0.22 }); fx.dust({ p, r: 0.42, n: 6, size: 0.17, life: 0.8, dir: f.clone().multiplyScalar(1.4) }); fx.light({ p: p.clone().setY(p.y + 0.3), i: 3, r: 4.5, life: 0.28, haze: 0.1 }); fx.warp({ p: p.clone().setY(p.y + 0.1), r: [0.2, 1.9], life: 0.30, k: 0.9, up: UP }); fx.blast(p, 4.5, 0.5, 16);
}

// ───────────────────────────── the step through light ─────────────────────────────
/** he comes apart into light and is gone from here */
export function leaveLight(fx: Fx, o: { chest: P; feet: P; dir: P; len: number }) {
  fx.warp({ kind: 'pinch', p: o.chest.clone(), r: [1.0, 0.5], life: 0.17, k: 1.3 }); fx.mark({ kind: 'clear', p: o.feet.clone(), r: 0.95, life: 4, spread: 0.2 }); fx.blast(o.feet, 3.6, 0.45, 18);
  fx.strand({ n: 11, p: o.chest.clone(), axis: o.dir, r: [[0.12, 0.40], [0.04, 0.26]], h: [o.len * 0.72, o.len * 1.02], turns: [0.10, 0.42], life: [0.20, 0.32], tail: 0.17, w: 0.030, rush: 0, i: 1.5, stray: 0.10, color: GOLD });
  fx.burst({ n: 24, p: o.chest, r: 0.34, dir: o.dir, cone: 0.45, speed: [0.4, 3.4], life: [0.35, 1.0], size: [0.007, 0.020], color: GOLD, bright: 4.5, spr: 'ember', drag: 2.8, grav: -0.5, swirl: 0.4, stretch: 0.5, cool: 2, floor: o.feet.y }); fx.light({ p: o.chest.clone(), i: 1.5, r: 4.5, life: 0.20, haze: 0.2 });
  for (let i = 0; i < 9; i++) fx.burst({ n: 2, p: o.chest.clone().addScaledVector(o.dir, o.len * (0.12 + 0.09 * i)), r: 0.30, speed: [0.05, 0.4], life: [0.5, 1.5], size: [0.006, 0.013], color: GOLD, bright: 3, spr: 'ember', drag: 1, grav: -0.25, swirl: 0.5, cool: 2, delay: [0.03 * i, 0.03 * i + 0.05] }); // what is left of the way he came
}
/** and stands here */
export function arriveLight(fx: Fx, o: { chest: P; feet: P; dir: P }) {
  fx.burst({ n: 12, p: o.chest, r: 0.42, dir: o.dir, cone: 0.35, speed: [1.6, 5.2], life: [0.25, 0.7], size: [0.007, 0.018], color: GOLD, bright: 4.5, spr: 'ember', drag: 3.4, grav: 2, stretch: 0.9, cool: 2, floor: o.feet.y }); fx.dust({ p: o.feet.clone().addScaledVector(o.dir, 0.25), r: 0.26, n: 6, size: 0.14, life: 0.65, dir: o.dir.clone().multiplyScalar(1.5) }); fx.light({ p: o.chest.clone(), i: 2.7, r: 4.8, life: 0.26, haze: 0.2 }); fx.warp({ p: o.chest.clone(), r: [0.2, 1.25], life: 0.26, k: 0.7 }); fx.strand({ n: 10, p: o.chest.clone().addScaledVector(o.dir, -1.5), axis: o.dir, r: [[0.22, 0.62], [0.05, 0.34]], h: [1.35, 1.75], turns: [0.02, 0.14], life: [0.13, 0.24], tail: 0.15, w: 0.028, rush: 1, i: 1.3, stray: 0.05, color: GOLD }); // the last of him catches up
}
/** the blow landed where he had been: the dark itself cracks like a pane */
export function perfect(fx: Fx, o: { p: P; feet: P; out: P }) {
  fx.warp({ kind: 'glass', p: o.p.clone(), r: [0.5, 1.75], life: 0.75, k: 1.5, glint: 0.9 }); fx.flare({ p: o.p.clone(), style: 'sun', size: 1.35, spikes: 18, life: 0.26, i: 1.3 }); fx.mark({ kind: 'sun', p: o.feet.clone(), r: 1.45, n: 0.35, life: 2.6, i: 1.1 }); fx.ring({ p: o.feet.clone().setY(o.feet.y + 0.06), r: [0.4, 4.2], life: 0.75, i: 1.1, w: 0.045, n: 9 });
  fx.burst({ n: 24, p: o.p, r: 0.35, dir: o.out, cone: 0.75, speed: [1.2, 6], life: [0.5, 1.2], size: [0.012, 0.036], color: ['#ffe6b4', '#ffc05a'], bright: 2.6, spr: 'shard', spin: [3, 11], drag: 1.7, grav: 5, cool: 1, floor: o.feet.y }); fx.light({ p: o.p.clone(), i: 4.5, r: 8, life: 0.5, haze: 0.25 }); fx.blast(o.feet, 7, 0.7, 12);
}

// ───────────────────────────── the lance ─────────────────────────────
/** light called into a hand: call update every frame with how much he has (0..1), then end() */
export class Gather {
  private t = 0; private acc = 0; private dustAcc = 0; private arc = 0.2; private on = true; private full = false; private k = 0; private mark: { fade(s: number): void } | null = null;
  constructor(private fx: Fx, private hand: () => P, /** the way the lance points */ private dir: () => P, private feet: () => P) { fx.light({ p: hand, life: 30, i: 1, r: 6, haze: 0.18, curve: () => this.k, while: () => this.on }); }
  update(dt: number, k: number) {
    const fx = this.fx, h = this.hand(), d = this.dir(); this.t += dt; this.k = (0.35 + 2.6 * k * k) * (1 + 0.10 * Math.sin(this.t * 31)) * (this.full ? 1.12 : 1);
    if (!this.mark && k > 0.20) this.mark = fx.mark({ kind: 'sun', p: this.feet().clone(), r: 1.15, n: 0.72, life: 30, i: 0.8 }) as any; // the pen starts when he means it
    this.acc += dt * lerp(16, 9, k); while (this.acc > 1) { this.acc -= 1; fx.strand({ n: 2, p: h, at: this.hand, axis: d, r: [[0.7, 1.3], 0.02], y: [-0.7, 0.9], h: [-0.1, 0.1], turns: [0.35, 0.9], life: [0.30, 0.48], tail: 0.20, w: 0.026, rush: 1, i: 0.9 + 0.7 * k, stray: 0.16, color: GOLD }); }
    this.dustAcc += dt * (6 + 26 * k); while (this.dustAcc > 1) { this.dustAcc -= 1; const a = R.range(0, 6.283), r = R.range(0.35, 1.1), f = this.feet(); fx.burst({ n: 1, p: V(f.x + Math.cos(a) * r, f.y + 0.02, f.z + Math.sin(a) * r), dir: UP, cone: 0.12, speed: [0.3, 1.2], life: [0.5, 1.1], size: [0.008, 0.020], color: ASH, add: 0, bright: 1, spr: 'ash', spin: [1, 5], grav: -0.8, drag: 0.5, swirl: 0.25, fadeIn: 0.15 }); }
    this.arc -= dt; if (k > 0.45 && this.arc < 0) { this.arc = R.range(0.04, 0.13) * (k < 1 ? 1.3 : 1); const a = R.range(-0.5, 0.4), b = a + R.range(0.5, 1.1), j = V(R.range(-1, 1), R.range(-1, 1), R.range(-1, 1)).multiplyScalar(0.10); fx.bolt({ a: h.clone().addScaledVector(d, a), b: h.clone().addScaledVector(d, b).add(j), w: 0.007, jag: 0.26, fork: 0.25, life: 0.10, grow: 0.015, fine: 4, i: 1.1 }); }
    if (k >= 1 && !this.full) { this.full = true; fx.flare({ p: () => this.hand().clone().addScaledVector(this.dir(), 0.85), style: 'sun', spikes: 12, size: 0.62, life: 0.22, i: 1.0 }); fx.warp({ p: this.hand, r: [0.15, 1.5], life: 0.34, k: 1 }); fx.blast(this.feet(), 3.5, 0.35, 12); }
  }
  end() { this.on = false; this.mark?.fade(1.2); this.mark = null; }
}
/** it leaves the hand: a door of light across the throw, threads dragged after it, the ash behind him blown away */
export function cast(fx: Fx, o: { p: P; dir: P; feet: P; k: number }) {
  const { p, dir, feet, k } = o, back = flat(dir).negate(); fx.flare({ p: p.clone().addScaledVector(dir, 0.6), style: 'sun', spikes: 14, size: 0.5 + k * 0.35, life: 0.15, i: 1.2 }); fx.ring({ p: p.clone().addScaledVector(dir, 0.55), r: [0.08, 0.7 + k * 0.45], life: 0.26, i: 1.2, w: 0.10, n: 10, up: dir.clone() }); fx.ring({ p: p.clone().addScaledVector(dir, 1.25), r: [0.05, 0.45 + k * 0.3], life: 0.24, i: 0.9, w: 0.10, n: 10, up: dir.clone(), delay: 0.03 });
  fx.warp({ p: p.clone().addScaledVector(dir, 0.8), r: [0.2, 1.4 + k], life: 0.32, k: 0.9 + k * 0.6 }); fx.strand({ n: Math.round(6 + 6 * k), p: p.clone(), axis: dir.clone(), r: [[0.02, 0.10], [0.10, 0.42]], h: [1.8, 4.6], turns: [0.4, 1.2], life: [0.20, 0.40], tail: 0.16, w: 0.026, rush: 0, i: 1.4, stray: 0.10, color: GOLD });
  fx.dust({ p: feet.clone().addScaledVector(back, 0.2), r: 0.34, n: Math.round(5 + 4 * k), size: 0.16, life: 0.75, dir: back.clone().multiplyScalar(1.6 + k) }); fx.light({ p: p.clone(), i: 3 + 3 * k, r: 7, life: 0.28, haze: 0.15 }); fx.blast(feet, 5 + 3 * k, 0.4 + 0.4 * k, 20);
  fx.burst({ n: Math.round(14 + 18 * k), p, r: 0.06, dir, cone: 0.35, speed: [1.5, 8], life: [0.2, 0.7], size: [0.006, 0.016], color: GOLD, bright: 5, spr: 'ember', stretch: 0.8, drag: 3.2, grav: 3, cool: 2, floor: feet.y });
  for (let i = 0; i < 12; i++) fx.burst({ n: Math.round(1 + 2 * k), p: p.clone().addScaledVector(dir, 0.8 + i * 0.62), r: 0.07, dir, cone: 0.6, speed: [0.05, 0.5], life: [0.7, 2.0], size: [0.006, 0.014], color: GOLD, bright: 3.4, spr: 'ember', drag: 1, grav: 0.35, swirl: 0.4, cool: 2, delay: [0.014 * i, 0.014 * i + 0.05], floor: feet.y });
}
/** a full lance strikes home. The dark splits along its own cracks, the ground under it breaks, and it burns out slowly */
export function sunstrike(fx: Fx, o: { p: P; dir: P; floor: number; k?: number; ground?: boolean }) {
  const k = o.k ?? 1, { p, dir, floor } = o, g = V(p.x, floor, p.z), low = p.y - floor; fx.flare({ p: p.clone(), style: 'sun', spikes: 20, size: 1.55 * k + 0.1, life: 0.20, i: 1.25, near: 0.7 }); fx.beam({ a: p.clone().addScaledVector(dir, -1.6), b: p.clone().addScaledVector(dir, 1.9), w: 0.05, life: 0.16, i: 4.5, color: '#fff0cc', ends: [0.5, 0.35], n: 0.1 }); fx.light({ p: p.clone(), i: 8 * k, r: 11, life: 0.45, haze: 0.3 });
  fx.warp({ p: p.clone(), r: [0.2, 3.1 * k], life: 0.42, k: 1.7 }); fx.shell({ p: p.clone(), r: [0.2, 1.25 * k], life: 0.26, i: 1.1 }); fx.blast(g, 11 * k, 1, 24);
  const n = Math.round(4 + 3 * k); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R.range(-0.4, 0.4), r = R.range(1.0, 2.3) * k; fx.bolt({ a: p.clone(), b: V(p.x + Math.cos(a) * r, floor + 0.04, p.z + Math.sin(a) * r), w: 0.020, jag: 0.20, fork: 0.42, life: R.range(0.16, 0.30), grow: 0.05, delay: R.range(0, 0.07), i: 1.5 }); }
  if (o.ground !== false && low < 2.2) { fx.rupture({ p: g, r: 0.95 * k, yaw: R.range(0, 6.28), heat: 1, life: 4.5, delay: 0.03 }); fx.mark({ kind: 'crack', p: g, r: 2.1 * k, life: 6, hot: 1.8, i: 1.2 }); fx.rubble({ p: g.clone().setY(floor + 0.15), n: Math.round(10 * k), size: [0.02, 0.06], speed: [2.5, 6.5], dir: UP, cone: 0.55, r: 0.6, heat: 0.45 }); fx.dust({ p: g, r: 0.95 * k, n: 12, size: 0.30, life: 1.15, delay: 0.04 }); } else fx.mark({ kind: 'scorch', p: g, r: 1.2 * k, life: 5, hot: 1.4, i: 0.8 });
  fx.burst({ n: Math.round(46 * k), p, r: 0.1, dir: dir.clone().multiplyScalar(0.6).add(UP).normalize(), cone: 0.75, speed: [2.5, 12], life: [0.25, 1.0], size: [0.007, 0.020], color: GOLD, bright: 6, spr: 'streak', stretch: 1, drag: 2.2, grav: 9, cool: 1, floor }); fx.burst({ n: Math.round(18 * k), p: g, r: 0.9, dir: UP, cone: 0.35, speed: [0.4, 1.8], life: [1.2, 2.8], size: [0.008, 0.018], color: ['#ffb648', '#ff7a22'], bright: 3.2, spr: 'ember', drag: 0.7, grav: -0.5, swirl: 0.6, cool: 2, delay: [0.15, 0.7] });
  fx.dust({ p: p.clone(), r: 0.42 * k, n: 8, size: 0.20 * k, life: 1.5, up: 1.1, dark: '#14111a', light: '#57504f', alpha: 0.8, delay: 0.05 });
}

// ───────────────────────────── lamps ─────────────────────────────
/** seconds the wick breathes in before it catches */ export const CATCH = 0.24;
/** a lamp is lit: a breath in, it catches, a sunburst runs along the ground and the dark goes back from it on its hands */
export function ignite(fx: Fx, o: { flame: P; foot: P; radius: number }) {
  const f = o.flame.clone(), g = o.foot.clone(), r = o.radius, D = CATCH; fx.strand({ n: 16, p: f, r: [[0.8, 1.6], 0.03], y: [-0.7, 0.5], turns: [0.3, 0.8], life: [0.20, 0.30], tail: 0.16, w: 0.026, rush: 1, i: 1.2, color: GOLD }); fx.warp({ kind: 'pinch', p: f, r: [1.3, 0.4], life: D + 0.03, k: 1.4 });
  fx.flare({ p: f, style: 'sun', spikes: 22, size: 1.75, life: 0.36, i: 1.2, delay: D }); fx.warp({ p: f, r: [0.3, 3.4], life: 0.45, k: 1.1, delay: D }); fx.ring({ p: V(g.x, g.y + 0.07, g.z), r: [0.5, r * 0.98], life: 0.95, i: 1.3, w: 0.06, n: 11, delay: D }); fx.light({ p: f, i: 7, r: r * 2.2, life: D + 0.75, haze: 0.4, curve: (u) => { const t = u * (D + 0.75); return t < D ? 0.08 : Math.pow(1 - (t - D) / 0.75, 1.7); } });
  fx.strand({ n: 18, p: V(g.x, g.y + 0.05, g.z), r: [[1.0, 1.7], [r * 0.72, r * 0.95]], y: [0, 0.22], turns: [-0.06, 0.10], life: [0.55, 0.95], tail: 0.24, w: 0.085, rush: 0, dark: true, stray: 0.35, delay: [D, D + 0.10] });
  fx.burst({ n: 40, p: f, r: 0.08, dir: UP, cone: 0.62, speed: [1.2, 5.4], life: [0.45, 1.5], size: [0.008, 0.022], color: ['#ffe2a0', '#ffb23a', '#ff8a2a'], bright: 5, spr: 'streak', stretch: 0.9, drag: 1.6, grav: 4, cool: 2, delay: [D, D + 0.06], floor: g.y }); fx.burst({ n: 16, p: f, r: 0.3, speed: [0.1, 0.6], life: [1.8, 3.6], size: [0.012, 0.026], color: '#ffc860', bright: 3.4, spr: 'ember', drag: 0.8, grav: -0.42, swirl: 0.5, cool: 1, delay: [D + 0.05, D + 0.6] });
  fx.dust({ p: g, r: 1.5, n: 14, size: 0.24, life: 1.3, delay: D }); fx.mark({ kind: 'clear', p: g, r: r * 0.62, life: 7, spread: 0.7, delay: D }); setLater(fx, D, () => fx.blast(g, r * 1.7, 0.8, 13));
}
/** a lamp dies: the flame is pulled down to a thread and the dark comes back in over the ground */
export function snuffed(fx: Fx, o: { flame: P; foot: P; radius: number }) {
  const f = o.flame.clone(), g = o.foot.clone(), r = o.radius; fx.warp({ kind: 'pinch', p: f, r: [1.4, 0.3], life: 0.35, k: 1.2 }); fx.strand({ n: 14, p: V(g.x, g.y + 0.05, g.z), r: [[r * 0.75, r], [0.2, 0.6]], y: [0, 0.3], turns: [0.05, 0.18], life: [0.7, 1.1], tail: 0.34, w: 0.15, rush: 1, dark: true, stray: 0.4 }); fx.mark({ kind: 'stain', p: g, r: r * 0.42, life: 5, spread: 0.8, delay: 0.30 });
  fx.burst({ n: 12, p: f, r: 0.10, dir: UP, cone: 0.25, speed: [0.2, 0.7], life: [1.1, 2.4], size: [0.07, 0.15], grow: 2.6, color: '#3a3f4a', alpha: 0.4, add: 0, bright: 1, spr: 'smoke', drag: 0.6, grav: -0.6, spin: 0.4, fadeIn: 0.2 }); fx.burst({ n: 12, p: f, r: 0.12, speed: [0.3, 1.5], life: [0.4, 1.1], size: [0.008, 0.016], color: '#ff7a2a', bright: 3, spr: 'ember', drag: 1, grav: 4, cool: 2, floor: g.y });
  fx.burst({ n: 34, p: V(g.x, g.y + 0.5, g.z), ring: r * 0.55, out: -r * 0.35, speed: [0.1, 0.5], life: [0.9, 2.2], size: [0.012, 0.030], color: INK, add: 0, bright: 1, spr: 'ash', spin: [1, 5], drag: 0.7, grav: 0.5, swirl: 0.5, fadeIn: 0.2, delay: [0.1, 0.7] }); fx.dust({ p: g, r: 0.8, n: 9, size: 0.3, life: 1.6, dark: '#0e0e15', light: '#30313d', delay: 0.34 }); fx.light({ p: f, color: COLD, i: 0.9, r: r * 1.2, life: 0.9, haze: 0.1, curve: (u) => Math.sin(Math.min(1, u * 1.6) * 3.14) * (1 - u) }); setLater(fx, 0.34, () => fx.blast(g, r, 0.4, 6));
}

// ───────────────────────────── the Hush ─────────────────────────────
/** the ground goes dark before anything is there */
export function omen(fx: Fx, p: P, r: number) { fx.mark({ kind: 'stain', p, r: r * 1.5, life: 3.4, spread: 0.55 }); fx.strand({ dark: true, n: 9, p: p.clone(), r: [[r * 0.5, r * 1.2], [r * 0.1, r * 0.5]], h: [0.4, 1.5], turns: [0.15, 0.6], life: [0.6, 1.2], tail: 0.35, w: 0.075, rush: 0, stray: 0.25, delay: [0.05, 0.35] }); }
/** and it comes up through it */
export function emerge(fx: Fx, p: P, r: number) {
  fx.rubble({ p, n: Math.round(6 + r * 5), size: [0.025, 0.07], speed: [1.6, 4.2], dir: UP, cone: 0.45, r: r * 0.7, heat: 0 }); fx.dust({ p, r: r * 0.95, n: 9, size: 0.24 * Math.max(0.8, r), life: 1.2, dark: '#101018', light: '#454657' }); fx.burst({ n: Math.round(20 * r + 8), p, r: r * 0.7, dir: UP, cone: 0.35, speed: [1.8, 5.5], life: [0.45, 1.0], size: [0.018, 0.06], color: INK, add: 0, bright: 1, spr: 'dot', stretch: 0.5, grav: 9, floor: p.y });
  fx.burst({ n: 14, p, r, dir: UP, cone: 0.5, speed: [0.2, 1.0], life: [1.0, 2.2], size: [0.012, 0.03], color: INK, add: 0, bright: 1, spr: 'ash', spin: [1, 4], grav: -0.4, swirl: 0.6, drag: 0.8, delay: [0.1, 0.6], fadeIn: 0.2 }); fx.warp({ p: p.clone().setY(p.y + 0.12), r: [0.2, r * 2.6], life: 0.5, k: 0.8, up: UP }); fx.blast(p, 5 * r, 0.5, 11);
}
/** it opens an eye: this is about to hurt */
export function slit(fx: Fx, eyes: () => P, big = false) { fx.flare({ p: eyes, style: 'slit', size: big ? 1.55 : 0.95, life: big ? 0.52 : 0.40, color: COLD, i: big ? 1.6 : 1.3, curve: (u) => (u < 0.22 ? ease('out3', u / 0.22) : Math.pow(1 - (u - 0.22) / 0.78, 1.5)) }); fx.warp({ kind: 'pinch', p: eyes, r: [big ? 1.3 : 0.8, 0.2], life: big ? 0.45 : 0.32, k: 0.7 }); fx.strand({ dark: true, n: big ? 9 : 6, p: eyes().clone(), at: eyes, r: [[big ? 0.7 : 0.4, big ? 1.2 : 0.7], 0.03], y: [-0.4, 0.5], turns: [0.2, 0.6], life: [0.16, 0.30], tail: 0.16, w: big ? 0.05 : 0.032, rush: 1, stray: 0.2 }); fx.light({ p: eyes, color: COLD, i: big ? 1.2 : 0.7, r: big ? 4 : 2.4, life: big ? 0.6 : 0.45, haze: 0.05, curve: (u) => Math.min(1, u * 6) * (1 - u) }); }
/** something of it is left hanging in the air where it was */
export function lunge(fx: Fx, body: () => P, dir: P, len: number, r = 0.4, feet?: P) { const back = flat(dir).negate(); if (feet) { fx.dust({ p: feet.clone(), r: r * 1.0, n: 9, size: r * 0.52, life: 0.95, dir: back.clone().multiplyScalar(1.7) }); fx.warp({ p: feet.clone().setY(feet.y + 0.12), r: [0.1, r * 3.2], life: 0.26, k: 0.8, up: UP }); fx.rubble({ p: feet.clone(), n: 4, size: [0.012, 0.035], speed: [1.5, 3.4], dir: back.clone().addScaledVector(UP, 0.8).normalize(), cone: 0.4, r: r * 0.6, heat: 0 }); } fx.burst({ n: 22, p: body, r: r * 0.8, dir: back, cone: 0.35, speed: [0.3, 2.4], life: [0.4, 1.0], size: [0.012, 0.036], color: INK, add: 0, bright: 1, spr: 'dot', stretch: 0.5, drag: 1.4, grav: 5, delay: [0, 0.22], floor: feet?.y }); fx.strand({ dark: true, n: 10, p: body().clone(), axis: dir, r: [[r * 0.4, r * 1.2], [r * 0.2, r]], h: [len * 0.5, len * 0.95], turns: [0.05, 0.3], life: [0.28, 0.5], tail: 0.24, w: 0.07, rush: 0, stray: 0.2 }); }
/** a heavy blow on the ground. heat: 1 his, 0 stone and nothing else, -1 the Hush's */
export function pound(fx: Fx, p: P, r: number, heat = -1, o: { chunks?: boolean; blast?: number } = {}) {
  const hush = heat < 0; if (o.chunks !== false) fx.rupture({ p, r: r * 0.62, yaw: R.range(0, 6.28), heat, life: 4.6 }); fx.mark({ kind: 'crack', p, r: r * 1.2, life: 6, hot: hush ? 0.9 : 1.8, color: hush ? '#7f95d8' : undefined, i: hush ? 0.7 : heat > 0 ? 1.2 * heat : 0 }); fx.rubble({ p: p.clone().setY(p.y + 0.12), n: Math.round(5 + r * 4), size: [0.03 * Math.sqrt(r), 0.075 * Math.sqrt(r)], speed: [2.2, 5 + r], dir: UP, cone: 0.6, r: r * 0.6, heat: Math.max(0, heat) }); fx.dust({ p, r: r * 0.85, n: Math.round(12 + r * 2), size: 0.22 + r * 0.10, life: 1.1 + r * 0.12, delay: 0.02 });
  fx.warp({ p: p.clone().setY(p.y + 0.2), r: [r * 0.12, r * 1.9], life: 0.34 + r * 0.05, k: 1.5 }); fx.blast(p, o.blast ?? r * 5, 1, 18 + r * 2); fx.burst({ n: Math.round(18 + r * 8), p, ring: r * 0.4, dir: UP, cone: 0.6, speed: [2, 6 + r], life: [0.35, 1.0], size: [0.012, 0.04], color: hush ? INK : ASH, add: 0, bright: 1, spr: 'shard', spin: [2, 9], grav: 9, drag: 0.7, floor: p.y }); if (!hush && heat > 0) fx.light({ p: p.clone().setY(p.y + 0.4), i: 4 * r, r: 5 * r, life: 0.4, haze: 0.15 });
}
/** a voice big enough to see */
export function roar(fx: Fx, mouth: () => P, feet: P, r: number, dur = 1.4, dir?: P) {
  // drawn as breath and as lines thrown out of the mouth, pale against the sky and black against the ground, and the ground answers in rings
  const m0 = mouth().clone(), D = (dir ?? V(m0.x - feet.x, 0, m0.z - feet.z)).clone().setY(0); if (D.lengthSq() < 1e-4) D.set(0, 0, 1); D.normalize(); const away = D.clone().addScaledVector(UP, -0.16).normalize(), q = r / 24;
  // shouted lines: straight, thin, thrown out in beats, the pale ones first and the black ones after them
  for (let i = 0, k = Math.max(2, Math.round(dur / 0.34)); i < k; i++) { const f = 1 - (i / k) * 0.45, w0 = i * 0.34; fx.strand({ n: 26, p: m0, at: mouth, axis: away, r: [[r * 0.05, r * 0.08], [r * 0.32 * f, r * 0.62 * f]], h: [r * 0.01, r * 0.24], turns: [0, 0], life: [0.17, 0.30], tail: 0.34, w: 0.036 * Math.sqrt(r), rush: 0, i: 0.17 * f, stray: 0, color: ['#93a8dc', '#6c7fb4'], delay: [w0, w0 + 0.10] }); }
  fx.strand({ n: 40, p: m0, at: mouth, axis: away, r: [[r * 0.04, r * 0.07], [r * 0.26, r * 0.58]], h: [r * 0.02, r * 0.4], turns: [0, 0], life: [0.24, 0.42], tail: 0.30, w: 0.05 * Math.sqrt(r), rush: 0, dark: true, stray: 0.004 * r, delay: [0.04, dur * 0.9] });
  for (let i = 0, k = 13; i < k; i++) { const u = i / k, a = R.range(-0.32, 0.32), b = R.range(-0.18, 0.2), v = V(away.x * Math.cos(a) + away.z * Math.sin(a), away.y + b, away.z * Math.cos(a) - away.x * Math.sin(a)); setLater(fx, u * dur * 0.9, () => fx.flip('puff', { p: mouth().clone().addScaledVector(v, r * 0.03), v: v.clone().multiplyScalar(r * R.range(0.32, 0.55)), drag: 2.4, size: r * R.range(0.035, 0.06), grow: 2.6, life: R.range(0.7, 1.2), dark: '#2b3350', light: '#8f9fc8', alpha: 0.42, rise: 0.4 * q })); }
  for (let j = 0; j < 4; j++) { const rr = r * (0.16 + 0.15 * j), k = 9 + j * 3, t = 0.06 + rr / 26; for (let i = 0; i < k; i++) { const a = ((i + R.range(-0.35, 0.35)) / k) * 6.283, c = Math.cos(a), s = Math.sin(a); fx.dust({ p: V(feet.x + c * rr, feet.y, feet.z + s * rr), r: 0.10 * rr, n: 1, size: r * 0.022 * (1 - j * 0.12), life: R.range(0.7, 1.2), dir: V(c, 0.25, s).multiplyScalar(2.2 + 3 * q), delay: t + R.range(0, 0.05) }); } }
  const n = Math.max(3, Math.round(dur / 0.17)); for (let i = 0; i < n; i++) fx.warp({ p: mouth, r: [r * 0.04, r * 0.5], life: 0.75, delay: i * 0.17, k: 1.7 * (1 - (i / n) * 0.6), w: 0.16 }); fx.blast(feet, r * 1.5, 1, 26); fx.dust({ p: feet, r: r * 0.22, n: 14, size: r * 0.045, life: 1.7, delay: 0.10 }); fx.mark({ kind: 'clear', p: feet, r: r * 0.26, life: 5, spread: 0.6 }); for (let i = 0; i < 3; i++) fx.rubble({ p: V(feet.x + R.range(-1, 1) * r * 0.2, feet.y + 0.05, feet.z + R.range(-1, 1) * r * 0.2), n: 5, size: [0.02, 0.05], speed: [0.8, 2.0], dir: UP, cone: 0.35, r: r * 0.16, heat: 0, delay: 0.12 + i * dur * 0.22 }); fx.strand({ n: 16, p: V(feet.x, feet.y + 0.12, feet.z), r: [[r * 0.10, r * 0.2], [r * 0.4, r * 0.75]], y: [0, 0.5], turns: [-0.03, 0.05], life: [0.35, 0.7], tail: 0.2, w: 0.05, rush: 0, dark: true, stray: 0.3, delay: [0.05, dur * 0.7] });
  fx.burst({ n: 60, p: V(feet.x, feet.y + 0.2, feet.z), ring: r * 0.15, out: r * 0.5, dir: UP, cone: 0.4, speed: [0.5, 2.5], life: [0.8, 2.0], size: [0.012, 0.035], color: ASH, add: 0, bright: 1, spr: 'ash', spin: [2, 8], drag: 1.3, grav: 0.4, swirl: 0.4 });
}
/** something as wide as a house dragged round through the air: a brush stroke of ink that follows it, with ash and stones torn up underneath. `at(u)` is its bearing at 0..1 of the blow (radians, 0 = +z), `r` how near and how far it reaches */
export function reap(fx: Fx, c: P, at: (u: number) => number, r: [number, number], dur: number) {
  const a0 = at(0), a1 = at(1), S = Math.sign(a1 - a0), mid = (r[0] + r[1]) / 2, w = r[1] - r[0], N = 16;
  fx.slash({ p: V(c.x, c.y + 2.0, c.z), r: r[1] * 0.98, w: w * 0.75, from: a0, to: a1, life: dur + 0.42, color: '#3d4a86', i: 0.42, tail: 1.6, grow: 1.02 }); fx.slash({ p: V(c.x, c.y + 2.3, c.z), r: r[1], w: 0.32, from: a0, to: a1, life: dur + 0.30, color: '#aebfe8', i: 1.0, tail: 2.2, grow: 1.02 });
  for (let i = 0; i < N; i++) setLater(fx, (i / N) * dur, () => { const u = i / N, a = at(u), s = Math.sin(a), k = Math.cos(a), t = V(k * S, 0, -s * S);
    for (const q of [0.12, 0.5, 0.88]) { const rr = lerp(r[0], r[1], q); fx.burst({ n: 6, p: V(c.x + s * rr, c.y + 0.9 + q * 1.5, c.z + k * rr), box: V(0.9, 0.9, 0.9), dir: t, cone: 0.05, speed: [9, 19], life: [0.25, 0.55], size: [0.06, 0.17], color: INK, add: 0, bright: 1, alpha: 0.92, spr: 'streak', stretch: 0.17, drag: 3.0 }); }
    const g = V(c.x + s * mid, c.y + 0.05, c.z + k * mid); fx.dust({ p: V(c.x + s * lerp(r[0], r[1], R.next()), c.y, c.z + k * lerp(r[0], r[1], R.next())), r: 0.9, n: 2, size: 0.95, life: R.range(1.1, 1.7), dir: t.clone().multiplyScalar(5).setY(1.5) }); if (i % 3 === 1) fx.rubble({ p: g, n: 5, size: [0.05, 0.14], speed: [4, 9], dir: t.clone().multiplyScalar(0.8).setY(0.7).normalize(), cone: 0.3, r: w * 0.4, heat: 0 }); });
  setLater(fx, dur * 0.5, () => { const a = at(0.5); fx.blast(V(c.x + Math.sin(a) * mid, c.y, c.z + Math.cos(a) * mid), w * 2.4, 0.9, 24); });
}
/** the wind of something huge going past him: ash and grit driven low over the ground, with a few long pale strokes in it */
export function gale(fx: Fx, p: P, dir: P, k = 1) {
  const d = dir.clone().setY(0).normalize(), back = p.clone().addScaledVector(d, -5 * k); fx.burst({ n: Math.round(70 * k), p: back.clone().setY(p.y + 0.9), box: V(4.5 * k, 0.9, 4.5 * k), dir: d.clone().setY(0.10).normalize(), cone: 0.16, speed: [9, 17], life: [0.5, 1.0], size: [0.014, 0.045], color: ASH, add: 0, bright: 1, spr: 'ash', spin: [4, 12], drag: 0.7, grav: 0.5, swirl: 0.5, stretch: 0.10, delay: [0, 0.5] });
  for (let i = 0; i < 9; i++) fx.dust({ p: V(back.x + R.range(-4, 4) * k, p.y, back.z + R.range(-4, 4) * k), r: 0.5, n: 1, size: 0.75 * k, life: R.range(0.8, 1.3), dir: d.clone().multiplyScalar(R.range(7, 11)).setY(0.6), delay: R.range(0, 0.45), alpha: 0.75 });
  fx.strand({ n: 14, p: V(back.x, p.y + 0.5, back.z), axis: d, r: [[0.4, 2.6 * k], [0.5, 3.0 * k]], h: [7 * k, 12 * k], turns: [-0.02, 0.02], life: [0.30, 0.5], tail: 0.3, w: 0.028, rush: 0.2, i: 0.22, stray: 0.05, color: ['#9fb0dc', '#7888b8'], delay: [0, 0.5] });
}
/** what it was is let go. Light runs through it along every crack it has, then it leaves as flakes from the place where it is burning. `pts` are points along it, in order, for the cracks to run between */
export function unmake(fx: Fx, o: { pts: () => P[]; meshes: THREE.Mesh[]; glow: Glow; /** seconds until it starts to come apart */ after: number; w?: number; n?: number; size?: [number, number] }) {
  const w = o.w ?? 0.014; let k = 0; const step = 0.055, N = Math.max(3, Math.round(o.after / step)); for (let i = 0; i < N; i++) { const at = i * step; setLater(fx, at, () => { const L = o.pts(); if (L.length < 2) return; const q = k++ % (L.length - 1), a = L[q], b = L[q + 1]; fx.bolt({ a, b, w: w * (0.6 + 0.6 * (i / N)), jag: 0.24, fork: 0.35, life: 0.13, grow: 0.03, i: 0.9 + 0.8 * (i / N), fine: 4 }); }); }
  // the light inside grows until the skin cannot hold it, the air over it shakes, and what it stood in runs out black over the ground
  const mid = () => { const L = o.pts(); return L[L.length >> 1] ?? V(); }, far = () => { const L = o.pts(); return Math.max(0.5, L[0]?.distanceTo(L[L.length - 1] ?? L[0]) ?? 1); }, D = o.after + 1.1, sz = far(); fx.light({ p: mid, i: 1.9, r: 2.6 + sz * 1.3, life: D, haze: 0.15, curve: (u) => { const t = u * D; return t < o.after ? 0.05 + 0.75 * Math.pow(t / o.after, 2.2) : t < o.after + 0.07 ? 1 : Math.pow(1 - (t - o.after - 0.07) / (D - o.after - 0.07), 1.6) * 0.8; } });
  fx.warp({ kind: 'haze', p: mid, r: [sz * 0.45, sz * 0.8], life: 1.2, k: 0.7, delay: o.after * 0.6 }); setLater(fx, o.after, () => { const c = mid(), f = c.clone(), lo = Math.min(...o.pts().map((p) => p.y)); f.y = lo; fx.blast(f, 3 + sz * 2, 0.45, 12); fx.mark({ kind: 'stain', p: f, r: 0.45 + sz * 0.5, life: 3.2, spread: 0.5 }); fx.dust({ p: f, r: 0.35 + sz * 0.3, n: 8, size: 0.14 + sz * 0.05, life: 1.2, dark: '#0d0c13', light: '#4a4553' }); fx.burst({ n: Math.round(18 + sz * 14), p: c, r: sz * 0.4, dir: UP, cone: 0.6, speed: [0.3, 1.8], life: [0.8, 2.2], size: [0.007, 0.016], color: GOLD, bright: 4, spr: 'ember', drag: 0.9, grav: -0.6, swirl: 0.7, cool: 2, delay: [0, 0.6] }); });
  fx.shed({ meshes: o.meshes, glow: o.glow, bright: 0, color: INK, spr: ['ash', 'shard'], size: o.size ?? [0.026, 0.085], life: [0.8, 1.9], n: o.n ?? 320, cool: 0 }); fx.shed({ meshes: o.meshes, glow: o.glow, color: GOLD, spr: ['ember'], size: [0.007, 0.016], life: [0.5, 1.3], n: Math.round((o.n ?? 320) * 0.25), cool: 2, bright: 3 });
}

/** do something a little later, on the effects' own clock */
export function setLater(fx: Fx, t: number, f: () => void) { let left = t; fx.later.push((dt) => (left -= dt) <= 0 ? (f(), true) : false); }
void clamp; void sstep;
