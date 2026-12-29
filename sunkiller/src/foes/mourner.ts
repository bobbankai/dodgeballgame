// The Mourner. A stag the size of a church that only bleeds where a lamp can reach it. It reads the ring: near its hooves it
// stamps, in front of it the antlers sweep, and from far away it lowers its head and comes. A burning lamp in its path will
// bring it down, and put the lamp out.
import { gale, pound, quake, reap, roar, slam, setLater, slit } from '../vfx/acts';
import type { Column } from '../world/column';
import * as THREE from 'three/webgpu';
import { Foe, type Hit, type IGame, type Lamp } from '../game/types';
import type { Giant } from '../chars/giant';
import { V } from './hush';
import { clamp, damp, ease, lerp, wrapPi } from '../core/math';

const LEGS = [['f3L', 'f2L'], ['f3R', 'f2R'], ['h3L', 'h2L'], ['h3R', 'h2R']] as const;
type St = 'hold' | 'idle' | 'turn' | 'walk' | 'roar' | 'sweep' | 'stomp' | 'stab' | 'paw' | 'charge' | 'skid' | 'hit' | 'down' | 'stun' | 'up' | 'break';
export class MournerFight extends Foe {
  st: St = 'hold'; t = 0; phase = 0; /** how far it may be worn down before the story takes over */ floor = 0.35; private cool = 2.4; private pain = 0; private v = 0; private did = false; private side = 1; private dx = 0; private dz = 1; private d = 20; private a = 0; private ring = { at: V(), t: 9, hit: false }; private clink = 2; private tol = 0; private flinch = 6; private leg = 0; private boss_ = ''; private stunT = 6.5; private last: St[] = [];
  /** the chapter listens: 'dark' = he hit it where it cannot bleed, 'down', 'phase' */ onWord?: (w: 'dark' | 'down' | 'phase' | 'crash') => void; onBreak?: () => void; /** help from the ground */ call?: () => void; private darkHits = 0;
  constructor(g: IGame, public m: Giant, public C: THREE.Vector3, public ringLamps: Lamp[], hp = 92) { super(g); this.name = 'The Mourner'; this.pos = m.root.position; this.hp = this.max = hp; this.radius = 0.75; this.height = 14; this.boss = true; this.yaw = m.yaw; m.glow.haze.value = 0.45; this.targetable = false; m.onStep = (f, at) => this.footfall(f, at); }
  /** hands off / on again */ freeze(on: boolean) { this.targetable = !on; if (on) this.st = 'hold'; else { this.yaw = this.m.yaw; this.go('idle', 0.6); this.cool = 1.6; } }
  /** whatever stands in its way does not stand for long: `at`, `r` a circle on the ground, `yaw` the way the blow travels there */
  private topple(at: THREE.Vector3, r: number, yaw: (c: Column) => number, kind: 'body' | 'top' = 'body', only?: (c: Column) => boolean) {
    const g = this.g, L = (g.world as { columns?: Column[] }).columns; if (!L) return; for (const c of L) { if (c.broken || Math.hypot(c.p.x - at.x, c.p.z - at.z) > r || (only && !only(c))) continue; const y = yaw(c), p = c.p.clone().setY(c.p.y + (kind === 'top' ? 3.4 : 2.0)); c.smash(kind, y); this.v *= 0.86; g.shake(1.7, c.p); g.audio.sfx('stone_break', { pos: p, v: 1, rate: 0.9 }); g.audio.sfx('impact_big', { pos: p, v: 0.8, rate: 1.1 });
      g.fx.warp({ kind: 'ring', p, r: [0.4, 6], life: 0.4, k: 1.2 }); g.fx.dust({ p, r: 2.2, n: 12, size: 0.8, life: 1.7, dir: V(Math.sin(y) * 4, 1, Math.cos(y) * 4), up: 0.5 }); g.fx.dust({ p: c.p.clone(), r: 2.6, n: 10, size: 0.7, life: 2, delay: 0.25 }); g.fx.burst({ n: 60, p, r: 0.6, dir: V(Math.sin(y), 0.35, Math.cos(y)), cone: 0.6, speed: [4, 17], life: [0.4, 1.3], size: [0.02, 0.09], color: ['#c9c1b2', '#6f675e'], add: 0, bright: 1, spr: 'shard', spin: [3, 12], grav: 14 }); }
  }
  private go(s: St, fade = 0.35, clip: string = s, o: any = {}) { this.st = s; this.t = 0; this.did = false; this.m.play(clip, { fade, ...o }); }
  private rest(k = 1) { this.go('idle', 0.5); this.cool = (this.phase ? 0.9 : 1.6) + Math.random() * (this.phase ? 1.1 : 1.5) * k; }
  private footfall(f: string, at: THREE.Vector3) { const g = this.g; at.y = g.world.ground(at.x, at.z, at.y + 1); const body = f === 'body' || f === 'crash', k = body ? 2.4 : this.st === 'charge' ? 1.5 : 1; g.audio.sfx(body ? 'mourner_fall' : 'mourner_step', { pos: at, rate: 0.9 + Math.random() * 0.2, v: Math.min(1, 0.7 * k) }); g.shake(0.5 * k, at); if (g.world.puddle?.(at.x, at.z)) { g.fx.splash({ p: at.clone(), r: 0.55 * k, n: 16 }); g.fx.ripple(at, 1.3, 0.3); } if (body) { pound(g.fx, at.clone(), 3.4, 0, { blast: 20 }); g.fx.dust({ p: at, r: 3.6, n: 16, size: 0.8, life: 1.9, delay: 0.05 }); } else { g.fx.dust({ p: at, r: 0.95, n: 9, size: 0.34, life: 1.25 }); g.fx.rubble({ p: at.clone().setY(at.y + 0.1), n: Math.round(3 * k), size: [0.03, 0.08], speed: [1.4, 3.6], r: 0.9, heat: 0 }); g.fx.warp({ p: at.clone().setY(at.y + 0.1), r: [0.4, 2.6 * k], life: 0.34, k: 0.7 * k, up: V(0, 1, 0) }); g.fx.blast(at, 6 * k, 0.3 * k, 13); } }
  // ── where it is, for hands and eyes ──
  private bone(n: string, o: THREE.Vector3) { return this.m.worldPos(n, o); }
  get helpless() { return this.st === 'stun' || (this.st === 'down' && this.t > 1.1) || (this.st === 'up' && this.t < 0.9); }
  view(o: THREE.Vector3) { this.bone('chest', o); const h = this.bone('head', va); return o.lerp(h, 0.45).setY(Math.max(this.pos.y + 3, o.y * 0.72)); }
  crown(o: THREE.Vector3) { return this.bone('head', o); }
  aim(o: THREE.Vector3) {
    const p = this.g.player.pos; if (this.helpless) { this.bone('head', o); o.y = clamp(o.y - 0.5, p.y + 1.0, p.y + 2.4); return o; } if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 9.5) return this.bone('heart', o);
    let lo = 1e9, k = this.leg; for (let i = 0; i < 4; i++) { this.bone(LEGS[i][0], va); const d = Math.hypot(va.x - p.x, va.z - p.z) + (i === this.leg ? -1.1 : 0); if (d < lo) { lo = d; k = i; } } this.leg = k; this.bone(LEGS[k][0], o); o.y = p.y + 1.25; return o;
  }
  touch(p: THREE.Vector3, r: number) {
    if (this.st === 'hold' || this.st === 'break') return null; this.bone('head', va); if (this.helpless) va.y -= 0.6; if (va.distanceTo(p) < r + 1.7) return 'head'; if (this.bone('heart', va).distanceTo(p) < r + 1.7) return 'heart'; if (this.bone('chest', va).distanceTo(p) < r + 2.0) return 'body';
    for (const [lo, hi] of LEGS) { this.bone(lo, va); this.bone(hi, vb); vb.sub(va); const u = clamp(vc.copy(p).sub(va).dot(vb) / vb.lengthSq(), -0.35, 1); if (vc.copy(va).addScaledVector(vb, u).distanceTo(p) < r + 0.55) return lo; } return null;
  }
  private near(x: number, z: number, more = 0): Lamp | null { for (const l of this.g.world.lamps) if (l.lit && Math.hypot(l.p.x - x, l.p.z - z) < l.radius + more) return l; return null; }
  /** all four burning: nowhere to hide */ get full() { return this.ringLamps.every((l) => l.lit); }
  lit(part?: string) { if (this.full) return true; this.bone(part && this.m.bone(part) ? part : 'body', va); return !!this.near(va.x, va.z, 1.2) || !!this.near(this.pos.x, this.pos.z, 1.5); }
  hurt(h: Hit, part = 'body') {
    if (!this.alive || this.st === 'hold' || this.st === 'break') return false; const abil = h.kind === 'daybreak' || h.kind === 'sunfall' || h.kind === 'noon';
    if (!abil && !this.lit(part)) { if (++this.darkHits % 3 === 1) this.onWord?.('dark'); return false; }
    const soft = this.helpless ? (part === 'head' || part === 'heart' ? 1.75 : 1.25) : part === 'heart' ? 1.3 : 1, D = h.dmg * soft; this.hp = Math.max(this.max * this.floor, this.hp - D); this.pain += D; this.m.glow.flash.value = 0.7; const p = this.bone(this.m.bone(part) ? part : 'heart', V());
    this.g.fx.burst({ n: 16, p, r: 0.4, speed: [1, 5], life: [0.5, 1.1], size: [0.03, 0.11], color: ['#07060c', '#1b1826'], add: 0, bright: 1, grav: 8, spr: 'dot', stretch: 0.45, floor: this.pos.y }); this.m.glow.at.value.set(p.x, p.y, p.z, 2.6);
    if (this.hp <= this.max * this.floor + 1e-3) { this.broken(); return true; }
    if (!this.phase && this.hp < this.max * 0.66) { this.phase = 1; this.pain = 0; if (!this.helpless) { this.go('roar', 0.3); this.onWord?.('phase'); } else this.later = true; return true; }
    if (this.pain > (this.phase ? 15 : 12) && !this.helpless && this.st !== 'charge' && this.st !== 'down' && this.st !== 'up' && this.st !== 'roar') { this.fall(6.8); return true; }
    if (this.flinch < 0 && (this.st === 'idle' || this.st === 'turn' || this.st === 'walk')) { this.flinch = 7; this.go('hit', 0.1); this.g.audio.sfx('mourner_groan', { pos: p }); } return true;
  }
  private later = false;
  private fall(stun: number) { this.pain = 0; this.stunT = stun; this.go('down', 0.22); this.g.audio.sfx('mourner_scream', { pos: this.bone('head', V()) }); this.onWord?.('down'); }
  /** the story takes it from here */
  private broken() { this.st = 'break'; this.t = 0; this.targetable = false; this.m.play('roar', { fade: 0.25 }); this.g.audio.sfx('mourner_scream', { pos: this.bone('head', V()) }); this.g.slow(0.3, 0.7, 0.5); let i = 0; const L = this.ringLamps.filter((l) => l.lit); this.snuff = L; void i; }
  private snuff: Lamp[] = [];

  update(dt: number) {
    const g = this.g, m = this.m, P = g.player; this.t += dt; this.flinch -= dt; this.pain = Math.max(0, this.pain - dt * 0.35); m.glow.flash.value = Math.max(0, m.glow.flash.value - dt * 4); this.dx = P.pos.x - this.pos.x; this.dz = P.pos.z - this.pos.z; this.d = Math.hypot(this.dx, this.dz); this.a = wrapPi(Math.atan2(this.dx, this.dz) - this.yaw);
    let v = 0, turn = 0; const T = this.t, body = this.m.glow; void body; m.look.at = ['idle', 'turn', 'walk', 'paw'].includes(this.st) && P.alive ? P.actor.worldPos('chest', vl) : null; m.look.speed = this.st === 'paw' ? 3 : 1.6;
    switch (this.st) {
      case 'idle': this.cool -= dt; if (Math.abs(this.a) > 0.55 && T > 0.3) { this.go('turn', 0.4); break; } if (this.cool <= 0 && P.alive) this.choose(); else if (this.d > 15 && T > 1.0) this.go('walk', 0.6); break;
      case 'turn': this.cool -= dt; turn = 0.95; if (Math.abs(this.a) < 0.12 || (this.cool <= -0.4 && Math.abs(this.a) < 0.7)) { this.go('idle', 0.4); this.cool = Math.min(this.cool, 0.35); } if (this.cool < -2.2 && this.d < 11) { this.start('stomp'); } break;
      case 'walk': this.cool -= dt; v = this.phase ? 2.7 : 2.1; turn = 0.5; if (this.d < 9.5 || (this.cool <= 0 && T > 1.2)) { if (this.cool <= 0) this.choose(); else this.go('idle', 0.6); } break;
      case 'roar': if (!this.did && T > 1.46) { this.did = true; const p = this.bone('head', V()); g.audio.sfx('mourner_roar', { pos: p }); g.shake(2.2, p); roar(g.fx, () => this.bone('head', V()), this.pos.clone(), 24, 1.7); { const away = V(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z); setLater(g.fx, Math.min(1, away.length() / 26), () => gale(g.fx, P.pos.clone(), away)); } const keep = this.ringLamps.filter((l) => l.lit).sort((a, b) => a.p.distanceTo(P.pos) - b.p.distanceTo(P.pos)); keep.slice(1).forEach((l) => this.out(l)); this.call?.(); if (this.d < 9) P.hurt(8, this.pos, { heavy: true, knock: 5 }); } if (T > 4.3) this.rest(); break;
      case 'sweep': { if (T < 0.95) turn = 0.8; if (!this.did && T > 1.30) { this.did = true; this.felt = false; g.audio.sfx('whoosh_big', { pos: this.bone('head', V()) }); const y0 = this.yaw, sd = this.side; setLater(g.fx, 0.10, () => { reap(g.fx, this.pos.clone(), (u) => y0 + sd * lerp(1.35, -1.35, u), [7.5, 15], 0.40); g.shake(0.8, P.pos); }); } if (T > 1.40 && T < 1.80) { const w = this.side * lerp(1.35, -1.35, (T - 1.40) / 0.40); this.topple(this.pos, 15.5, (c) => Math.atan2(c.p.x - this.pos.x, c.p.z - this.pos.z) - this.side * 1.45, 'top', (c) => Math.hypot(c.p.x - this.pos.x, c.p.z - this.pos.z) > 5 && Math.abs(wrapPi(Math.atan2(c.p.x - this.pos.x, c.p.z - this.pos.z) - this.yaw - w)) < 0.30); if (!this.felt && this.d > 2.8 && this.d < 16 && Math.abs(wrapPi(this.a - w)) < 0.42) this.bite(22, 6); } if (T > 3.35) this.rest(); break; }
      case 'stab': { if (T < 0.62) turn = 1.3; if (T > 0.86 && T < 1.12) v = 6; if (!this.did && T > 0.96) { this.did = true; this.felt = false; const p = V(this.pos.x + Math.sin(this.yaw) * 13, this.pos.y, this.pos.z + Math.cos(this.yaw) * 13); g.audio.sfx('mourner_slam', { pos: p }); g.shake(1.8, p); slam(g.fx, p, 3.2); quake(g.fx, p, 2.2, { wall: 0.35 }); this.topple(p, 3.6, (c) => Math.atan2(c.p.x - p.x, c.p.z - p.z)); } if (T > 0.94 && T < 1.10 && !this.felt) { const lat = Math.sin(this.a) * this.d, f = Math.cos(this.a) * this.d; if (Math.abs(lat) < 3.1 && f > 3 && f < 17.5) this.bite(20, 6); } if (T > 2.3) this.rest(0.7); break; }
      case 'stomp': { if (T < 1.2) turn = 0.55; if (!this.did && T > 1.76) { this.did = true; const p = V(this.pos.x + Math.sin(this.yaw) * 2.6, this.pos.y, this.pos.z + Math.cos(this.yaw) * 2.6); this.ring.at.copy(p); this.ring.t = 0; this.ring.hit = false; g.audio.sfx('mourner_slam', { pos: p }); g.shake(3, p); g.fx.ring({ p: p.clone().setY(p.y + 0.15), r: [2, 17], life: 0.85, color: '#c4d3f4', i: 1.1, w: 0.07, e: 'linear' }); slam(g.fx, p, 5.2, { wave: [2.5, 17], life: 0.85, to: P.pos }); quake(g.fx, p, 3.4, { wall: 0.45, to: P.pos }); this.topple(p, 7.5, (c) => Math.atan2(c.p.x - p.x, c.p.z - p.z)); for (const l of this.ringLamps) if (l.lit && Math.hypot(l.p.x - p.x, l.p.z - p.z) < 7.5) this.out(l); if (Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 3.8) { this.ring.hit = true; P.hurt(24, p, { heavy: true, knock: 6 }); } } if (T > 3.6) this.rest(); break; }
      case 'paw': if (T < 1.75) turn = 1.5; if (T > 2.12) { this.go('charge', 0.28); this.v = 3; this.passed = false; this.felt = false; this.g.audio.sfx('mourner_scream', { pos: this.bone('head', V()), rate: 1.1 }); } break;
      case 'charge': {
        v = 16.5; if (!this.passed) turn = 0.42; if (Math.abs(this.a) > 1.5) this.passed = true; const f = Math.cos(this.a) * this.d, lat = Math.sin(this.a) * this.d; if (!this.felt && Math.abs(lat) < 2.7 && f > -5 && f < 9) this.bite(28, 8); const nx = this.pos.x + Math.sin(this.yaw) * 5, nz = this.pos.z + Math.cos(this.yaw) * 5; let L: Lamp | null = null; for (const l of this.ringLamps) if (l.lit && Math.hypot(l.p.x - nx, l.p.z - nz) < 4.6) L = l;
        const out = (this.pos.x - this.C.x) * Math.sin(this.yaw) + (this.pos.z - this.C.z) * Math.cos(this.yaw), R = Math.hypot(this.pos.x - this.C.x, this.pos.z - this.C.z); if (L) { this.v *= 0.35; this.out(L); g.fx.boom({ p: L.p.clone().setY(L.p.y + 2), r: 2.4, n: 14, heat: 1.3, life: 1.6 }); g.fx.light({ p: L.flame.clone(), i: 9, r: 24, life: 0.8, haze: 0.4 }); g.fx.flare({ p: L.flame.clone(), style: 'sun', spikes: 26, size: 4.6, life: 0.34, i: 1.4 }); g.fx.warp({ p: L.flame.clone(), r: [0.5, 9], life: 0.6, k: 1.8 }); g.fx.burst({ n: 120, p: L.flame.clone(), speed: [4, 16], life: [0.4, 1.4], size: [0.015, 0.045], color: ['#ffd68a', '#ffb040'], spr: 'streak', stretch: 1, bright: 6, grav: 7, cool: 1, floor: L.p.y }); g.fx.rubble({ p: L.p.clone().setY(L.p.y + 1.2), n: 26, size: [0.05, 0.16], speed: [3, 9], r: 0.6, heat: 1 }); g.fx.mark({ kind: 'scorch', p: L.p.clone(), r: 3.2, life: 8, hot: 2.2, i: 1 }); g.fx.blast(L.p, 26, 1, 26); g.shake(3); g.stopFrames(0.10); g.audio.sfx('boom', { pos: L.p }); this.fall(8); this.onWord?.('crash'); } else if ((out > 0 && R > 13.5) || T > 4.2) this.go('skid', 0.18); break; }
      case 'skid': this.v = damp(this.v, 0, 2.6, dt); v = -1; if (T < 1 && Math.random() < dt * 30) { const p = this.bone(Math.random() < 0.5 ? 'f3L' : 'f3R', V()); p.y = this.pos.y; g.fx.dust({ p, r: 0.8, n: 3, size: 0.5, life: 1.2 }); } if (T > 2.2) this.rest(0.5); break;
      case 'hit': if (T > 1.15) this.rest(0.4); break;
      case 'down': if (T > 2.45) this.go('stun', 0.35); break;
      case 'stun': if (T > this.stunT) { this.go('up', 0.4); g.audio.sfx('mourner_groan', { pos: this.bone('head', V()) }); } break;
      case 'up': if (T > 3.2) { if (this.later) { this.later = false; this.go('roar', 0.35); this.onWord?.('phase'); } else this.rest(0.3); } break;
      case 'break': if (this.snuff.length && T > 0.9 + (this.nOut++ > 0 ? 0 : 0)) { this.tol += dt; if (this.tol > 0.28) { this.tol = 0; this.out(this.snuff.shift()!); } } if (T > 2.6 && !this.did) { this.did = true; this.onBreak?.(); } break;
    }
    // the ring that runs out along the ground
    if (this.ring.t < 0.85) { this.ring.t += dt; const r = lerp(2, 17, Math.min(1, this.ring.t / 0.85)), q = Math.hypot(P.pos.x - this.ring.at.x, P.pos.z - this.ring.at.z); if (!this.ring.hit && r > 4 && Math.abs(q - r) < 0.95) { this.ring.hit = P.hurt(11, this.ring.at, { knock: 3 }) !== 'dodged'; } }
    if ((this.st === 'charge' || this.st === 'skid') && this.v > 4) this.topple(V(this.pos.x + Math.sin(this.yaw) * 4.4, 0, this.pos.z + Math.cos(this.yaw) * 4.4), 3.3, () => this.yaw);
    if (this.st !== 'hold') {
      if (v >= 0) this.v = damp(this.v, v, v > this.v ? (this.st === 'charge' ? 2.4 : 2) : 4, dt); if (turn > 0 && P.alive) { const k = clamp(this.a * 2.2, -turn, turn) * dt; this.yaw += clamp(k, -Math.abs(this.a), Math.abs(this.a)); } const lim = this.st === 'charge' || this.st === 'skid' ? 19 : 15.5; let x = this.pos.x + Math.sin(this.yaw) * this.v * dt, z = this.pos.z + Math.cos(this.yaw) * this.v * dt; const ex = x - this.C.x, ez = z - this.C.z, R = Math.hypot(ex, ez); if (R > lim) { const k = Math.max(lim, R - 5 * dt) / R; x = this.C.x + ex * k; z = this.C.z + ez * k; } this.pos.x = x; this.pos.z = z; m.yaw = this.yaw; m.speed = this.st === 'walk' ? clamp(this.v / 2.1, 0.5, 1.4) : this.st === 'charge' ? clamp(this.v / 16.5, 0.45, 1.1) : 1;
      if (this.st !== 'charge') for (const [lo] of LEGS) { this.bone(lo, va); if (va.y - this.pos.y > 2.2) continue; const ox = P.pos.x - va.x, oz = P.pos.z - va.z, q = Math.hypot(ox, oz); if (q < 0.95 && q > 1e-3) { P.pos.x += (ox / q) * (0.95 - q) * Math.min(1, dt * 14); P.pos.z += (oz / q) * (0.95 - q) * Math.min(1, dt * 14); } }
      this.clink -= dt * (this.st === 'idle' ? 0.6 : 1.6); if (this.clink < 0) { this.clink = 0.7 + Math.random() * 1.3; g.audio.sfx('mourner_clink', { pos: this.bone('head', V()), v: 0.5, rate: 0.85 + Math.random() * 0.4 }); }
      const red = this.st === 'charge' || this.st === 'paw' ? 2.4 : this.st === 'stun' ? 0.25 : 1; m.eye.value = damp(m.eye.value as number, red, 4, dt); m.heart.value = damp(m.heart.value as number, this.helpless ? 1.6 : 0.55, 3, dt);
    }
    m.update(dt); if (this.st !== 'hold') { const open = this.helpless || this.lit(), key = Math.round(this.hp * 4) + (open ? 'o' : ''); if (key !== this.boss_) { this.boss_ = key; g.hud.boss({ name: 'The Mourner', under: 'It carries everyone it took', hp: this.hp / this.max, open }); } }
  }
  private nOut = 0; private felt = false; private passed = false;
  private out(l: Lamp) { l.light(false); this.g.audio.sfx('lamp_out', { pos: l.p }); }
  private bite(dmg: number, knock: number) { const r = this.g.player.hurt(dmg, this.pos, { heavy: true, knock }); if (r !== 'dodged') this.felt = true; }
  /** what now? never the same twice running, and always something that can be seen coming */
  private choose() {
    const { d, a } = this, w: [St, number][] = []; if (d < 7) w.push(['stomp', 3], ['sweep', Math.abs(a) < 1 ? 1.2 : 0]); else if (d < 15.5) w.push(['sweep', Math.abs(a) < 1.1 ? 2.4 : 0], ['stab', Math.abs(a) < 0.7 ? 2 : 0], ['stomp', d < 11 ? 0.8 : 0]); if (d > 13) w.push(['paw', 2.6]); if (this.phase && d > 9) w.push(['paw', 1.4]); const L = w.filter(([k, n]) => n > 0 && !(this.last[0] === k && this.last[1] === k)); if (!L.length) { this.go(Math.abs(a) > 0.4 ? 'turn' : 'walk', 0.5); this.cool = 0.4; return; } let s = L.reduce((q, x) => q + x[1], 0) * Math.random(), pick = L[0][0]; for (const [k, n] of L) if ((s -= n) <= 0) { pick = k; break; } this.start(pick);
  }
  private start(k: St) { this.last = [k, this.last[0]]; const g = this.g, h = this.bone('head', V()); if (k === 'sweep') { this.side = this.a >= 0 ? 1 : -1; if (Math.random() < 0.35) this.side *= -1; this.go('sweep', 0.4, this.side > 0 ? 'sweep' : 'sweepR'); } else this.go(k, 0.4); g.audio.sfx(k === 'paw' ? 'mourner_scream' : 'mourner_groan', { pos: h, v: 0.8 }); setLater(g.fx, 0.25, () => slit(g.fx, () => this.bone('head', V()), true)); void ease; }
  remove() { this.m.remove(); this.gone = true; this.g.hud.boss(null); }
}
const va = V(), vb = V(), vc = V(), vl = V();
