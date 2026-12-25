// FIRST LIGHT: DAYBREAK. A single cut that opens the horizon.
import * as THREE from 'three/webgpu';
import { Cut } from './cut';
import type { Ctx, Foe } from './context';
import type { Move } from '../anim/pose';
import { look, resetLook } from '../render/post';
import { CINE_KEYS } from './context';
import type { Trail } from '../vfx/fx';
import { G, silhouette } from '../render/globals';
import { lerp } from '../core/math';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** standing in the dark with his head down; it comes up as the eyes open */
export const DARK: Move = { alive: 1.2, drag: 0.05, keys: [{ t: 0, r: [2, 0, 0], c: [9, 0, 0], h: [20, 0, 3] }, { t: 1.08, r: [2, 0, 0], c: [10, 0, 0], h: [22, 0, 3] }, { t: 1.24, e: 'fast', r: [2, 0, 0], c: [6, 0, 0], h: [11, 0, 1] }, { t: 1.8, r: [2, 0, 0], c: [5, 0, 0], h: [9, 0, 0] }] };

/** grips the burnt wrist, folds round it, and is thrown open as the light climbs */
export const GRIP: Move = { alive: 0.9, drag: 0.045, keys: [
  { t: 0, p: [0, -0.05, 0], r: [4, 8, 0], c: [16, 14, 0], h: [24, 6, 0], R: ['c', 0.02, -0.23, 0.33, 'ffiu/ui', 'claw', 'dob'], L: ['o', 0.055, -0.065, -0.050, 'u/f', 'grip', 'dob'], fl: [0.12, 0.05, 14], fr: [0.13, -0.10, 22] },
  { t: 0.55, p: [0, -0.20, -0.04], r: [12, 6, 0], c: [32, 10, -3], h: [38, 2, 0], R: ['c', 0.03, -0.30, 0.30, 'ffiu/ui', 'claw', 'dob'], L: ['o', 0.055, -0.065, -0.050, 'u/f', 'fist', 'dob'], fl: [0.20, 0.10, 18], fr: [0.22, -0.20, 34], sl: [10, 6], sr: [10, 6] },
  { t: 0.92, p: [0, -0.22, -0.05], r: [13, 5, 0], c: [35, 9, -3], h: [41, 0, 0], R: ['c', 0.03, -0.31, 0.29, 'ffiu/ui', 'fist', 'dob'], L: ['o', 0.055, -0.065, -0.050, 'u/f', 'fist', 'dob'], fl: [0.20, 0.10, 18], fr: [0.22, -0.20, 34], sl: [14, 8], sr: [14, 8] },
  { t: 1.10, e: 'fast', p: [0, -0.12, 0.02], r: [-2, 0, 0], c: [-14, -8, 0], h: [-26, 0, 0], R: ['c', 0.12, 0.02, 0.38, 'uf/ib', 'claw', 'dob'], L: ['c', 0.36, -0.24, -0.06, 'do/b', 'spread', 'bou'], fl: [0.21, 0.10, 18], fr: [0.24, -0.20, 34], sl: [-4, -10], sr: [2, -4] },
  { t: 1.7, p: [0, -0.13, 0.02], r: [0, 0, 0], c: [-9, -6, 0], h: [-14, 0, 0], R: ['c', 0.10, 0.0, 0.40, 'uf/ib', 'claw', 'dob'], L: ['c', 0.38, -0.28, -0.04, 'do/b', 'open', 'bou'], fl: [0.21, 0.10, 18], fr: [0.24, -0.20, 34] }] };

/** pulls the blade out of his left palm with the burning hand, and lets it ring */
export const DRAW: Move = { alive: 0.5, drag: 0.05, keys: [
  { t: 0, p: [0, -0.10, 0], r: [2, 16, 0], c: [8, 26, 0], h: [16, 20, 0], L: ['c', 0.12, -0.14, 0.36, 'fu/i', 'open', 'dob'], R: ['c', 0.05, -0.12, 0.33, 'ffi/d', 'grip', 'doo'], fl: [0.16, 0.16, 14], fr: [0.18, -0.14, 30] },
  { t: 0.30, p: [0, -0.14, 0.02], r: [4, 22, 0], c: [12, 38, 0], h: [20, 30, 0], L: ['c', 0.10, -0.15, 0.35, 'fu/i', 'flat', 'dob'], R: ['c', 0.00, -0.13, 0.33, 'ffi/d', 'fist', 'doo'], fl: [0.16, 0.16, 14], fr: [0.18, -0.14, 30] },
  { t: 0.62, p: [0, -0.13, 0.0], r: [2, 8, 0], c: [6, 12, 0], h: [12, 22, 0], L: ['c', 0.14, -0.10, 0.38, 'fu/i', 'open', 'dob'], R: ['c', 0.24, -0.08, 0.32, 'ffi/d', 'grip', 'oob'], fl: [0.16, 0.16, 14], fr: [0.18, -0.14, 30] },
  { t: 1.00, p: [0, -0.12, -0.02], r: [0, -8, 0], c: [0, -22, 3], h: [4, 6, 0], L: ['c', 0.24, -0.02, 0.36, 'fu/i', 'spread', 'dob'], R: ['c', 0.50, 0.00, 0.10, 'foi/d', 'grip', 'bou'], fl: [0.16, 0.18, 14], fr: [0.24, -0.20, 46] },
  { t: 1.14, e: 'fast', p: [0, -0.10, -0.03], r: [-2, -18, 0], c: [-6, -44, 5], h: [-4, -8, 0], L: ['c', 0.40, -0.10, 0.22, 'fo/d', 'spread', 'dob'], R: ['c', 0.47, 0.22, -0.10, 'ou/f', 'grip', 'bod'], fl: [0.16, 0.18, 14], fr: [0.26, -0.22, 54] },
  { t: 1.62, p: [0, -0.10, -0.03], r: [0, -16, 0], c: [-2, -40, 4], h: [4, -2, 0], L: ['c', 0.34, -0.24, 0.20, 'fod/d', 'relax', 'dob'], R: ['c', 0.44, -0.28, -0.12, 'od/f', 'grip', 'bod'], fl: [0.16, 0.18, 14], fr: [0.26, -0.22, 54] }] };

/** low, coiled, the blade hidden behind him. he breathes in once and stops */
export const STANCE: Move = { alive: 0.12, drag: 0.05, keys: [
  { t: 0, p: [0.02, -0.24, 0.02], r: [8, 28, 0], c: [18, 46, 4], h: [10, 6, -4], R: ['b', -0.13, 0.10, 0.20, 'if/d', 'grip', 'dof'], L: ['b', 0.15, 0.08, 0.06, 'fi/i', 'hold', 'obu'], fr: [0.10, 0.36, 4], fl: [0.24, -0.38, 58, 0, 14] },
  { t: 0.7, p: [0.03, -0.30, 0.0], r: [10, 34, 0], c: [24, 56, 5], h: [13, 4, -6], R: ['b', -0.17, 0.09, 0.15, 'if/d', 'fist', 'dof'], L: ['b', 0.16, 0.07, 0.03, 'fi/i', 'hold', 'obu'], fr: [0.10, 0.37, 4], fl: [0.25, -0.40, 60, 0, 18] },
  { t: 1.5, p: [0.03, -0.315, -0.01], r: [10, 36, 0], c: [25, 59, 5], h: [14, 4, -6], R: ['b', -0.18, 0.09, 0.14, 'if/d', 'fist', 'dof'], L: ['b', 0.16, 0.07, 0.02, 'fi/i', 'hold', 'obu'], fr: [0.10, 0.37, 4], fl: [0.25, -0.40, 60, 0, 20] }] };

export const CUTMOVE: Move = { alive: 0, drag: 0.012, keys: [
  { t: 0, p: [0.03, -0.32, -0.01], r: [10, 36, 0], c: [25, 60, 5], h: [14, 4, -6], R: ['b', -0.18, 0.09, 0.14, 'if/d', 'fist', 'dof'], L: ['b', 0.16, 0.07, 0.02, 'fi/i', 'hold', 'obu'], fr: [0.10, 0.37, 4], fl: [0.25, -0.40, 60, 0, 20] },
  { t: 0.07, e: 'fast', p: [0, -0.30, 0.30], r: [16, 4, 0], c: [24, 6, 0], h: [8, 0, 0], R: ['c', -0.02, -0.06, 0.45, 'fo/d', 'fist', 'doo'], L: ['c', 0.36, -0.20, -0.10, 'bd/i', 'open', 'bou'], fr: [0.11, 0.62, 2], fl: [0.20, -0.34, 34, 0, 40] },
  { t: 0.14, e: 'fast', p: [-0.02, -0.33, 0.46], r: [14, -26, 0], c: [20, -46, -6], h: [6, -6, 0], R: ['c', 0.44, 0.06, 0.12, 'ob/d', 'fist', 'dbo'], L: ['c', 0.40, -0.06, -0.22, 'bo/d', 'spread', 'bou'], fr: [0.12, 0.78, 0], fl: [0.20, -0.30, 30, 0, 52] },
  { t: 0.5, p: [-0.02, -0.35, 0.50], r: [14, -32, 0], c: [21, -58, -7], h: [8, -8, 0], R: ['c', 0.42, 0.10, -0.06, 'ob/d', 'fist', 'dbo'], L: ['c', 0.40, -0.08, -0.24, 'bo/d', 'spread', 'bou'], fr: [0.12, 0.80, 0], fl: [0.20, -0.30, 30, 0, 52] }] };

/** slides to a stop on one knee with his back to it; the arm comes down; he breathes out */
export const AFTER: Move = { alive: 0.5, drag: 0.06, keys: [
  { t: 0, p: [0, -0.46, 0.0], r: [18, -18, 0], c: [34, -44, -6], h: [36, -10, 0], R: ['c', 0.44, 0.05, -0.12, 'ob/d', 'fist', 'dbo'], L: ['w', 0.30, 0.10, 0.34, 'fo/d', 'spread', 'dob'], fr: [0.13, 0.34, 6], fl: [0.14, -0.40, 10, 0, 48] },
  { t: 0.55, p: [0, -0.58, 0.02], r: [10, -14, 0], c: [30, -36, -4], h: [40, -4, 0], R: ['c', 0.44, 0.00, -0.12, 'ob/d', 'grip', 'dbo'], L: ['w', 0.28, 0.09, 0.32, 'fo/d', 'open', 'dob'], fr: [0.13, 0.34, 6], fl: [0.14, -0.42, 8, 0, 50] },
  { t: 1.6, p: [0, -0.60, 0.02], r: [8, -10, 0], c: [27, -26, -3], h: [38, -2, 0], R: ['c', 0.40, -0.16, -0.06, 'od/b', 'grip', 'dbo'], L: ['w', 0.27, 0.09, 0.32, 'fo/d', 'relax', 'dob'], fr: [0.13, 0.34, 6], fl: [0.14, -0.42, 8, 0, 50] },
  { t: 2.5, p: [0, -0.58, 0.02], r: [6, -4, 0], c: [17, -8, 0], h: [14, 0, 0], R: ['b', 0.26, 0.12, 0.26, 'fd/d', 'relax', 'dob'], L: ['w', 0.24, 0.26, 0.30, 'fd/d', 'relax', 'dob'], fr: [0.13, 0.34, 6], fl: [0.14, -0.42, 8, 0, 50] },
  { t: 3.4, p: [0, -0.585, 0.02], r: [6, -3, 0], c: [19, -6, 0], h: [9, 0, 0], R: ['b', 0.25, 0.10, 0.27, 'fd/d', 'relax', 'dob'], L: ['w', 0.24, 0.25, 0.30, 'fd/d', 'relax', 'dob'], fr: [0.13, 0.34, 6], fl: [0.14, -0.42, 8, 0, 50] }] };

export const DAYBREAK_MOVES = { DARK, GRIP, DRAW, STANCE, CUTMOVE, AFTER };

/** `foe` stands ahead (+z in the scene's space). `short` is the version for when we have seen it before */
export function daybreak(c: Ctx, foe: Foe, o: { short?: boolean } = {}) {
  const { stage, fx, lior: a, blade, title } = c, cut = new Cut(stage, fx, c.snd), S = !!o.short, D = Math.max(9, foe.dist ?? 16), H = foe.height ?? 6, g = a.glow; cut.name = 'daybreak'; cut.place(a.pos.clone(), (a.yaw * 180) / Math.PI);
  const p0 = V(), q0 = V(), tip = () => { blade.ends(p0, q0); return q0; }, root = () => { blade.ends(p0, q0); return p0; }, face = () => a.worldPos('head', V(), V(0, 0.075, 0.08)), palm = (s: 'L' | 'R') => a.worldPos('hand' + s, V(), V(s === 'L' ? 0.075 : -0.075, -0.03, 0)), end = foe.end?.clone() ?? cut.w(1.4, 0, D + 8.5), fw = cut.d(0, 0, 1), ahead = (s: number) => fw.clone().multiplyScalar(s);
  const loose = (up: number, back = 0, hair = up * 0.09) => { if (a.hair) a.hair.lift = hair; for (const x of a.cloths) x.push.set(0, up, 0).addScaledVector(fw, back); };
  cut.world = (dt) => foe.update?.(dt); cut.clean.push(() => { loose(0); silhouette(0); title.hide(); });
  cut.at(0, () => { cut.put(a, 0, 0, 0); a.anim.clear(); a.look.at = null; blade.show(0); look.letterbox.value = 1; c.hud?.(false); if (S) { g.power.value = 1.1; g.heat.value = 2; g.eye.value = 1.2; a.settle(); fx.crack({ p: cut.w(0, 0, 0), r: 4.6, life: 3, speed: 4, i: 2.2 }); } });
  let T = 0, trail: Trail | null = null; if (!foe.end && c.ground) { const y = c.ground(end.x, end.z); if (Number.isFinite(y) && Math.abs(y - a.pos.y) < 4) end.y = y; }
  if (!S) {
    // ── 1. two heartbeats in the dark. his eyes open ──
    cut.at(0, () => { a.play(DARK, { fade: 0 }); a.feel('shut', 1, 0); a.face!.auto = false; a.settle(); g.power.value = 0.04; g.eye.value = 0; look.vignette.value = 0.6; look.vol.value = 0.12; look.god.value = 0; G.fogMix.value = 0; });
    cut.shot(0, { p: [[0.10, 0.045, 0.80], [0.055, 0.055, 0.60]], l: [[0.012, 0.055, 0.08], [0.008, 0.062, 0.08]], on: a.bone('head'), turn: 'full', fov: [19, 16.5], hand: 0.04, ap: 0.35, range: 0.07, keyMul: 0.02, ambMul: 0.10, fillMul: 0.25, rimMul: 0.75, rim: [150, 18], sh: 3, e: 'out' });
    const beat = (t: number, k: number) => cut.at(t, () => { fx.light({ p: () => face().add(cut.d(-0.12, -0.42, 0.30)), color: '#ffab66', i: k * 0.62, r: 1.5, life: 0.62, curve: (u) => Math.sin(Math.min(1, u * 5) * Math.PI * 0.5) * (1 - u) * (1 - u) }); }).sfx(t, 'heart', { v: 0.6 + k * 0.4 }); beat(0.12, 0.7); beat(0.68, 1.0);
    cut.at(0.05, () => { fx.emit(20, 1.7, () => ({ n: 1, p: face().add(V(0, -0.26, 0.03)), box: V(0.24, 0.05, 0.12), dir: V(0, 1, 0), cone: 0.35, speed: [0.12, 0.4], life: [0.8, 1.6], size: [0.0016, 0.0045], bright: 6, color: ['#ff9d2b', '#ffd27a'], swirl: 0.03, spr: 'ember', cool: 0.6 })); });
    cut.at(1.12, () => { a.feel('resolve', 1.15, 0.055); fx.light({ p: () => face().add(cut.d(-0.05, -0.22, 0.34)), color: '#ffb066', i: 0.55, r: 1.4, life: 0.75 }); }).sfx(1.12, 'ignite').tween(1.12, 1.22, (u) => { g.eye.value = 1.25 * u; }, 'outX').tween(1.24, 1.56, (u) => { g.eye.value = lerp(1.25, 0.5, u); }).look(1.12, 1.19, 'zoom', 0.045, 'outX').look(1.19, 1.62, 'zoom', 0.01, 'io'); T = 1.66;
    // ── 2. the light climbs his arm, and he lets it ──
    cut.at(T, () => { look.vignette.value = 0.34; look.zoom.value = 0; look.vol.value = 0.6; look.god.value = 0.45; G.fogMix.value = 1; a.face!.auto = true; a.anim.clear(); a.play(GRIP, { fade: 0 }); a.feel('pain', 0.95, 0.05); }).sfx(T, 'charge', { dur: 1.0 });
    cut.shot(T, { p: [[0.95, 0.20, 1.95], [0.78, 0.30, 1.90], [0.55, 0.42, 1.72]], l: [[0.02, 0.94, 0.04], [0.02, 1.06, 0.05], [0.0, 1.27, 0.06]], fov: [40, 38, 36], roll: [-6, -3], hand: 0.4, e: 'io', ap: 0.10, range: 0.5, keyMul: 0.4, rim: [200, 30], rimMul: 1.15, sh: 4 });
    cut.tween(T, T + 1.0, (u) => { g.power.value = lerp(0.05, 0.42, u); g.heat.value = 1 + u * 0.8; }, 'in').tween(T + 1.0, T + 1.2, (u) => { g.power.value = lerp(0.42, 1.12, u); g.heat.value = lerp(1.8, 2.6, u); }, 'out3').tween(T + 1.22, T + 1.75, (u) => { g.heat.value = lerp(2.6, 1.6, u); });
    cut.at(T + 0.1, () => { fx.disc({ p: cut.w(0, 0, 0), r: 2.0, life: 3.4, i: 0.5, open: 1.0 }); fx.light({ p: () => palm('R').add(cut.d(0, 0.02, 0.1)), color: '#ff9a34', i: 1.5, r: 3, life: 1.0, haze: 0.5, curve: (u) => u * u });
      fx.emit(34, 1.5, () => ({ n: 1, p: cut.w(0, 0.05, 0), ring: 1.1, dir: V(0, 1, 0), cone: 0.15, speed: [0.5, 1.6], life: [0.6, 1.3], size: [0.008, 0.028], bright: 5, spr: 'ember', color: ['#ff9d2b', '#ffd27a'], cool: 0.5, swirl: 0.12 }));
      fx.emit(14, 1.5, () => ({ n: 1, p: cut.w(0, 0.02, 0), ring: 0.9, dir: V(0, 1, 0), cone: 0.1, speed: [0.3, 0.9], life: [0.9, 1.6], size: [0.02, 0.06], add: 0, bright: 1, color: ['#4a4754', '#6a6470'], spr: 'shard', grow: 0.9, spin: [1, 4], grav: -0.4 })); });
    cut.tween(T + 0.2, T + 1.0, (u) => loose(u * 3.2), 'in').tween(T + 1.0, T + 1.12, (u) => loose(lerp(3.2, 6.5, u), 0, lerp(0.3, 1, u))).tween(T + 1.2, T + 2.4, (u) => loose(lerp(6.5, 1.2, u), 0, lerp(1, 0.25, u)));
    const R = T + 1.02; cut.at(R, () => { a.feel('rage', 0.95, 0.06); fx.crack({ p: cut.w(0, 0, 0), r: 4.6, life: 5, speed: 2.4, i: 2.4 }); fx.ring({ p: cut.w(0, 0.06, 0), r: [0.3, 5], life: 0.7, i: 1.6, w: 0.2 }); fx.pillar({ p: cut.w(0, 0, -0.5), r: 0.7, h: 7, life: 0.8, i: 0.32, core: 0.1, grow: 1.2 }); fx.light({ p: () => palm('R'), color: '#ffa63e', i: 2.3, r: 5, life: 1.3, haze: 0.35 });
      fx.burst({ n: 70, p: palm('R'), speed: [2, 6], life: [0.3, 0.8], size: [0.006, 0.016], spr: 'spark', stretch: 1.2, drag: 3, bright: 7, cool: 0.7, grav: 3 }); fx.dust({ p: cut.w(0, 0, 0), r: 1.7, n: 16, size: 0.34, life: 1.0, dark: '#2c2a33', light: '#8d7a68' }); }).kick(R, 1.6, 0.6).sfx(R, 'burst', { v: 0.8 }).look(R, R + 0.04, 'flash', 0.4, 'outX').look(R + 0.04, R + 0.2, 'flash', 0, 'out').look(R, R + 0.05, 'radial', 0.12, 'outX').look(R + 0.05, R + 0.5, 'radial', 0, 'out'); T += 1.76;
    // ── 3. he draws it out of his own hand ──
    cut.at(T, () => { a.anim.clear(); a.play(DRAW, { fade: 0 }); a.feel('resolve', 1, 0.2); });
    cut.shot(T, { p: [[1.45, 1.10, 1.15], [1.15, 1.18, 1.62], [0.18, 1.30, 2.02], [-0.85, 1.24, 1.95]], l: [[0.02, 1.27, 0.20], [0.0, 1.29, 0.14], [-0.06, 1.30, 0.06], [-0.14, 1.32, 0]], fov: [34, 36, 38], hand: 0.3, e: 'io', ap: 0.18, range: 0.3, keyMul: 0.5, rim: [205, 28], rimMul: 1.2, sh: 4, roll: [2, 0, -3] });
    cut.tween(T + 0.28, T + 1.0, (u) => blade.show(u * 0.98, 1 + (1 - u) * 0.8), 'io').at(T + 0.28, () => { fx.light({ p: () => { root(); return p0.lerp(tip(), 0.35).add(cut.d(0, 0.05, 0.12)); }, color: '#ffb04a', i: 1.35, r: 2.6, life: 1.4, haze: 0.4, curve: (u) => Math.min(1, u * 5) * (1 - 0.55 * u) }); fx.emit(90, 0.75, () => ({ n: 1, p: palm('L'), r: 0.03, dir: cut.d(-1, 0.1, 0.3), cone: 0.75, speed: [0.6, 2.6], life: [0.25, 0.7], size: [0.004, 0.012], spr: 'spark', stretch: 1, bright: 6, cool: 0.7, grav: 2.5, drag: 2 })); fx.flare({ p: () => palm('L'), size: 0.42, life: 0.8, i: 0.8, curve: (u) => Math.sin(u * Math.PI) }); }).sfx(T + 0.28, 'draw');
    cut.at(T + 1.0, () => { const tr = fx.trail((p, q) => blade.ends(p, q), 0.2, '#ffae38', 1.6); trail = tr; fx.flare({ p: () => tip().clone(), size: 0.9, life: 0.5, i: 1.1, streak: 1.6 }); }).at(T + 1.56, () => { if (trail) trail.on = false; }).sfx(T + 1.02, 'ring', { v: 0.7 }); T += 1.66;
  }
  // ── 4. the breath before ──
  const w4 = S ? 0.95 : 2.3; if (!S) cut.line(T + 0.12, 'a25', a).line(T + 1.28, 'a26', a); cut.at(T, () => { a.anim.clear(); a.play(STANCE, { fade: 0 }); a.feel('resolve', 0.8, 0.1); silhouette(1); blade.show(1, 1.0); a.look.at = null; loose(1.2); fx.light({ p: () => { root(); return p0.clone().lerp(tip(), 0.12).add(V(0, 0.12, 0)).add(cut.d(-0.05, 0, 0.2)); }, i: 0.62, r: 1.9, life: 3, haze: 0, curve: () => 1 }); look.vol.value = 0.2; look.god.value = 0; a.settle(); }).sfx(T, 'hush');
  cut.shot(T, { p: [[2.62, 0.62, 1.80], [2.45, 0.60, 1.68]], l: [[-0.34, 0.83, 0.42], [-0.32, 0.83, 0.40]], fov: [42, 40.5], hand: 0.03, e: 'out', keyMul: 0, ambMul: 0, rim: [215, 22], rimMul: 1.5, sh: 4 }); cut.at(T + 0.10, () => title.set({ over: 'First Light', main: 'DAYBREAK' }, -0.42, 0.10, 1.12)).tween(T + 0.10, T + 0.42, (u) => title.show(u), 'out');
  cut.at(T + w4 - 0.46, () => { fx.flare({ p: () => { tip(); return p0.clone().lerp(q0, 0.12); }, size: 0.75, life: 0.42, i: 1.8, streak: 2.4 }); }).sfx(T + w4 - 0.46, 'glint'); T += w4;
  // ── 5. three printed frames ──
  cut.at(T, () => { fx.clear(); a.anim.clear(); a.play(CUTMOVE, { fade: 0, at: 0.06 }); a.feel('rage', 1.2, 0); title.hide(); look.linesR.value = 0.20; look.thresh.value = 0.34; loose(0, -6, 0.3); a.update(0.05); silhouette(0, 1); }).slow(T, T + 0.24, 0.16).sfx(T, 'cut');
  cut.shot(T, { p: [1.05, 0.36, 2.55], l: [-0.16, 0.94, 0.36], fov: 50, roll: -9, hand: 0, sh: 4, keyMul: 7, key: [62, 34], rimMul: 0.5, ambMul: 0.15, rim: [200, 20] }); cut.impact(T, [[1, 0.075, '#000000', '#ffffff'], [1, 0.075, '#060309', '#ffffff'], [1, 0.085, '#160500', '#ff8f1f']]);
  cut.set(T, 'lines', 1).at(T + 0.075, () => { silhouette(1, 1, '#ffffff', '#ffffff'); look.lines.value = -1; look.thresh.value = 0.5; }).set(T + 0.235, 'lines', 0);
  cut.at(T, () => { fx.slash({ p: a.pos.clone().add(V(0, 1.15, 0)).add(cut.d(0, 0, 0.5)), q: a.root.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.10, 0, 0.14))), r: 1.45, w: 0.5, from: 1.3, to: -1.5, life: 0.5, i: 4 }); }); T += 0.236;
  // ── 6. the horizon opens ──
  const L = S ? 1.25 : 1.95, k = L / 1.95; cut.at(T, () => { silhouette(0); look.thresh.value = 0.4; fx.clear(); a.root.position.copy(cut.w(0, 0, D * 0.4)); a.show(false); blade.group.visible = false; look.vol.value = 0.6; look.cutA.value = -0.045; look.cutX.value = -1.3; look.cutW.value = 0.0028; look.cutCol.value.set('#ffd48a'); foe.at?.('freeze'); });
  cut.shot(T, { p: [[-(D * 0.62 + H * 1.5), H * 0.30 + 0.8, D * 0.52], [-(D * 0.66 + H * 1.6), H * 0.34 + 0.8, D * 0.52]], l: [0, H * 0.42, D * 0.62], fov: 40, hand: 0.02, sh: 20, keyMul: 0.8 });
  cut.tween(T + 0.08, T + 0.26, (u) => { look.cutX.value = lerp(-1.3, 1.5, u); look.cutGlow.value = 1.3; }, 'in3').tween(T + 0.27, T + 0.5, (u) => { look.cutGlow.value = lerp(1.3, 0.55, u); }, 'out').sfx(T + 0.08, 'sweep'); cut.tween(T + 0.62 * k, T + 1.22 * k, (u) => { look.cutOff.value = u * 0.05; look.cutGlow.value = lerp(0.55, 0.8, u); }, 'io3').sfx(T + 0.62 * k, 'slide').tween(T + 1.2 * k, T + L - 0.05, (u) => { look.cutW.value = lerp(0.0028, 0.075, u); look.cutGlow.value = lerp(0.8, 2.6, u); look.cutOff.value = lerp(0.05, 0.062, u); }, 'in3').look(T + L - 0.14, T + L - 0.01, 'flash', 1, 'in'); T += L;
  // ── 7. behind it, on one knee. he does not look back ──
  cut.at(T, () => { look.cutOff.value = look.cutGlow.value = 0; look.cutW.value = 0.004; look.vol.value = 0.28; look.god.value = 0; a.show(true); a.root.position.copy(end); a.root.rotation.y = cut.anchor.rotation.y + 0.12; a.anim.clear(); a.play(AFTER, { fade: 0 }); a.feel('shut', 0.9, 0); a.settle(); blade.show(1, 1.0); loose(0); }).look(T, T + 0.3, 'flash', 0, 'out');
  cut.shot(T, { p: [[-1.00, 0.40, 3.05], [-0.74, 0.44, 2.55]], l: [[0.05, 0.80, 0], [0.03, 0.82, 0]], on: a.root, fov: [40, 37], hand: 0.22, e: 'out', ap: 0.035, range: 2, sh: 6, keyMul: 0.6, rim: [180, 24], rimMul: 1.4 });
  cut.tween(T, T + 0.4, (u) => { a.root.position.copy(end).addScaledVector(fw, (u - 1) * 1.3); }, 'out3').at(T, () => { fx.dust({ p: end.clone().add(ahead(-0.9)), r: 0.9, n: 9, size: 0.26, life: 0.9, dir: ahead(1.6), dark: '#26262f', light: '#6d6a74' }); }).sfx(T, 'skid');
  const B = T + (S ? 0.42 : 0.66); cut.at(B, () => { foe.at?.('hit'); const p = cut.w(0, 0, D); fx.pillar({ p, r: 2.4 + H * 0.16, h: 80, life: 1.9, i: 0.8, core: 0.7, color: '#ffa436', grow: 0.3 }); fx.pillar({ p, r: 0.9 + H * 0.06, h: 90, life: 1.5, i: 2.4, core: 1.6, color: '#ffe2a6', grow: 0.12 }); fx.ring({ p: p.clone().add(V(0, 0.2, 0)), r: [1, 24], life: 1.2, i: 2.2, w: 0.12 });
    fx.boom({ p: p.clone().add(ahead(-1.5)), r: 1.5 + H * 0.30, n: 20, heat: 1.35, life: 2.5, up: 1.35 }); fx.boom({ p: p.clone().add(cut.d(-1, 0, 0).multiplyScalar(H * 0.42)).add(ahead(-2)), r: 1.0 + H * 0.17, n: 12, delay: 0.14, heat: 1.2 }); fx.boom({ p: p.clone().add(cut.d(1, 0, 0).multiplyScalar(H * 0.48)).add(ahead(-2.5)), r: 1.1 + H * 0.18, n: 12, delay: 0.24, heat: 1.25 }); fx.dust({ p, r: 3.6 + H * 0.2, n: 18, size: 1.0, life: 1.6, light: '#9a7f6a' });
    fx.light({ p: p.clone().add(V(0, 4, 0)), i: 22, r: 42, life: 2.2, pri: 4, haze: 0.05 }); fx.burst({ n: 260, p: p.clone().add(V(0, H * 0.4, 0)), r: 2, speed: [6, 26], life: [0.7, 1.9], size: [0.03, 0.09], spr: 'spark', stretch: 1.1, drag: 1.1, grav: 5, bright: 8, cool: 0.6 }); }).kick(B, 3.0, 1.1, 15).sfx(B, 'boom').look(B, B + 0.05, 'flash', 0.55, 'outX').look(B + 0.05, B + 0.26, 'flash', 0, 'out');
  cut.tween(B, B + 0.05, (u) => { stage.rimTint.set(1.5, 0.78, 0.26, u); stage.rimMul = lerp(1.4, 3.2, u); }).tween(B + 0.5, B + 2.4, (u) => { stage.rimTint.w = 1 - u * 0.85; stage.rimMul = lerp(3.2, 1.5, u); }).tween(B + 0.08, B + 0.26, (u) => loose(3 * u, 15 * u, 0.5 * u)).tween(B + 0.4, B + 2.2, (u) => loose(3 * (1 - u), 15 * (1 - u), 0.5 * (1 - u)), 'out');
  cut.at(B + 0.12, () => { fx.emit(70, 1.5, () => ({ n: 1, p: a.pos.clone().add(ahead(-4)).add(V(0, 1, 0)), box: V(3, 1, 1), dir: ahead(1).add(V(0, 0.18, 0)), cone: 0.25, speed: [4, 10], life: [0.6, 1.3], size: [0.006, 0.020], spr: 'ember', stretch: 0.6, bright: 5, cool: 0.6, drag: 0.6 })); });
  const X = B + (S ? 0.55 : 0.75); cut.tween(X, X + 1.2, (u) => blade.show(1, 1 - u * 0.3, u), 'in').at(X, () => { fx.emit(80, 1.05, (n) => { tip(); return { n: 1, p: p0.clone().lerp(q0, 1 - n * 0.95 + 0.05), r: 0.04, dir: V(0, 1, 0), cone: 0.6, speed: [0.1, 0.7], life: [0.8, 2], size: [0.005, 0.017], bright: 5, color: ['#ffc45a', '#ffe6b0'], swirl: 0.25, grav: -0.35, cool: 0.3 }; }); }).sfx(X + 0.05, 'dissolve');
  if (S) { cut.tween(B + 0.5, B + 1.45, (u) => { g.power.value = lerp(1.12, 0.55, u); g.heat.value = lerp(1.7, 1, u); g.eye.value = lerp(1.1, 0.35, u); }); cut.feel(B + 0.7, a, 'resolve', 0.7, 0.4); T = B + 1.45; cut.at(T, () => {}); }
  else { // ── 8. it costs him ──
    const C = B + 1.75; cut.shot(C, { p: [[-0.30, 0.03, 1.12], [-0.23, 0.035, 0.98]], l: [0.0, 0.035, 0.06], on: a.bone('head'), lag: 0.12, fov: [27, 25], hand: 0.25, ap: 0.3, range: 0.12, keyMul: 0.6, rim: [180, 30], rimMul: 1.6, sh: 4, e: 'out' }); cut.feel(C, a, 'tired', 0.7, 0.6).feel(C + 0.75, a, 'resolve', 0.7, 0.4).sfx(C + 0.1, 'breath').at(C, () => { look.vol.value = 0.5; });
    cut.at(C + 0.12, () => { fx.emit(12, 0.6, () => ({ n: 1, p: face().add(cut.d(0, -0.055, 0.03)), dir: cut.d(0, -0.12, 1), cone: 0.18, speed: [0.18, 0.4], life: [0.7, 1.2], size: [0.018, 0.03], grow: 4.5, spr: 'smoke', add: 0.1, alpha: 0.16, bright: 1.1, color: '#cfd8ea', drag: 1.2 })); }).tween(C - 0.3, C + 1.3, (u) => { g.power.value = lerp(1.12, 0.55, u); g.heat.value = lerp(1.7, 1, u); g.eye.value = lerp(0.62, 0.35, u); }); T = C + 1.7; cut.at(T, () => {}); }
  cut.end = () => { blade.show(0); g.heat.value = 1; g.eye.value = 0.3; g.power.value = 0.5; a.show(true); a.root.position.copy(end); a.feel('neutral', 1, 0.5); resetLook(CINE_KEYS); a.anim.free(0.4); c.hud?.(true); foe.at?.('end'); };
  return cut;
}
