// The middle of FIRST LIGHT. It rears up to bring both hooves down on him, and in the time that takes he goes through it seven times.
// Every cut runs through its heart and every cut stays in the air. When he lands they hang there all together, and what they draw,
// around the place where the dead sun stands, is a sun. The last, level one is the horizon; that is why it is called Daybreak.
import * as THREE from 'three/webgpu';
import { Cut } from './cut';
import type { Ctx, Foe } from './context';
import type { Move } from '../anim/pose';
import type { Game } from '../game/game';
import type { Giant } from '../chars/giant';
import type { Fx } from '../vfx/fx';
import type { Stroke } from '../vfx/strokes';
import { Stunt, clock } from './fight';
import { DEAD } from './above';
import { look } from '../render/post';
import { G, silhouette } from '../render/globals';
import { clamp, ease, lerp } from '../core/math';
import { GOLD, leaveLight, plough } from '../vfx/acts';

type P3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), rad = (d: number) => (d * Math.PI) / 180;

/** out of the crouch and straight up: the draw goes from his left hip to over his right shoulder and takes all of him with it */
export const RIP: Move = { alive: 0, drag: 0.018, step: false, tumble: true, keys: [
  { t: 0, p: [0, -0.34, 0], r: [20, 34, 0], c: [36, 56, 5], h: [-4, 12, -4], R: ['b', -0.17, 0.08, 0.13, 'if/d', 'fist', 'dof'], L: ['b', 0.16, 0.06, 0.02, 'fi/i', 'hold', 'obu'], fl: [0.24, -0.38, 50, 0, 34], fr: [0.11, 0.36, 4, 0, 0] },
  { t: 0.07, e: 'fast', p: [0, 0, 0], r: [8, 4, 0], c: [4, 6, 0], h: [-34, 0, 0], R: ['c', 0.04, 0.10, 0.50, 'uf/i', 'fist', 'dof'], L: ['c', 0.34, -0.22, -0.02, 'bd/i', 'open', 'bou'], fl: [0.14, -0.26, 14, -0.04, 70], fr: [0.12, 0.10, 4, 0.06, 48] },
  { t: 0.15, e: 'fast', p: [0, 0, 0], r: [-8, -20, 0], c: [-20, -38, -6], h: [-46, -6, 0], R: ['c', 0.30, 0.52, 0.14, 'fu/iu', 'fist', 'obu'], L: ['c', 0.34, -0.32, -0.12, 'bd/i', 'open', 'bou'], fl: [0.10, -0.30, 6, -0.06, 78], fr: [0.12, 0.02, 4, 0.22, 54] },
  { t: 0.5, p: [0, 0, 0], r: [-12, -26, 0], c: [-27, -48, -7], h: [-48, -8, 0], R: ['c', 0.32, 0.54, 0.02, 'fu/iu', 'fist', 'obu'], L: ['c', 0.35, -0.36, -0.17, 'bd/i', 'open', 'bou'], fl: [0.10, -0.44, 6, 0.0, 86], fr: [0.12, -0.10, 4, 0.18, 66] }] };

/** on the way up, past its face: the blade is still travelling, but he has all the time in the world to look at it */
export const PAST: Move = { alive: 0, drag: 0.04, step: false, tumble: true, keys: [
  { t: 0, p: [0, 0, 0], r: [-4, -14, 0], c: [-12, -32, -6], h: [2, -40, 0], R: ['c', 0.30, 0.52, 0.14, 'fu/iu', 'fist', 'obu'], L: ['c', 0.36, -0.26, 0.02, 'fd/i', 'open', 'bou'], fl: [0.10, -0.30, 6, -0.06, 78], fr: [0.12, 0.10, 4, 0.30, 50] },
  { t: 0.5, p: [0, 0, 0], r: [-8, -20, 0], c: [-20, -40, -7], h: [4, -46, 0], R: ['c', 0.32, 0.54, 0.04, 'fu/iu', 'fist', 'obu'], L: ['c', 0.38, -0.30, -0.06, 'bd/i', 'open', 'bou'], fl: [0.10, -0.42, 6, 0.0, 86], fr: [0.12, 0.02, 4, 0.24, 60] }] };

/** at the top of everything, head down: he turns over, winds up, sets his feet against nothing at all and kicks off from the sky */
export const TURN: Move = { alive: 0, drag: 0.05, step: false, tumble: true, keys: [
  { t: 0, p: [0, 0, 0], r: [128, 0, 0], c: [140, 16, 0], h: [120, 10, 0], R: ['c', 0.40, 0.18, 0.16, 'uo/f', 'fist', 'bou'], L: ['c', 0.42, 0.02, 0.14, 'uo/f', 'spread', 'bou'], fl: [0.12, -0.36, 6, 1.34, 150], fr: [0.16, -0.10, 10, 1.52, 160] },
  { t: 0.24, p: [0, 0, 0], r: [172, 10, 0], c: [186, 30, 0], h: [164, 0, 0], R: ['h', 0.17, 0.06, 0.0, 'uf/i', 'fist', 'ofu'], L: ['h', 0.09, -0.04, 0.06, 'uf/i', 'fist', 'odf'], fl: [0.08, -0.34, 4, 1.40, 176], fr: [0.10, 0.34, 6, 1.56, 226] },
  { t: 0.42, p: [0, 0, 0], r: [178, 12, 0], c: [194, 34, 0], h: [160, 0, 0], R: ['h', 0.17, 0.09, -0.04, 'uf/i', 'fist', 'ofu'], L: ['h', 0.09, -0.01, 0.03, 'uf/i', 'fist', 'odf'], fl: [0.08, -0.36, 4, 1.34, 172], fr: [0.10, 0.38, 6, 1.52, 230] },
  { t: 0.56, e: 'fast', p: [0, 0, 0], r: [180, 0, 0], c: [176, 6, 0], h: [158, 0, 0], R: ['h', 0.12, 0.20, 0.02, 'u/i', 'fist', 'ofu'], L: ['h', 0.05, 0.12, 0.05, 'u/i', 'fist', 'ofu'], fl: [0.10, 0.02, 0, 1.92, 230], fr: [0.12, 0.10, 4, 1.80, 220] },
  { t: 0.9, p: [0, 0, 0], r: [180, 0, 0], c: [176, 4, 0], h: [158, 0, 0], R: ['h', 0.12, 0.20, 0.02, 'u/i', 'fist', 'ofu'], L: ['h', 0.05, 0.12, 0.05, 'u/i', 'fist', 'ofu'], fl: [0.10, 0.02, 0, 1.94, 232], fr: [0.12, 0.10, 4, 1.84, 222] }] };

/** crouched for a blink on something high up, already leaving it */
export const RISEN: Move = { alive: 0.4, drag: 0.07, keys: [
  { t: 0, p: [0, -0.40, 0.03], r: [16, 0, 0], c: [32, -4, 0], h: [6, 0, 0], L: ['b', 0.34, -0.02, 0.26, 'fd/i', 'open', 'dob'], R: ['b', 0.46, -0.06, -0.02, 'ddi/f', 'grip', 'bou'], fl: [0.17, 0.20, 10], fr: [0.22, -0.20, 34, 0, 16] },
  { t: 0.50, p: [0, -0.15, 0.03], r: [7, 2, 0], c: [15, -5, 0], h: [-5, 0, 0], L: ['b', 0.31, -0.08, 0.16, 'fd/i', 'relax', 'bou'], R: ['b', 0.46, -0.06, -0.02, 'ddi/f', 'grip', 'bou'], fl: [0.17, 0.16, 10], fr: [0.22, -0.18, 34, 0, 6] },
  { t: 0.92, p: [0, -0.03, 0.01], r: [0, 5, 0], c: [-2, -7, 0], h: [-15, 1, 0], L: ['b', 0.28, -0.13, 0.04, 'd/i', 'relax', 'bou'], R: ['b', 0.48, -0.02, 0.0, 'ddi/f', 'grip', 'bou'], fl: [0.16, 0.13, 10], fr: [0.21, -0.17, 34] },
  { t: 1.6, p: [0, -0.025, 0.0], r: [-1, 6, 0], c: [-6, -9, 0], h: [-18, 2, 0], L: ['b', 0.29, -0.13, 0.02, 'd/i', 'spread', 'bou'], R: ['b', 0.49, 0.02, 0.0, 'ddi/f', 'grip', 'bou'], fl: [0.16, 0.13, 10], fr: [0.21, -0.17, 34] }] };
export const PERCH: Move = { alive: 0, drag: 0, step: false, tumble: true, keys: [
  { t: 0, p: [0, -0.52, 0], r: [34, 30, 0], c: [48, 50, 4], h: [0, 8, -4], R: ['b', -0.17, 0.08, 0.15, 'if/d', 'fist', 'dof'], L: ['w', 0.24, 0.12, 0.42, 'fo/d', 'spread', 'dob'], fl: [0.20, -0.30, 40, 0, 52], fr: [0.14, 0.24, 6, 0, 8] },
  { t: 0.5, p: [0, -0.52, 0], r: [34, 30, 0], c: [48, 50, 4], h: [0, 8, -4], R: ['b', -0.17, 0.08, 0.15, 'if/d', 'fist', 'dof'], L: ['w', 0.24, 0.12, 0.42, 'fo/d', 'spread', 'dob'], fl: [0.20, -0.30, 40, 0, 52], fr: [0.14, 0.24, 6, 0, 8] }] };

/** the lines and the burning planes they left in its body: all through one place */
export class Rays {
  hub = V(); private r: { s: Stroke; n: P3; t: number; rest: number }[] = []; /** makes all of them burn up again, 0..1 */ stir = 0; private out = -1; private span = 0.4;
  constructor(private fx: Fx, private m: Giant) {}
  /** one more: which way it runs, and square to it the way we are looking (so that on its body the burn lies exactly on the line) */
  add(d: P3, view: P3, o: { len?: [number, number]; grow?: number; w?: number; rest?: number; old?: boolean; cool?: number } = {}) {
    const [a, b] = o.len ?? [12.2, 12.2], s = this.fx.stroke({ a: this.hub.clone().addScaledVector(d, -a), b: this.hub.clone().addScaledVector(d, b), w: o.w ?? 0.085, grow: o.grow ?? 0.045, rest: o.rest ?? 0.32, cool: o.cool ?? 0.35 }); if (o.old) { s.t = 5; } this.r.push({ s, n: d.clone().cross(view).normalize(), t: o.old ? 5 : 0, rest: o.rest ?? 0.32 }); if (this.r.length > 8) this.r.shift(); return s;
  }
  update(dt: number) {
    const S = this.m.glow.scars; if (!S) return; if (this.out >= 0) this.out += dt; const f = this.out < 0 ? 1 : 1 - clamp(this.out / this.span);
    this.r.forEach((k, i) => { k.t += dt; k.s.stir = this.stir; const h = Math.max(k.rest + (1 - k.rest) * Math.exp(-Math.max(0, k.t - 0.03) / 0.3), this.stir) * (k.t > 0.02 ? 1 : 0); S.r.array[i].set(k.n.x, k.n.y, k.n.z, h * f); }); S.rays.value = f > 0 ? this.r.length : 0; S.hub.value.copy(this.hub);
  }
  /** as if they had never been drawn */ wipe() { for (const k of this.r) k.s.on = false; this.fx.strokes.update(0); this.r = []; this.stir = 0; this.out = -1; const S = this.m.glow.scars; if (S) S.rays.value = 0; }
  /** all the light in them at once */ burst(t = 0.4) { this.out = 0; this.span = t; for (const k of this.r) k.s.burst(t); }
}

export interface Storm { /** when it is over */ T: number; rays: Rays; /** the last camera, and what it looks at */ p: () => P3; l: () => P3; fov: number; view: P3 }

/** from the moment it rears up to the moment he has said the word */
export function storm(c: Cut, x: Ctx, foe: Foe, m: Giant, N0: number, loose: (up: number, back?: number, hair?: number) => void): Storm {
  const { stage, fx, lior: a, blade } = x, g = { fx, blade, stage, lior: a, world: x.ground ? { ground: x.ground } : null } as unknown as Game, s = new Stunt(c, g, a), rays = new Rays(fx, m), hub = rays.hub, base = foe.pos.clone(), D = foe.dist ?? 16, gy = (p: P3) => { const y = x.ground?.(p.x, p.z) ?? 0; return Number.isFinite(y) && y > -50 ? p.setY(y) : p; };
  const skins = a.skins.filter((k) => (k as any).isSkinnedMesh && /^(body|hair|face)$/.test(k.name)) as THREE.SkinnedMesh[], chest = () => a.worldPos('chest', V()), head = () => a.worldPos('head', V(), V(0, 0.075, 0.08)), beast = (b: string, o?: P3) => m.worldPos(b, V(), o);
  const show = (on: boolean) => { a.show(on); blade.group.visible = on; }, pose = (yaw: number, at: number) => { m.freeze = false; m.at(base.x, base.y, base.z, yaw); m.play('stomp', { fade: 0, at }); m.update(0.02); m.settle(); m.speed = 0.07; };
  // the picture they will be seen in at the end: from here the dead sun stands exactly behind its heart
  const right = V(-DEAD.z, 0, DEAD.x).normalize(), up = right.clone().cross(DEAD).normalize(), dir = (deg: number) => right.clone().multiplyScalar(Math.cos(rad(deg))).addScaledVector(up, Math.sin(rad(deg))), W = V(), eye = () => { const k = (hub.y - (gy(W.copy(hub).addScaledVector(DEAD, -33.4)).y + 0.42)) / DEAD.y; return hub.clone().addScaledVector(DEAD, -k); };
  c.clean.push(() => { rays.wipe(); s.rest(); m.freeze = false; show(true); G.sliceLow.value = 0; }); c.drives.push((dt) => rays.update(dt));

  // ── it rears up over him. he has not moved ──
  const V0 = N0 + 0.84, t1 = N0 + 1.10, t2 = t1 + 0.50, t3 = t2 + 0.30, t4 = t3 + 0.66, t5 = t4 + 0.56, LAND = t5 + 0.20, WORD = t5 + 0.66, T = t5 + 1.78;
  c.at(N0, () => { silhouette(0); x.title.hide(); look.vol.value = 0.5; look.god.value = 0.4; look.vignette.value = 0.34; blade.fill.value = 1.3; blade.hot.value = 0.6; stage.rimMul = 1; m.freeze = false; m.at(base.x, base.y, base.z, 180); m.play('stomp', { fade: 0, at: 0.16 }); m.update(0.001); m.settle(); m.glow.haze.value = 0.30; m.eye.value = 2.4; a.feel('resolve', 1.1, 0.1); a.glow.haze.value = 0.6; loose(1.6, 2.4, 0.2); });
  clock(c, m, [N0, 0.16], [N0 + 0.30, 0.46], [N0 + 0.66, 0.92], [V0, 1.10], [t1 - 0.03, 1.13]); /* and from here on there is hardly any time at all */ c.at(t1 + 0.001, () => { m.speed = 0.07; });
  c.shot(N0, { p: [[0.95, 0.34, -2.30], [1.12, 0.26, -2.65], [1.18, 0.22, -2.85]], l: [[0.55, 4.2, 10], [0.50, 7.2, 12], [0.45, 8.2, 12]], fov: [62, 74, 77], hand: 0.35, op: 1.8, sh: 26, sc: [0, 5, 8], ap: 0.006, range: 14, focus: () => c.w(0, 1, 2), keyMul: 1.0, rimMul: 2.6, roll: [-2, 3], near: 1.35, e: 'io' });
  c.sfx(N0 + 0.02, 'mourner_groan', { v: 0.8 }).sfx(N0 + 0.42, 'mourner_scream', { v: 1 }).sfx(N0 + 0.46, 'rock_fall', { v: 0.7 }).tween(N0 + 0.3, N0 + 0.8, (u) => { m.eye.value = lerp(2.4, 4.6, u); });
  c.at(N0 + 0.44, () => { for (const b of ['f3L', 'f3R']) { const p = gy(beast(b)); fx.rubble({ p: p.clone().setY(p.y + 0.2), n: 10, size: [0.06, 0.26], speed: [5, 12], dir: UP.clone(), cone: 0.45, r: 0.7, heat: 0 }); fx.dust({ p, r: 1.8, n: 9, size: 0.6, life: 1.4, dark: '#39425a', light: '#b7c4da' }); fx.burst({ n: 40, p, r: 0.6, dir: UP.clone(), cone: 0.7, speed: [3, 13], life: [0.5, 1.2], size: [0.02, 0.08], color: ['#2a303d', '#8a94a8'], add: 0, bright: 1, spr: 'shard', grav: 11, spin: [3, 9] }); } }).kick(N0 + 0.44, 1.1, 0.6, 14);
  // ── and then he is not there ──
  c.pace([V0 - 0.10, 1], [V0 - 0.02, 0.42], [V0 + 0.015, 0.42], [V0 + 0.09, 1]).under(V0 - 0.30, V0, 0.7).under(t2 + 0.04, t3 - 0.02); c.sfx(V0 - 0.05, 'glint', { v: 1 }).tween(V0 - 0.16, V0, (u) => { a.glow.power.value = lerp(1.12, 1.9, u); a.glow.heat.value = lerp(1.6, 3, u); blade.hot.value = lerp(0.6, 1.5, u); }, 'in');
  c.at(V0, () => {
    const f = a.pos.clone(), p = chest(), to = beast('heart').sub(p).normalize(), flat = to.clone().setY(0).normalize(); fx.ghost(skins, { life: 0.42, i: 1.5, color: '#ffc866', drift: flat.clone().multiplyScalar(1.6) }); leaveLight(fx, { chest: p, feet: f, dir: flat, len: 9 }); fx.stroke({ a: p.clone().addScaledVector(to, -0.6), b: p.clone().addScaledVector(to, 15), w: 0.05, grow: 0.045, cool: 0.12, rest: 0.1, life: 0.16 }); fx.mark({ kind: 'crack', p: f, r: 3.6, life: 6, hot: 1.9, i: 1.4 }); fx.warp({ kind: 'ring', p, r: [0.3, 7], life: 0.5, k: 1.6 }); fx.blast(f, 20, 1.2, 26); fx.flare({ p, style: 'sun', spikes: 11, size: 1.1, life: 0.20, i: 1.3, near: 0.3 });
    for (let i = 0; i < 16; i++) { const an = (i / 16) * Math.PI * 2, d = V(Math.cos(an), 0, Math.sin(an)); fx.flip('puff', { p: f.clone().addScaledVector(d, 0.6), v: d.clone().multiplyScalar(8).setY(0.9), drag: 2.4, size: 0.5, grow: 2.3, life: 1.1, dark: '#3a4259', light: '#d9cdb8', alpha: 0.75, rise: 0.2 }); } fx.rubble({ p: f.clone().setY(f.y + 0.06), n: 14, size: [0.03, 0.10], speed: [2, 7], r: 0.8, heat: 0.4 }); fx.burst({ n: 60, p: f.clone().setY(f.y + 0.2), r: 0.4, dir: flat.clone().addScaledVector(UP, 0.4).normalize(), cone: 0.7, speed: [4, 16], life: [0.2, 0.7], size: [0.006, 0.018], spr: 'spark', stretch: 1.2, bright: 7, cool: 0.7, grav: 4 }); show(false);
  }).kick(V0, 1.7, 0.5).sfx(V0, 'dodge', { v: 1, rate: 0.85 }).sfx(V0 + 0.01, 'burst', { v: 0.8 }).sfx(V0 + 0.02, 'sub_drop', { v: 0.6 }).at(V0 + 0.03, () => { x.snd?.sfx('hush', { v: 0.7 }); });

  // ── straight up the front of it, between the lifted hooves ──
  const turn = 126, FRONT = () => c.w(2.1, 0, D - 3.4), HIGH = () => { const p = FRONT(); return p.setY(hub.y + 11.5).add(V(-0.9, 0, 1.0)); }; /** what each cut does where it goes into its body */
  const bite = (d: P3, k = 1, note = 1) => { const p = hub.clone(), q = d.clone(); for (const z of [-1, 1]) { const e = p.clone().addScaledVector(q, z * 1.9); fx.burst({ n: Math.round(46 * k), p: e, r: 0.3, dir: q.clone().multiplyScalar(z), cone: 0.5, speed: [5, 24], life: [0.25, 0.8], size: [0.012, 0.04], spr: 'spark', stretch: 1.3, bright: 8, cool: 0.6, grav: 4, drag: 1.4 }); } fx.light({ p: p.clone().addScaledVector(q, 4).add(DEAD.clone().multiplyScalar(-3)), color: '#ffb450', i: 9 * k, r: 26, life: 0.34, pri: 3, haze: 0.05 }); x.snd?.sfx('cut', { v: 0.85, rate: note }); x.snd?.sfx('ring', { v: 0.35, rate: note * 1.2 }); const L = m.lanterns; if (L) for (let i = 0; i < L.n; i++) if (Math.random() < 0.35) L.lit[i] = 0.5 + 0.5 * Math.random(); };
  c.at(t1, () => { pose(turn, 1.12); m.speed = 0.085; hub.copy(beast('heart')); fx.clear(); fx.stones.clear(); show(true); const p = FRONT(); s.put(p.x - c.anchor.position.x, p.z - c.anchor.position.z, 0); a.root.rotation.y = Math.atan2(hub.x - p.x, hub.z - p.z); a.anim.clear(); a.play(RIP, { fade: 0 }); a.settle(); a.feel('rage', 1.1, 0); a.glow.haze.value = 0.35; loose(-2, 0, 0.2); fx.mark({ kind: 'crack', p: gy(FRONT()), r: 2.6, life: 5, hot: 1.8, i: 1.2 }); fx.rubble({ p: gy(FRONT()).add(V(0, 0.1, 0)), n: 12, size: [0.03, 0.12], speed: [3, 9], r: 0.6, heat: 0.3 }); fx.dust({ p: gy(FRONT()), r: 1.2, n: 10, size: 0.4, life: 0.9, dark: '#39425a', light: '#d3c8b6' }); }).kick(t1 + 0.02, 1.0, 0.35);
  s.by(t1 + 0.001, (from) => { const to = HIGH(); const yaw = a.root.rotation.y; return (t, out) => { const k = clamp((t - t1 - 0.09) / 0.38); out.lerpVectors(from, to, Math.pow(k, 1.35)); return yaw; }; }, { feet: false, dead: true });
  c.at(t1 + 0.09, () => { const f = gy(FRONT()), to = HIGH().add(V(0, 1.4, 0)); fx.stroke({ a: f.clone().add(V(0, 0.2, 0)), b: to, w: 0.09, grow: 0.38, cool: 0.5, rest: 0.45 }); fx.light({ p: () => chest(), color: '#ffb450', i: 5.5, r: 12, life: 0.5, pri: 3, haze: 0.1, curve: () => 1 }); fx.ring({ p: f.clone().add(V(0, 0.08, 0)), r: [0.3, 5], life: 0.4, i: 1.5, w: 0.3 }); fx.blast(f, 16, 1, 24); for (let i = 0; i < 9; i++) { const an = i * 0.698, d = V(Math.cos(an), 0, Math.sin(an)); fx.flip('puff', { p: f.clone().addScaledVector(d, 0.4), v: d.clone().multiplyScalar(6).setY(1.2), drag: 2.4, size: 0.5, grow: 2.2, life: 0.9, dark: '#3a4259', light: '#e0d0b4', alpha: 0.8 }); } }).kick(t1 + 0.10, 1.5, 0.4).sfx(t1 + 0.08, 'whoosh_big', { v: 1, rate: 1.25 }).sfx(t1 + 0.10, 'cut', { v: 0.9, rate: 0.9 });
  c.tween(t1 + 0.12, t2, () => { const p = chest(), q = hub.clone().sub(p).setY(0).normalize(); fx.burst({ n: 14, p: p.clone().addScaledVector(q, 1.4), r: 0.5, dir: q.clone().multiplyScalar(-0.5).addScaledVector(UP, -0.7).normalize(), cone: 0.8, speed: [3, 12], life: [0.3, 0.9], size: [0.010, 0.034], spr: 'spark', stretch: 1.2, bright: 7, cool: 0.6, grav: 7 }); }, 'linear');
  c.shot(t1, { p: () => FRONT().add(c.o(1.45, 0, -2.35)).setY(gy(FRONT()).y + 0.30), l: [() => chest().add(V(0, 0.3, 0)), () => chest().lerp(hub, 0.25), () => chest().lerp(beast('head'), 0.35)], fov: [58, 66, 70], op: 2.6, hand: 0.3, sh: 20, sc: [0, 6, D - 2], keyMul: 0.9, rimMul: 2.4, roll: [-6, 5], near: 0.08, focus: () => chest(), ap: 0.006, range: 9 });

  // ── past its eye, which is too slow for him ──
  const face0 = () => beast('head', V(0, -0.6, 0.2)), side = V(Math.cos(rad(turn)), 0, -Math.sin(rad(turn))), fwd = V(Math.sin(rad(turn)), 0, Math.cos(rad(turn))), PASS = (u: number) => face0().addScaledVector(side, -1.55).addScaledVector(fwd, 2.75).add(V(0, ((w) => -0.15 + 8 * (0.10 * w + 0.90 * w * w * w))(2 * u - 1), 0));
  c.at(t2, () => { s.rest(); a.root.position.copy(PASS(0)).y -= 1; a.anim.clear(); fx.strokes.clear(); a.play(PAST, { fade: 0 }); a.root.rotation.y = Math.atan2(-fwd.x, -fwd.z) + 0.36; a.feel('rage', 1.2, 0); loose(-9, 0, -0.1); }).pace([t2 + 0.07, 1], [t2 + 0.115, 0.26], [t2 + 0.180, 0.26], [t2 + 0.23, 1]); s.by(t2 + 0.001, () => { const yaw = a.root.rotation.y; return (t, out) => { out.copy(PASS(clamp((t - t2) / 0.30))).y -= 1; return yaw; }; }, { feet: false, dead: true });
  let trail: Stroke | null = null; c.tween(t2 + 0.003, t3 - 0.001, () => { trail?.b.copy(a.pos).add(W.set(0, 0.35, 0)); }, 'linear'); c.at(t2 + 0.002, () => { a.settle(); trail = fx.stroke({ a: PASS(0).setY(PASS(0).y - 6), b: a.pos.clone(), w: 0.06, grow: 0.001, cool: 0.5, rest: 0.5 }); fx.light({ p: () => chest().addScaledVector(side, 0.8), color: '#ffa040', i: 1.25, r: 8, life: 0.34, pri: 3, haze: 0.1, curve: () => 1 }); }).sfx(t2, 'spear_whoosh', { v: 1, rate: 1.1 }).tween(t2 + 0.12, t2 + 0.19, (u) => { m.eye.value = lerp(4.6, 8, u); }).tween(t2 + 0.2, t2 + 0.3, (u) => { m.eye.value = lerp(8, 3, u); });
  c.shot(t2, { p: () => face0().addScaledVector(side, -6.4).addScaledVector(fwd, 2.4).add(V(0, -0.5, 0)), l: () => face0().add(V(0, 0.1, 0)).addScaledVector(fwd, 0.5), fov: [44, 41], hand: 0.3, sh: 10, sc: [0, 18, D], keyMul: 0.45, ambMul: 0.8, rimMul: 1.5, roll: [6, 3], near: 0.1 });

  // ── from one broken pillar to the other, off the ground, out of the sky: each time through the middle of it ──
  const cam3 = () => gy(c.w(4.6, 0, -2.2)).add(V(0, 1.5, 0)), view3 = () => hub.clone().sub(cam3()).normalize(), per = foe.perch ?? [], P1 = per[0] ?? c.w(13, 5, D - 2), P2 = per[1] ?? c.w(-10.5, 5, D - 3), P3_ = gy(c.w(5.6, 0, 7.4));
  const from: [number, P3][] = [[0.09, P1], [0.25, P2], [0.40, P3_]]; from.forEach(([dt, p], i) => {
    const q = () => { const d = hub.clone().sub(p).normalize(); return d; }; c.at(t3 + dt - 0.085, () => { s.rest(); show(true); a.root.position.copy(p); a.root.rotation.y = Math.atan2(hub.x - p.x, hub.z - p.z); a.anim.clear(); a.play(PERCH, { fade: 0 }); a.feet.air = true; a.settle(); const d = q(); fx.flare({ p: p.clone().add(V(0, 0.9, 0)), size: 1.5, life: 0.16, i: 1.6, near: 0.4 }); fx.light({ p: p.clone().add(V(0, 1.2, 0)).addScaledVector(d, 0.8), color: '#ffc060', i: 3.4, r: 7, life: 0.22 }); fx.dust({ p, r: 0.7, n: 6, size: 0.4, life: 0.8, dark: '#3a4259', light: '#d9cdb8' }); });
    c.at(t3 + dt, () => { const d = q(); fx.ghost(skins, { life: 0.34, i: 1.4, color: '#ffc866' }); show(false); rays.add(d, view3(), { len: [hub.distanceTo(p) - 0.6, 15], w: 0.10, grow: 0.05 }); fx.rubble({ p: p.clone().add(V(0, 0.1, 0)), n: 8, size: [0.04, 0.14], speed: [3, 9], dir: d.clone().multiplyScalar(-0.6).addScaledVector(UP, 0.4).normalize(), cone: 0.6, r: 0.4, heat: 0.2 }); fx.blast(p, 9, 0.8, 22); }).at(t3 + dt + 0.03, () => bite(q(), 1, 1 + i * 0.12)).kick(t3 + dt + 0.03, [0.36, 0.2, 0.45][i], 0.45, 16);
  });
  c.at(t3, () => { fx.strokes.clear(); fx.strokes.update(0); const v = view3(), r = V(-v.z, 0, v.x).normalize(), u = r.clone().cross(v).normalize(); rays.add(u.addScaledVector(r, 0.10).normalize(), v, { old: true, w: 0.09 }); });
  for (const [dt, a0, n] of [[0.50, 152, 1.42], [0.56, 12, 1.58]] as const) c.at(t3 + dt, () => { const v = view3(), r = V(-v.z, 0, v.x).normalize(), u = r.clone().cross(v).normalize(), d = r.multiplyScalar(Math.cos(rad(a0))).addScaledVector(u, Math.sin(rad(a0))); rays.add(d, v, { len: [13, 13], w: 0.10, grow: 0.04 }); bite(d, 1.1, n); }).kick(t3 + dt + 0.01, n > 1.5 ? 0.75 : 0.2, 0.45, 16);
  c.shot(t3, { p: () => cam3(), l: [() => hub.clone().add(V(0.6, -1.6, 0)), () => hub.clone().add(V(0.4, -0.9, 0))], fov: [57, 53], hand: 0.2, op: 2.4, sh: 26, sc: [0, 7, D], keyMul: 0.55, rimMul: 2.6, roll: [7, 9], near: 0.2 });

  // ── above all of it, upside down, for as long as a breath ──
  const flat = V(DEAD.x, 0, DEAD.z).normalize(), TOP = () => hub.clone().add(V(0, 17.2, 0)).addScaledVector(flat, -9.5); c.at(t4, () => { rays.wipe(); for (const k of [74, 20, 133, 47, 160, 106]) rays.add(dir(k), DEAD, { old: true }); show(true); s.rest(); const p = TOP(); a.root.position.copy(p); a.root.rotation.y = Math.atan2(flat.x, flat.z) - 0.35; a.anim.clear(); a.play(TURN, { fade: 0 }); a.feel('resolve', 1.25, 0); a.feet.air = true; a.settle(); a.glow.eye.value = 1.6; a.glow.haze.value = 0.3; /* nothing weighs anything up here, and he is the one who is the right way up */ loose(15, 0, 0); fx.light({ p: () => head().add(V(0, -0.2, 0)).addScaledVector(flat, -0.8).addScaledVector(right, 0.7), color: '#ffb450', i: 1.6, r: 3.2, life: 1.2, haze: 0.1, curve: () => 1 }); fx.emit(60, 0.5, () => ({ n: 1, p: head(), box: V(2.4, 2.4, 2.4), dir: V(0, 1, 0), cone: 0.3, speed: [1, 4], life: [0.3, 0.7], size: [0.006, 0.018], spr: 'ember', bright: 5, stretch: 0.6, cool: 0.5 })); });
  s.by(t4 + 0.001, () => { const p0 = TOP(), yaw = a.root.rotation.y; return (t, out) => { const u = t - t4; out.copy(p0).add(V(0, 0.9 * u - 1.6 * u * u, 0)); if (u > 0.44) out.y -= 60 * (u - 0.44) * (u - 0.44); return yaw; }; }, { feet: false, dead: true });
  c.pace([t4, 1], [t4 + 0.02, 0.62], [t4 + 0.42, 0.62], [t4 + 0.47, 1]).shot(t4, { p: [() => TOP().add(V(-0.80, 2.45, -2.75)), () => TOP().add(V(-0.38, 1.72, -1.42))], l: [() => TOP().add(V(-0.38, 0.85, 0.2)), () => TOP().add(V(-0.22, 0.50, 0.2))], e: 'io', fov: [54, 46], hand: 0.25, op: 2.2, roll: [187, 179], sh: 24, sc: [0, 12, D - 4], keyMul: 0.7, rimMul: 2.6, near: 0.08, ap: 0.012, range: 2.4, focus: () => head() }).sfx(t4, 'breath', { v: 0.8 }).sfx(t4 + 0.02, 'heart', { v: 0.9 });
  c.at(t4 + 0.44, () => { const p = a.worldPos('footL', V()).lerp(a.worldPos('footR', V()), 0.5); fx.ring({ p, r: [0.2, 3.4], life: 0.35, i: 1.8, w: 0.3 }); fx.flare({ p, style: 'sun', spikes: 13, size: 1.2, life: 0.25, i: 1.3, near: 0.2 }); fx.warp({ kind: 'ring', p, r: [0.2, 4], life: 0.4, k: 1.4 }); }).kick(t4 + 0.44, 1.4, 0.4).sfx(t4 + 0.43, 'dodge', { v: 1 }).sfx(t4 + 0.44, 'whoosh_big', { v: 1, rate: 1.4 });

  // ── the last one comes straight down. he lands with his back to us, and there it is ──
  const FOOT = () => gy(eye().addScaledVector(V(DEAD.x, 0, DEAD.z).normalize(), 3.7).addScaledVector(right, -1.25)); c.at(t5, () => { rays.add(dir(90), DEAD, { len: [11.6, 13.5], grow: 0.05, w: 0.10 }); bite(dir(90).negate(), 1.4, 0.75); s.rest(); a.root.position.copy(FOOT()); a.anim.clear(); a.play('LandDeep', { fade: 0, at: 0.36, root: true }); a.root.rotation.y = Math.atan2(DEAD.x, DEAD.z); show(true); a.glow.haze.value = 0.6; loose(0, 0, 0); }).kick(t5 + 0.02, 1.6, 0.5).tween(t5 + 0.004, LAND + 0.55, (u) => { /* the fall tears it all to one side */ const k = Math.pow(1 - u, 1.4); for (const q of a.cloths) q.push.copy(right).multiplyScalar(-34 * k).addScaledVector(UP, -16 * k); if (a.hair) a.hair.lift = 0.15 * k; }, 'linear');
  s.by(t5 + 0.001, () => { const p = FOOT(), yaw = a.root.rotation.y; return (t, out) => { out.copy(p); return yaw; }; }, { feet: false, dead: true }); c.at(t5 + 0.003, () => a.settle());
  c.at(LAND, () => { const f = a.pos.clone(); fx.mark({ kind: 'crack', p: f, r: 2.4, life: 6, hot: 1.7, i: 1.1 }); fx.blast(f, 16, 1, 22); for (let i = 0; i < 14; i++) { const an = i * 0.449, d = V(Math.cos(an), 0, Math.sin(an)); fx.flip('puff', { p: f.clone().addScaledVector(d, 0.5), v: d.clone().multiplyScalar(5.5).setY(0.7), drag: 2.6, size: 0.36, grow: 2.2, life: 1.0, dark: '#3a4259', light: '#cfc6b8', alpha: 0.6, rise: 0.2 }); } fx.rubble({ p: f.clone().setY(f.y + 0.05), n: 10, size: [0.02, 0.07], speed: [2, 5], r: 0.6, heat: 0.3 }); }).kick(LAND, 1.2, 0.5, 14).sfx(LAND, 'step_ash', { v: 1, rate: 0.6 }).sfx(LAND, 'impact_big', { v: 0.55 }).sfx(LAND + 0.25, 'sun_hum', { v: 0.5, dur: T - LAND - 0.1 });
  // everything is quiet. the drawing begins to burn
  c.line(WORD, 'a26', a).tween(WORD - 0.1, T - 0.05, (u) => { rays.stir = 0.95 * u; stage.rimTint.set(1.5, 0.85, 0.34, 0.8 * u); stage.rimMul = lerp(1.2, 3.0, u); }, 'in').at(t5 + 0.3, () => { fx.light({ p: () => hub.clone().addScaledVector(DEAD, -5), color: '#ffb35a', i: 13, r: 34, life: T - t5 + 0.2, pri: 4, haze: 0.05, curve: () => rays.stir }); fx.emit(46, T - t5 - 0.3, () => ({ n: 1, p: hub.clone().addScaledVector(dir(Math.random() * 180), (Math.random() - 0.5) * 22), dir: V(0, 1, 0), cone: 0.6, speed: [0.3, 1.6], life: [0.8, 1.8], size: [0.03, 0.09], spr: 'ember', bright: 5, swirl: 0.3, cool: 0.4 })); });
  // and he gets up, with his back to us, the blade held level: the next cut is already there
  c.play(LAND + 0.40, a, RISEN, { fade: 0.42 });
  c.tween(t5 + 0.9, T, (u) => loose(1.6 * u, -1.5 * u, 0.12 * u)); const p = () => eye(), l = () => hub.clone().add(V(0, -1.05, 0)), away = (d: number, h: number) => () => { const q = eye().addScaledVector(V(DEAD.x, 0, DEAD.z).normalize(), -d); return gy(q).add(V(0, h, 0)); };
  c.shot(t5, { /* close behind him when he comes down, and then back, and back: he does not leave the picture, the sun gets taller */ p: [away(-0.1, 0.50), away(1.75, 0.27)], l, fov: [57.5, 57], hand: 0.12, sh: 26, sc: [0, 8, D], keyMul: 0.8, rimMul: 1.4, near: 0.12, e: 'linear' });
  c.at(T, () => { m.freeze = true; s.rest(); a.glow.haze.value = 0.3; }); void ease; void plough;
  return { T, rays, p, l, fov: 56, view: DEAD.clone() };
}
