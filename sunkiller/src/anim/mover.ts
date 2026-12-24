// Moves a person over the ground the way a body with weight moves: speed builds and dies away, turns are curves, the body
// leans into them, a run ends in a braking step. Used by the hero, companions and everyone who walks in a scene.
import type { Actor } from '../chars/actor';
import { clamp, damp, wrapPi } from '../core/math';

export interface MoveOpts { /** seconds to reach the wanted speed */ quick?: number; /** facing this way whatever the travel (radians); otherwise the body faces where it goes */ face?: number | null; /** how fast it may turn, radians a second */ turn?: number; /** no braking clip */ soft?: boolean }
export class Mover {
  vx = 0; vz = 0; ax = 0; az = 0; /** radians a second */ spin = 0; /** 0..1 of the lean */ leanK = 1; private lp = 0; private lr = 0; private stop: { left: number } | null = null; private wasRun = 0;
  constructor(public a: Actor) {}
  get speed() { return Math.hypot(this.vx, this.vz); }
  halt() { this.vx = this.vz = this.ax = this.az = this.spin = 0; this.stop = null; this.a.loco.speed = 0; }
  /** wx, wz: wanted velocity in the world. Returns how far to go this frame; the caller moves the body (and may stop it at a wall) */
  update(dt: number, wx: number, wz: number, o: MoveOpts = {}, out = { x: 0, z: 0 }) {
    const a = this.a, H = a.body.hipH, want = Math.hypot(wx, wz), yaw = a.yaw, sp = this.speed; if (dt <= 0) { out.x = out.z = 0; return out; }
    if (this.stop) { // the braking piece carries the body until it stands or the player wants to go again
      this.stop.left -= dt; const m = a.anim.moved, c = Math.cos(yaw), n = Math.sin(yaw); out.x = m.x * c + m.z * n; out.z = m.z * c - m.x * n; this.vx = out.x / dt; this.vz = out.z / dt; this.ax = this.az = 0; const v = this.speed;
      if (want > 0.3 || this.stop.left <= 0 || !a.anim.top) { this.stop = null; if (a.anim.top) a.anim.free(want > 0.3 ? 0.14 : 0.3); if (want <= 0.3) this.vx = this.vz = 0; } else { a.loco.speed = v; this.tilt(dt, 0, 0); return out; }
    }
    let face = o.face ?? null, tx = wx, tz = wz; const free = face === null;
    if (free && want > 0.05) { // running where he faces: the path bends, it never slides sideways
      const to = Math.atan2(wx, wz), d = wrapPi(to - yaw), slow = sp > 1 ? clamp(0.25 + 0.75 * Math.cos(Math.min(Math.abs(d), 1.7)) , 0.12, 1) : 1; face = to; const mix = sp > 0.6 ? 1 : 0; const h = yaw + clamp(d, -0.5, 0.5) * (1 - mix * 0.6); tx = Math.sin(h) * want * slow; tz = Math.cos(h) * want * slow; if (Math.abs(d) > 2.2 && sp < 0.8) { tx *= 0.25; tz *= 0.25; }
    }
    const top = o.turn ?? 11, d = face === null ? 0 : wrapPi(face - yaw), goal = clamp(d * 12, -top, top); this.spin = damp(this.spin, face === null ? 0 : goal, 22, dt); let turn = this.spin * dt; if (Math.abs(turn) > Math.abs(d) && Math.sign(turn) === Math.sign(d)) turn = d; a.yaw = yaw + turn;
    // a run that ends: brake with a real braking step
    if (want < 0.05 && sp > 2.35 * H && free && !o.soft && !a.anim.top) { const fast = sp > 3.6 * H, b = a.anim.best(fast ? ['Stop', 'Stop_'] : ['StopJog', 'StopJog_'], 0, fast ? 0.22 : 0.3), rate = fast ? 1.25 : 1.4, v0 = speedAt(b.clip, b.at) * H * rate, go = clamp(sp / Math.max(0.5, v0), 0.5, 1.3); a.anim.play(b.clip, { at: b.at, fade: 0.16, root: true, go, speed: rate }); this.stop = { left: (b.clip.dur - b.at) / rate - 0.32 }; out.x = this.vx * dt; out.z = this.vz * dt; return out; }
    // speed with a continuous acceleration (critically damped)
    const q = o.quick ?? (want > sp ? 0.2 : 0.17), w = 3.35 / q, e = Math.exp(-w * dt), px = this.vx, pz = this.vz; const step = (v: number, g: number, acc: number): [number, number] => { const x = v - g, j = acc + x * w; return [g + (x + j * dt) * e, (acc - j * w * dt) * e]; };
    [this.vx, this.ax] = step(this.vx, tx, this.ax); [this.vz, this.az] = step(this.vz, tz, this.az); if (want < 0.05 && this.speed < 0.05) { this.vx = this.vz = this.ax = this.az = 0; }
    const v = this.speed, y = a.yaw; a.loco.speed = v; if (v > 0.15) a.loco.dir = free ? 0 : wrapPi(Math.atan2(this.vx, this.vz) - y); const fx = Math.sin(y), fz = Math.cos(y); this.tilt(dt, (this.ax * fx + this.az * fz) / H, v * this.spin); out.x = (px + this.vx) * 0.5 * dt; out.z = (pz + this.vz) * 0.5 * dt; return out;
  }
  /** forward acceleration tips the body, a curve rolls it inward */
  private tilt(dt: number, acc: number, side: number) { const k = this.leanK, p = clamp(acc * 0.0105, -0.16, 0.17) * k, r = clamp(side * 0.0125, -0.24, 0.24) * k; this.lp = damp(this.lp, p, 9, dt); this.lr = damp(this.lr, r, 8, dt); this.a.lean.pitch = this.lp; this.a.lean.roll = -this.lr; }
}
/** how fast a travelling clip moves at a moment, hip heights a second */
function speedAt(c: { p: Float32Array; fps: number; n: number }, t: number) { const i = Math.min(c.n - 4, Math.max(0, Math.round(t * c.fps))), j = i + 3; return (Math.hypot(c.p[j * 3] - c.p[i * 3], c.p[j * 3 + 2] - c.p[i * 3 + 2]) * c.fps) / 3; }
