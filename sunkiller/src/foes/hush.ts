// What all the small things in the dark have in common: they come up out of the ground, they are afraid of lamps, they show
// what they are about to do, and when they end something small and bright gets out of them.
import * as THREE from 'three/webgpu';
import { Foe, type Hit, type IGame, type Lamp } from '../game/types';
import { walk } from '../game/bodies';
import type { Glow } from '../render/cel';
import { emerge, omen, slit, unmake } from '../vfx/acts';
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

/** a body for a new creature: one that is free, or that of its own kind which has been dying the longest. Two at a time are kept, so a wave that follows quickly must be able to ask */
export function spareBody<B>(g: IGame, kind: Function, pool: B[]): B | undefined { if (!pool.length) { const old = (g as any).foes.find((f: Foe) => f instanceof (kind as any) && !f.alive && !f.gone) as Foe | undefined; old?.remove(); } return pool.pop(); }
export abstract class Hushborn extends Foe {
  /** its body has been handed back */ protected out = false;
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
    if (!brave && this.alive) { const P = g.player, r = (P as any).r ?? 0.3; for (const [k, R0] of this.trunk) { const ex = o.x + Math.sin(this.yaw) * k - P.pos.x, ez = o.z + Math.cos(this.yaw) * k - P.pos.z, D = Math.hypot(ex, ez), R = R0 + r + 0.08; if (D < R && D > 1e-3) { const q = (R - D) * Math.min(1, 9 * dt); mx += (ex / D) * q; mz += (ez / D) * q; } } }
    if (!brave) for (const l of g.world.lamps) if (l.lit) { const ex = o.x + mx - l.p.x, ez = o.z + mz - l.p.z, D = Math.hypot(ex, ez), R = l.radius + 0.3; if (D < R && D > 1e-3) { const k = Math.min(R - D, 5 * dt); mx += (ex / D) * k; mz += (ez / D) * k; } }
    const x0 = o.x, z0 = o.z, h = walk(g.world, o, mx, mz, this.radius * 0.8, this.height, 0.7, 1.6); o.x = h.x; o.z = h.z; o.y = damp(o.y, h.floor, 14, dt); this.vx = (o.x - x0) / Math.max(dt, 1e-4); this.vz = (o.z - z0) / Math.max(dt, 1e-4); return h.wall;
  }
  /** a glint, a held breath: this is about to hurt */
  protected tell(sound: string, big = false) { const g = this.g; slit(g.fx, () => this.eyes(V()), big); g.audio.sfx(sound, { pos: this.pos, rate: 0.94 + Math.random() * 0.12 }); g.audio.sfx('glint', { pos: this.pos, v: 0.35, rate: big ? 0.6 : 0.8 }); }
  /** is he in front of it, near enough? then he feels it */
  protected strike(range: number, arc: number, dmg: number, o: { heavy?: boolean; knock?: number } = {}) { this.see(); if (this.d > range || Math.abs(this.a) > arc || Math.abs(this.g.player.pos.y - this.pos.y) > 2) return null; return this.g.player.hurt(dmg, this.pos, o); }
  protected shoved(h: Hit, k = 1) { const x = this.pos.x - h.from.x, z = this.pos.z - h.from.z, L = Math.hypot(x, z) || 1, v = (h.knock ?? 0.6) * 5.2 * k; this.kx = (x / L) * v; this.kz = (z / L) * v; }
  protected ground0() { const y = this.g.world.ground(this.pos.x, this.pos.z, this.pos.y + 2); if (Number.isFinite(y)) this.pos.y = y; }
  /** the ground opens and it is there */
  protected arrive(r = 0.7) { const g = this.g, p = this.pos.clone(); g.audio.sfx('foe_spawn', { pos: this.pos }); if (!this.sign) omen(g.fx, p, r); emerge(g.fx, p, r); }
  /** waiting under the ground. The ground goes dark first; true while there is nothing to see yet */
  protected waits(dt: number, r = 0.7) { if (this.delay <= 0) return false; this.delay -= dt; if (!this.sign && this.delay < 0.55 && this.st === 'wait') { this.sign = true; omen(this.g.fx, this.pos.clone(), r); } return this.delay > 0; }
  private sign = false;
  /** points along it, in order, for the light to run between when it dies */ protected spine(): THREE.Vector3[] { const a = this.eyes(V()), b = this.aim(V()); return [a, b, V(this.pos.x, this.pos.y + 0.2, this.pos.z)]; }
  /** what it is made of */ protected abstract skins(): THREE.Mesh[];
  /** what it was is let go: a small light finds its way up, and a little of it to him */
  protected end(motes = 16) {
    const g = this.g, p = this.eyes(V()); this.alive = false; this.fade = 0; turns.end(this); this.go('dead'); g.audio.sfx('foe_die', { pos: this.pos }); this.motes = motes; g.player.give(0.22); g.player.heal(3);
  }
  private motes = 0; private undone = false;
  /** the light it was holding goes home: most of it up, a little of it to him */
  private free(p: THREE.Vector3) { const g = this.g, motes = this.motes, chest = g.player.actor.worldPos('chest', V()); g.fx.burst({ n: motes, p: p.clone(), r: 0.35, to: chest, speed: [0.6, 2.2], life: [0.55, 1.0], size: [0.012, 0.028], bright: 5, spr: 'ember', color: ['#ffe6b0', '#ffb648'], delay: [0, 0.3] } as any); }
  /** runs while it is dead: hide(k) as it goes, then gone */
  protected fading(dt: number, after: number, dur: number, hide: (k: number) => void) {
    const g = this.g; if (!this.undone) { this.undone = true; unmake(g.fx, { pts: () => this.spine(), meshes: this.skins(), glow: this.glow, after, w: 0.012 + this.height * 0.002, size: [0.022 * Math.sqrt(this.height), 0.065 * Math.sqrt(this.height)] }); } if (this.t < after) return;
    if (this.fade === 0) { const p = this.aim(V()), q = p.clone(), t0 = g.time, up = () => { const t = Math.max(0, g.time - t0); return q.set(p.x + Math.sin(t * 2.1 + this.seed) * 0.10 * t, p.y + t * t * 0.9 + t * 0.35, p.z + Math.cos(t * 1.7 + this.seed) * 0.10 * t).clone(); }; this.free(p); g.fx.flare({ p: up, size: 0.34, life: 2.6, i: 1.5, color: '#ffd58a', spikes: 4, streak: 0.25, curve: (u) => Math.min(1, u * 9) * (1 - u) }); g.fx.light({ p: up, i: 1.3, r: 4, life: 2.4, haze: 0.2, curve: (u) => Math.min(1, u * 8) * (1 - u) }); } this.fade = Math.min(1, this.fade + dt / dur); hide(this.fade); if (this.fade >= 1) this.gone = true; }
  /** smoke comes off it where a lamp reaches */
  protected scorch(dt: number) { if (!this.lit()) { this.burnt = 0; return; } this.burnt += dt * 9; while (this.burnt > 1) { this.burnt -= 1; const p = this.aim(V()); p.x += (Math.random() - 0.5) * this.radius * 1.6; p.y += (Math.random() - 0.5) * this.height * 0.5; p.z += (Math.random() - 0.5) * this.radius * 1.6; this.g.fx.burst({ n: 1, p, dir: V(0, 1, 0), cone: 0.4, speed: [0.3, 0.9], life: [0.4, 0.9], size: [0.02, 0.06], color: ['#16141d', '#514a5c'], add: 0, bright: 1, grav: -0.8, spr: 'smoke' }); } }
}
