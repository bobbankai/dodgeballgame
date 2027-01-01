// The Skulk: somebody's dog, once. It circles just outside the light with its head low, and when it stops circling, move.
import { lunge } from '../vfx/acts';
import * as THREE from 'three/webgpu';
import { Giant } from '../chars/giant';
import { loadGlb } from '../core/assets';
import type { Hit, IGame } from '../game/types';
import { Hushborn, spareBody, V, turns } from './hush';
import { clamp, damp, wrapPi } from '../core/math';

const K = 0.27, pool: Giant[] = []; export const skulks = pool;
export async function stockSkulks(n: number) { const need: Promise<void>[] = []; for (let i = pool.length; i < n; i++) need.push(loadGlb('giants/skulk.glb').then((g) => { const b = new Giant(g, { name: 'Skulk', dots: true, scale: K, ragWind: 0.6, outline: 1.3 }); b.look.speed = 6; b.root.rotation.order = 'YXZ'; pool.push(b); })); await Promise.all(need); }
export class Skulk extends Hushborn {
  b: Giant; glow; private side = Math.random() < 0.5 ? 1 : -1; private want = 4.6 + Math.random() * 1.8; private swap = 1 + Math.random() * 2; private bank = 0; private pitch = 0; private lx = 0; private lz = 1; private lv = 0; private bit = false; private sp = 0; howler = false;
  constructor(g: IGame, x: number, z: number, o: { delay?: number; hp?: number; yaw?: number; howl?: boolean; up?: boolean } = {}) {
    super(g); this.name = 'Skulk'; this.radius = 0.5; this.height = 1.35; this.trunk = [[0.62, 0.34], [0, 0.36], [-0.62, 0.34]]; this.hp = this.max = o.hp ?? 3.6; const b = spareBody(g, Skulk, pool); if (!b) throw new Error('no skulk in stock'); this.b = b; this.glow = b.glow; this.howler = !!o.howl; this.pos.set(x, g.player.pos.y, z); this.ground0(); this.see(); this.yaw = o.yaw ?? Math.atan2(this.dx, this.dz); this.delay = o.delay ?? 0; b.glow.dissolve.value = 0; b.glow.flash.value = 0; b.eye.value = 1.1; b.heart.value = 0.5; b.speed = 1; b.look.w = 1; this.targetable = false; if (o.up) { this.go('prowl'); this.targetable = true; b.play('idle', { fade: 0, speed: 1.5 }); this.place(); b.addTo(g.stage.scene); b.show(true); b.settle(); } else this.go('wait');
  }
  eyes(o: THREE.Vector3) { return this.b.worldPos('head', o); }
  protected skins() { return this.b.skins; } protected spine() { return ['head', 'neck2', 'chest', 'spine2', 'hips', 'tail'].map((n) => this.b.worldPos(n, V())); }
  aim(o: THREE.Vector3) { return o.copy(this.pos).setY(this.pos.y + 0.8); }
  touch(p: THREE.Vector3, r: number) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); for (const [k, R] of [[0.55, 0.42], [-0.35, 0.42], [1.05, 0.3]]) { const x = p.x - this.pos.x - s * k, z = p.z - this.pos.z - c * k; if (x * x + z * z < (r + R) ** 2 && p.y + r > this.pos.y + 0.1 && p.y - r < this.pos.y + 1.55) return 'body'; } return null; }
  private place() { const r = this.b.root; r.position.copy(this.pos); r.rotation.y = this.yaw; r.rotation.z = this.bank; r.rotation.x = this.pitch; }
  /** the right gait for how fast it really is */
  private gait(v: number, spin = 0) { v = Math.max(v, Math.abs(spin) * 0.36); /* it steps round, it does not swivel */ const b = this.b, S = b.info.speeds as Record<string, number>, want = v > 2.7 ? 'run' : v > 0.35 ? 'stalk' : 'idle'; if (b.clip !== want || (!b.act?.isRunning())) b.play(want, { fade: 0.22 }); if (b.act) b.act.timeScale = want === 'idle' ? 1.5 : clamp(v / (S[want] * K), 0.5, 2.8); }
  update(dt: number) {
    const g = this.g, b = this.b, P = g.player; if (this.waits(dt, 0.6)) return; this.t += dt; this.sore += dt; this.see(); b.glow.flash.value = Math.max(0, b.glow.flash.value - dt * 7); let vx = 0, vz = 0, spin = 0, brave = false; b.look.at = this.alive && P.alive ? P.actor.worldPos('chest', V()) : null;
    switch (this.st) {
      case 'wait': this.go('rise'); b.addTo(g.stage.scene); b.show(true); b.play('rise', { fade: 0, speed: 2.3 }); this.place(); b.settle(); this.arrive(0.6); break;
      case 'rise': if (this.t > 0.55) this.targetable = true; if (this.t > 1.38) { this.go(this.howler ? 'howl' : 'prowl'); if (this.howler) { b.play('howl', { fade: 0.15, speed: 1.5 }); g.audio.sfx('skulk_growl', { pos: this.pos, rate: 0.7, v: 1.2 }); } } break;
      case 'howl': if (this.t > 2.2) this.go('prowl'); break;
      case 'prowl': {
        this.cool -= dt * (P.alive ? 1 : 0) * ((P as any).inLight ? 0.42 : 1); this.swap -= dt; if (this.swap < 0) { this.swap = 1.6 + Math.random() * 3; if (Math.random() < 0.6) this.side *= -1; this.want = 4.2 + Math.random() * 2.4; } { const seen = wrapPi(Math.atan2(-this.dx, -this.dz) - ((P as any).view ?? P.yaw)); if (Math.abs(seen) > 1.6) { this.side = Math.sign(seen); this.cool = Math.max(this.cool, 0.35); /* it comes round to where he can see it before it tries anything */ } }
        const ux = this.dx / (this.d || 1), uz = this.dz / (this.d || 1), rad = clamp((this.d - this.want) * 0.55, -1, 1), tan = (1 - Math.abs(rad) * 0.75) * this.side, wx = ux * rad + uz * tan, wz = uz * rad - ux * tan, L = Math.hypot(wx, wz) || 1, v = this.d > 9 ? 6.4 : this.d > this.want + 1.8 ? 4.4 : this.d < 2.6 ? 3.2 : 1.7; this.sp = damp(this.sp, v, 4, dt); spin = this.turn(Math.atan2(wx, wz), 5.5, dt); const c = Math.max(0.15, Math.cos(wrapPi(Math.atan2(wx, wz) - this.yaw))); vx = Math.sin(this.yaw) * this.sp * c; vz = Math.cos(this.yaw) * this.sp * c; void L;
        if (this.cool <= 0 && P.alive && turns.ask(this, g.time)) { if (this.d < 2.3) { this.go('bite'); this.bit = false; b.play('bite', { fade: 0.1, speed: 1.35 }); this.tell('skulk_growl'); } else if (this.d < 7.4) { this.go('crouch'); b.play('lunge', { fade: 0.14, speed: 1.3 }); this.tell('skulk_growl'); } else this.cool = 0.3; } break;
      }
      case 'crouch': spin = this.turn(this.yaw + this.a, 7, dt); if (b.t >= 0.70) { const T = 0.62 / 1.75, L = clamp(this.d + 0.5, 2.2, 6.6); this.lx = Math.sin(this.yaw); this.lz = Math.cos(this.yaw); this.lv = L / T; b.act!.timeScale = 1.75; this.bit = false; this.go('leap'); g.audio.sfx('skulk_bite', { pos: this.pos }); lunge(g.fx, () => b.worldPos('chest', V()), V(this.lx, 0.12, this.lz).normalize(), L * 0.8, 0.36, this.pos.clone()); } break;
      case 'leap': brave = true; vx = this.lx * this.lv; vz = this.lz * this.lv; if (!this.bit && this.t > 0.07) { const r = this.strike(1.45, 1.2, 11); if (r) { this.bit = true; if (r === 'perfect') { this.tumble(); break; } if (r === 'hit') this.lv *= 0.22; /* it runs into him and comes down where he stood */ } } if (b.t >= 1.36) { this.go('land'); b.act!.timeScale = 1.6; g.fx.dust({ p: this.pos.clone(), r: 0.35, n: 6, size: 0.2, life: 0.8 }); this.sp = this.lv * 0.3; } break;
      case 'land': brave = true; this.sp = damp(this.sp, 0, 7, dt); vx = this.lx * this.sp; vz = this.lz * this.sp; if (b.t > 2.35 || b.done) this.calm(1.4, 3.2); break;
      case 'bite': { const T = b.t; if (T < 0.42) spin = this.turn(this.yaw + this.a, 6, dt); brave = true; if (T > 0.36 && T < 0.62) { vx = Math.sin(this.yaw) * 3.4; vz = Math.cos(this.yaw) * 3.4; } if (T > 0.50 && !this.bit) { this.bit = true; g.audio.sfx('skulk_bite', { pos: this.pos }); if (this.strike(1.95, 0.75, 8) === 'perfect') { this.tumble(); break; } } if (T > 1.35 || b.done) this.calm(1.0, 2.6); break; }
      case 'hurt': if (this.t > 0.52) this.calm(0.5, 1.6); break;
      case 'thrown': if (this.t > 1.16) this.calm(0.9, 2.2); break;
      case 'dead': b.look.at = null; this.fading(dt, 0.55, 0.95, (k) => { b.glow.dissolve.value = k; b.eye.value = (1 - k) * 0.4; b.heart.value = 0; }); break;
    }
    if (this.alive || Math.abs(this.kx) + Math.abs(this.kz) > 0.1) this.step(dt, vx, vz, brave); if (this.st === 'prowl') this.gait(Math.hypot(this.vx, this.vz), spin); if (this.alive) this.scorch(dt);
    this.bank = damp(this.bank, clamp(-spin * Math.hypot(this.vx, this.vz) * 0.014, -0.35, 0.35), 8, dt); const s = Math.sin(this.yaw) * 0.6, c = Math.cos(this.yaw) * 0.6, W = g.world, h1 = W.ground(this.pos.x + s, this.pos.z + c, this.pos.y), h0 = W.ground(this.pos.x - s, this.pos.z - c, this.pos.y); if (Math.abs(h1 - h0) < 1.4) this.pitch = damp(this.pitch, Math.atan2(h0 - h1, 1.2), 9, dt); this.place(); b.look.w = this.st === 'prowl' || this.st === 'crouch' ? 1 : 0.25; b.eye.value = this.alive ? damp(b.eye.value, this.st === 'crouch' || (this.st === 'bite' && b.t < 0.5) ? 3.2 : 1.1, 12, dt) : b.eye.value; b.update(dt);
  }
  private calm(a: number, z: number) { this.cool = a + Math.random() * (z - a); turns.end(this); this.go('prowl'); this.sp = 0.6; if (Math.random() < 0.5) this.side *= -1; }
  /** he was not there when it landed */
  private tumble() { this.b.play('thrown', { fade: 0.05, speed: 1.6 }); this.go('thrown'); this.kx = this.lx * 9; this.kz = this.lz * 9; turns.end(this); }
  hurt(h: Hit) {
    if (!this.alive || this.delay > 0) return false; const g = this.g, b = this.b; this.hp -= h.dmg; this.sore = 0; b.glow.flash.value = 1; this.shoved(h); turns.end(this); if (this.st === 'wait') return false;
    if (this.hp <= 0) { b.play('death', { fade: 0.05, speed: 1.9 }); this.shoved(h, 1.5); this.end(); return true; }
    g.audio.sfx('skulk_yelp', { pos: this.pos, rate: 0.95 + Math.random() * 0.15 }); const big = (h.knock ?? 0) > 1.6 || h.kind !== 'light'; if (h.kind !== 'light' || this.st !== 'leap') { b.play(big ? 'thrown' : 'hurt', { fade: 0.04, speed: big ? 2 : 2.1 }); this.go(big ? 'thrown' : 'hurt'); this.targetable = true; } return true;
  }
  remove() { if (this.out) return; this.out = true; if (this.b.root.parent) this.b.remove(); if (!pool.includes(this.b)) pool.push(this.b); turns.end(this); this.gone = true; }
}
