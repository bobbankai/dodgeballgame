// Moves a person over the ground the way a body with weight moves: speed builds and dies away, turns are curves, the body
// leans into them, a run ends in a braking step. Used by the hero, companions and everyone who walks in a scene.
import type { Actor } from '../chars/actor';
import { clamp, damp, wrapPi } from '../core/math';

export interface MoveOpts { /** seconds to reach the wanted speed */ quick?: number; /** facing this way whatever the travel (radians); otherwise the body faces where it goes */ face?: number | null; /** how fast it may turn, radians a second */ turn?: number; /** no braking clip */ soft?: boolean }
export class Mover {
  vx = 0; vz = 0; ax = 0; az = 0; /** radians a second */ spin = 0; /** 0..1 of the lean */ leanK = 1; private stop: { left: number } | null = null; private go: { t: number } | null = null; private wasRun = 0;
  constructor(public a: Actor) {}
  get speed() { return Math.hypot(this.vx, this.vz); }
  halt() { this.vx = this.vz = this.ax = this.az = this.spin = this.tx = this.tz = this.ux = this.uz = 0; this.a.tilt.set(0, 0); this.stop = this.go = null; this.a.loco.speed = 0; }
  /** wx, wz: wanted velocity in the world. Returns how far to go this frame; the caller moves the body (and may stop it at a wall) */
  update(dt: number, wx: number, wz: number, o: MoveOpts = {}, out = { x: 0, z: 0 }) {
    const a = this.a, H = a.body.hipH, want = Math.hypot(wx, wz), yaw = a.yaw, sp = this.speed; if (dt <= 0) { out.x = out.z = 0; return out; }
    if (this.stop) { // the braking piece carries the body until it stands or the player wants to go again
      this.stop.left -= dt; const v0x = this.vx, v0z = this.vz, m = a.anim.moved, c = Math.cos(yaw), n = Math.sin(yaw); out.x = m.x * c + m.z * n; out.z = m.z * c - m.x * n; this.vx = out.x / dt; this.vz = out.z / dt; this.ax = this.az = 0; const v = this.speed;
      if (want > 0.3 || this.stop.left <= 0 || !a.anim.top) { this.stop = null; if (a.anim.top) a.anim.free(want > 0.3 ? 0.14 : 0.3); if (want <= 0.3) this.vx = this.vz = 0; } else { a.loco.speed = v; this.tilt(dt, (this.vx - v0x) / dt, (this.vz - v0z) / dt, 0.35); return out; }
    }
    let face = o.face ?? null, tx = wx, tz = wz; const free = face === null, off = want > 0.05 ? wrapPi(Math.atan2(wx, wz) - yaw) : 0;
    // setting off: a real push away from standing carries the body until it runs
    if (this.go) {
      const G = this.go, m = a.anim.moved, c = Math.cos(yaw), n = Math.sin(yaw), v0x = this.vx, v0z = this.vz; G.t += dt; out.x = m.x * c + m.z * n; out.z = m.z * c - m.x * n; const v = Math.hypot(out.x, out.z) / dt;
      if (!free || want < 0.3 || Math.abs(off) > 1.5 || v >= want * 0.95 || G.t > 0.75 || !a.anim.top) { this.go = null; if (a.anim.top) a.anim.free(0.13); } else { this.vx = out.x / dt; this.vz = out.z / dt; this.ax = (this.vx - v0x) / dt; this.az = (this.vz - v0z) / dt; this.spin = damp(this.spin, clamp(off * 9, -9, 9), 20, dt); a.yaw = yaw + this.spin * dt; a.loco.speed = v; a.loco.dir = 0; this.tilt(dt, this.ax, this.az, 0.45); return out; }
    }
    if (free && !o.quick && !o.soft && want > 2.6 * H && sp < 0.4 * H && Math.abs(off) < 1.3 && !a.anim.top) { const b = a.anim.best(['Start', 'Start_'], 0.1, 0.2, 4); a.anim.play(b.clip, { at: b.at, fade: 0.14, root: true, speed: 1.42 }); this.go = { t: 0 }; out.x = this.vx * dt; out.z = this.vz * dt; return out; }
    if (free && want > 0.05) { // running where he faces: the path bends, it never slides sideways
      const to = Math.atan2(wx, wz), d = wrapPi(to - yaw), slow = sp > 1 ? clamp(0.25 + 0.75 * Math.cos(Math.min(Math.abs(d), 1.7)) , 0.12, 1) : 1; face = to; const mix = sp > 0.6 ? 1 : 0; const h = yaw + clamp(d, -0.5, 0.5) * (1 - mix * 0.6); tx = Math.sin(h) * want * slow; tz = Math.cos(h) * want * slow; if (Math.abs(d) > 2.2 && sp < 0.8) { tx *= 0.25; tz *= 0.25; }
    }
    const top = o.turn ?? 11, d = face === null ? 0 : wrapPi(face - yaw), goal = clamp(d * 12, -top, top); this.spin = damp(this.spin, face === null ? 0 : goal, 22, dt); let turn = this.spin * dt; if (Math.abs(turn) > Math.abs(d) && Math.sign(turn) === Math.sign(d)) turn = d; a.yaw = yaw + turn;
    // a run that ends: brake with a real braking step
    if (want < 0.05 && sp > 2.35 * H && free && !o.soft && !a.anim.top) { const fast = sp > 3.6 * H, b = a.anim.best(fast ? ['Stop', 'Stop_'] : ['StopJog', 'StopJog_'], 0, fast ? 0.22 : 0.3), rate = fast ? 1.25 : 1.4, v0 = speedAt(b.clip, b.at) * H * rate, go = clamp(sp / Math.max(0.5, v0), 0.5, 1.3); a.anim.play(b.clip, { at: b.at, fade: 0.16, root: true, go, speed: rate }); this.stop = { left: (b.clip.dur - b.at) / rate - 0.32 }; out.x = this.vx * dt; out.z = this.vz * dt; return out; }
    // speed with a continuous acceleration (critically damped)
    const q = o.quick ?? (want > sp ? 0.2 : 0.17), w = 3.35 / q, e = Math.exp(-w * dt), px = this.vx, pz = this.vz; const step = (v: number, g: number, acc: number): [number, number] => { const x = v - g, j = acc + x * w; return [g + (x + j * dt) * e, (acc - j * w * dt) * e]; };
    [this.vx, this.ax] = step(this.vx, tx, this.ax); [this.vz, this.az] = step(this.vz, tz, this.az); if (want < 0.05 && this.speed < 0.05) { this.vx = this.vz = this.ax = this.az = 0; }
    const v = this.speed, y = a.yaw; a.loco.speed = v; if (v > 0.15) a.loco.dir = free ? 0 : wrapPi(Math.atan2(this.vx, this.vz) - y); this.tilt(dt, this.ax, this.az); out.x = (px + this.vx) * 0.5 * dt; out.z = (pz + this.vz) * 0.5 * dt; return out;
  }
  private tx = 0; private tz = 0; private ux = 0; private uz = 0;
  /** weight: speeding up, slowing down or bending his path tips the body over its feet toward where it is being pushed. A spring, so it swings past and settles */
  private tilt(dt: number, ax: number, az: number, k = 1) {
    const a = this.a, m = Math.hypot(ax, az) / a.body.hipH, g = m > 0.01 ? (Math.min(0.36, Math.atan(m * 0.058)) * k * this.leanK) / (m * a.body.hipH) : 0, gx = ax * g, gz = az * g, W = 12.5, Z = 0.62, n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) { this.ux += ((gx - this.tx) * W * W - 2 * Z * W * this.ux) * h; this.uz += ((gz - this.tz) * W * W - 2 * Z * W * this.uz) * h; this.tx += this.ux * h; this.tz += this.uz * h; }
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), run = clamp((this.speed / a.body.hipH - 2) / 3) * 0.05 * this.leanK; a.tilt.set(this.tx * c - this.tz * s, this.tx * s + this.tz * c + (a.loco.rev ? 0 : run));
  }
}
/** how fast a travelling clip moves at a moment, hip heights a second */
function speedAt(c: { p: Float32Array; fps: number; n: number }, t: number) { const i = Math.min(c.n - 4, Math.max(0, Math.round(t * c.fps))), j = i + 3; return (Math.hypot(c.p[j * 3] - c.p[i * 3], c.p[j * 3 + 2] - c.p[i * 3 + 2]) * c.fps) / 3; }
