// The Husk: what is left standing when the Hush has had everything else out of somebody. Slow, very tall, and all reach.
// It walks on motion capture (a tired, heavy walk); the blows are drawn by hand, because nobody has arms like that.
import { pound } from '../vfx/acts';
import * as THREE from 'three/webgpu';
import { Actor } from '../chars/actor';
import { loadGlb } from '../core/assets';
import type { Move } from '../anim/pose';
import { OutlineMaterial } from '../render/cel';
import type { Hit, IGame } from '../game/types';
import { Hushborn, spareBody, V, eyeLight, turns } from './hush';
import { clamp, damp, ease, lerp } from '../core/math';

const HANG = { L: ['c', 0.22, -0.52, 0.10, 'd/i', 'claw', 'bod'], R: ['c', 0.22, -0.52, 0.10, 'd/i', 'claw', 'bod'] } as const;
const still = (t: number, o: any = {}) => ({ t, p: [0, -0.05, 0], r: [8, 0, 0], c: [20, 0, 0], h: [-14, 0, 0], ...HANG, fl: [0.10, 0.10, 10], fr: [0.11, -0.12, 16], ...o });
/** one arm, right round, at the height of a chest. .95 the wind-up is over, 1.08-1.32 it bites */
export const SWEEP: Move = { alive: 0.5, drag: 0.055, keys: [still(0),
  { t: 0.62, p: [-0.03, -0.12, -0.10], r: [4, -30, -4], c: [6, -44, -10], h: [6, -4, 5], R: ['c', 0.58, 0.10, -0.38, 'ob/d', 'spread', 'bou'], L: ['c', 0.34, -0.26, 0.34, 'fd/i', 'claw', 'dob'], fl: [0.12, 0.26, 4], fr: [0.16, -0.26, 40, 0, 10] },
  { t: 0.97, p: [-0.05, -0.16, -0.13], r: [4, -36, -5], c: [4, -54, -13], h: [8, -8, 7], R: ['c', 0.60, 0.14, -0.44, 'ob/d', 'spread', 'bou'], L: ['c', 0.36, -0.22, 0.36, 'fd/i', 'claw', 'dob'], fl: [0.12, 0.26, 4], fr: [0.16, -0.26, 40, 0, 16] },
  { t: 1.20, e: 'fast', p: [0.02, -0.24, 0.12], r: [16, 14, 2], c: [26, 22, 6], h: [-10, 4, 0], R: ['c', 0.20, -0.36, 0.60, 'f/i', 'claw', 'ob'], L: ['c', 0.40, -0.34, -0.10, 'ob/d', 'claw', 'bou'], fl: [0.13, 0.34, 8], fr: [0.16, -0.26, 30, 0, 34] },
  { t: 1.38, e: 'fast', p: [0.06, -0.26, 0.15], r: [16, 40, 6], c: [24, 60, 12], h: [-6, 14, 4], R: ['c', -0.30, -0.26, 0.46, 'fi/d', 'claw', 'ob'], L: ['c', 0.44, -0.20, -0.30, 'b/d', 'claw', 'bou'], fl: [0.13, 0.34, 8], fr: [0.17, -0.18, 14, 0, 40] },
  { t: 1.85, p: [0.04, -0.20, 0.08], r: [14, 28, 4], c: [26, 40, 6], h: [-10, 6, 0], R: ['c', -0.06, -0.44, 0.34, 'fd/i', 'claw', 'ob'], L: ['c', 0.32, -0.44, -0.10, 'bd/i', 'claw', 'bou'], fl: [0.13, 0.30, 8], fr: [0.16, -0.10, 14] }, still(2.7)] };
/** both arms over its head, and then the ground. 1.30 it lands */
export const SLAM: Move = { alive: 0.5, drag: 0.05, keys: [still(0),
  { t: 0.36, L: ['c', 0.30, -0.10, 0.26, 'fu/i', 'relax', 'bod'], R: ['c', 0.30, -0.10, 0.26, 'fu/i', 'relax', 'bod'] },
  { t: 0.70, p: [0, -0.02, -0.10], r: [-10, 0, 0], c: [-20, 0, 0], h: [-6, 0, 0], L: ['c', 0.22, 0.62, -0.04, 'ub/f', 'spread', 'of'], R: ['c', 0.22, 0.62, -0.04, 'ub/f', 'spread', 'of'], fl: [0.12, 0.14, 8], fr: [0.14, -0.20, 24] },
  { t: 1.08, p: [0, 0.03, -0.15], r: [-14, 0, 0], c: [-30, 0, 0], h: [10, 0, 0], L: ['c', 0.17, 0.70, -0.20, 'ub/f', 'claw', 'of'], R: ['c', 0.17, 0.70, -0.20, 'ub/f', 'claw', 'of'], fl: [0.12, 0.14, 8, 0, 14], fr: [0.14, -0.20, 24, 0, 20] },
  { t: 1.20, e: 'lin', L: ['c', 0.18, 0.44, 0.40, 'fu/f', 'claw', 'of'], R: ['c', 0.18, 0.44, 0.40, 'fu/f', 'claw', 'of'] },
  { t: 1.30, e: 'fast', p: [0, -0.40, 0.20], r: [34, 0, 0], c: [42, 0, 0], h: [-24, 0, 0], L: ['w', 0.20, 0.07, 0.98, 'f/d', 'spread', 'ou'], R: ['w', 0.20, 0.07, 0.98, 'f/d', 'spread', 'ou'], fl: [0.14, 0.30, 10], fr: [0.17, -0.24, 26, 0, 30] },
  { t: 2.05, p: [0, -0.42, 0.18], r: [36, 0, 0], c: [44, 0, 0], h: [-16, 0, 0], L: ['w', 0.20, 0.06, 0.96, 'f/d', 'claw', 'ou'], R: ['w', 0.20, 0.06, 0.96, 'f/d', 'claw', 'ou'], fl: [0.14, 0.30, 10], fr: [0.17, -0.24, 26, 0, 30] },
  { t: 2.55, p: [0, -0.24, 0.05], r: [22, 0, 0], c: [34, 0, 0], h: [-14, 0, 0], L: ['c', 0.24, -0.44, 0.34, 'fd/i', 'claw', 'bod'], R: ['c', 0.24, -0.44, 0.34, 'fd/i', 'claw', 'bod'], fl: [0.12, 0.20, 10], fr: [0.14, -0.18, 20] }, still(3.2)] };
/** hit hard enough to forget what it was doing */
export const REEL: Move = { alive: 0.4, drag: 0.05, keys: [still(0),
  { t: 0.14, e: 'fast', p: [-0.05, -0.12, -0.18], r: [-16, 14, 8], c: [-26, 22, 12], h: [-26, 10, 10], L: ['c', 0.52, -0.06, 0.28, 'of/d', 'spread', 'ob'], R: ['c', 0.50, -0.20, 0.34, 'of/d', 'spread', 'ob'], fl: [0.12, 0.10, 10, 0, -14], fr: [0.13, -0.34, 20] },
  { t: 0.62, p: [0.03, -0.20, -0.20], r: [18, -8, -5], c: [36, -10, -6], h: [10, 4, 0], L: ['c', 0.30, -0.44, 0.30, 'd/i', 'claw', 'bod'], R: ['c', 0.30, -0.46, 0.22, 'd/i', 'claw', 'bod'], fl: [0.13, -0.18, 14], fr: [0.14, -0.40, 22] }, still(1.35, { p: [0, -0.05, -0.16], fl: [0.10, -0.06, 10], fr: [0.11, -0.28, 16] })] };
/** knees, hands, and then for the first time in years it looks up */
export const FALL: Move = { alive: 0.3, drag: 0.05, keys: [still(0),
  { t: 0.14, e: 'fast', p: [0, -0.10, -0.14], r: [-18, -10, -6], c: [-30, -14, -8], h: [-30, 0, 0], L: ['c', 0.50, 0.10, 0.20, 'of/d', 'spread', 'ob'], R: ['c', 0.54, 0.00, 0.20, 'of/d', 'spread', 'ob'], fl: [0.12, 0.10, 10], fr: [0.13, -0.18, 20] },
  { t: 0.66, p: [0, -0.44, -0.06], r: [6, 0, 0], c: [26, 0, 0], h: [22, 0, 0], L: ['c', 0.24, -0.50, 0.12, 'd/i', 'relax', 'bod'], R: ['c', 0.24, -0.50, 0.12, 'd/i', 'relax', 'bod'], fl: [0.12, -0.38, 6, 0, 66], fr: [0.12, -0.44, 6, 0, 66] },
  { t: 1.05, p: [0, -0.50, -0.04], r: [8, 0, 0], c: [30, 0, 0], h: [26, 0, 0], L: ['c', 0.22, -0.52, 0.14, 'd/f', 'relax', 'bod'], R: ['c', 0.22, -0.52, 0.14, 'd/f', 'relax', 'bod'], fl: [0.12, -0.40, 6, 0, 68], fr: [0.12, -0.46, 6, 0, 68] },
  { t: 1.75, p: [0, -0.49, -0.05], r: [-2, 0, 0], c: [-8, 0, 0], h: [-34, 0, 0], L: ['c', 0.28, -0.46, 0.22, 'fd/u', 'open', 'bod'], R: ['c', 0.28, -0.46, 0.22, 'fd/u', 'open', 'bod'], fl: [0.12, -0.40, 6, 0, 68], fr: [0.12, -0.46, 6, 0, 68] },
  { t: 2.6, p: [0, -0.49, -0.05], r: [-3, 0, 0], c: [-10, 0, 0], h: [-38, 0, 0], L: ['c', 0.28, -0.46, 0.22, 'fd/u', 'open', 'bod'], R: ['c', 0.28, -0.46, 0.22, 'fd/u', 'open', 'bod'], fl: [0.12, -0.40, 6, 0, 68], fr: [0.12, -0.46, 6, 0, 68] }] };
/** the hands come out of the ground first. DIG is how deep it is at each moment */
export const CLIMB: Move = { alive: 0.4, drag: 0.05, step: false, keys: [
  { t: 0, p: [0, 0, 0], r: [0, 0, 0], c: [-6, 0, 0], h: [16, 0, 0], L: ['c', 0.20, 0.74, 0.06, 'u/f', 'claw', 'ob'], R: ['c', 0.18, 0.50, 0.10, 'u/f', 'claw', 'ob'], fl: [0.08, 0, 5], fr: [0.08, -0.05, 5] },
  { t: 0.45, L: ['c', 0.26, 0.76, 0.12, 'u/f', 'spread', 'ob'], R: ['c', 0.22, 0.74, 0.08, 'u/f', 'spread', 'ob'], h: [10, 0, 0] },
  { t: 0.85, e: 'fast', c: [4, 0, 0], h: [-14, 0, 0], L: ['c', 0.46, 0.18, 0.40, 'f/d', 'claw', 'ou'], R: ['c', 0.44, 0.22, 0.36, 'f/d', 'claw', 'ou'] },
  { t: 1.35, r: [16, 0, 0], c: [30, 0, 0], h: [-28, 0, 0], L: ['c', 0.42, -0.42, 0.34, 'f/d', 'spread', 'ou'], R: ['c', 0.42, -0.40, 0.34, 'f/d', 'spread', 'ou'], fl: [0.12, 0.10, 10], fr: [0.12, -0.12, 16] },
  { t: 1.80, p: [0, -0.26, 0.02], r: [26, 0, 0], c: [40, 0, 0], h: [-30, 0, 0], L: ['c', 0.34, -0.50, 0.26, 'fd/d', 'claw', 'ob'], R: ['c', 0.34, -0.50, 0.26, 'fd/d', 'claw', 'ob'], fl: [0.12, 0.10, 10], fr: [0.12, -0.12, 16] },
  { t: 2.35, p: [0, -0.02, -0.02], r: [2, 0, 0], c: [2, 6, 0], h: [-6, 8, 10], ...HANG, fl: [0.10, 0.10, 10], fr: [0.11, -0.12, 16] } as any, still(3.0)] };
const DIG = (t: number) => (t < 0.45 ? lerp(4.9, 3.95, ease('out3', t / 0.45)) : t < 0.85 ? lerp(3.95, 2.7, ease('io', (t - 0.45) / 0.4)) : lerp(2.7, 0, ease('io', clamp((t - 0.85) / 0.9))));

interface Body { a: Actor; eye: ReturnType<typeof eyeLight> } const pool: Body[] = []; export const husks = pool;
export async function stockHusks(n: number) { const need: Promise<void>[] = []; for (let i = pool.length; i < n; i++) need.push(loadGlb('chars/husk.glb').then((g) => { const a = new Actor(g, { name: 'Husk', walk: true, outline: 0, mats: { body: { kind: 'giant', vc: true, detail: 0.3, rim: 1.1 } } }), eye = eyeLight(); a.model.traverse((o: any) => { if (o.isMesh && o.name === 'eyes') { o.material = eye.m; o.frustumCulled = o.castShadow = false; } }); for (const x of a.skins.slice()) if (x.name === 'body') { const m = x.clone(false) as any; m.material = new OutlineMaterial({ glow: a.glow, width: 1.6, data: false } as any); m.castShadow = m.receiveShadow = m.frustumCulled = false; m.bind((x as any).skeleton, (x as any).bindMatrix); x.parent!.add(m); a.ink.push(m); } a.loco.fwd = ['HeavyWalk']; a.loco.back = []; a.loco.idle = 'Zombie_Idle'; a.look.speed = 3; a.breath = 2.2; pool.push({ a, eye }); })); await Promise.all(need); }

export class Husk extends Hushborn {
  b: Body; act: Actor; glow; private did = false; private v = 0; private poise = 0; private from = V(); private slot = 0;
  constructor(g: IGame, x: number, z: number, o: { delay?: number; hp?: number; yaw?: number } = {}) {
    super(g); this.name = 'Husk'; this.radius = 0.62; this.height = 3.0; this.hp = this.max = o.hp ?? 8.5; const b = spareBody(g, Husk, pool); if (!b) throw new Error('no husk in stock'); this.b = b; this.act = b.a; this.glow = b.a.glow; this.pos.set(x, g.player.pos.y, z); this.ground0(); this.see(); this.yaw = o.yaw ?? Math.atan2(this.dx, this.dz); this.delay = o.delay ?? 0; this.glow.dissolve.value = 0; this.glow.flash.value = 0; b.eye.k.value = 1; this.targetable = false; this.act.anim.clear(); this.act.loco.speed = 0;
  }
  eyes(o: THREE.Vector3) { return this.act.worldPos('head', o, V(0, 0.11, 0.1)); }
  protected skins() { return this.act.skins.filter((m) => m.name === 'body'); } protected spine() { return ['handL', 'lowerArmL', 'upperChest', 'head', 'upperChest', 'hips', 'lowerLegR', 'footR'].map((n) => this.act.worldPos(n, V())); }
  aim(o: THREE.Vector3) { return this.act.worldPos('upperChest', o).setY(Math.min(this.act.worldPos('upperChest', o).y, this.pos.y + 1.75)); }
  /** its long arms can be cut as well */
  touch(p: THREE.Vector3, r: number) { if (super.touch(p, r)) return 'body'; for (const n of ['lowerArmL', 'lowerArmR', 'handL', 'handR']) if (this.act.worldPos(n, this.from).distanceTo(p) < r + 0.16) return 'arm'; return null; }
  update(dt: number) {
    const g = this.g, A = this.act, P = g.player; if (this.waits(dt, 0.9)) return; this.t += dt; this.sore += dt; this.poise = Math.max(0, this.poise - dt * 0.7); this.see(); this.glow.flash.value = Math.max(0, this.glow.flash.value - dt * 7); let v = 0, dig = 0; A.look.at = this.alive && P.alive ? P.actor.worldPos('head', V()) : null; A.look.w = 0.9; A.look.chest = 0.1;
    switch (this.st) {
      case 'wait': this.go('rise'); A.addTo(g.stage.scene); A.show(true); A.play(CLIMB, { fade: 0 }); this.arrive(0.9); dig = 4.9; g.audio.sfx('husk_moan', { pos: this.pos, delay: 0.7, rate: 0.9 }); break;
      case 'rise': dig = DIG(this.t); if (!this.did && this.t > 0.85) { this.did = true; g.shake(0.5, this.pos); g.fx.dust({ p: this.pos.clone(), r: 1.1, n: 8, size: 0.3, life: 1.1, dark: '#0c0c14', light: '#3b3c4c' }); } if (this.t > 1.3) this.targetable = true; if (this.t > 2.5) { this.go('walk'); A.anim.free(0.5); this.cool = 0.5; } break;
      case 'walk': {
        this.cool -= dt * ((P as any).inLight ? 0.5 : 1); const far = this.d > 2.5; v = far ? (this.d > 8 ? 1.5 : 1.05) : 0; this.turn(this.yaw + this.a, 1.5, dt); if (Math.abs(this.a) > 1.1) v *= 0.3;
        if (this.cool <= 0 && P.alive && this.d < 3.5 && Math.abs(this.a) < 1.0 && turns.ask(this, g.time, 3)) { this.did = false; const slam = this.d < 2.9 && this.slot++ % 2 === 1; this.go(slam ? 'slam' : 'sweep'); A.play(slam ? SLAM : SWEEP, { fade: 0.18, speed: 1.0 }); this.tell('husk_moan', true); } break;
      }
      case 'sweep': { const T = this.t; if (T < 0.95) this.turn(this.yaw + this.a, 1.7, dt); if (T > 0.95 && T < 1.30) v = 1.6; if (!this.did && T >= 1.06) { this.did = true; g.audio.sfx('husk_swing', { pos: this.pos }); const s = Math.sin(this.yaw), c = Math.cos(this.yaw); g.fx.slash({ p: this.pos.clone().add(V(s * 0.5, 1.15, c * 0.5)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, this.yaw, 0, 'YXZ')), r: 2.8, w: 0.9, from: -1.9, to: 1.7, life: 0.34, color: '#4d5aa0', i: 0.55 }); g.fx.dust({ p: this.pos.clone().add(V(s * 2.0, 0.02, c * 2.0)), r: 0.6, n: 8, size: 0.2, life: 0.9, dir: V(c * -2.2, 0, s * 2.2) }); g.fx.blast(this.pos, 5, 0.4, 15); } if (T > 1.08 && T < 1.32 && !this.felt) { const r = this.strike(3.35, 1.45, 17, { heavy: true, knock: 3.6 }); if (r) { this.felt = true; if (r === 'perfect') this.reel(); } } if (T > 2.45) this.rest(0.7, 1.7); break; }
      case 'slam': { const T = this.t; if (T < 1.02) this.turn(this.yaw + this.a, 1.6, dt); if (!this.did && T >= 1.29) { this.did = true; const p = this.pos.clone().add(V(Math.sin(this.yaw) * 1.95, 0.05, Math.cos(this.yaw) * 1.95)); g.audio.sfx('mourner_slam', { pos: p, v: 0.7, rate: 1.35 }); g.shake(1.5, p); p.y = g.world.ground(p.x, p.z, p.y + 1); if (!Number.isFinite(p.y)) p.y = this.pos.y; pound(g.fx, p, 1.7, -1); const e = Math.hypot(P.pos.x - p.x, P.pos.z - p.z); if (e < 2.15 && P.hurt(24, this.pos, { heavy: true, knock: 4.6 }) === 'perfect') this.reel(); } if (T > 2.95) this.rest(0.9, 1.9); break; }
      case 'reel': if (this.t > 1.25) this.rest(0.3, 0.9); break;
      case 'dead': A.look.at = null; this.fading(dt, 1.75, 1.3, (k) => { this.glow.dissolve.value = k; this.b.eye.k.value = 0.9 * (1 - k); }); break;
    }
    if (this.t < 0.05) this.felt = false; this.v = damp(this.v, v, 5, dt); if (this.alive) { this.step(dt, Math.sin(this.yaw) * this.v, Math.cos(this.yaw) * this.v, this.st === 'sweep' || this.st === 'slam'); this.scorch(dt); } A.loco.speed = this.st === 'walk' ? Math.hypot(this.vx, this.vz) : 0; A.root.position.set(this.pos.x, this.pos.y - dig, this.pos.z); A.yaw = this.yaw; if (this.alive) this.b.eye.k.value = damp(this.b.eye.k.value, (this.st === 'sweep' || this.st === 'slam') && !this.did ? 3 : 1, 8, dt); A.update(dt);
  }
  private felt = false;
  private rest(a: number, z: number) { this.cool = a + Math.random() * (z - a); turns.end(this); this.go('walk'); this.act.anim.free(0.45); }
  private reel() { this.act.play(REEL, { fade: 0.07 }); this.go('reel'); turns.end(this); this.poise = 0; this.g.audio.sfx('husk_moan', { pos: this.pos, rate: 1.2 }); }
  hurt(h: Hit) {
    if (!this.alive || !this.targetable) return false; this.hp -= h.dmg; this.sore = 0; this.poise += h.dmg * (h.kind === 'light' ? 1 : 1.5); this.glow.flash.value = 1; this.shoved(h, 0.45);
    if (this.hp <= 0) { this.act.play(FALL, { fade: 0.08 }); this.end(24); this.g.audio.sfx('husk_die', { pos: this.pos }); return true; }
    if (this.poise > 3.6) this.reel(); else if (this.st === 'walk') this.cool = Math.min(this.cool, 0.8); return true;
  }
  remove() { if (this.out) return; this.out = true; if (this.act.root.parent) this.act.remove(); if (!pool.includes(this.b)) pool.push(this.b); turns.end(this); this.gone = true; }
}
