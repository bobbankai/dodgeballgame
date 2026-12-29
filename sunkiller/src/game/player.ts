// Lior in the player's hands. Weight first: nothing starts or ends at once, every swing carries him, and what the thumbs ask
// for during one move is remembered and done at the first good moment.
import * as THREE from 'three/webgpu';
import type { Foe, Hit, HitKind, IGame, IPlayer, Lamp } from './types';
import type { Actor } from '../chars/actor';
import type { Trail } from '../vfx/fx';
import type { Track } from '../anim/animator';
import { Mover } from '../anim/mover';
import { walk } from './bodies';
import { sweep } from './sweep';
import { Gather, arriveLight, cast, gash, leaveLight, perfect, sunstrike, turned, wound, GOLD } from '../vfx/acts';
import { ARM, BLINK_B, BLINK_F, BLINK_L, BLINK_R, CHARGE, LAMPLIGHT, SCARF } from './moves';
import { clamp, damp, lerp, rad, wrapPi } from '../core/math';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), v0 = V(), v1 = V(), v2 = V(), v3 = V();
/** the blade bites from `a` to `z`, seconds into the phrase */
interface Bite { a: number; z: number; dmg: number; knock: number; v: number; len: number; big?: boolean }
/** one press of the attack button: a stretch of one unbroken phrase. If the next press comes in time the phrase simply runs on, so there is no join to see */
interface Swing { from: number; bites: Bite[]; /** the next cut may be asked for */ next: number; /** he may walk or blink away */ free: number; end: number; rec?: string }
const PHRASE = 'Sword_Regular_Combo', PACE = 1.04;
export const COMBO: Swing[] = [
  { from: 0, bites: [{ a: 0.165, z: 0.29, dmg: 1, knock: 0.6, v: 1, len: 0.8 }], next: 0.30, free: 0.40, end: 0.47, rec: 'Sword_Regular_A_Rec' },
  { from: 0.47, bites: [{ a: 0.625, z: 0.775, dmg: 1, knock: 0.8, v: 2, len: 0.8 }], next: 0.79, free: 0.88, end: 0.98, rec: 'Sword_Regular_B_Rec' },
  { from: 0.98, bites: [{ a: 1.06, z: 1.29, dmg: 1.1, knock: 0.7, v: 3, len: 0.7 }, { a: 1.455, z: 1.64, dmg: 2.4, knock: 2.6, v: 4, len: 0.9, big: true }], next: 1.90, free: 1.82, end: 2.42 },
];
type State = 'move' | 'swing' | 'rec' | 'charge' | 'throw' | 'blink' | 'act' | 'hurt' | 'down' | 'dead';
/** something to walk up to and use */
export interface Thing { p: THREE.Vector3; r: number; text: string; use(): void; when?(): boolean; /** the player is stood here, facing the thing, before `use` */ stand?: number }
export interface Lance { p: THREE.Vector3; d: THREE.Vector3; v: number; k: number; t: number; foe: Foe | null; hit: Set<Foe>; trail: Trail; end?: () => void }

export class Player implements IPlayer {
  pos: THREE.Vector3; vel = V(); hp = 100; max = 100; light = 0; alive = true; ghost = false; locked = false; target: Foe | null = null; mover: Mover; state: State = 'move'; /** seconds in this state, at the clip's own speed */ t = 0;
  /** he carries a blade, blinks and throws */ armed = true; /** m/s */ runV = 4.25; walkV = 1.45; dashV = 5.3; r = 0.34; things: Thing[] = []; near: Thing | null = null; /** 0..1 how hard the Hush pulls where there is no lamp */ dark = 0; inLight: Lamp | null = null; steps = 0; /** the camera's yaw, set by the camera */ view = 0; lances: Lance[] = []; onStep?: (side: 'L' | 'R') => void; /** for scripts: walk here */ goal: { p: THREE.Vector3; v: number; r: number; done?: () => void; yaw?: number } | null = null;
  private n = 0; private struck = new Set<Foe>(); private want: { a: 'attack' | 'heavy' | 'dodge'; t: number } | null = null; private bv = V(); private blinkT = 9; private perfectT = 9; private calm = 9; private runT = 0; private go = 1; private trail: Trail | null = null; private bladeK = 0; private bladeOut = 0; private charge = 0; private chargeFx = 0; private fired = false; private arc = false; private act: { t: number; dur: number; at: [number, () => void][]; end?: () => void } | null = null; private fall = 0; private idle = 0; private warm = 0; private aimYaw: number | null = null; private pa = V(); private pb = V(); private streak = 0;

  constructor(public g: IGame, public actor: Actor, o: { armed?: boolean; run?: number; walk?: number; dash?: number } = {}) { this.pos = actor.root.position; this.mover = new Mover(actor); this.armed = o.armed ?? true; this.runV = o.run ?? this.runV; this.walkV = o.walk ?? this.walkV; this.dashV = o.dash ?? this.dashV; actor.loco.step = (s, sp) => this.footstep(s, sp); this.mover.onCut = (v) => { const g = this.g, f = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), p = this.pos.clone().addScaledVector(f, 0.45); g.audio.sfx('skid', { pos: p, v: clamp(v / 9), rate: 1.25 }); g.fx.dust({ p, r: 0.22, n: 6, size: 0.17, life: 0.75, dir: f.multiplyScalar(1.3), dark: '#33333c', light: '#7a7780' }); }; }
  get yaw() { return this.actor.yaw; } set yaw(a: number) { this.actor.yaw = a; }
  get fighting() { return this.calm < 4 || !!this.target; }
  get busy() { return this.state !== 'move'; }
  tp(p: THREE.Vector3, yawDeg?: number) { this.pos.copy(p); const y = this.g.world?.ground(p.x, p.z, p.y + 2.5); if (y !== undefined && Number.isFinite(y) && y > -50 && Math.abs(y - p.y) < 3) this.pos.y = y; if (yawDeg !== undefined) this.yaw = rad(yawDeg); this.mover.halt(); this.vel.set(0, 0, 0); this.fall = 0; this.goal = null; this.actor.root.updateMatrixWorld(true); this.actor.settle(); }
  /** out of whatever he was doing, standing, blade gone */
  reset() { this.endTrail(); for (const l of this.lances) l.trail.on = false; this.lances = []; this.state = 'move'; this.act = null; this.want = null; this.ghost = false; this.locked = false; this.target = null; this.calm = 9; this.charge = 0; this.bladeK = this.bladeOut = 0; if (this.armed) this.g.blade.show(0); this.actor.anim.clear(); this.actor.look.at = null; this.actor.glow.spirit.value = 0; this.mover.halt(); this.alive = true; this.goal = null; this.near = null; this.gather?.end(); this.gather = null; this.hot = 0; this.full = 1.3; }
  private footstep(side: 'L' | 'R', sp: number) { this.steps++; if (sp <= 2.6) { const f = this.actor.worldPos('foot' + side, V()); if (this.g.world.surface(f.x, f.z) === 'water' || this.g.world.puddle?.(f.x, f.z)) this.g.fx.ripple(f, 0.25 + 0.12 * sp); } const g = this.g, p = this.actor.worldPos('foot' + side, V()), s = g.world.puddle?.(p.x, p.z) ? 'water' : g.world.surface(this.pos.x, this.pos.z); p.y = this.pos.y; g.audio.step(s, sp, p); this.onStep?.(side); if (sp > 2.6 && s !== 'metal') { if (s === 'water') g.fx.splash({ p, r: 0.07 + 0.025 * sp, n: 5 }); else { if (sp > 4.8) g.fx.rubble({ p, n: 1, size: [0.008, 0.020], speed: [0.9, 2.2], dir: V(-Math.sin(this.yaw) * 0.6, 1, -Math.cos(this.yaw) * 0.6).normalize(), cone: 0.35, r: 0.08, heat: 0 }); g.fx.dust({ p, r: 0.10, n: sp > 4.8 ? 3 : 2, size: sp > 4.8 ? 0.12 : 0.09, life: 0.8, alpha: 0.30, dark: s === 'ash' ? '#26272f' : '#25252c', light: s === 'ash' ? '#62636d' : '#5b5962' }); } } }

  // ── what others do to him ──
  hurt(dmg: number, from: THREE.Vector3, o: { knock?: number; heavy?: boolean } = {}): 'hit' | 'dodged' | 'perfect' | 'dead' {
    const g = this.g; if (!this.alive) return 'dead'; if (this.locked || g.cut) return 'dodged';
    if (this.ghost) { if (this.blinkT < 0.26 && this.perfectT > 0.5) { this.perfectT = 0; this.give(0.34); g.slow(0.22, 0.55, 0.35); g.audio.sfx('perfect'); const out = V().copy(from).sub(this.pos).setY(0).normalize(); perfect(g.fx, { p: this.actor.worldPos('chest', V()).addScaledVector(out, 0.55), feet: this.pos.clone(), out }); return 'perfect'; } return 'dodged'; }
    const easy = g.data.settings.difficulty === 'story' ? 0.55 : 1; this.hp -= dmg * easy; this.calm = 0; g.input.rumble(0.7, 0.5, 160); g.hud.hurt(clamp(dmg / 25)); g.audio.sfx('hurt', { pos: this.pos }); g.shake(o.heavy ? 1.6 : 0.8); g.stopFrames(0.06); const dx = this.pos.x - from.x, dz = this.pos.z - from.z, L = Math.hypot(dx, dz) || 1; this.stopSwing();
    g.fx.burst({ n: 16, p: this.actor.worldPos('chest', V()), dir: v0.set(dx / L, 0.4, dz / L).clone(), cone: 0.9, speed: [2, 6], life: [0.2, 0.5], size: [0.01, 0.03], color: ['#07060c', '#2a2138'], add: 0, bright: 1, grav: 7, spr: 'dot', stretch: 0.5, floor: this.pos.y }); g.fx.warp({ kind: 'pinch', p: () => this.actor.worldPos('chest', V()), r: [0.9, 0.3], life: 0.20, k: 1.1 }); g.fx.dust({ p: this.pos.clone(), r: 0.25, n: 5, size: 0.14, life: 0.7, dir: V(dx / L, 0, dz / L).multiplyScalar(1.2) }); this.actor.face?.set('pain', 1, 0.05);
    if (this.hp <= 0) { this.hp = 0; this.die(); return 'dead'; }
    const front = Math.cos(Math.atan2(-dx, -dz) - this.yaw) > 0, kn = o.knock ?? (o.heavy ? 5 : 2.2); this.bv.set((dx / L) * kn * 2.6, 0, (dz / L) * kn * 2.6); this.ghost = o.heavy === true; this.mover.halt();
    if (o.heavy) { this.yaw = Math.atan2(-dx, -dz); this.set('down'); this.actor.play('Hit_Knockback', { fade: 0.06, speed: 1.0 }); } else { this.set('hurt'); this.actor.play(front ? 'Hit_Chest' : 'Hit_Head', { fade: 0.05, speed: 0.85 }); } return 'hit';
  }
  heal(k: number) { this.hp = Math.min(this.max, this.hp + k); }
  give(k: number) { if (this.g.data.lights > 0 || k < 0) this.light = clamp(this.light + k, 0, 3); }
  private die() { this.alive = false; this.set('dead'); this.actor.look.at = null; this.actor.play('FallFront', { fade: 0.12, speed: 1.15 }); this.actor.feel('shut', 1, 1.2); this.g.audio.sfx('sub_drop'); this.g.slow(0.35, 0.7, 0.5); }
  /** play a move as an action: things happen at times, and he cannot be moved until it is over */
  doAct(m: any, dur: number, at: [number, () => void][] = [], end?: () => void, fade = 0.22) { this.stopSwing(); this.mover.halt(); this.set('act'); this.act = { t: 0, dur, at: at.slice(), end }; this.actor.play(m, { fade }); return this; }

  private gather: Gather | null = null; private edge = V(); private hot = 0; private full = 1.3; private spit = 0; private here = true;
  private set(s: State) { this.state = s; this.t = 0; if (this.fid) { if (this.fid.o.layer === 'over') this.fid.stop(0.2); this.fid = null; } this.still = 0; this.burn = 0; }
  // ── left standing, he does not stand still ──
  /** whoever is close enough to matter, seen or not */ threat: Foe | null = null; private look0 = 0; private turning = false; private fid: Track | null = null; private still = 0; private when = 6; private lastFid = ''; private burn = 0;
  private watch(dt: number) { if ((this.look0 -= dt) > 0) return; this.look0 = 0.12; this.threat = null; if (!this.armed || !this.alive || this.locked) return; let lo = 1e9; for (const f of this.g.foes) { if (!f.alive || !f.targetable) continue; const d = Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z) - f.radius; if (d < (f.boss ? 26 : 9) && d < lo) { lo = d; this.threat = f; } } }
  private fidget(dt: number, on: boolean) {
    const a = this.actor; if (!on || this.near) { if (this.fid) { if (this.fid.o.layer === 'over') this.fid.stop(0.28); else if (a.anim.top === this.fid) a.anim.free(0.32); this.fid = null; } this.still = 0; this.when = 6; this.burn = 0; return; }
    if (this.fid) { const F = this.fid, over = F.o.layer === 'over'; if (F.clip === this.armClip) { const t = F.t, was = this.burn; this.burn = t > 1.1 && t < 3.2 ? Math.min(1, (t - 1.1) / 1.2) : Math.max(0, this.burn - dt * 1.6); if (this.burn > 0.4 && Math.random() < dt * 7) this.g.fx.burst({ n: 1, p: a.worldPos('handR', V()), r: 0.05, dir: Y, cone: 0.5, speed: [0.1, 0.4], life: [0.7, 1.5], size: [0.005, 0.011], color: GOLD, bright: 3.4, spr: 'ember', drag: 0.8, grav: -0.35, swirl: 0.4, cool: 2 } as any); void was; } if (F.t > F.clip.dur - (over ? 0.35 : 0.55)) { if (over) F.stop(0.4); else a.anim.free(0.6); this.fid = null; this.still = 0; this.burn = 0; this.when = 7 + Math.random() * 7; } return; }
    if ((this.still += dt) < this.when) return; const L = ['arm', 'LookRound', 'scarf', 'WaitHips', 'Cold'].filter((k) => k !== this.lastFid), k = !this.lastFid ? 'arm' : L[Math.floor(Math.random() * L.length)]; this.lastFid = k; if (k === 'arm') { this.fid = a.play(ARM as any, { layer: 'over', mask: 'upper', fade: 0.45 }) as any; this.armClip = this.fid!.clip; } else if (k === 'scarf') this.fid = a.play(SCARF as any, { layer: 'over', mask: 'upper', fade: 0.35 }) as any; else this.fid = a.play(k, { fade: 0.6, loop: false }) as any;
  }
  private armClip: any = null;
  private endTrail() { if (this.trail) { this.trail.on = false; this.trail = null; } }
  private stopSwing() { this.cutId++; this.endTrail(); this.gather?.end(); this.gather = null; this.charge = 0; this.g.audio.stopSfx?.('charge', 0.1); this.struck.clear(); }

  // ── aim ──
  /** whoever he most likely means: near, and where the stick or his nose points */
  seek(max = 7, cone = 1.35): Foe | null {
    if (this.target?.alive && this.target.targetable) return this.target; const m = this.g.input.move, dir = m.length() > 0.3 ? this.wish(v3).normalize() && Math.atan2(v3.x, v3.z) : this.yaw; let best: Foe | null = null, lo = 1e9;
    for (const f of this.g.foes) { if (!f.alive || !f.targetable) continue; f.aim(v0); const dx = v0.x - this.pos.x, dz = v0.z - this.pos.z, d = Math.max(0, Math.hypot(dx, dz) - f.radius), a = Math.abs(wrapPi(Math.atan2(dx, dz) - dir)); if (d > max || (a > cone && d > 1.6)) continue; const s = d + a * 2.2; if (s < lo) { lo = s; best = f; } } return best;
  }
  /** the stick in the world */
  private wish(out: THREE.Vector3) { const m = this.g.input.move, c = Math.cos(this.view), s = Math.sin(this.view); return out.set(-m.x * c + m.y * s, 0, m.x * s + m.y * c); }
  toggleLock() { if (this.target) { this.target = null; return; } let best: Foe | null = null, lo = 1e9; for (const f of this.g.foes) { if (!f.alive || !f.targetable) continue; f.aim(v0); const dx = v0.x - this.pos.x, dz = v0.z - this.pos.z, d = Math.hypot(dx, dz) - f.radius, a = Math.abs(wrapPi(Math.atan2(dx, dz) - this.view)), s = d * 0.35 + a * 6; if (d < 30 && s < lo) { lo = s; best = f; } } this.target = best; if (best) this.g.audio.sfx('ui_ok', { v: 0.4 }); }

  // ── every frame ──
  update(dt: number) {
    const g = this.g, inp = g.input, a = this.actor, free = !this.locked && this.alive && inp.enabled; this.t += dt; this.blinkT += dt; this.perfectT += dt; this.calm += dt; this.actor.face; if (this.target && (!this.target.alive || !this.target.targetable || this.target.pos.distanceTo(this.pos) > 42)) this.target = null;
    if (free) { if (inp.pressed('lock')) this.toggleLock(); if (this.armed) for (const k of ['attack', 'heavy', 'dodge'] as const) if (inp.pressed(k)) this.want = { a: k, t: 0.32 }; } if (this.want && (this.want.t -= dt) < 0) this.want = null;
    this.watch(dt); a.alert = damp(a.alert, this.target || this.threat || this.calm < 3 ? 1 : 0, 3, dt); v2.set(0, 0, 0); if (free) this.wish(v2); let dx = 0, dz = 0; const T = this.target;
    switch (this.state) {
      case 'move': {
        if (this.want && free) { if (this.start(this.want.a)) break; }
        if (this.goal) { const G = this.goal, ex = G.p.x - this.pos.x, ez = G.p.z - this.pos.z, d = Math.hypot(ex, ez); if (d < G.r) { this.goal = null; if (G.yaw !== undefined) this.aimYaw = G.yaw; G.done?.(); } else { const s = Math.min(G.v, 0.5 + d * 2.4); v2.set((ex / d) * s, 0, (ez / d) * s); } }
        else { const m = Math.min(1, v2.length()); if (m > 0.05) { const run = this.calm > 1.5 && !T && m > 0.85; this.runT = run ? this.runT + dt : 0; const top = T ? this.runV * 0.86 : this.runT > 1.1 ? this.dashV : this.runV, s = m < 0.55 ? lerp(0.6, this.walkV, m / 0.55) : lerp(this.walkV, top, (m - 0.55) / 0.45); v2.setLength(s); this.aimYaw = null; } else { this.runT = 0; v2.set(0, 0, 0); } }
        let face: number | null = null; if (T) { T.aim(v0); face = Math.atan2(v0.x - this.pos.x, v0.z - this.pos.z); } else if (this.aimYaw !== null && v2.lengthSq() < 0.01) { face = this.aimYaw; if (Math.abs(wrapPi(face - this.yaw)) < 0.03) this.aimYaw = null; }
        const halt = v2.lengthSq() < 0.01 && !this.goal, W = T ?? this.threat, ready = !!W || this.calm < 3; if (halt && W && !T && face === null) { const w = Math.atan2(W.pos.x - this.pos.x, W.pos.z - this.pos.z), e = Math.abs(wrapPi(w - this.yaw)); if (e > 0.55) this.turning = true; else if (e < 0.07) this.turning = false; if (this.turning) face = w; } else this.turning = false;
        const o = this.mover.update(dt, v2.x, v2.z, { face, quick: this.fighting ? 0.13 : undefined, turn: this.fighting || this.turning ? 15 : undefined }); dx = o.x; dz = o.z; a.loco.idle = ready ? 'Sword_Idle' : 'Idle'; if (W && this.mover.speed < 2.4 && Math.hypot(W.pos.x - this.pos.x, W.pos.z - this.pos.z) - W.radius < (W.boss ? 24 : 7.5)) { if (this.bladeK <= 0) this.unsheathe(); this.bladeOut = Math.max(this.bladeOut, 0.6); } this.fidget(dt, halt && free && !ready && this.mover.speed < 0.15); break;
      }
      case 'swing': case 'rec': { const S = COMBO[this.n], c = a.anim.top, m = a.anim.moved, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), e = Math.exp(-9 * dt); this.mover.rest(dt);
        if (this.state === 'swing') {
          const ct = c?.clip.name === PHRASE ? c.t : 99, B = S.bites, last = B[B.length - 1], w = B[this.bite], foe = T ?? this.aimed;
          if (w && ct < w.z && foe?.alive) { foe.aim(v0); const d = wrapPi(Math.atan2(v0.x - this.pos.x, v0.z - this.pos.z) - this.yaw); this.yaw += clamp(d, -dt * 13, dt * 13); } else if (w && ct < w.a && v2.lengthSq() > 0.1) this.yaw += clamp(wrapPi(Math.atan2(v2.x, v2.z) - this.yaw), -dt * 9, dt * 9);
          if (c) c.speed = damp(c.speed, this.keen && w && ct < w.a - 0.07 ? 1.32 : PACE, 24, dt); // asked for early, the wait between cuts is shorter
          if (w && ct < w.a) { const f = this.bite > 0 ? B[this.bite - 1].z : S.from, u = clamp((ct - f) / Math.max(0.05, w.a - f)); this.full = 1.3 * u * u * (3 - 2 * u); this.hot = damp(this.hot, (w.big ? 1.25 : 0.7) * u, 30, dt); } else if (w && ct <= w.z) { this.full = 1.3; this.hot = w.big ? 1.6 : 1.0; }
          if (w && ct >= w.a - 0.02 && !this.arc) { this.arc = true; const W = sweep(a.body, a.clip(PHRASE), w.a, w.z), id = this.cutId; g.audio.sfx('swing' + w.v, { pos: this.pos }); g.blade.ends(this.pa, this.pb); g.fx.sweep({ g: W.geo, at: a.root, len: w.len, i: w.big ? 1.9 : 1.35, life: w.big ? 0.34 : 0.24, head: () => { const t = a.anim.top; return this.cutId === id && t?.clip.name === PHRASE ? W.at(t.t) : 1; } }); }
          if (w && ct >= w.a) { this.reap(w); if (w.big && ct > w.z - 0.07 && !this.fired) { this.fired = true; this.scrape(); } }
          if (w && ct > w.z) { this.bite++; this.arc = false; this.struck.clear(); this.approach(B[this.bite], ct); }
          if (this.want && free) { const k = this.want.a, biting = B.some((b) => ct > b.a - 0.07 && ct <= b.z); if (k === 'dodge' ? !biting : ct >= S.next && ct >= last.z) { if (this.start(k)) break; } }
          if (ct >= S.free && v2.lengthSq() > 0.12) { this.leave(0.22); break; } if (ct >= S.end) { if (S.rec) { this.state = 'rec'; this.t = 0; a.play(S.rec, { fade: 0.16, root: true, speed: 1.1 }); } else this.leave(0.35); break; }
        } else { if (this.want && free && this.start(this.want.a, true)) break; if (this.t > 0.05 && v2.lengthSq() > 0.12) { this.leave(0.22); break; } if (!c || this.t > c.clip.dur / 1.1 - 0.25) { this.leave(0.3); break; } }
        const k = this.go; dx = (m.x * cy + m.z * sy) * k + (this.run.x * (1 - e)) / 9; dz = (m.z * cy - m.x * sy) * k + (this.run.z * (1 - e)) / 9; this.run.multiplyScalar(e); break;
      }
      case 'charge': { this.mover.rest(dt); const foe = T ?? this.seek(30, 0.9); if (foe) { foe.aim(v0); this.aimYaw = Math.atan2(v0.x - this.pos.x, v0.z - this.pos.z); } else this.aimYaw = v2.lengthSq() > 0.1 ? Math.atan2(v2.x, v2.z) : this.view; this.aimed = foe; this.yaw += clamp(wrapPi(this.aimYaw - this.yaw), -dt * 9, dt * 9); const k0 = this.charge; this.charge = Math.min(1, this.charge + dt / 0.95); a.look.at = foe ? foe.aim(this.la).clone() : null;
        g.blade.show(lerp(0.75, 1.32, this.charge), 0.9 + this.charge * 0.8); this.full = 1.3 * Math.min(1, this.charge * 1.15); this.hot = 0.9 * this.charge; g.blade.fill.value = this.full; g.blade.hot.value = this.hot; this.gather ??= new Gather(g.fx, () => a.worldPos('handR', V()), () => { const p = V(), q = V(); g.blade.ends(p, q); return q.sub(p).normalize(); }, () => this.pos); this.gather.update(dt, this.charge);
        if (k0 < 1 && this.charge >= 1) { g.audio.sfx('glint'); g.input.rumble(0.2, 0.6, 80); }
        if (this.want?.a === 'dodge' && free) { this.stopSwing(); if (this.start('dodge')) break; } if (!inp.down('heavy') && this.t > 0.18) { this.set('throw'); this.fired = false; a.play('OverhandThrow', { at: 0.19, speed: 1.05, fade: 0.10 }); g.audio.stopSfx?.('charge', 0.05); } break; }
      case 'throw': this.mover.rest(dt); if (!this.fired && this.t >= 0.14) { this.fired = true; this.loose(this.aimed, this.charge); this.charge = 0; } if (this.want && free && this.t > 0.42 && this.start(this.want.a)) break; if (this.t > 0.46 && v2.lengthSq() > 0.12) this.leave(0.22); else if (this.t > 0.98) this.leave(0.34); break;
      case 'blink': { this.mover.rest(dt); const D = 0.27, u = clamp(this.t / D), sp = u < 1 ? (4.3 / D) * 1.9 * Math.pow(1 - u, 0.9) : 0; dx = this.bv.x * sp * dt; dz = this.bv.z * sp * dt; a.glow.spirit.value = u < 0.62 ? Math.min(1, this.t * 14) : damp(a.glow.spirit.value, 0, 16, dt); this.streak -= dt; if (this.streak < 0 && u < 0.8) { this.streak = 0.055; g.fx.ghost(a.model ? (this.meshes ??= this.skinned()) : [], { life: 0.34, color: '#ffb648', i: 0.9 }); }
        if (!this.here && this.t >= 0.24) { this.here = true; arriveLight(g.fx, { chest: a.worldPos('chest', V()), feet: this.pos.clone(), dir: this.bv.clone() }); }
        if (this.t > 0.30) this.ghost = false; if (this.want && free && this.t > (this.want.a === 'dodge' ? 0.40 : 0.30)) { if (this.start(this.want.a)) break; } if (this.t > 0.33 && v2.lengthSq() > 0.12) this.leave(0.22, true); else if (this.t > 0.70) this.leave(0.28); break; }
      case 'hurt': this.mover.rest(dt); dx = this.bv.x * dt; dz = this.bv.z * dt; this.bv.multiplyScalar(Math.exp(-7 * dt)); if (this.want?.a === 'dodge' && this.t > 0.16 && free) { if (this.start('dodge')) break; } if (this.t > 0.36) this.leave(0.25); break;
      case 'down': this.mover.rest(dt); dx = this.bv.x * dt; dz = this.bv.z * dt; this.bv.multiplyScalar(Math.exp(-4.2 * dt)); if (this.t > 0.7) this.ghost = false; if (this.want?.a === 'dodge' && this.t > 0.62 && free) { if (this.start('dodge')) break; } if (this.t > 0.95) this.leave(0.4); break;
      case 'act': { this.mover.rest(dt); const A = this.act!; A.t += dt; while (A.at.length && A.at[0][0] <= A.t) A.at.shift()![1](); if (A.t >= A.dur) { this.act = null; this.leave(0.35); A.end?.(); } break; }
      case 'dead': break;
    }
    // ── the body in the world ──
    const y0 = this.pos.y, h = walk(g.world, this.pos, dx, dz, this.r); for (const f of g.foes) if (f.alive && !this.ghost && f.radius < 3 && Math.abs(f.pos.y - y0) < 2) for (const [k, r] of f.trunk) { const ex = h.x - f.pos.x - Math.sin(f.yaw) * k, ez = h.z - f.pos.z - Math.cos(f.yaw) * k, R = this.r + r, d = Math.hypot(ex, ez); if (d < R && d > 1e-3) { h.x += (ex / d) * (R - d) * 0.5; h.z += (ez / d) * (R - d) * 0.5; } }
    this.vel.set((h.x - this.pos.x) / Math.max(dt, 1e-4), 0, (h.z - this.pos.z) / Math.max(dt, 1e-4)); if (h.wall && this.state === 'move') { const k = Math.min(1, this.vel.length() / Math.max(0.1, this.mover.speed)); if (k < 0.6) { this.mover.vx = damp(this.mover.vx, this.vel.x, 14, dt); this.mover.vz = damp(this.mover.vz, this.vel.z, 14, dt); } } this.pos.x = h.x; this.pos.z = h.z;
    if (y0 - h.floor > 0.45) { this.fall += 22 * dt; this.pos.y = Math.max(h.floor, y0 - this.fall * dt); if (this.pos.y <= h.floor + 1e-3 && this.fall > 4) { g.shake(0.3); g.fx.dust({ p: this.pos.clone(), r: 0.35, n: 6, size: 0.18, life: 0.7 }); this.fall = 0; } } else { this.fall = 0; this.pos.y = Math.abs(h.floor - y0) < 0.004 ? h.floor : damp(y0, h.floor, 16, dt); }
    this.lanternlight(dt); this.reach(free); this.blade(dt); this.fly(dt); this.eyes(dt); a.update(dt);
  }
  aimed: Foe | null = null; private la = V(); private meshes?: THREE.SkinnedMesh[];
  private skinned() { const L: THREE.SkinnedMesh[] = []; this.actor.model.traverse((o: any) => { if (o.isSkinnedMesh && o.visible && !/ink|outline|brow|eye|overlay/i.test(o.name + (o.material?.name ?? ''))) L.push(o); }); return L; }
  private leave(fade: number, run = false) { this.endTrail(); this.set('move'); this.ghost = false; const a = this.actor; a.glow.spirit.value = 0; const v = Math.hypot(this.vel.x, this.vel.z); if (run || v > 0.5) { const k = Math.min(1, this.runV / Math.max(v, 0.1)) * (run ? 0.8 : 0.5); this.mover.vx = this.vel.x * k; this.mover.vz = this.vel.z * k; } a.loco.speed = this.mover.speed; a.anim.free(fade); a.look.at = null; }
  /** begin what was asked for. false = not possible now */
  private start(w: 'attack' | 'heavy' | 'dodge', late = false) {
    const g = this.g, a = this.actor; if (!this.armed) { this.want = null; return false; } this.want = null; this.calm = 0; a.glow.spirit.value = 0; this.ghost = false;
    if (w === 'dodge') { this.stopSwing(); this.wish(v1); const still = v1.lengthSq() < 0.05, T = this.target; if (still) { v1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); if (T || this.fighting) v1.negate(); } v1.normalize(); let m = BLINK_F; const rel = wrapPi(Math.atan2(v1.x, v1.z) - this.yaw), keep = !!T || still; if (keep) m = Math.abs(rel) > 2.2 ? BLINK_B : Math.abs(rel) < 0.9 ? BLINK_F : rel > 0 ? BLINK_L : BLINK_R; else this.yaw = Math.atan2(v1.x, v1.z);
      this.bv.copy(v1); this.set('blink'); this.blinkT = 0; this.ghost = true; this.streak = 0; a.play(m, { fade: 0.05 }); g.audio.sfx('dodge', { pos: this.pos }); this.here = false; leaveLight(g.fx, { chest: a.worldPos('chest', V()), feet: this.pos.clone(), dir: v1.clone(), len: 4.3 }); return true; }
    if (w === 'heavy') { this.stopSwing(); this.set('charge'); this.charge = 0; this.fired = false; this.bladeOut = 2; this.aimed = this.seek(30, 0.9); a.play(CHARGE, { fade: 0.14 }); g.audio.sfx('lance_charge', { id: 'charge', pos: this.pos }); return true; }
    const flow = a.anim.top?.clip.name === PHRASE && this.state === 'swing' && this.n < COMBO.length - 1, late2 = this.state === 'rec' && late && this.t < 0.45, was = this.state; this.n = flow || late2 ? this.n + 1 : 0; const S = COMBO[this.n];
    this.struck.clear(); this.arc = this.fired = false; this.bite = 0; this.cutId++; this.keen = flow; this.set('swing'); this.aimed = this.seek(4.6); this.bladeOut = 1.6; this.run.set(0, 0, 0); if (was === 'move' || was === 'blink') this.run.copy(this.vel).clampLength(0, this.dashV);
    if (!flow) a.play(PHRASE, { at: late2 ? S.from + 0.04 : 0, speed: PACE, fade: late2 ? 0.16 : was === 'swing' ? 0.2 : 0.1, root: true }); this.approach(S.bites[0], flow ? a.anim.top!.t : S.from); return true;
  }
  private bite = 0; private cutId = 0; private keen = false; private run = V();
  /** the step carries him to where the blade will bite: not short of it, not through it */
  private approach(b: Bite | undefined, from: number) {
    this.go = 1; if (!b || !this.aimed?.alive) return; const c = this.actor.clip(PHRASE), i = Math.round(from * c.fps), j = Math.round(((b.a + b.z) / 2) * c.fps), step = Math.max(0.2, (c.p[j * 3 + 2] - c.p[i * 3 + 2]) * this.actor.body.hipH), v = this.run.length() / 9;
    this.aimed.aim(v0); const room = Math.max(0, Math.hypot(v0.x - this.pos.x, v0.z - this.pos.z) - this.aimed.radius - 1.0); if (v > room) this.run.multiplyScalar(room / v); this.go = clamp((room - Math.min(v, room)) / step, 0.12, 2.4);
  }
  /** the last cut runs into the ground */
  private scrape() {
    const g = this.g; g.blade.ends(v0, v1); const p = v1.clone(), y = g.world.ground(p.x, p.z, this.pos.y + 1); p.y = Number.isFinite(y) ? y + 0.03 : this.pos.y + 0.03; gash(g.fx, p.clone(), V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), this.yaw + 0.22); g.shake(0.6); g.audio.sfx('stone_break', { pos: p, v: 0.35, rate: 1.5 });
  }

  /** what the edge touches this frame, plus a little kindness in front of him */
  private reap(S: Bite) {
    const g = this.g, a = v0, b = v1; g.blade.ends(a, b); this.edge.subVectors(b, this.pb); const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), reach = S.big ? 2.3 : 2;
    for (const f of g.foes) { if (!f.alive || this.struck.has(f)) continue; let part: string | null = null; for (let k = 0; k < 3 && !part; k++) for (let i = 0; i <= 4 && !part; i++) { const u = k / 2, w = 0.2 + (i / 4) * 0.95; v2.set(lerp(lerp(this.pa.x, a.x, u), lerp(this.pb.x, b.x, u), w), lerp(lerp(this.pa.y, a.y, u), lerp(this.pb.y, b.y, u), w), lerp(lerp(this.pa.z, a.z, u), lerp(this.pb.z, b.z, u), w)); part = f.touch(v2, 0.3); }
      if (!part) part = f.touch(v2.set(this.pos.x + sy * reach * 0.62, this.pos.y + 1.0, this.pos.z + cy * reach * 0.62), 0.72); if (!part) continue; this.struck.add(f); this.land(f, part, { dmg: S.dmg, from: this.pos, kind: 'light', knock: S.knock }, !!S.big); }
    this.pa.copy(a); this.pb.copy(b);
  }
  /** a blow has landed: the world has to feel it */
  private land(f: Foe, part: string, h: Hit, big: boolean) {
    const g = this.g, p = v2.clone(); if (h.kind === 'light') { f.aim(v3); p.lerp(v3, 0.35); } const did = f.hurt(h, part), dir = p.clone().sub(this.pos).setY(0.25).normalize();
    if (!did) { turned(g.fx, p, dir.clone().negate(), this.pos.y); g.audio.sfx('mourner_clink', { pos: p }); g.shake(0.25); g.stopFrames(0.035); return; }
    this.calm = 0; this.give(h.kind === 'light' ? (big ? 0.22 : 0.10) : 0.18); g.stopFrames(big ? 0.095 : 0.055); g.shake(big ? 0.9 : 0.4); g.input.rumble(big ? 0.8 : 0.35, 0.4, big ? 140 : 70); g.audio.sfx(big ? 'hit_heavy' : 'hit_light', { pos: p });
    const gl = (f as any).glow, y = g.world.ground(p.x, p.z, p.y), floor = Number.isFinite(y) ? y : this.pos.y; gl?.at?.value.set(p.x, p.y, p.z, f.radius > 3 ? 2.4 : big ? 0.55 : 0.40);
    if (h.kind === 'lance' && big) sunstrike(g.fx, { p, dir: this.shot.clone(), floor, k: f.radius > 3 ? 1.35 : 1 }); else { const q = p.clone().sub(f.pos); wound(g.fx, { p, at: () => q.clone().add(f.pos), along: h.kind === 'lance' ? this.shot : this.edge, out: dir, big, floor }); }
  }
  private shot = V(0, 0, 1);
  /** let the lance go */
  private loose(foe: Foe | null, k: number) {
    const g = this.g, p = this.actor.worldPos('handR', V()), d = V(Math.sin(this.yaw), 0.02, Math.cos(this.yaw)); if (foe?.alive) foe.aim(d).sub(p).normalize(); g.blade.show(0); this.bladeK = 0; this.bladeOut = 0; g.audio.sfx('lance_fire', { pos: this.pos }); g.shake(0.35 + k * 0.5); g.input.rumble(0.5, 0.3, 90);
    const L: Lance = { p: p.clone(), d, v: 52, k, t: 0, foe, hit: new Set(), trail: null as any }; L.trail = g.fx.trail((a, b) => { const s = v3.set(L.d.z, 0, -L.d.x).normalize().multiplyScalar(0.05 + 0.07 * k); a.copy(L.p).add(s); b.copy(L.p).sub(s); }, 0.16, '#ffb83e', 3); L.end = g.fx.beam({ a: p, b: p, w: 0.05 + 0.05 * k, life: 9, i: 3.4, hold: true, follow: (a, b) => { a.copy(L.p).addScaledVector(L.d, -1.5 - k); b.copy(L.p).addScaledVector(L.d, 0.35); } }) as any; this.lances.push(L);
    this.gather?.end(); this.gather = null; this.hot = 0; this.full = 1.3; cast(g.fx, { p: p.clone(), dir: d.clone(), feet: this.pos.clone(), k }); g.fx.light({ p: () => L.p.clone(), i: 1.4 + 1.8 * k, r: 6.5, life: 3, haze: 0.2, curve: () => 1, while: () => L.t < 99 });
  }
  private fly(dt: number) {
    const g = this.g; for (const L of this.lances) { L.t += dt; if (L.foe?.alive && !L.hit.has(L.foe) && L.t < 0.8) { L.foe.aim(v0).sub(L.p); const D = v0.length(); v0.normalize(); L.d.lerp(v0, clamp(dt * 9 + (D < 6 ? 0.2 : 0))).normalize(); } const n = Math.max(1, Math.ceil((L.v * dt) / 0.4)); let dead = L.t > 1.6;
      for (let i = 0; i < n && !dead; i++) { L.p.addScaledVector(L.d, (L.v * dt) / n); for (const f of g.foes) { if (!f.alive || L.hit.has(f)) continue; const part = f.touch(L.p, 0.32 + L.k * 0.15); if (!part) continue; L.hit.add(f); v2.copy(L.p); this.shot.copy(L.d); const big = L.k > 0.75; this.land(f, part, { dmg: 1.6 + L.k * 3.2, from: this.pos, kind: 'lance', knock: 1.2 + L.k * 2 }, big); if (!big || f.boss) dead = true; break; }
        if (!dead) { const y = g.world.ground(L.p.x, L.p.z, L.p.y); if (Number.isFinite(y) && L.p.y < y + 0.05) { dead = true; const q = L.p.clone().setY(y + 0.04); g.audio.sfx('stone_break', { pos: q, v: 0.25 + 0.35 * L.k, rate: 1.4 }); if (L.k > 0.75) sunstrike(g.fx, { p: q.setY(y + 0.15), dir: L.d.clone(), floor: y, k: 0.8 }); else { g.fx.mark({ kind: 'scorch', p: q, r: 0.5 + 0.5 * L.k, life: 5, hot: 1.6, i: 0.8 }); g.fx.burst({ n: 22, p: q, dir: Y.clone(), cone: 0.55, speed: [2, 7], life: [0.2, 0.6], size: [0.006, 0.016], color: GOLD, spr: 'streak', stretch: 1, bright: 6, grav: 9, cool: 1, floor: y }); g.fx.dust({ p: q, r: 0.35, n: 6, size: 0.16, life: 0.8 }); g.fx.light({ p: q.clone().setY(y + 0.4), i: 2, r: 4, life: 0.25, haze: 0.1 }); } } } }
      if (dead) { L.trail.on = false; (L.end as any).kill = true; L.t = 99; } }
    if (this.lances.some((l) => l.t >= 99)) this.lances = this.lances.filter((l) => l.t < 99);
  }
  /** lamps: safety, warmth, and the price of leaving them */
  private lanternlight(dt: number) {
    const g = this.g; let best: Lamp | null = null; for (const l of g.world.lamps) if (l.lit && Math.hypot(l.p.x - this.pos.x, l.p.z - this.pos.z) < l.radius && Math.abs(l.p.y - this.pos.y) < 4) best = l; this.inLight = best; if (!this.alive || this.locked || g.cut) return;
    if (best) { if (this.hp < this.max) { this.heal(dt * (this.calm > 2 ? 11 : 3.5)); this.warm += dt * 7; while (this.warm > 1) { this.warm -= 1; g.fx.burst({ n: 1, p: best.flame.clone(), r: 0.15, to: this.actor.worldPos('chest', V()), speed: [0.2, 0.8], life: [0.7, 1.1], size: [0.01, 0.022], bright: 4, spr: 'ember', color: '#ffc860' } as any); } } this.give(dt * 0.03); }
    else if (this.dark > 0 && this.hp > this.max * 0.34) { const k = g.data.settings.difficulty === 'story' ? 0.4 : 1; this.hp = Math.max(this.max * 0.34, this.hp - dt * 1.15 * this.dark * k); }
  }
  /** what is within arm's reach */
  private reach(free: boolean) {
    const g = this.g; let best: Thing | null = null, lo = 1e9; if (free && this.state === 'move' && !g.cut) { for (const t of this.things) { if (t.when && !t.when()) continue; const d = Math.hypot(t.p.x - this.pos.x, t.p.z - this.pos.z), a = Math.abs(wrapPi(Math.atan2(t.p.x - this.pos.x, t.p.z - this.pos.z) - this.yaw)); if (d > t.r || Math.abs(t.p.y - this.pos.y) > 2.6 || (a > 1.9 && d > 0.8)) continue; const s = d + a * 0.6; if (s < lo) { lo = s; best = t; } }
      for (const l of g.world.lamps) if (!l.lit && Math.hypot(l.p.x - this.pos.x, l.p.z - this.pos.z) < 1.9 && lo > 1.5 && this.armed) { best = { p: l.p, r: 1.9, text: 'Light the lamp', use: () => this.lightLamp(l), stand: 0 }; lo = 1.5; } }
    if (best?.p !== this.near?.p || best?.text !== this.near?.text) { this.near = best; g.hud.prompt(best?.text ?? null, 'interact'); } if (best && g.input.pressed('interact')) { const b = best; this.near = null; g.hud.prompt(null); b.use(); }
  }
  /** a step up to the lamp, a burning hand on the brass */
  lightLamp(l: Lamp, done?: () => void) { const d = v0.copy(this.pos).sub(l.p).setY(0); if (d.lengthSq() < 0.01) d.set(0, 0, 1); d.normalize(); const p = l.p.clone().addScaledVector(d, 1.0), yaw = Math.atan2(-d.x, -d.z); this.locked = true; this.target = null; this.goal = { p, v: 1.5, r: 0.12, yaw, done: () => { const face = () => { this.yaw += wrapPi(yaw - this.yaw) * 0.25; }; for (let i = 0; i < 4; i++) face(); this.yaw = yaw; this.actor.look.at = l.flame.clone(); this.doAct(LAMPLIGHT, 1.75, [[0.62, () => { l.light(true); this.g.audio.sfx('lamp_on', { pos: l.p }); this.g.shake(0.3); this.give(0.5); this.heal(30); this.actor.feel('tender', 0.7, 0.4); }], [1.4, () => { this.g.onLamp?.(l); }]], () => { this.locked = false; this.actor.look.at = null; done?.(); }); } }; }
  /** the blade is light: it comes when called and does not wait around */
  private blade(dt: number) { if (!this.armed || this.g.cut) return; if (this.state === 'charge') return; { const B = this.g.blade; if (this.state !== 'swing') { this.hot = damp(this.hot, 0, 9, dt); this.full = damp(this.full, 1.3, 12, dt); } B.fill.value = this.full; B.hot.value = this.hot; if (this.state === 'swing' && this.arc && dt > 0) { this.spit += dt * (this.hot > 1.2 ? 90 : 46); while (this.spit > 1) { this.spit -= 1; B.ends(v0, v1); const u = 0.45 + 0.55 * Math.random(); this.g.fx.burst({ n: 1, p: V().lerpVectors(v0, v1, u), r: 0.02, speed: [0.1, 0.7], vel: V().subVectors(v1, this.pb).multiplyScalar(0.16 / dt).clampLength(0, 3.4), life: [0.22, 0.6], size: [0.005, 0.013], color: GOLD, bright: 4.5, spr: 'ember', stretch: 0.6, drag: 2.6, grav: 3, cool: 2, floor: this.pos.y } as any); } } } this.bladeOut -= dt; const on = this.state === 'swing' || this.state === 'rec' || (this.bladeOut > 0 && this.state !== 'act' && this.state !== 'throw'); const k0 = this.bladeK; this.bladeK = on ? Math.min(1, this.bladeK + dt * (this.state === 'move' ? 5 : 14)) : Math.max(0, this.bladeK - dt * 3.2); if (this.bladeK > 0 || k0 > 0) this.g.blade.show(on ? this.bladeK : 1, on ? 1.05 : 0.8, on ? 0 : 1 - this.bladeK); if (this.bladeK <= 0 && k0 > 0) this.g.blade.show(0); const gl = this.actor.glow; gl.power.value = damp(gl.power.value, on || this.state === 'blink' ? 0.95 : 0.45 + this.light * 0.06, 6, dt); gl.heat.value = damp(gl.heat.value, (on ? 1.5 : 1) + this.burn * 0.9, 6, dt); }
  /** they are coming: the light runs out of his hand */
  private unsheathe() { const g = this.g, h = () => this.actor.worldPos('handR', V()); g.audio.sfx('draw', { pos: this.pos, v: 0.55 }); g.fx.strand({ n: 9, p: h(), at: h, r: [[0.5, 1.0], 0.02], y: [-0.5, 0.6], turns: [0.3, 0.8], life: [0.20, 0.34], tail: 0.17, w: 0.022, rush: 1, i: 1.1, stray: 0.12, color: GOLD }); g.fx.light({ p: h, i: 1.7, r: 4, life: 0.34, haze: 0.15 }); }
  /** he looks at what matters: the foe, the lamp, the way he is going */
  private eyes(dt: number) { const a = this.actor; if (this.state === 'charge' || this.locked || this.state === 'act') return; const T = this.target ?? (this.calm < 3 ? this.seek(9, 2.2) : null) ?? this.threat; if (T && this.alive) { a.look.at = T.boss && T.view && !this.busy ? T.view(this.la) : T.aim(this.la); a.look.w = 0.85; a.look.chest = 0.12; a.look.speed = 9; } else if (this.near) { a.look.at = this.la.copy(this.near.p).setY(this.near.p.y + 0.9); a.look.w = 0.6; } else if (Math.abs(this.mover.spin) > 0.6 && this.mover.speed > 1) { const s = clamp(this.mover.spin * 0.25, -0.8, 0.8); a.look.at = this.la.set(this.pos.x + Math.sin(this.yaw + s) * 6, this.pos.y + 1.4, this.pos.z + Math.cos(this.yaw + s) * 6); a.look.w = 0.5; } else a.look.at = null; if (this.calm < 2.5 || this.threat) { if (this.state !== 'hurt' && this.state !== 'down') a.face?.set('resolve', 0.85, 0.3); } else if (this.alive) a.face?.set('neutral', 1, 0.8); void dt; }
}
export type { HitKind };
