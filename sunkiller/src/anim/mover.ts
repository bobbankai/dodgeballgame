// Moves a person over the ground the way a body with weight moves: speed builds and dies away, turns are curves, the body
// leans into them, a run ends in a braking step. Used by the hero, companions and everyone who walks in a scene.
import type { Actor } from '../chars/actor';
import { clamp, damp, wrapPi } from '../core/math';

export interface MoveOpts { /** seconds to reach the wanted speed */ quick?: number; /** facing this way whatever the travel (radians); otherwise the body faces where it goes */ face?: number | null; /** how fast it may turn, radians a second */ turn?: number; /** no braking clip */ soft?: boolean }
export class Mover {
  vx = 0; vz = 0; ax = 0; az = 0; /** radians a second */ spin = 0; /** 0..1 of the lean */ leanK = 1; private stop: { left: number } | null = null; private go: { t: number } | null = null; private cut: { t: number; /** where he was heading, unit */ ux: number; uz: number; v: number; y0: number; /** how far round, and where to */ d: number; to: number; off: boolean } | null = null; /** he plants a foot and turns: where, and how fast he was going */ onCut?: (v: number) => void;
  constructor(public a: Actor) {}
  get speed() { return Math.hypot(this.vx, this.vz); }
  halt() { this.vx = this.vz = this.ax = this.az = this.spin = this.tx = this.tz = this.ux = this.uz = 0; this.a.tilt.set(0, 0); this.stop = this.go = this.cut = null; this.a.loco.speed = 0; this.a.crouch = 0; this.a.lean.twist = 0; }
  /** wx, wz: wanted velocity in the world. Returns how far to go this frame; the caller moves the body (and may stop it at a wall) */
  update(dt: number, wx: number, wz: number, o: MoveOpts = {}, out = { x: 0, z: 0 }) {
    const a = this.a, H = a.body.hipH, want = Math.hypot(wx, wz), yaw = a.yaw, sp = this.speed; if (dt <= 0) { out.x = out.z = 0; return out; }
    if (this.stop) { // the braking piece carries the body until it stands or the player wants to go again
      this.stop.left -= dt; const v0x = this.vx, v0z = this.vz, m = a.anim.moved, c = Math.cos(yaw), n = Math.sin(yaw); out.x = m.x * c + m.z * n; out.z = m.z * c - m.x * n; this.vx = out.x / dt; this.vz = out.z / dt; this.ax = this.az = 0; const v = this.speed;
      if (want > 0.3 || this.stop.left <= 0 || !a.anim.top) { this.stop = null; if (a.anim.top) a.anim.free(want > 0.3 ? 0.14 : 0.3); if (want <= 0.3) this.vx = this.vz = 0; } else { a.loco.speed = v; this.tilt(dt, (this.vx - v0x) / dt, (this.vz - v0z) / dt, 0.35); return out; }
    }
    let face = o.face ?? null, tx = wx, tz = wz; const free = face === null, off = want > 0.05 ? wrapPi(Math.atan2(wx, wz) - yaw) : 0;
    // changing his mind at a run: a foot stops the body, it sinks and turns over that foot with the chest leading, and drives out the other way
    if (this.cut && (!free || !a.anim.top)) { this.cut = null; a.crouch = 0; a.lean.twist = 0; }
    if (free && !this.cut && !o.quick && !o.soft && want > 1.6 * H && sp > 2.6 * H && (!a.anim.top || this.go) && Math.abs(wrapPi(Math.atan2(wx, wz) - Math.atan2(this.vx, this.vz))) > 2.0) {
      const to = Math.atan2(wx, wz), b = a.anim.best(['Stop', 'Stop_'], 0, 0.16, 8); this.cut = { t: 0, ux: this.vx / sp, uz: this.vz / sp, v: sp, y0: yaw, d: wrapPi(to - yaw), to, off: false }; this.go = null; a.anim.play(b.clip, { at: b.at, fade: 0.12, root: true, speed: 0.8 }); this.onCut?.(sp);
    }
    if (this.cut) {
      const C = this.cut, px = this.vx, pz = this.vz; C.t += dt; if (want > 0.3) { const e = clamp(wrapPi(Math.atan2(wx, wz) - C.to), -5 * dt, 5 * dt); C.to += e; C.d += e; } const s3 = (x: number) => x * x * (3 - 2 * x), br = C.v * (1 - s3(clamp(C.t / 0.25))), pu = (want > 0.3 ? want : 0.8) * s3(clamp((C.t - 0.17) / 0.40));
      this.vx = C.ux * br + Math.sin(C.to) * pu; this.vz = C.uz * br + Math.cos(C.to) * pu; this.ax = (this.vx - px) / dt; this.az = (this.vz - pz) / dt; const w = clamp((C.t - 0.05) / 0.37), s = w * w * w * (w * (w * 6 - 15) + 10), y1 = C.y0 + C.d * s; this.spin = wrapPi(y1 - yaw) / dt; a.yaw = y1;
      if (!C.off && C.t > 0.20) { C.off = true; const b = a.anim.best(['Start', 'Start_'], 0.12, 0.26, 7); a.anim.play(b.clip, { at: b.at, fade: 0.15, root: true, speed: 1.5 }); }
      a.lean.twist = clamp(C.d, -1.5, 1.5) * 0.62 * Math.sin(Math.PI * Math.pow(clamp(C.t / 0.40), 0.75)); a.crouch = 0.115 * H * Math.sin(Math.PI * Math.pow(clamp(C.t / 0.50), 0.9)); a.loco.speed = a.meant = this.speed; a.loco.dir = 0; this.tilt(dt, this.ax, this.az, 0.9); out.x = (px + this.vx) * 0.5 * dt; out.z = (pz + this.vz) * 0.5 * dt;
      if (C.t > 0.56 || (want < 0.3 && C.t > 0.3)) { this.cut = null; a.crouch = 0; a.lean.twist = 0; a.anim.free(0.16); } return out;
    }
    // setting off: a real push away from standing carries the body until it runs. Facing another way he turns as he pushes, and goes nowhere until he has
    if (this.go) {
      const G = this.go, m = a.anim.moved, c = Math.cos(yaw), n = Math.sin(yaw), v0x = this.vx, v0z = this.vz, al = clamp((Math.cos(off) + 0.35) / 1.15); G.t += dt; out.x = (m.x * c + m.z * n) * al; out.z = (m.z * c - m.x * n) * al; const v = Math.hypot(out.x, out.z) / dt;
      if (!free || want < 0.3 || (Math.abs(off) > 1.5 && G.t > 0.4) || (v >= want * 0.95 && Math.abs(off) < 0.5) || G.t > 0.8 || !a.anim.top) { this.go = null; if (a.anim.top) a.anim.free(0.13); } else { this.vx = out.x / dt; this.vz = out.z / dt; this.ax = (this.vx - v0x) / dt; this.az = (this.vz - v0z) / dt; this.spin = damp(this.spin, clamp(off * 10, -12, 12), 24, dt); a.yaw = yaw + this.spin * dt; a.loco.speed = v; a.loco.dir = 0; a.meant = v; this.tilt(dt, this.ax + Math.sin(Math.atan2(wx, wz)) * (1 - al) * 5, this.az + Math.cos(Math.atan2(wx, wz)) * (1 - al) * 5, 0.45); return out; }
    }
    if (free && !o.quick && !o.soft && want > 2.6 * H && sp < 0.4 * H && !a.anim.top) { const b = a.anim.best(['Start', 'Start_'], 0.1, 0.2, 4); a.anim.play(b.clip, { at: b.at, fade: 0.14, root: true, speed: 1.42 }); this.go = { t: 0 }; out.x = this.vx * dt; out.z = this.vz * dt; return out; }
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
  /** while a move carries him by itself: the lean swings back upright instead of staying where it was */
  rest(dt: number) { this.vx = this.vz = this.ax = this.az = this.spin = 0; this.stop = this.go = null; if (this.cut) { this.cut = null; this.a.crouch = 0; this.a.lean.twist = 0; } if (dt > 0) this.tilt(dt, 0, 0); }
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
