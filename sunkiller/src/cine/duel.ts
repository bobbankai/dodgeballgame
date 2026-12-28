// The duel on the round place: the boy the whole city is hunting, and the woman who once opened the gate for him.
// Her light is pale and stands behind glass; his is amber and runs. She has done this for thirty years, he has done it for seven,
// and for eleven seconds she lets him find that out.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Extra } from '../chars/cast';
import type { Move } from '../anim/pose';
import { carry } from '../chars/cast';
import { Loose } from '../chars/loose';
import { TURN, type Hearthdeep } from '../world/hearthdeep';
import { FALLS, GUARD, HEELS, PRESS, WAKES } from '../foes/hesper_moves';
import { G } from '../render/globals';
import { look, resetLook } from '../render/post';
import { V, blow, calm, faceOf, open } from './kit';
import { STANCE } from './daybreak';
import { RUSH, SKID, Stunt, TOSSED, clang, crash, edge, haste, scrape } from './fight';
import { gale, quake } from '../vfx/acts';
import { CINE_KEYS } from './context';
import { clamp, lerp, rad } from '../core/math';

/** his back against a column, and something coming at his face: he hits the stone, sees it, and only his head gets out of the way (0.80) */
export const PINNED: Move = { alive: 0.6, drag: 0.05, keys: [
  { t: 0, p: [0, -0.12, -0.10], r: [6, 0, 0], c: [20, 0, 0], h: [24, 0, 0], L: ['c', 0.34, -0.20, 0.16, 'do/b', 'spread', 'obu'], R: ['c', 0.36, -0.22, 0.12, 'do/b', 'fist', 'obu'], fl: [0.17, 0.26, 12], fr: [0.19, 0.10, 20] },
  { t: 0.10, e: 'fast', p: [0, -0.16, -0.06], r: [-10, 0, 0], c: [-20, 0, 0], h: [-24, 4, 0], L: ['c', 0.44, -0.24, -0.10, 'od/b', 'spread', 'obu'], R: ['c', 0.44, -0.30, -0.08, 'od/b', 'fist', 'obu'], fl: [0.17, 0.26, 12], fr: [0.19, 0.10, 20] },
  { t: 0.36, p: [0, -0.24, -0.04], r: [-6, 0, 0], c: [-6, 0, 0], h: [2, 0, 0], L: ['c', 0.42, -0.30, -0.08, 'od/b', 'spread', 'obu'], R: ['c', 0.42, -0.34, -0.06, 'od/b', 'fist', 'obu'], fl: [0.17, 0.28, 12], fr: [0.19, 0.10, 20] },
  { t: 0.68, p: [0, -0.25, -0.04], r: [-6, 0, 0], c: [-7, 0, 0], h: [-4, 0, 0], L: ['c', 0.42, -0.28, -0.08, 'od/b', 'spread', 'obu'], R: ['c', 0.42, -0.34, -0.06, 'od/b', 'fist', 'obu'], fl: [0.17, 0.28, 12], fr: [0.19, 0.10, 20] },
  { t: 0.80, e: 'fast', p: [0.05, -0.27, -0.04], r: [-6, 2, 4], c: [-10, 6, 9], h: [-12, 16, 17], L: ['c', 0.46, -0.16, -0.08, 'ou/b', 'spread', 'obu'], R: ['c', 0.42, -0.34, -0.06, 'od/b', 'fist', 'obu'], fl: [0.17, 0.28, 12], fr: [0.19, 0.10, 20] },
  { t: 1.30, p: [0.04, -0.26, -0.04], r: [-6, 2, 3], c: [-9, 5, 7], h: [-8, 4, 12], L: ['c', 0.45, -0.20, -0.08, 'ou/b', 'spread', 'obu'], R: ['c', 0.42, -0.34, -0.06, 'od/b', 'fist', 'obu'], fl: [0.17, 0.28, 12], fr: [0.19, 0.10, 20] },
  { t: 2.2, p: [0.04, -0.27, -0.04], r: [-6, 2, 3], c: [-9, 4, 6], h: [-6, 0, 8], L: ['c', 0.45, -0.20, -0.08, 'ou/b', 'spread', 'obu'], R: ['c', 0.42, -0.34, -0.06, 'od/b', 'fist', 'obu'], fl: [0.17, 0.28, 12], fr: [0.19, 0.10, 20] }] };

/** one knee down, the blade across over his head and the other hand under his wrist, and it is still coming down. The blow lands at 0.10 */
export const HELD: Move = { alive: 1.5, drag: 0.03, step: false, keys: [
  { t: 0, p: [0, -0.40, 0.02], r: [8, 12, 0], c: [2, 10, 0], h: [-20, -4, 0], R: ['w', -0.38, 1.26, 0.30, 'u/f', 'fist', 'od'], L: ['w', -0.27, 1.13, 0.27, 'i/u', 'grip', 'dof'], fl: [0.15, 0.40, 8], fr: [0.15, -0.40, 10, 0, 50] },
  { t: 0.10, e: 'fast', p: [0, -0.52, -0.02], r: [12, 12, 0], c: [12, 10, 0], h: [-14, -4, 0], R: ['w', -0.38, 1.10, 0.28, 'u/f', 'fist', 'od'], L: ['w', -0.27, 0.97, 0.25, 'i/u', 'grip', 'dof'], fl: [0.15, 0.40, 8], fr: [0.15, -0.44, 10, 0, 64] },
  { t: 0.34, p: [0, -0.50, -0.01], r: [8, 12, 0], c: [4, 10, 0], h: [-24, -4, 0], R: ['w', -0.38, 1.14, 0.29, 'u/f', 'fist', 'od'], L: ['w', -0.27, 1.01, 0.26, 'i/u', 'grip', 'dof'], fl: [0.15, 0.40, 8], fr: [0.15, -0.44, 10, 0, 62] },
  { t: 1.3, p: [0, -0.53, -0.03], r: [10, 12, 0], c: [8, 10, 0], h: [-24, -4, 0], R: ['w', -0.38, 1.09, 0.26, 'u/f', 'fist', 'od'], L: ['w', -0.27, 0.96, 0.23, 'i/u', 'grip', 'dof'], fl: [0.15, 0.40, 8], fr: [0.15, -0.44, 10, 0, 64] },
  { t: 2.7, p: [0, -0.56, -0.05], r: [12, 12, 0], c: [13, 10, 0], h: [-26, -4, 0], R: ['w', -0.38, 1.03, 0.23, 'u/f', 'fist', 'od'], L: ['w', -0.27, 0.90, 0.20, 'i/u', 'grip', 'dof'], fl: [0.15, 0.40, 8], fr: [0.15, -0.44, 10, 0, 66] }] };

/** "Faster than that." */
export function clash(g: Game, W: Hearthdeep, h: Extra) {
  const a = g.lior, c = open(g, 'clash', V(TURN.x, 0, TURN.z), 0), staff = h.lance!, s = new Stunt(c, g, a), q = new Stunt(c, g, h), lo = new Loose(h, staff.group), col = W.columns[0];
  const eye = () => faceOf(a), her = () => faceOf(h), chest = () => a.worldPos('chest', V()), hips = () => a.worldPos('hips', V()), hers = () => h.worldPos('chest', V()), on = (y: number) => () => lo.at(y), blade = (k: number) => { const x = V(), y = V(); g.blade.ends(x, y); return x.lerp(y, k); };
  // the butt on the stone; he goes; the point passes over him; the blow she doesn't look at; the parry; he leaves the ground; comes down; the column at his back; the lance leaves her hand; is there; the kick; the chop; enough of that
  const K0 = 0.42, D0 = 3.12, D1 = 3.46, C1 = 3.95, B1 = 4.75, P1 = 5.30, U1 = 5.95, L1 = 7.12, W1 = 7.46, R1 = 8.10, H1 = 8.40, F1 = 9.56, X1 = 10.74, E1 = 13.40, N1 = E1 + 0.62;
  // the column, the way to it from where she throws, and across that
  const cx = col.p.x - TURN.x, cz = col.p.z - TURN.z, dl = Math.hypot(cx, cz - 5), dx = cx / dl, dz = (cz - 5) / dl, sx = dz, sz = -dx, face = (k: number, side = 0): [number, number] => [cx - dx * k + sx * side, cz - dz * k + sz * side], BACK = (Math.atan2(-dx, -dz) * 180) / Math.PI, OUT = (Math.atan2(dx, dz) * 180) / Math.PI;
  /** where the point goes in: beside his right cheek */ const hole = () => { const [x, z] = face(0.66, 0.17); return c.w(x, 1.30, z); }, SX = 4.4, SZ = 5.2, HX = 4.78, HZ = 6.72, KY = (Math.atan2(HX - SX, HZ - SZ) * 180) / Math.PI;
  // ── the light she carries
  const lamp = { k: 1, i: 1.0 }, light = V(); let gone = false; c.clean.push(() => { gone = true; lo.reset(); staff.lamp.value = 1; h.both = null; G.poolK.value = 1; look.radial.value = 0; });
  c.world = (dt) => { lo.update(dt); lo.at(1.04, light); staff.lamp.value = lamp.k; };
  c.at(0, () => {
    g.stage.setMood(W.moods.duel); for (const k of W.columns) k.mend(); carry(h, null); calm(h, a); h.show(true); a.show(true); staff.group.position.set(0, 0, 0); lo.slide = -0.14; lo.free = false; h.both = null; h.anim.clear(); a.anim.clear(); a.loco.idle = 'Idle'; h.loco.idle = 'Idle'; s.put(0, -5, 0); q.put(0, 5, 180);
    a.feel('resolve', 0.8, 0); h.feel('calm', 0.6, 0); g.blade.show(0); g.fx.light({ p: () => light, color: '#ffe9bc', i: 1.15, r: 5.2, life: 99, haze: 0.05, pri: 2, curve: () => (gone ? 0 : lamp.i), while: () => !gone } as any);
  });
  const flare = (t: number, k: number, d = 0.5) => c.at(t, () => { lamp.k = 1 + k; lamp.i = 1 + k * 0.7; }).tween(t + 0.05, t + d, (u) => { lamp.k = 1 + k * (1 - u); lamp.i = 1 + k * 0.7 * (1 - u); }, 'out'), glass = (t0: number, t1: number) => { let tr: any = null; c.at(t0, () => { tr = g.fx.trail((x, y) => { lo.at(1.0, x); lo.at(1.83, y); }, 0.16, '#ffdf9c', 1.7); }).at(t1, () => { if (tr) tr.on = false; }); c.clean.push(() => { if (tr) tr.on = false; }); };
  const both = (t: number, k: { at: number | null } | null) => c.at(t, () => { h.both = k ? { at: k.at, w: h.both?.w ?? 0 } : null; }).tween(t, t + 0.12, (u) => { if (h.both) h.both.w = Math.max(h.both.w, u); });
  const steps = (t: number, n: number, d: number, who: () => THREE.Vector3, v = 0.5) => { for (let i = 0; i < n; i++) c.at(t + i * d, () => g.audio.step('stone', v, who())); };

  // ── A: she lets it fall, once
  q.act(0, WAKES, { fade: 0 }); s.act(0, { loop: true, alive: 1, drag: 0.05, keys: [{ t: 0, r: [0, 6, 0], c: [2, 4, 0], h: [2, -8, 0], fl: [0.11, 0.05, 10], fr: [0.12, -0.06, 16] }, { t: 2, r: [0, 6, 0], c: [2, 4, 0], h: [2, -8, 0], fl: [0.11, 0.05, 10], fr: [0.12, -0.06, 16] }] }, { fade: 0 });
  c.at(0.001, () => { a.settle(); h.settle(); lo.update(0); }).gaze(0.01, a, () => her(), 1, 0.1).gaze(0.01, h, () => eye(), 1, 0.05);
  c.at(K0, () => {
    const p = lo.at(-0.94); p.y = 0.02; const f = c.w(0, 0.03, 5); g.fx.ring({ p: p.clone(), r: [0.15, 17], life: 1.15, i: 1.5, w: 0.035, n: 13, color: '#ffe2a0' }); g.fx.ring({ p: p.clone().setY(0.05), r: [0.1, 9], life: 0.75, i: 0.9, w: 0.02, n: 0, color: '#fff0c8', delay: 0.06 }); g.fx.mark({ kind: 'sun', p, r: 1.5, n: 0.35, life: 2.6, i: 1.2 }); g.fx.mark({ kind: 'crack', p, r: 0.55, life: 9, i: 0.5 } as any); g.fx.blast(p, 12, 0.6, 16); g.fx.flare({ p: p.clone().setY(0.08), size: 0.7, life: 0.16, i: 1.6, spikes: 4 });
    g.fx.burst({ n: 40, p: f, box: V(3.2, 0, 3.2), dir: V(0, 1, 0), cone: 0.4, speed: [0.4, 1.7], life: [0.35, 0.8], size: [0.006, 0.02], color: ['#8a8070', '#cdbf9c'], add: 0, bright: 1, grav: 8, spr: 'shard', spin: [2, 8] }); for (let i = 0; i < 10; i++) { const an = (i / 10) * 6.283; g.fx.dust({ p: p.clone().add(V(Math.cos(an) * 0.4, 0, Math.sin(an) * 0.4)), r: 0.3, n: 2, size: 0.22, life: 1.0, dir: V(Math.cos(an) * 1.6, 0.2, Math.sin(an) * 1.6), dark: '#1b1a26', light: '#79726a', alpha: 0.5 }); }
  }).kick(K0, 0.9, 0.5, 14).sfx(K0, 'ring', { v: 0.9 }).sfx(K0, 'impact_big', { v: 0.55 }).sfx(K0, 'step_heavy', { v: 0.8 }); flare(K0, 1.6, 0.9);
  // every lamp in the place answers
  c.tween(K0 + 0.06, K0 + 0.34, (u) => { G.poolK.value = 1 + 0.9 * u; }, 'out').tween(K0 + 0.34, K0 + 1.6, (u) => { G.poolK.value = 1.9 - 0.9 * u; }, 'io').at(K0 + 0.5, () => blow(a, c.d(0, 0.1, -1), 9, 0.4)).at(K0 + 0.95, () => blow(a, V(), 0, 0));
  c.tween(0.55, 1.1, (u) => { lo.slide = -0.14 * (1 - u); }); both(0.86, { at: null }); c.sfx(0.92, 'spear_whoosh', { v: 0.5 }).sfx(1.27, 'glint', { v: 0.8 }).at(1.28, () => { g.fx.flare({ p: () => lo.at(1.80), size: 0.5, life: 0.22, i: 1.5, spikes: 4, color: '#f4f0ff' }); }); q.act(1.62, GUARD, { fade: 0.2 });
  c.shot(0, { p: [[1.10, 0.15, 6.15], [1.02, 0.17, 6.02]], l: [[0.10, 0.62, 0], [0.12, 0.60, 0]], fov: [47, 45], hand: 0.12, ap: 0.012, range: 1.4, focus: () => c.w(0.34, 0.1, 4.8), sh: 16, peek: false, e: 'io' });
  c.shot(1.06, { p: [[0.10, 1.30, 2.30], [0.13, 1.31, 2.42]], l: [[0.02, 1.42, 5], [0.0, 1.46, 5]], fov: [38, 35], hand: 0.16, ap: 0.03, range: 0.5, focus: () => (c.t < 1.42 ? lo.at(1.7) : her()), sh: 6, peek: false, key: [-150, 30], keyMul: 0.7, ambMul: 0.9, rimMul: 1.6 });

  // ── B: he answers
  s.act(1.86, STANCE, { fade: 0.22, to: 1.4 }); c.gaze(1.9, a, () => her(), 1, 0.05); edge(c, g, 2.16, E1 + 2.4, { len: 0.96, power: 1.05, i: 1.5, r: 5.5, draw: 0.16, life: 0.20, trail: [[B1 - 0.22, B1 + 0.04], [P1 - 0.18, P1 + 0.05], [E1 - 0.02, E1 + 0.30]] }); c.sfx(2.16, 'draw', { v: 1 }).feel(2.1, a, 'resolve', 1.2, 0.25);
  c.at(2.16, () => { const p = a.pos.clone(); g.fx.ring({ p: p.setY(0.05), r: [0.2, 3.2], life: 0.5, i: 0.9, w: 0.04, n: 7 }); });
  c.shot(1.94, { p: [[0.95, 0.44, -7.35], [0.78, 0.38, -6.95], [0.72, 0.36, -6.8]], l: [[0.20, 1.85, 5], [0.22, 1.75, 5], [0.2, 1.6, 5]], fov: [44, 42, 41], hand: 0.2, ap: 0.012, range: 5, focus: chest, sh: 16, peek: false });

  // ── C: under it
  s.dash(D0, D1, [0.12, 0.35], { move: RUSH, ghosts: 5, keep: 0.6 }); haste(c, D0, C1 - 0.3, 0.9); c.sfx(D0, 'whoosh_big', { v: 0.7 });
  const slide = (t: number, out: THREE.Vector3) => { const u = Math.max(0, t - D1), d = 8.6 * u - 1.55 * u * u, k = clamp(d / 7.4); return c.w(lerp(0.12, 1.0, k * k * (3 - 2 * k)), 0, 0.35 + d * 0.985, out); };
  s.by(D1, () => { const n = V(); return (t, out) => { slide(t + 0.02, n); slide(t, out); out.y = s.floor(out.x, out.z, 0.2); return Math.atan2(n.x - out.x, n.z - out.z); }; }, { clip: 'Slide_Start', speed: 1.75, fade: 0.10, feet: false, melt: 0.05 }); c.sfx(D1 + 0.12, 'slide', { v: 0.8 }); scrape(c, g, D1 + 0.15, C1 + 0.45, 0.7);
  c.tween(D1 + 0.1, C1 + 0.5, () => { const p = hips(); p.y = 0.05; if (Math.random() < 0.55) g.fx.dust({ p, r: 0.16, n: 1, size: 0.24, life: 0.8, dir: V(0, 0.5, -1.2), dark: '#1b1a26', light: '#79726a', alpha: 0.5 }); }, 'linear');
  q.act(3.16, 'LSweep', { fade: 0.24, yaw: 180, clock: [[3.16, 0.0], [3.78, 0.56], [C1, 0.70], [C1 + 0.10, 0.80], [C1 + 0.26, 0.85], [B1, 0.872], [B1 + 0.2, 0.90]] }); both(3.2, { at: -0.30 }); glass(C1 - 0.16, C1 + 0.2); c.sfx(C1 - 0.12, 'spear_whoosh', { v: 1 }).sfx(C1 - 0.08, 'whoosh_big', { v: 0.8 }); flare(C1 - 0.12, 0.8, 0.5);
  c.at(C1 - 0.02, () => { gale(g.fx, c.w(0, 0.3, 3.6), c.d(-1, 0, 0), 0.5, 0.4); const p = eye(); g.fx.burst({ n: 9, p: p.add(V(0, 0.12, 0)), r: 0.05, dir: c.d(-1, 0.4, 0), cone: 0.4, speed: [0.6, 2.4], life: [0.5, 1.1], size: [0.008, 0.018], color: '#17141c', add: 0, bright: 1, spr: 'streak', stretch: 0.6, drag: 2, grav: 3 }); });
  c.pace([D1 + 0.18, 1], [C1 - 0.09, 0.30], [C1 + 0.05, 0.26], [C1 + 0.22, 1]).under(C1 - 0.16, C1 + 0.10, 0.6).gaze(D1 + 0.1, a, on(1.04), 1, 0.05, 12).feel(D1 + 0.2, a, 'fear', 0.7, 0.1).feel(C1 + 0.2, a, 'rage', 0.9, 0.12).gaze(3.2, h, () => eye(), 1, 0.05, 14);
  c.shot(2.98, { p: [[2.75, 0.40, 3.30], [2.55, 0.34, 3.60], [2.30, 0.30, 4.10]], l: [[0.2, 0.92, 3.2], [0.15, 0.82, 3.9], [0.35, 0.70, 4.9]], fov: [60, 58, 54], hand: 0.3, op: 2.6, ap: 0.008, range: 6, focus: () => (c.t < C1 - 0.3 ? hers() : eye()), sh: 14, rimMul: 1.5, peek: false });

  // ── D: she doesn't look round
  c.at(B1 - 0.36, () => { s.put(-0.30, 7.74, 180); }); s.act(B1 - 0.355, 'Slide_Exit', { at: 0.24, fade: 0, yaw: 180, speed: 1.2 }); s.swing(B1, 'rise', () => c.w(-0.42, 1.6, 5.58), { yaw: 180, from: 0.03, fade: 0.06 });
  clang(c, g, B1, on(0.36), { dir: () => c.d(0.2, 0.7, -0.6), k: 1.15, hold: 0.09 }); flare(B1, 1.4, 0.4); c.feel(B1 - 0.3, h, 'calm', 0.8, 0.1).at(B1 - 0.32, () => { h.look.at = c.w(0.3, 1.5, -3); h.look.w = 1; h.look.speed = 30; });
  c.shot(B1 - 0.35, { p: [[0.34, 1.36, 3.72], [0.26, 1.38, 3.86]], l: [[-0.16, 1.50, 6], [-0.18, 1.52, 6]], fov: [41, 39], hand: 0.25, ap: 0.012, range: 1.2, focus: her, sh: 6, key: [-160, 26], keyMul: 0.6, ambMul: 0.9, rimMul: 1.7, peek: false });

  // ── E: and then she does
  q.act(B1 + 0.14, 'LRise', { fade: 0.30, yaw: 0, clock: [[B1 + 0.14, 0.06], [P1, 0.42], [P1 + 0.16, 0.56], [U1, 1.15], [U1 + 0.10, 1.25], [U1 + 0.55, 1.62], [U1 + 1.1, 2.0]] }); both(B1 + 0.16, { at: -0.32 }); c.gaze(B1 + 0.16, h, () => eye(), 1, 0.1, 14);
  s.swing(P1, 'flat', () => c.w(-0.45, 1.9, 5.40), { yaw: 180, fade: 0.09 }); clang(c, g, P1, on(-0.42), { dir: () => c.d(-1, 0.3, 0.2), k: 0.9, hold: 0.06 }); c.sfx(P1 + 0.2, 'spear_whoosh', { v: 0.6 }).feel(P1 + 0.05, a, 'anger', 1, 0.1);
  c.shot(B1 + 0.17, { p: [[2.95, 1.05, 6.95], [2.70, 0.95, 6.60], [2.60, 0.90, 6.40]], l: [[-0.15, 1.35, 6.0], [-0.2, 1.42, 5.9], [-0.1, 1.3, 6.0]], fov: [52, 50, 49], hand: 0.4, op: 2.4, in: [16, 0, 0.2], ap: 0.006, range: 5, focus: hers, sh: 9, rimMul: 1.5, peek: false });
  clang(c, g, U1, () => lo.at(1.30), { dir: () => c.d(0.3, 1, 0.5), k: 1.7, big: true, hold: 0.10 }); glass(U1 - 0.14, U1 + 0.16); flare(U1 - 0.05, 2.2, 0.6); c.impact(U1, [[1, 0.012, '#0b0703', '#ffe6b0'], [2, 0.010]]).sfx(U1 - 0.12, 'whoosh_big', { v: 0.8 }).sfx(U1, 'hit_heavy', { v: 0.9 }).feel(U1, a, 'pain', 1, 0.05).score(U1 - 0.3, 0.45, 0.12).score(U1, 1, 0.05);
  c.shot(P1 + 0.24, { p: [[1.35, 0.20, 5.75], [1.28, 0.22, 5.85]], l: [[-0.1, 0.95, 6.9], [0.0, 1.35, 7.0], [0.3, 2.2, 7.2]], fov: [64, 66], hand: 0.35, op: 3, ap: 0.006, range: 5, focus: chest, sh: 7, peek: false });
  // up, over, and down against the stone
  const land = face(2.15, 0.1), wall = face(0.98); s.fly(U1 + 0.02, L1, [land[0], 0, land[1]], { clip: TOSSED, up: 2.5, yaw: BACK, fade: 0.05, dead: true, melt: 0.05 }); c.sfx(U1 + 0.1, 'wind_rush', { v: 0.6 });
  s.by(L1, (P) => { const T = c.w(wall[0], 0, wall[1]), b = c.anchor.rotation.y + rad(BACK); return (t, out) => { const u = clamp((t - L1) / (W1 - L1)); out.lerpVectors(P, T, u); out.y = s.floor(out.x, out.z, 0.2); return b; }; }, { clip: SKID, yaw: BACK, fade: 0.09, feet: false, melt: 0.05 });
  c.at(L1, () => { const p = a.pos.clone(); quake(g.fx, p, 0.55, { warm: 0 }); g.fx.dust({ p, r: 0.7, n: 14, size: 0.4, life: 1.3, dark: '#1b1a26', light: '#79726a' }); }).sfx(L1, 'land', { v: 1 }).sfx(L1 + 0.03, 'slide', { v: 0.8 }).kick(L1, 0.8, 0.3, 18); scrape(c, g, L1, W1, 1);
  s.act(W1, PINNED, { fade: 0.05, yaw: BACK, land: wall, feet: false }); c.at(W1, () => { const p = c.w(face(0.66)[0], 1.15, face(0.66)[1]), o = c.d(-dx, 0.1, -dz); g.fx.rubble({ p, n: 9, size: [0.02, 0.07], speed: [1, 4], dir: o, cone: 0.9, r: 0.3, heat: 0, life: [1.2, 2] }); for (let i = 0; i < 4; i++) g.fx.dust({ p: p.clone().add(V(0, i * 0.35 - 0.6, 0)), r: 0.35, n: 3, size: 0.32, life: 1.2, dir: o.clone().multiplyScalar(1.4), dark: '#1b1a26', light: '#7d766c', alpha: 0.7 }); }).sfx(W1, 'body_fall', { v: 1 }).sfx(W1, 'impact_big', { v: 0.45 }).kick(W1, 1.3, 0.4, 18).feel(W1, a, 'wince', 1.2, 0.05).feel(W1 + 0.32, a, 'fear', 0.9, 0.15);
  c.pace([U1 + 0.20, 1], [U1 + 0.42, 0.42], [U1 + 0.66, 0.42], [U1 + 0.92, 1]);
  c.shot(U1 + 0.05, { p: [[cx + 1.3, 0.62, cz + 1.5], [cx + 0.9, 0.50, cz + 1.1], [cx + 0.35, 0.55, cz + 0.6]], l: [() => hips().lerp(c.w(1.0, 1.6, 6), 0.35), () => hips().lerp(c.w(1.0, 1.6, 6), 0.2), () => hips()], fov: [54, 50, 52], hand: 0.4, op: 2.2, ap: 0.006, range: 6, focus: chest, sh: 16, rimMul: 1.4, peek: false });

  // ── F: ten metres is nothing
  c.at(U1 + 0.75, () => { q.put(0, 5, OUT); }); q.act(U1 + 0.76, 'LThrow', { fade: 0, yaw: OUT, clock: [[U1 + 0.76, 0.45], [W1 + 0.05, 1.02], [R1, 1.55], [R1 + 0.4, 1.95], [R1 + 0.7, 2.4]] }); both(U1 + 0.74, null); c.gaze(U1 + 0.8, h, () => eye(), 1, 0.1, 20).feel(U1 + 0.8, h, 'resolve', 1, 0.1).tween(R1 - 0.34, R1 - 0.12, (u) => { lo.to = hole; lo.aim = u; }).sfx(R1 - 0.1, 'lance_fire', { v: 0.8 }).sfx(R1 - 0.05, 'spear_whoosh', { v: 1 });
  c.at(R1, () => { lo.throw(hole(), H1 - R1, { deep: 0.36, turns: 1.5 }); g.fx.warp({ kind: 'ring', p: lo.at(1.2), r: [0.1, 1.4], life: 0.3, k: 0.6, w: 0.3, up: c.d(dx, 0, dz) } as any); }); glass(R1 - 0.12, H1); flare(R1 - 0.1, 1.8, 0.9);
  c.shot(W1 + 0.13, { p: [() => c.w(...at3(face(1.25, 0.42), 1.34)), () => c.w(...at3(face(1.2, 0.34), 1.33))], l: [[0.35, 1.30, 5.1], [0.7, 1.32, 5.3]], fov: [27, 24], hand: 0.3, ap: 0.02, range: 3, focus: () => (c.t < R1 + 0.05 ? hers() : lo.at(1.5)), sh: 12, peek: false, op: 2.2 });
  // there
  c.at(H1, () => { const p = hole(), o = c.d(-dx, 0.05, -dz); g.fx.flare({ p: p.clone(), size: 0.9, life: 0.16, i: 1.8, spikes: 4, color: '#fff0cc' }); g.fx.burst({ n: 34, p, r: 0.04, dir: o, cone: 0.8, speed: [1.5, 8], life: [0.2, 0.7], size: [0.006, 0.014], color: ['#fffaf0', '#ffdf9c'], bright: 5, spr: 'streak', stretch: 1.1, drag: 2, grav: 9, cool: 1, floor: 0 }); g.fx.rubble({ p: p.clone().addScaledVector(o, 0.1), n: 12, size: [0.015, 0.06], speed: [1, 5], dir: o, cone: 0.9, r: 0.08, heat: 0.4, life: [1.4, 2.4] }); g.fx.dust({ p: p.clone().addScaledVector(o, 0.1), r: 0.2, n: 6, size: 0.24, life: 1.1, dir: o.clone().multiplyScalar(1.2), dark: '#1b1a26', light: '#7d766c', alpha: 0.5 }); blow(a, c.d(sx, 0.2, sz), 16, 0.2); lo.shiver(0.075, 9, 3.4); }).at(H1 + 0.25, () => blow(a, V(), 0, 0));
  c.sfx(H1, 'stone_break', { v: 0.7 }).sfx(H1, 'hit_heavy', { v: 0.9 }).sfx(H1 + 0.02, 'clang', { v: 0.6 }).kick(H1, 1.5, 0.5, 20).stop(H1 + 0.02, 0.09).punch(H1, 0.09, 0.4).score(R1 - 0.05, 0.25, 0.08).score(H1, 0.7, 0.04).score(H1 + 0.2, 0.3, 0.3);
  c.pace([R1 + 0.08, 1], [H1 - 0.075, 0.13], [H1 - 0.02, 0.13], [H1 + 0.02, 1]).under(R1 + 0.10, H1, 0.8).feel(H1 - 0.06, a, 'shock', 1, 0.04).gaze(H1 + 0.34, a, on(1.0), 1, 0.02, 16).feel(H1 + 0.42, a, 'fear', 0.8, 0.2).gaze(F1 - 0.34, a, () => her(), 1, 0.05, 24).feel(F1 - 0.30, a, 'shock', 1, 0.08);
  c.shot(R1 + 0.13, { p: [() => c.w(...at3(face(2.02, -0.10), 1.24)), () => c.w(...at3(face(1.92, -0.10), 1.26)), () => c.w(...at3(face(1.74, -0.12), 1.28))], l: [() => eye().add(c.o(sx * 0.05, 0.0, sz * 0.05))], fov: [38, 36, 33], hand: 0.2, ap: 0.03, range: 0.35, focus: eye, sh: 5, key: [BACK - 40, 24], keyMul: 0.55, ambMul: 0.8, rimMul: 1.0, peek: false });

  // ── G: her own lance is the nail
  const butt = () => lo.at(-0.94); q.run(R1 + 0.72, F1 - 0.58, [[1.9, 6.3], [2.5, 6.75]], { fade: 0.15 }); q.act(F1 - 0.56, 'ScissorKick', { at: 0.26, speed: 1.32, fade: 0.12, feet: false, aim: { t: 1.0, at: [0.39, 2.47], on: butt } }); c.gaze(F1 - 0.6, h, () => butt(), 1, 0.05, 20).sfx(F1 - 0.4, 'whoosh_big', { v: 0.7 }).feel(F1 - 0.5, h, 'anger', 0.8, 0.1);
  c.at(F1, () => { const p = butt(), q1 = lo.p.clone().add(c.o(dx * 1.5, 0, dz * 1.5)), p0 = lo.p.clone(); let u = 0; g.fx.later.push((dt) => { u = Math.min(1, u + dt / 0.05); lo.p.lerpVectors(p0, q1, u); return u >= 1; }); g.fx.flare({ p, size: 1.1, life: 0.16, i: 1.8, spikes: 4, color: '#fff0cc' }); g.fx.warp({ kind: 'ring', p: p.clone(), r: [0.1, 2.2], life: 0.35, k: 0.8, w: 0.3 }); });
  c.at(F1 + 0.03, () => { col.smash('body', rad(OUT) + c.anchor.rotation.y); const p = c.w(cx, 1.4, cz); g.fx.light({ p, color: '#ffe2ae', i: 3.4, r: 9, life: 0.3, haze: 0.15, pri: 2 }); quake(g.fx, c.w(cx, 0, cz), 0.9, { warm: 0.25 }); g.fx.burst({ n: 60, p, r: 0.4, dir: c.d(dx, 0.2, dz), cone: 0.7, speed: [3, 14], life: [0.3, 1.0], size: [0.008, 0.02], color: ['#fffaf0', '#ffc65c'], bright: 5, spr: 'streak', stretch: 1.2, drag: 1.6, grav: 9, cool: 1, floor: 0 }); }).kick(F1 + 0.02, 2.6, 0.8, 16).stop(F1 + 0.03, 0.08).sfx(F1, 'hit_heavy', { v: 1 }).sfx(F1 + 0.03, 'stone_break', { v: 1 }).sfx(F1 + 0.03, 'boom', { v: 0.8 }).sfx(F1 + 0.12, 'rock_fall', { v: 0.8 }).score(F1 - 0.3, 0.3, 0.1).score(F1, 1, 0.04);
  s.act(F1 - 0.13, 'RollFast', { at: 0.10, speed: 1.5, fade: 0.06, yaw: BACK + 24, land: [SX + 0.5, SZ + 0.9], to: 1.75 });
  c.shot(F1 - 0.36, { p: [[cx + dx * 2.5 + sx * 2.1, 0.95, cz + dz * 2.5 + sz * 2.1], [cx + dx * 2.7 + sx * 2.0, 0.90, cz + dz * 2.7 + sz * 2.0]], l: [[cx - dx * 2.4, 1.45, cz - dz * 2.4], [cx - dx * 2.0, 1.40, cz - dz * 2.0]], fov: [58, 60], hand: 0.4, ap: 0.006, range: 6, focus: hers, sh: 12, rimMul: 1.6, peek: false });

  // ── out of the dust, straight up, and all the way down
  const J0 = F1 + 0.44, up = V(); c.at(J0 - 0.06, () => { q.put(5.35, 8.55, KY + 180); s.put(SX, SZ, KY); g.fx.flips?.puff?.part?.(c.w(4.7, 0.2, 5.6), c.w(5.35, 2, 8.6), 1.0); }).at(J0, () => { lo.lie(c.w(5.2, 1.3, 8.35), c.d(0.3, 0.3, -0.9)); lo.whirl(0.42, { up: 0.7, turns: 1.75, hit: () => { flare(0, 0); lamp.k = 2.6; } }); });
  s.act(J0 - 0.05, HELD, { fade: 0, yaw: KY, clock: [[J0 - 0.05, 0], [X1 - 0.05, 0.02], [X1 + 0.05, 0.10], [X1 + 0.30, 0.34], [E1, 2.6]] }); q.fly(J0, X1, [HX, 0, HZ], { clip: FALLS, at: 0, speed: 0.62 / (X1 - J0), up: 2.35, yaw: KY + 180, fade: 0.05 }); both(J0 + 0.46, { at: -0.34 }); c.gaze(J0, a, () => her(), 1, 0.05, 20).gaze(J0, h, () => eye(), 1, 0.05, 20).sfx(J0, 'whoosh_big', { v: 0.7 }).sfx(J0 + 0.08, 'spear_whoosh', { v: 0.9 }).sfx(J0 + 0.42, 'parry', { v: 0.5 }).feel(J0, a, 'resolve', 1.2, 0); void up;
  c.pace([J0 + 0.18, 1], [J0 + 0.40, 0.40], [J0 + 0.60, 0.40], [X1 - 0.10, 1.15], [X1 + 0.02, 1]).under(J0 + 0.34, X1, 0.55); glass(X1 - 0.2, X1 + 0.03);
  c.shot(J0 - 0.05, { p: [[4.75, 0.22, 5.55], [4.65, 0.20, 5.75]], l: [() => hers().add(V(0, 0.2, 0))], fov: [58, 54], hand: 0.3, op: 2.4, ap: 0.006, range: 5, focus: hers, sh: 9, rimMul: 2.2, keyMul: 0.9, peek: false });
  c.shot(X1 - 0.24, { p: [[7.9, 0.42, 4.55], [7.6, 0.40, 4.75], [7.3, 0.42, 4.9]], l: [[4.6, 1.9, 6.1], [4.58, 1.0, 5.95], [4.58, 0.95, 5.95]], fov: [52, 50, 47], hand: 0.35, op: 3, ap: 0.006, range: 6, focus: chest, sh: 9, rimMul: 1.6, peek: false });
  const cross = () => blade(0.30); clang(c, g, X1, cross, { dir: () => c.d(0, 1, 0), k: 2, big: true, hold: 0.13, kick: 2.4 }); crash(c, g, X1 + 0.012, () => c.w(SX, 0, SZ), 1.05, { v: 0.85, shake: 0.5, hold: 0.02, stones: 16, wave: [0.6, 5.5] }); c.impact(X1, [[1, 0.013, '#05040a', '#ffe6b0'], [2, 0.011], [1, 0.012, '#0b0703', '#ffffff']]); flare(X1, 2.4, 0.8);
  c.at(X1, () => { G.poolK.value = 0.55; const p = c.w(SX, 0.02, SZ); for (let i = 0; i < 3; i++) g.fx.mark({ kind: 'crack', p: p.clone().add(V((i - 1) * 0.5, 0, (i % 2) * 0.4)), r: 1.5 - i * 0.25, life: 14, i: 0.9, hot: 0.4 } as any); }).tween(X1 + 0.05, X1 + 0.9, (u) => { G.poolK.value = 0.55 + 0.45 * u; }).score(X1 - 0.3, 0.25, 0.12).score(X1, 1, 0.04).score(X1 + 0.5, 0.35, 0.4).feel(X1, a, 'pain', 1, 0.05).feel(X1 + 0.5, a, 'rage', 0.8, 0.3).feel(X1 + 0.3, h, 'calm', 1, 0.3);

  // ── H: her face, between his blade and her lance
  q.act(X1 + 0.05, PRESS, { fade: 0.12, yaw: KY + 180, land: [HX, HZ] }); c.tween(X1 - 0.02, X1 + 0.14, (u) => { lo.to = cross; lo.aim = u; });
  c.tween(X1 + 0.12, E1, () => { if (Math.random() < 0.42) { const p = cross(); g.fx.burst({ n: 2 + Math.floor(Math.random() * 4), p, r: 0.015, dir: V(Math.random() - 0.5, 0.9, Math.random() - 0.5), cone: 0.6, speed: [0.8, 4.6], life: [0.18, 0.7], size: [0.005, 0.012], color: Math.random() < 0.5 ? ['#fffaf0', '#ffe7b8'] : ['#ffd68a', '#ffb040'], bright: 5, spr: 'streak', stretch: 1.0, drag: 1.6, grav: 9, cool: 1, floor: 0 }); } }, 'linear');
  c.at(X1 + 0.1, () => { g.fx.flare({ p: cross, size: 0.42, life: E1 - X1 - 0.1, i: 0.9, spikes: 4, core: 0.6, color: '#fff0cc', curve: () => 0.75 + 0.25 * Math.sin(c.t * 47) } as any); g.fx.light({ p: () => cross(), color: '#ffdca4', i: 0.7, r: 3.2, life: 99, haze: 0.04, curve: () => (c.t < E1 && !gone ? 0.8 + 0.2 * Math.sin(c.t * 41) : 0), while: () => c.t < E1 && !gone } as any); }).sfx(X1 + 0.35, 'charge', { v: 0.35 });
  c.line(X1 + 0.86, 'b50', h).gaze(X1 + 0.6, h, () => eye(), 1, 0.05, 9);
  c.shot(X1 + 0.26, { p: [[6.35, 0.95, 5.35], [6.05, 0.98, 5.5]], l: [[4.62, 1.02, 5.92], [4.62, 1.0, 5.94]], fov: [36, 33], hand: 0.3, ap: 0.018, range: 0.8, focus: cross, sh: 4, rimMul: 1.4, peek: false });
  c.shot(X1 + 0.80, { p: [() => c.w(SX - 0.40, 0.98, SZ - 0.62), () => c.w(SX - 0.36, 0.99, SZ - 0.50)], l: [() => her().add(V(0, -0.02, 0))], fov: [35, 32], hand: 0.22, ap: 0.03, range: 0.4, focus: her, sh: 4, key: [KY - 20, 28], keyMul: 0.5, ambMul: 0.9, rimMul: 1.2, peek: false });
  c.shot(E1 - 0.40, { p: [() => eye().add(c.o(0.30, 0.10, 0.62)), () => eye().add(c.o(0.27, 0.09, 0.54))], l: [() => eye()], fov: [30, 28], hand: 0.3, ap: 0.03, range: 0.3, focus: eye, sh: 3, keyMul: 0.6, ambMul: 0.8, peek: false }); c.feel(E1 - 0.42, a, 'rage', 1.2, 0.12);

  // ── I: enough
  c.under(E1 - 0.24, E1, 0.6).score(E1 - 0.3, 0.2, 0.15).score(E1, 1, 0.04).at(E1 - 0.12, () => { lo.aim = 0; lo.to = null; }); s.act(E1, 'Sword_Regular_A', { at: 0.12, fade: 0.06, yaw: KY, speed: 1.1 });
  c.at(E1, () => { const p = c.w(SX, 0.05, SZ), m = cross(); g.fx.ring({ p, r: [0.3, 8.5], life: 0.7, i: 1.5, w: 0.10, n: 11 }); g.fx.shell({ p: m, r: [0.2, 2.6], life: 0.35, i: 1.2 } as any); g.fx.flare({ p: m, style: 'sun', size: 2.6, spikes: 26, life: 0.3, i: 1.7 }); g.fx.warp({ kind: 'ring', p: m.clone(), r: [0.2, 5], life: 0.5, k: 1, w: 0.3 }); g.fx.blast(p, 14, 1, 20); g.fx.light({ p: m, i: 5, r: 11, life: 0.45, haze: 0.2, pri: 3 }); g.fx.mark({ kind: 'sun', p, r: 2.6, n: 0.35, life: 3, i: 1.3 }); g.fx.burst({ n: 90, p: m, r: 0.3, dir: V(0, 0.4, 0), cone: 1, speed: [2, 13], life: [0.3, 1.1], size: [0.008, 0.022], color: ['#ffd68a', '#ffb040'], bright: 5, spr: 'streak', stretch: 1.2, drag: 2, grav: 6, cool: 1, floor: 0 }); }).impact(E1, [[1, 0.012, '#160500', '#ffd28a']]).kick(E1, 2.2, 0.7, 18).stop(E1 + 0.02, 0.07).sfx(E1, 'burst', { v: 1 }).sfx(E1, 'impact_big', { v: 0.7 }).sfx(E1 + 0.05, 'whoosh_big', { v: 0.6 });
  const far = V(HX + 0.62, 0, HZ + 2.45); q.act(E1 + 0.03, HEELS, { fade: 0.08, yaw: KY + 180, land: [far.x, far.z], to: 0.75, feet: false }); c.at(E1 + 0.05, () => blow(h, c.d(0.2, 0.2, 1), 20, 0.6)).at(E1 + 0.7, () => blow(h, V(), 0, 0)).tween(E1 + 0.05, E1 + 0.6, () => { const p = h.pos.clone().add(V((Math.random() - 0.5) * 0.4, 0.04, 0)); g.fx.dust({ p, r: 0.14, n: 1, size: 0.24, life: 0.9, dir: V(0, 0.6, 0.6), dark: '#1b1a26', light: '#79726a', alpha: 0.6 }); }, 'linear').sfx(E1 + 0.08, 'slide', { v: 0.8 }); q.act(E1 + 1.12, GUARD, { fade: 0.2 }); both(E1 + 0.05, { at: null });
  s.act(E1 + 0.42, 'Sword_Regular_A_Rec', { fade: 0.14, yaw: KY }); c.at(E1 + 1.2, () => { a.loco.idle = 'Sword_Idle'; }).feel(E1 + 0.5, a, 'resolve', 1.1, 0.4).feel(E1 + 0.6, h, 'resolve', 0.7, 0.4);
  c.shot(E1 + 0.03, { p: [[3.55, 0.62, 2.95], [3.30, 0.66, 2.45], [3.20, 0.72, 2.25]], l: [[4.85, 1.35, 8], [5.0, 1.75, 9], [5.05, 1.95, 9]], fov: [56, 52, 50], hand: 0.3, op: 2, ap: 0.006, range: 7, focus: hers, sh: 16, rimMul: 1.8, peek: false });
  c.at(N1, () => { g.title.set({ over: 'She held the gate', main: 'HESPER', size: 210 }, 0.30, -0.16, 0.6); }).tween(N1, N1 + 0.32, (u) => g.title.show(u), 'out').tween(N1 + 1.55, N1 + 1.85, (u) => g.title.show(1, u), 'in').at(N1 + 1.86, () => g.title.hide()).sfx(N1, 'choir_hit', { v: 0.45 });
  c.at(N1 + 2.0, () => {}); c.score(0, 0.5, 0.2).score(1.3, 0.35, 0.3).score(2.16, 0.6, 0.2).score(D0, 0.85, 0.1).score(C1 - 0.2, 0.3, 0.1).score(C1 + 0.1, 0.8, 0.1);
  c.end = () => { calm(a, h); s.rest(); q.rest(); lo.reset(); a.anim.free(0.4); h.anim.free(0.4); a.loco.idle = 'Idle'; const P = c.w(SX, 0, SZ), Q1 = c.w(far.x, 0, far.z); a.root.position.copy(P).setY(W.ground(P.x, P.z)); h.root.position.copy(Q1).setY(W.ground(Q1.x, Q1.z)); a.root.rotation.y = c.anchor.rotation.y + rad(KY); h.root.rotation.y = a.root.rotation.y + Math.PI; if (!col.broken) col.smash('body', rad(OUT)); g.stage.setMood(W.moods.duel); G.poolK.value = 1; g.title.hide(); g.audio.hush(0, 0.3); resetLook(CINE_KEYS); }; return c;
}
const at3 = ([x, z]: [number, number], y: number): [number, number, number] => [x, y, z];
