// Glim: a mote of light the size of a moth that has kept Lior company for seven years. It has moods: it hurries ahead,
// comes back to see what is taking so long, hides behind his shoulder when things get bad.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { PointLight } from '../render/globals';
import { TAU, clamp, damp, noise1 } from '../core/math';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Glim {
  pos = V(); vel = V(); /** somewhere to be instead of his shoulder */ goal: THREE.Vector3 | (() => THREE.Vector3) | null = null; /** 0 out, 1 itself, 2 shining */ k = 1; /** how still it keeps, 0 flutters .. 1 has settled on something */ still = 0; private kk = 0; light: PointLight; private flare: any = null; private t = Math.random() * 9; private acc = 0; private chime = 3; /** 0 calm .. 1 frightened */ fear = 0; on = true; private side = -1; private swap = 5; color = new THREE.Color('#ffd58a');
  constructor(public g: Game) { this.light = g.stage.lights.add({ color: new THREE.Color('#ffcb80'), intensity: 0, radius: 3.9, flicker: 0.08, glow: 0.35, priority: 2, /* it is his own light: it shines round him, never against him */ core: 2.1 }); }
  /** begin at his shoulder (also after a scene or a clear) */
  start(at?: THREE.Vector3) { const p = this.g.player.pos; this.pos.copy(at ?? V(p.x - 0.6, p.y + 1.6, p.z + 0.4)); this.vel.set(0, 0, 0); if (!this.g.stage.lights.all.includes(this.light)) this.g.stage.lights.all.push(this.light); this.halo(); return this; }
  private halo() { if (this.flare) this.flare.kill = true; this.flare = this.g.fx.flare({ p: () => this.pos, size: 0.34, life: 1, i: 1, color: '#ffe0a0', spikes: 4, streak: 0.35, core: 1.6, spin: 0.7, hold: true, curve: () => this.kk * (0.85 + 0.15 * Math.sin(this.t * 5.3)) }); }
  private lost = 0; private best = 1e9; private leadT = 0; private toward: THREE.Vector3 | null = null; private wayWas: unknown = null;
  /** when he has not come any closer for a while, it goes a little way ahead and waits to be followed */
  private lead(dt: number) {
    const g = this.g, P = g.player, w = g.way?.(); if (g.way !== this.wayWas) { this.wayWas = g.way; this.best = 1e9; this.lost = 0; this.leadT = 0; } if (!w || g.cut || this.fear > 0 || !P.alive || P.locked || g.foes.some((f) => f.alive && f.targetable)) { this.leadT = 0; this.toward = null; this.lost = Math.min(this.lost, 3); return; }
    const d = Math.hypot(w.x - P.pos.x, w.z - P.pos.z); if (d < this.best - 1.2) { this.best = d; this.lost = 0; } else this.lost += dt; if (d < 3.2) { this.lost = 0; this.leadT = 0; } this.best = Math.min(this.best + dt * 0.15, Math.max(d, this.best));
    if (this.leadT > 0) { this.leadT -= dt; const k = Math.min(5.5, d) / Math.max(d, 0.01), y = P.pos.y + 1.7; this.toward ??= V(); this.toward.set(P.pos.x + (w.x - P.pos.x) * k, y, P.pos.z + (w.z - P.pos.z) * k); if (this.leadT <= 0) this.toward = null; } else if (this.lost > 9) { this.lost = 3.5; this.leadT = 4.2; this.say(1.8, 0.5); }
  }
  /** the flare is an effect like any other: a swept stage forgets it */
  fresh() { this.halo(); }
  update(dt: number) {
    this.t += dt; const g = this.g, P = g.player, t = this.t; if (!this.on && this.kk < 0.01) { this.kk = 0; this.light.intensity = 0; this.pos.set(P.pos.x, P.pos.y + 1.6, P.pos.z); return; } this.kk = damp(this.kk, this.on ? this.k : 0, 3, dt); this.light.intensity = 2.6 * this.kk * (0.92 + 0.08 * Math.sin(t * 3.1)); this.light.pos.copy(this.pos); if (!this.goal && !g.cut) { this.swap -= dt; if (this.swap < 0) { this.swap = 5 + Math.random() * 7; this.side *= -1; } }
    this.lead(dt); const w = V(); if (this.toward && !this.goal) w.copy(this.toward).setY(this.toward.y + Math.sin(t * 5) * 0.16); else if (this.goal) w.copy(typeof this.goal === 'function' ? this.goal() : this.goal); else { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), v = Math.hypot(P.vel.x, P.vel.z), ahead = clamp(v / 4) * 1.5 * (1 - this.fear) + 0.25 - this.fear * 0.7, out = this.side * (0.62 - this.fear * 0.2); w.set(P.pos.x + s * ahead + c * out, P.pos.y + 1.62 - this.fear * 0.25, P.pos.z + c * ahead - s * out); } const fl = 1 - this.still; w.x += noise1(t * 0.55, 3) * 0.34 * fl; w.y += (noise1(t * 0.7, 5) * 0.24 + Math.sin(t * 2.1) * 0.05) * fl; w.z += noise1(t * 0.5, 7) * 0.34 * fl;
    const d = w.sub(this.pos), L = d.length(); if (L > 14) { this.pos.add(d.multiplyScalar(0.9)); } else { const f = 15 + L * 5; this.vel.addScaledVector(d, f * dt); this.vel.multiplyScalar(Math.exp(-5.2 * dt)); this.pos.addScaledVector(this.vel, dt); } const y = g.world?.ground(this.pos.x, this.pos.z, this.pos.y) ?? -9; if (Number.isFinite(y) && y > -50) this.pos.y = Math.max(this.pos.y, y + 0.35 * fl + 0.03);
    this.acc += dt * (5 + this.vel.length() * 5) * this.kk; while (this.acc > 1) { this.acc -= 1; const a = Math.random() * TAU; g.fx.burst({ n: 1, p: this.pos.clone().add(V(Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03)), speed: [0.02, 0.16], life: [0.5, 1.3], size: [0.004, 0.011], color: '#ffd99a', bright: 3.2, grav: 0.25, drag: 1, spr: 'dot', cool: 1 }); }
    if (!g.cut) { this.chime -= dt; if (this.chime < 0) { this.chime = 7 + Math.random() * 12; g.audio.sfx('chime', { pos: this.pos, v: 0.3, rate: 1.4 + Math.random() * 0.3 }); } }
  }
  /** a small sound that means something */ say(rate = 1.6, v = 0.45) { this.g.audio.sfx('chime', { pos: this.pos, v, rate }); this.vel.y += 1.1; }
  remove() { this.g.stage.lights.remove(this.light); if (this.flare) this.flare.kill = true; }
}
