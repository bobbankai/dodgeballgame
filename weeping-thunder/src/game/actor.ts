// Anyone who can be struck: health, poise, being thrown, falling, breaking. Attacks are little scripts that wait on time.
import * as THREE from 'three/webgpu'; import type { Game } from './game'; import { Figure } from '../chars/figure'; import { CLIPS } from '../anim/animator';
export type Hit = { src: Actor; dmg: number; post: number; dir: THREE.Vector3; kb?: number; lift?: number; kind?: 'light' | 'heavy' | 'launch' | 'form' | 'ult' | 'requiem' | 'shot'; stop?: number; at?: THREE.Vector3; unblock?: boolean; c?: number };
export type Body = { root: THREE.Object3D; cu: any; height: number; anim: any; look: THREE.Vector3 | null; lookW: number; held: Record<string, THREE.Object3D>; update(dt: number, t: number, d?: number): void; at(n: string, o?: THREE.Vector3): THREE.Vector3; hit(d: THREE.Vector3, k?: number): void; setFace(n: string): void; snap(): void; show(v: boolean): void; bone(n: string): THREE.Object3D };
export type Script = Generator<number | (() => boolean), void, void>;
export const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(); export const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt)); export const rnd = (a: number, b: number) => a + Math.random() * (b - a); export const pick = <T,>(a: T[]) => a[Math.random() * a.length | 0];
export class Actor {
  pos: THREE.Vector3; vel = new THREE.Vector3(); yaw = 0; hp = 100; max = 100; post = 0; postMax = 60; r = .42; tall = 1.7; mass = 1; state = 'idle'; st = 0; dead = false; gone = false; air = false; inv = 0; armor = false; broken = false; gravity = 24; team = 1; name = ''; ts = 1; script: Script | null = null; private wait: number | (() => boolean) = 0; floatY = 0; hover = false; private under: number | null = null; hurtT = 0; noPush = false; ghosty = 0; stunT = 0; lastHit = 0; fade = 0; fixedY: number | null = null;
  constructor(public g: Game, public fig: Body) { this.pos = fig.root.position; this.tall = fig.height; g.scene.add(fig.root); }
  get anim(): Figure['anim'] { return this.fig.anim; }
  set(s: string) { this.state = s; this.st = 0; }
  play(n: string, o: any = {}) { this.anim.play(n, { restart: true, fade: .1, ...o }); return CLIPS[n]; }
  /** Run a script; anything that interrupts it simply drops it. */
  run(s: Script | null) { this.script = s; this.wait = 0; if (!s) this.onStop(); } onStop() {}
  protected step(dt: number) { if (!this.script) return; if (typeof this.wait === 'number') { this.wait -= dt; if (this.wait > 0) return; } else if (!this.wait()) return; const s = this.script, r = s.next(); if (this.script !== s) return; if (r.done) { this.script = null; this.wait = 0; this.onStop(); } else this.wait = r.value as number | (() => boolean); }
  dirTo(p: THREE.Vector3, o = tmp) { o.copy(p).sub(this.pos); o.y = 0; const l = o.length(); return l > 1e-4 ? o.multiplyScalar(1 / l) : o.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  dist(a: { pos: THREE.Vector3 }) { return Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z); }
  fwd(o = new THREE.Vector3()) { return o.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  face(p: THREE.Vector3, k = 0, dt = 0) { const y = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); this.yaw = k ? this.yaw + wrapA(y - this.yaw) * (1 - Math.exp(-k * dt)) : y; }
  mid(o = new THREE.Vector3()) { return o.copy(this.pos).setY(this.pos.y + this.tall * .56); }
  /** The ground below: where rings, marks and the hero belong, however high somebody floats. */
  get foot() { return this.hover && this.under !== null ? this.under : this.pos.y; }
  /** Physics common to everyone. */
  physics(dt: number) {
    const P = this.g.place; if (this.hover) { if (this.vel.x || this.vel.z) this.shift(this.vel.x * dt, this.vel.z * dt); /* the ground lookup only knows what is near the height it is asked about, so whoever floats asks for the ground itself, and remembers it */ const h = this.fixedY ?? (P ? P.height(this.pos.x, this.pos.z) : 0); if (h !== null) this.under = P && this.fixedY === null ? P.smooth(this.pos.x, this.pos.z, h) : h; this.pos.y = damp(this.pos.y, (this.under ?? this.pos.y - this.floatY) + this.floatY, 6, dt); this.vel.multiplyScalar(Math.exp(-4 * dt)); return; }
    if (this.air) { this.vel.y -= this.gravity * dt; this.pos.y += this.vel.y * dt; this.shift(this.vel.x * dt, this.vel.z * dt); const h = this.floor(); if (this.pos.y <= h && this.vel.y <= 0) { this.pos.y = h; this.air = false; const vy = this.vel.y; this.vel.y = 0; this.land(vy); } } else { if (Math.abs(this.vel.x) + Math.abs(this.vel.z) > .01) this.shift(this.vel.x * dt, this.vel.z * dt); const u = P && this.fixedY === null ? P.height(this.pos.x, this.pos.z) : null; if (u !== null && this.pos.y - u > .78) { this.air = true; this.vel.y = 0; this.dropped(); return; } /* the ground is far below: fall, never hover */ if (u !== null && u - this.pos.y > .78) this.pos.y = u; const h = this.floor(); this.pos.y = damp(this.pos.y, h, 26, dt); const k = Math.exp(-dt * 7); this.vel.x *= k; this.vel.z *= k; }
  }
  floor() { if (this.fixedY !== null) return this.fixedY; const P = this.g.place; return P ? P.smooth(this.pos.x, this.pos.z, this.air ? P.height(this.pos.x, this.pos.z) ?? this.pos.y : this.pos.y) : 0; } land(_vy: number) {} dropped() {}
  shift(dx: number, dz: number) { const P = this.g.place; if (P) { if (this.air || this.hover) { const h = P.height(this.pos.x + dx, this.pos.z + dz); if (h !== null && (h < this.pos.y + .4)) { this.pos.x += dx; this.pos.z += dz; } else { const h1 = P.height(this.pos.x + dx, this.pos.z), h2 = P.height(this.pos.x, this.pos.z + dz); if (h1 !== null && h1 < this.pos.y + .4) this.pos.x += dx; else if (h2 !== null && h2 < this.pos.y + .4) this.pos.z += dz; } } else P.move(this.pos, dx, dz); } else { this.pos.x += dx; this.pos.z += dz; } this.g.confine(this); }
  hurt(_h: Hit): boolean { return false; }
  sync(dt: number, camD: number) { this.fig.root.rotation.y = this.yaw; const c = this.fig.cu; if (this.hurtT > 0) { this.hurtT -= dt; c.flash.value.w = Math.max(0, this.hurtT / .09) * (this.g.feel.soft ? .3 : .85); } else c.flash.value.w = 0; const W = (this.fig as any).weight; if (W) { const P = this.g.place; W.ground = P && !this.air && !this.hover && this.fixedY === null ? P.under : null; } this.fig.update(dt, this.g.time, camD); }
  update(_dt: number) {} dispose() { if (this.gone) return; this.gone = true; this.pos = this.pos.clone(); this.fig.root.removeFromParent(); (this.fig as any).free?.(); }
}
export function flash(a: Actor, c = 0xffffff, t = .09) { const f = a.fig.cu.flash.value, k = new THREE.Color(c); f.set(k.r * 1.4, k.g * 1.4, k.b * 1.4, 1); f.w = a.g.feel.soft ? .35 : 1; a.hurtT = t; }
