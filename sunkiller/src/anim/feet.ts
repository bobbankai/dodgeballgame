// Feet that stay where they are put. Every clip knows when each foot carries weight (`standOf`); then the foot is held on its spot in the world (pivoting on the ball)
// whatever the clip, the blend or the speed underneath does; when it has to go somewhere it steps there. Also fits the
// feet and the pelvis to uneven ground.
import * as THREE from 'three/webgpu';
import { B, Fk, Pose, type Body, type Side } from './rig';
import { sampleClip, type Clip } from './clip';
import { clamp, damp, sstep, wrapPi } from '../core/math';

interface Foot { has: boolean; on: boolean; /** where the ball is held, and which way it points */ at: THREE.Vector3; yaw: number; prev: THREE.Vector3; prevYaw: number; /** how far the shown foot is from the clip's */ off: THREE.Vector3; vel: THREE.Vector3; oy: number; vy: number; step: number; len: number; high: number; from: THREE.Vector3; v0: THREE.Vector3; vy0: number; fy: number; g: number; shown: THREE.Vector3; showYaw: number; low: number }
const mk = (): Foot => ({ has: false, on: false, at: new THREE.Vector3(), yaw: 0, prev: new THREE.Vector3(), prevYaw: 0, off: new THREE.Vector3(), vel: new THREE.Vector3(), oy: 0, vy: 0, step: -1, len: 0.24, high: 0, from: new THREE.Vector3(), v0: new THREE.Vector3(), vy0: 0, fy: 0, g: 0, shown: new THREE.Vector3(), showYaw: 0, low: 0 });
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), w = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), inv = new THREE.Matrix4(), SIDES: Side[] = ['L', 'R'];

/** what the movement being played wants of the feet right now */
export interface Stand { L: boolean; R: boolean; /** the ground speed it means to have, m/s */ v: number }

export class Feet {
  /** how firmly feet are held, 0 = follow the clip (in the air, rolling) */ hold = 1; /** how much they follow the ground's height */ fit = 0; f: Record<Side, Foot> = { L: mk(), R: mk() }; private hip = 0; private drop = 0; private rx = 0; private rz = 0; /** a foot was put down by a correcting step */ onStep?: (s: Side) => void;
  /** nothing under them: riding, floating, falling */ air = false;
  constructor(private body: Body) {}
  reset() { this.f.L = mk(); this.f.R = mk(); this.hip = this.drop = 0; }
  /** pose is in character space, M puts the character in the world */
  update(dt: number, pose: Pose, fk: Fk, M: THREE.Matrix4, ground?: (x: number, z: number, y?: number) => number, src?: Stand) {
    if (this.air) return; const S = this.body.hipH / 1.04, y0 = M.elements[13], rootYaw = Math.atan2(M.elements[8], M.elements[10]), sc = Math.hypot(M.elements[0], M.elements[1], M.elements[2]); inv.copy(M).invert(); let lo = 0; const rv = dt > 0 && this.f.L.has ? Math.hypot(M.elements[12] - this.rx, M.elements[14] - this.rz) / dt : 0, going = src ? src.v > 0.7 * S : rv > 0.7 * S, /* thrown, sliding, gone in a flash: no foot can hold */ slide = !!src && (Math.abs(rv - src.v) > 1.2 * S + 0.4 * src.v); this.rx = M.elements[12]; this.rz = M.elements[14]; const move: Record<string, boolean> = {};
    for (const s of SIDES) {
      const F = this.f[s], o = this.f[s === 'L' ? 'R' : 'L']; fk.pos('foot' + s, a); fk.pos('toes' + s, b); w.copy(b).applyMatrix4(M); fk.rot('foot' + s, q0); c.set(0, 0, 1).applyQuaternion(q0); const yaw = Math.atan2(c.x, c.z) + rootYaw, restBall = this.body.ankle + this.body.ball.y;
      if (!F.has) { F.has = true; F.prev.copy(w); F.prevYaw = yaw; F.on = false; F.off.set(0, 0, 0); F.vel.set(0, 0, 0); F.oy = F.vy = 0; F.low = 0; }
      const rise = Math.min(b.y - restBall, a.y - this.body.ankle) / S, sp = dt > 0 ? Math.hypot(w.x - F.prev.x, w.z - F.prev.z, (w.y - F.prev.y) * 0.6) / dt / (S * sc) : 0, planted = this.hold > 0.5 && (src ? src[s] && !slide && rise < 0.055 : rise < 0.028 && sp < 0.55);
      if (dt > 0) {
        const ax = (w.x - F.prev.x) / dt, az = (w.z - F.prev.z) / dt, ay = wrapPi(yaw - F.prevYaw) / dt;
        if (F.step >= 0) { // on its way to where the clip wants it
          if (F.step === 0) { F.v0.set(F.vel.x - ax, 0, F.vel.z - az); F.vy0 = F.vy - ay; } F.step += dt / F.len; const u = clamp(F.step), k = 1 - u * u * u * (u * (u * 6 - 15) + 10), h = (u + u * u * u * (u * (8 - 3 * u) - 6)) * F.len; F.off.copy(F.from).multiplyScalar(k).addScaledVector(F.v0, h); F.oy = F.fy * k + F.vy0 * h; F.low = F.high * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.04)); if (F.step >= 1) { F.step = -1; F.low = 0; F.vel.set(0, 0, 0); F.vy = 0; this.onStep?.(s); }
        } else if (F.on) { // the shown foot comes to rest on its spot (it does not stop dead)
          const y = 1.3863 / 0.026, e = Math.exp(-y * dt), x = F.shown.x - F.at.x, z = F.shown.z - F.at.z, jx = F.vel.x + x * y, jz = F.vel.z + z * y; F.vel.x = e * (F.vel.x - jx * y * dt); F.vel.z = e * (F.vel.z - jz * y * dt); F.off.set(F.at.x + e * (x + jx * dt) - w.x, 0, F.at.z + e * (z + jz * dt) - w.z); const r = wrapPi(F.showYaw - F.yaw), jr = F.vy + r * y; F.vy = e * (F.vy - jr * y * dt); F.oy = wrapPi(F.yaw + e * (r + jr * dt) - yaw);
          const far = F.off.length() / (S * sc), lift = this.hold < 0.5 || (src ? !src[s] || slide : rise > 0.05 || sp > 1.35);
          if (going && Math.abs(F.oy) > 0.5) F.yaw -= (Math.abs(F.oy) - 0.5) * Math.sign(F.oy); // turning on the ball of the foot
          if (lift || far > 0.42) { F.on = false; F.vel.x -= ax; F.vel.z -= az; F.vy -= ay; } // let go: it leaves at the speed it had and catches the clip up
          else if (!going && (far > 0.13 || Math.abs(F.oy) > 0.62) && (o.step < 0 || far > 0.3)) { F.on = false; F.step = 0; F.from.copy(F.off); F.fy = F.oy; F.len = 0.20 + 0.28 * Math.min(0.4, far) + Math.abs(F.oy) * 0.05; F.high = (0.035 + 0.16 * Math.min(0.4, far) + Math.abs(F.oy) * 0.02) * S; }
        } else { // drifting back onto the clip
          const hl = 0.075, y = 1.3863 / hl, e = Math.exp(-y * dt); d.copy(F.vel).addScaledVector(F.off, y); F.off.addScaledVector(d, dt).multiplyScalar(e); F.vel.addScaledVector(d, -y * dt).multiplyScalar(e); const j = F.vy + F.oy * y; F.oy = e * (F.oy + j * dt); F.vy = e * (F.vy - j * y * dt);
          if (planted) { F.on = true; F.vel.x += ax; F.vel.z += az; F.vy += ay; F.at.set(w.x + F.off.x + F.vel.x * 0.034, 0, w.z + F.off.z + F.vel.z * 0.034); F.yaw = yaw + F.oy + F.vy * 0.034; }
        }
      }
      F.prev.copy(w); F.prevYaw = yaw; F.shown.copy(w).add(F.off); F.showYaw = yaw + F.oy;
      if (ground && this.fit > 0.01) { const g = ground(F.shown.x, F.shown.z, y0 + 0.5), h = clamp((Number.isFinite(g) ? g : y0) - y0, -0.45, 0.45) * sstep(0.35, 0.05, a.y - this.body.ankle); F.g = dt > 0 ? damp(F.g, h * this.fit, 18, dt) : F.g; lo = Math.min(lo, F.g); } else F.g = dt > 0 ? damp(F.g, 0, 18, dt) : F.g;
      move[s] = F.off.lengthSq() > 1e-7 || Math.abs(F.oy) > 0.002 || F.low > 1e-4 || Math.abs(F.g) > 0.002;
    }
    this.hip = dt > 0 ? damp(this.hip, lo, 12, dt) : this.hip; if (!move.L && !move.R && Math.abs(this.hip) < 0.001 && this.drop < 0.0005) return;
    // where both ankles go, and how far the pelvis must come down to reach
    const T: Record<string, THREE.Vector3> = {}, L = (this.body.legU.L + this.body.legL.L) * 0.997; let need = 0;
    for (const s of SIDES) { const F = this.f[s]; fk.pos('foot' + s, a); fk.pos('toes' + s, b); q1.setFromAxisAngle(UP, F.oy); c.copy(a).sub(b).applyQuaternion(q1); d.copy(F.off).transformDirection(inv).multiplyScalar(F.off.length() / sc); T[s] = new THREE.Vector3().copy(b).add(c).add(d); T[s].y += F.low + F.g; fk.pos('upperLeg' + s, c); c.y += this.hip; const hx = T[s].x - c.x, hz = T[s].z - c.z, flat = Math.hypot(hx, hz), dy = c.y - T[s].y; if (flat < L) need = Math.max(need, dy - Math.sqrt(L * L - flat * flat)); }
    this.drop = dt > 0 ? damp(this.drop, clamp(need, 0, 0.22 * S), need > this.drop ? 26 : 9, dt) : this.drop; const turn: Record<string, THREE.Quaternion> = {}; for (const s of SIDES) { fk.rot('foot' + s, q0); turn[s] = new THREE.Quaternion().setFromAxisAngle(UP, this.f[s].oy).multiply(q0); }
    pose.p.y += this.hip - this.drop; fk.run(pose); for (const s of SIDES) { fk.moveLeg(pose, s, T[s], turn[s]); fk.bone(pose, B['toes' + s]); }
  }
}

const stands = new WeakMap<object, Map<string, Uint8Array>>(), SP = new Pose(), LEG = ['hips', 'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR', 'toesL', 'toesR'].map((b) => B[b]);
/** which feet carry weight at every 60th of a second of a clip: 1 the left, 2 the right. `v` = the ground speed of a walk stored in place, hip heights a second */
export function standOf(c: Clip, body: Body, v = c.v ?? 0): Uint8Array {
  let m = stands.get(c); if (!m) stands.set(c, (m = new Map())); const key = body.hipH.toFixed(3) + '|' + v.toFixed(2); let out = m.get(key); if (out) return out;
  const H = body.hipH, S = H / 1.04, n = Math.max(2, Math.round(c.dur * 60) + 1), fk = new Fk(body), lo = floorOf(c, body, (t, q) => sampleClip(c, t, q, H, false)), rb = body.ankle + body.ball.y, X = [new Float32Array((n + 2) * 2), new Float32Array((n + 2) * 2)], up = [new Float32Array(n + 2), new Float32Array(n + 2)];
  for (let i = 0; i < n + 2; i++) { const t = (i - 1) / 60; sampleClip(c, t, SP, H, c.loop); for (const b of LEG) fk.bone(SP, b); SIDES.forEach((s, k) => { const b = B['toes' + s] * 3; X[k][i * 2] = fk.P[b]; X[k][i * 2 + 1] = fk.P[b + 2] + (c.loop ? v * H * t : 0); up[k][i] = Math.min(fk.P[b + 1] - rb, fk.P[B['foot' + s] * 3 + 1] - body.ankle) - lo; }); }
  out = new Uint8Array(n); for (let k = 0; k < 2; k++) {
    let on = false; const L: boolean[] = []; for (let i = 0; i < n; i++) { const e = i + 1, a = i > 0 || c.loop ? e - 1 : e, z = i < n - 1 || c.loop ? e + 1 : e, sp = (Math.hypot(X[k][z * 2] - X[k][a * 2], X[k][z * 2 + 1] - X[k][a * 2 + 1]) * 60) / Math.max(1, z - a) / S, root = Math.abs(v), top = 0.6 + 0.16 * root; on = up[k][e] < (on ? 0.05 : 0.034) * S && sp < top * (on ? 1.7 : 1); L.push(on); }
    const fill = (val: boolean, most: number) => { for (let i = 0; i < n; ) { let j = i; while (j < n && L[j] === L[i]) j++; if (L[i] !== val && j - i <= most && i > 0 && j < n) for (let e = i; e < j; e++) L[e] = val; i = j; } }; fill(true, 3); fill(false, 3); for (let i = 0; i < n; i++) if (L[i]) out[i] |= k + 1;
  } m.set(key, out); return out;
}

const fits = new WeakMap<object, Map<string, number>>(), P0 = new Pose();
/** how far above (or in) the floor a clip's lowest foot is for these proportions, metres; clips that never stand return 0 */
export function floorOf(c: { n: number; name: string; dur: number; fps: number }, body: Body, sample: (t: number, p: Pose) => void): number {
  let m = fits.get(c); if (!m) fits.set(c, (m = new Map())); const key = body.hipH.toFixed(3); let v = m.get(key); if (v !== undefined) return v; if (/Sitting|Driving|Swim|Climb|^Jump$|NinjaJump_Idle|^Slide/.test(c.name)) { m.set(key, 0); return 0; }
  const fk = new Fk(body), rb = body.ankle + body.ball.y; let lo = 9; for (let i = 0; i < c.n; i += 2) { sample(i / c.fps, P0); fk.run(P0); for (const s of SIDES) lo = Math.min(lo, fk.P[B['toes' + s] * 3 + 1] - rb, fk.P[B['foot' + s] * 3 + 1] - body.ankle); } v = Math.abs(lo) < 0.14 * body.hipH ? lo : 0; m.set(key, v); return v;
}
