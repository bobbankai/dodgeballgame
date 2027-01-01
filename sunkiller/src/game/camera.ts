// The camera behind him. It follows with a little lag, keeps the thing he fights in the picture, never goes through a wall,
// and takes over from a cutscene without a cut.
import * as THREE from 'three/webgpu';
import { G } from '../render/globals';
import type { IGame, World } from './types';
import type { Player } from './player';
import { clamp, damp, ease, lerp, noise1, rad, thud, wrapPi } from '../core/math';

const V = () => new THREE.Vector3(), v0 = V(), v1 = V(), v2 = V(), q0 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export class Rig {
  /** where it looks, seen from above (radians, 0 = +z) */ yaw = 0; /** + looks down */ pitch = 0.16; dist = 4.2; fov = 50; private piv = V(); private d = 4.2; private first = true; private from: { p: THREE.Vector3; q: THREE.Quaternion; f: number; t: number; dur: number } | null = null; private free = 9; private shakes: { a: number; t: number; d: number; n: number }[] = []; private kn = 0; private st = 0; private sideK = 0;
  /** a place may ask for more room, or a different height */ far = 1; lift = 0; /** how high above his feet it hangs from: lower for a child */ eye = 1.42; /** pulls the eye towards something worth seeing */ hint: { p: THREE.Vector3; w: number; until: number } | null = null; private t = 0; private wob = 0; /** looking up past him at something huge */ private tilt = 0; private rise = 0.3;
  constructor(public g: IGame, public p: Player) {}
  /** stand right behind him, now */
  snap(yaw = this.p.yaw) { this.yaw = yaw; this.pitch = 0.16; this.first = true; this.from = null; this.d = this.dist; this.tilt = 0; }
  /** ease over from wherever the camera is */
  take(dur = 1.0, yaw?: number) { const c = this.g.stage.cam; this.from = { p: c.position.clone(), q: c.quaternion.clone(), f: c.fov, t: 0, dur }; if (yaw !== undefined) this.yaw = yaw; else { c.getWorldDirection(v0); this.yaw = Math.atan2(v0.x, v0.z); } this.pitch = 0.16; this.first = true; }
  kick(a: number, at?: THREE.Vector3) { const k = at ? clamp(1.2 - at.distanceTo(this.p.pos) / 40, 0.05, 1) : 1; this.shakes.push({ a: a * k * this.g.data.settings.shake, t: 0, d: 0.28 + 0.22 * Math.min(3, a), n: this.kn++ }); if (this.shakes.length > 6) this.shakes.shift(); }
  look(p: THREE.Vector3, sec = 2, w = 0.8) { this.hint = { p: p.clone(), w, until: this.t + sec }; }
  /** something the size of a house is in the fight: the eye drops low behind him and looks up, so that his boots and its head are both in the picture */
  private giant(dt: number) { let B: any = null, bd = 48; for (const f of (this.g as any).foes) if (f.boss && f.alive && f.height > 6 && !f.gone) { const d = Math.hypot(f.pos.x - this.p.pos.x, f.pos.z - this.p.pos.z); if (d < bd) { bd = d; B = f; } } if (!B) return null;
    if (B.crown) B.crown(v0); else v0.set(B.pos.x, B.pos.y + B.height, B.pos.z); const to = Math.atan2(v0.x - this.p.pos.x, v0.z - this.p.pos.z), D = Math.hypot(v0.x - this.p.pos.x, v0.z - this.p.pos.z), want = 5.9, low = 0.72, feet = Math.atan2(low, want), up = clamp(Math.atan2(v0.y + 1.6 - this.p.pos.y - low, D * 0.9 + want), 0.05, 0.92); this.rise = damp(this.rise, up, 2.6, dt);
    return { to, want, lift: 1.22, pitch: -0.085, fov: clamp((((this.rise + feet) / 0.86) * 180) / Math.PI, 50, 67), tilt: (this.rise - feet) / 2 - 0.085 }; }
  update(dt: number) {
    const g = this.g, p = this.p, S = g.data.settings, cam = g.stage.cam, inp = g.input, T = p.target, sp = Math.hypot(p.vel.x, p.vel.z); this.t += dt; let lx = p.locked ? 0 : inp.look.x * S.sens, ly = p.locked ? 0 : inp.look.y * S.sens * (S.invert ? -1 : 1); this.free = Math.abs(lx) + Math.abs(ly) > 1e-4 ? 0 : this.free + dt;
    let want = this.dist, pit = this.pitch, lift = this.eye, fov = this.fov; const tall = T ? T.height : 0, big = this.giant(dt); if (!big) this.rise = 0.3;
    if (T) { // both in the picture: him low, it high
      if (T.view) T.view(v0); else T.aim(v0); const dx = v0.x - p.pos.x, dz = v0.z - p.pos.z, D = Math.hypot(dx, dz), to = Math.atan2(dx, dz), off = wrapPi(to - this.yaw); this.sideK = damp(this.sideK, Math.abs(off) < 0.5 ? this.sideK : Math.sign(off), 2, dt); this.yaw += clamp(off, -1, 1) * (1 - Math.exp(-(D < 2.5 ? 2.2 : 5.0) * dt)) + lx * 0.35;
      const up = Math.atan2(v0.y + tall * 0.1 - p.pos.y - 1.3, Math.max(D, 4)); pit = clamp(0.22 - up * 0.62, tall > 6 ? -0.42 : -0.05, 0.42); this.pitch = damp(this.pitch, pit, 3.5, dt); want = tall > 6 ? 5.6 + Math.min(3.2, tall * 0.16) : 4.7 + clamp(D * 0.10, 0, 1.2); fov = tall > 6 ? 58 : 52; lift = tall > 6 ? 1.25 : 1.4;
    } else if (big) { // not locked on: it still turns the head towards the thing, unless the player is steering
      this.yaw -= lx; this.pitch = clamp(this.pitch + ly, -0.45, 0.8); const off = wrapPi(big.to - this.yaw), k = clamp((this.free - (inp.mode === 'touch' ? 0.25 : 0.7)) * 1.5) * (inp.mode === 'touch' ? 1.9 : 1.5); this.yaw += clamp(off, -0.9, 0.9) * (1 - Math.exp(-k * dt)); if (this.free > 0.7) this.pitch = damp(this.pitch, big.pitch, 2.2, dt); want = big.want; fov = big.fov; lift = big.lift;
    } else {
      this.yaw -= lx; this.pitch = clamp(this.pitch + ly, -0.55, 1.05); const mv = Math.atan2(p.vel.x, p.vel.z);
      if (sp > 1 && this.free > (inp.mode === 'touch' ? 0.45 : 1.1)) { const d = wrapPi(mv - this.yaw); if (Math.abs(d) < 2.5) this.yaw += Math.sin(d) * (1 - Math.exp(-(inp.mode === 'touch' ? 1.5 : 0.85) * dt)) * Math.min(1, sp / 4); this.pitch = damp(this.pitch, 0.15 + this.lift, 0.7, dt); }
      if (this.hint) { if (this.t > this.hint.until || this.free < 0.1) this.hint = null; else { v0.copy(this.hint.p).sub(p.pos); this.yaw += wrapPi(Math.atan2(v0.x, v0.z) - this.yaw) * (1 - Math.exp(-2.4 * this.hint.w * dt)); this.pitch = damp(this.pitch, clamp(0.12 - Math.atan2(v0.y - 1.4, Math.hypot(v0.x, v0.z)) * 0.7, -0.5, 0.6), 2, dt); } }
      const run = clamp((sp - 4.4) / 0.9); want += run * 0.55 + (p.fighting ? 0.5 : 0); fov += run * 4;
    }
    if (big && T && tall > 6) { this.pitch = damp(this.pitch, big.pitch, 3, dt); want = big.want; fov = big.fov; lift = big.lift; } const seen = big ? clamp(1 - Math.abs(wrapPi(big.to - this.yaw)) / 1.1) : 0; this.tilt = damp(this.tilt, big ? big.tilt * Math.min(1, seen * 1.6) : 0, 2.8, dt);
    want *= this.far; if (p.state === 'charge') { want *= 0.78; fov -= 5; lift += 0.08; } p.view = this.yaw;
    // the point it hangs from trails behind him a little
    v1.copy(p.pos); v1.y += lift; if (this.first) { this.piv.copy(v1); this.d = want; this.first = false; } const lag = 1 - Math.exp(-13 * dt), lagY = 1 - Math.exp(-7 * dt); this.piv.x += (v1.x - this.piv.x) * lag; this.piv.z += (v1.z - this.piv.z) * lag; this.piv.y += (v1.y - this.piv.y) * lagY;
    const cp = Math.cos(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), side = p.state === 'charge' ? -0.42 : big ? -1.15 * Math.min(1, seen * 1.6) : T ? -0.35 : -0.10; this.wob = damp(this.wob, side, 5, dt); const pv = v2.set(this.piv.x + cy * this.wob * -1, this.piv.y, this.piv.z + sy * this.wob); v0.set(pv.x - sy * cp * want, pv.y + Math.sin(this.pitch) * want, pv.z - cy * cp * want);
    const k = this.g.world.clear ? this.g.world.clear(pv, v0) : 1, dd = Math.max(0.9, want * k); this.d = dd < this.d ? damp(this.d, dd, 26, dt) : damp(this.d, dd, 3.2, dt); v0.set(pv.x - sy * cp * this.d, pv.y + Math.sin(this.pitch) * this.d, pv.z - cy * cp * this.d); const gy = this.g.world.ground(v0.x, v0.z, v0.y); if (Number.isFinite(gy) && gy > -1e5 && v0.y < gy + 0.25) v0.y = gy + 0.25;
    cam.position.copy(v0); cam.up.copy(UP); v1.set(pv.x + sy * 4, pv.y - Math.tan(this.pitch) * 4 * 0.92, pv.z + cy * 4); cam.lookAt(v1); if (this.tilt > 1e-4) cam.rotateX(this.tilt);
    this.st += dt; let sx = 0, sY = 0, sr = 0; for (const s of this.shakes) { s.t += dt; const z = thud(s.t, s.d, s.a > 1.2 ? 14 : 18, s.n); sx += z[0] * s.a * 0.62; sY += z[1] * s.a * 0.62; sr += z[2] * s.a * 0.5; } this.shakes = this.shakes.filter((s) => s.t < s.d); sx += noise1(this.st * 0.4, 1) * 0.05; sY += noise1(this.st * 0.46, 2) * 0.05; cam.rotateZ(sr * 0.022); cam.rotateY(sx * 0.03); cam.rotateX(sY * 0.03);
    if (this.from) { const F = this.from; F.t += dt; const u = ease('io', clamp(F.t / F.dur)); cam.position.lerpVectors(F.p, cam.position, u); q0.copy(cam.quaternion); cam.quaternion.slerpQuaternions(F.q, q0, u); fov = lerp(F.f, fov, u); if (u >= 1) this.from = null; cam.fov = fov; } else cam.fov = cam.fov > 90 || cam.fov < 25 ? fov : damp(cam.fov, fov, 4, dt); const asp = cam.aspect; if (asp < 0.8) cam.fov = Math.min(82, cam.fov * 1.0 + (0.8 - asp) * 40); cam.near = 0.08; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    G.peek.value.set(p.pos.x, p.pos.y + 1.05, p.pos.z, 1); G.clearing.value = 1; g.stage.focus.set(p.pos.x, p.pos.y + 0.8, p.pos.z); g.stage.shadowAhead = 0.6; void rad;
  }
}
/** how far a sight line runs before the place gets in the way */
export type Clear = NonNullable<World['clear']>;
