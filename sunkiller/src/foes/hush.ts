// What all the small things in the dark have in common: they come up out of the ground, they are afraid of lamps, they show
// what they are about to do, and when they end something small and bright gets out of them.
import * as THREE from 'three/webgpu';
import { Foe, type Hit, type IGame, type Lamp } from '../game/types';
import { walk } from '../game/bodies';
import type { Glow } from '../render/cel';
import { Fn, cameraPosition, dot, float, normalWorld, normalize, positionWorld, saturate, smoothstep, uniform, vec3, vec4, type N } from '../render/tsl';
import { clamp, damp, wrapPi } from '../core/math';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** who may strike: two at a time at most, so that a crowd is frightening and never unfair */
class Turns {
  who = new Map<Foe, number>(); max = 2;
  ask(f: Foe, now: number, hold = 2.4) { for (const [k, t] of this.who) if (!k.alive || k.gone || t < now) this.who.delete(k); if (this.who.has(f)) return true; if (this.who.size >= this.max) return false; this.who.set(f, now + hold); return true; }
  end(f: Foe) { this.who.delete(f); }
}
export const turns = new Turns();
/** a cold light behind a socket */
export const eyeLight = (col = '#dbe8ff') => { const k = uniform(1) as N, c = uniform(new THREE.Color(col)) as N, m = new THREE.NodeMaterial(); m.name = 'hush-eye'; m.lights = false; (m as any).fog = false; m.fragmentNode = Fn(() => { const f = saturate(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld)))); return vec4(c.mul(smoothstep(0.1, 0.9, f).mul(3.2).add(0.5)).mul(k).add(vec3(0.004)), float(1)); })(); return { m, k, c }; };

export abstract class Hushborn extends Foe {
  st = 'wait'; t = 0; cool = 1 + Math.random() * 1.4; sore = 9; protected kx = 0; protected kz = 0; vx = 0; vz = 0; protected dx = 0; protected dz = 1; /** distance to him, and how far he is off its nose */ d = 9; protected a = 0; protected delay = 0; protected fade = 0; protected hits = 0; seed = Math.random() * 10; abstract glow: Glow; protected burnt = 0;
  protected go(s: string) { this.st = s; this.t = 0; }
  /** a point to spit light from when it is struck, and the eyes that give it away */ abstract eyes(out: THREE.Vector3): THREE.Vector3;
  protected see() { const p = this.g.player.pos; this.dx = p.x - this.pos.x; this.dz = p.z - this.pos.z; this.d = Math.hypot(this.dx, this.dz); this.a = wrapPi(Math.atan2(this.dx, this.dz) - this.yaw); }
  protected turn(to: number, rate: number, dt: number) { const e = wrapPi(to - this.yaw), k = clamp(e * 6, -rate, rate); this.yaw += clamp(k * dt, -Math.abs(e), Math.abs(e)); return k; }
  /** the lamp whose light it is standing in */
  protected lit(x = this.pos.x, z = this.pos.z): Lamp | null { for (const l of this.g.world.lamps) if (l.lit && Math.hypot(l.p.x - x, l.p.z - z) < l.radius) return l; return null; }
  /** move, sliding along walls and round each other, and out of the light unless it is brave just now */
  protected step(dt: number, vx: number, vz: number, brave = false) {
    const g = this.g, o = this.pos; this.kx *= Math.exp(-6 * dt); this.kz *= Math.exp(-6 * dt); let mx = (vx + this.kx) * dt, mz = (vz + this.kz) * dt;
    for (const f of g.foes) { if (f === this || !f.alive || f.radius > 3) continue; const ex = o.x - f.pos.x, ez = o.z - f.pos.z, D = Math.hypot(ex, ez), R = this.radius + f.radius + 0.35; if (D < R && D > 1e-3) { const k = (R - D) * 3.2 * dt; mx += (ex / D) * k; mz += (ez / D) * k; } }
    if (!brave) for (const l of g.world.lamps) if (l.lit) { const ex = o.x + mx - l.p.x, ez = o.z + mz - l.p.z, D = Math.hypot(ex, ez), R = l.radius + 0.3; if (D < R && D > 1e-3) { const k = Math.min(R - D, 5 * dt); mx += (ex / D) * k; mz += (ez / D) * k; } }
    const x0 = o.x, z0 = o.z, h = walk(g.world, o, mx, mz, this.radius * 0.8, this.height, 0.7, 1.6); o.x = h.x; o.z = h.z; o.y = damp(o.y, h.floor, 14, dt); this.vx = (o.x - x0) / Math.max(dt, 1e-4); this.vz = (o.z - z0) / Math.max(dt, 1e-4); return h.wall;
  }
  /** a glint, a held breath: this is about to hurt */
  protected tell(sound: string, big = false) { const g = this.g; g.fx.flare({ p: () => this.eyes(V()), size: big ? 1.9 : 1.1, life: 0.34, color: '#e4edff', i: big ? 2.4 : 1.9, streak: 2.6, spikes: 2 }); g.audio.sfx(sound, { pos: this.pos, rate: 0.94 + Math.random() * 0.12 }); g.audio.sfx('glint', { pos: this.pos, v: 0.35, rate: big ? 0.6 : 0.8 }); }
  /** is he in front of it, near enough? then he feels it */
  protected strike(range: number, arc: number, dmg: number, o: { heavy?: boolean; knock?: number } = {}) { this.see(); if (this.d > range || Math.abs(this.a) > arc || Math.abs(this.g.player.pos.y - this.pos.y) > 2) return null; return this.g.player.hurt(dmg, this.pos, o); }
  protected shoved(h: Hit, k = 1) { const x = this.pos.x - h.from.x, z = this.pos.z - h.from.z, L = Math.hypot(x, z) || 1, v = (h.knock ?? 0.6) * 5.2 * k; this.kx = (x / L) * v; this.kz = (z / L) * v; }
  protected ground0() { const y = this.g.world.ground(this.pos.x, this.pos.z, this.pos.y + 2); if (Number.isFinite(y)) this.pos.y = y; }
  /** the ground opens and it is there */
  protected arrive(r = 0.7) { const g = this.g, p = this.pos.clone(); g.audio.sfx('foe_spawn', { pos: this.pos }); g.fx.crack({ p, r: r * 2.2, life: 2.2, color: '#8fa9d8', i: 0.9, speed: 3 }); g.fx.dust({ p, r, n: 9, size: 0.28, life: 1.3, dark: '#0c0c14', light: '#3b3c4c' }); g.fx.burst({ n: 26, p, r, dir: V(0, 1, 0), cone: 0.5, speed: [1.5, 5], life: [0.5, 1.1], size: [0.02, 0.07], color: ['#0b0a12', '#2f2b3c'], add: 0, bright: 1, grav: 9, spr: 'shard', spin: [2, 8] }); }
  /** what it was is let go: a small light finds its way up, and a little of it to him */
  protected end(motes = 16) {
    const g = this.g, p = this.eyes(V()); this.alive = false; this.fade = 0; turns.end(this); this.go('dead'); g.audio.sfx('foe_die', { pos: this.pos }); const chest = g.player.actor.worldPos('chest', V()); g.fx.burst({ n: motes, p: p.clone(), r: 0.35, to: chest, speed: [0.6, 2.2], life: [0.55, 1.0], size: [0.012, 0.028], bright: 5, spr: 'ember', color: ['#ffe6b0', '#ffb648'] } as any); g.player.give(0.22); g.player.heal(3);
  }
  /** runs while it is dead: hide(k) as it goes, then gone */
  protected fading(dt: number, after: number, dur: number, hide: (k: number) => void) { if (this.t < after) return; if (this.fade === 0) { const p = this.eyes(V()), g = this.g; g.fx.burst({ n: 30, p: this.aim(V()), r: this.radius * 0.8, speed: [0.2, 1.1], life: [0.8, 1.9], size: [0.012, 0.04], color: ['#0b0a12', '#3b3448'], add: 0, bright: 1, grav: -0.9, drag: 1.2, swirl: 1.2, spr: 'smoke' }); let t = 0; const q = p.clone(); g.fx.flare({ p: () => { t += 1 / 60; return q.setY(p.y + t * t * 1.1 + t * 0.4); }, size: 0.55, life: 2.4, i: 1.5, color: '#ffd58a', spikes: 1, streak: 0.4 }); } this.fade = Math.min(1, this.fade + dt / dur); hide(this.fade); if (this.fade >= 1) this.gone = true; }
  /** smoke comes off it where a lamp reaches */
  protected scorch(dt: number) { if (!this.lit()) { this.burnt = 0; return; } this.burnt += dt * 9; while (this.burnt > 1) { this.burnt -= 1; const p = this.aim(V()); p.x += (Math.random() - 0.5) * this.radius * 1.6; p.y += (Math.random() - 0.5) * this.height * 0.5; p.z += (Math.random() - 0.5) * this.radius * 1.6; this.g.fx.burst({ n: 1, p, dir: V(0, 1, 0), cone: 0.4, speed: [0.3, 0.9], life: [0.4, 0.9], size: [0.02, 0.06], color: ['#16141d', '#514a5c'], add: 0, bright: 1, grav: -0.8, spr: 'smoke' }); } }
}
