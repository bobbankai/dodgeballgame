// Up. One of them on the other's back: his arms hooked under her knees, hers round his neck, her weight arriving a little
// after every step he takes. The whole story leans on this picture, so both bodies are solved against each other each frame.
import * as THREE from 'three/webgpu';
import type { Actor } from './actor';
import { handRot, type Move } from '../anim/pose';
import type { Track } from '../anim/animator';
import type { Side } from '../anim/rig';
import { clamp, damp } from '../core/math';

/** how he stands under her: bent at the waist, chin up to see the way */
export const CARRY: Move = { loop: true, alive: 0.5, drag: 0.06, keys: [
  { t: 0, r: [0, 0, 0], c: [24, 0, 0], h: [-9, 3, 5], sl: [5, 6], sr: [5, 6] },
  { t: 1.5, r: [0, 0, 0], c: [26, 1, 1], h: [-11, 1, 6], sl: [7, 6], sr: [6, 6] }, { t: 3.0, r: [0, 0, 0], c: [24, 0, 0], h: [-9, 3, 5], sl: [5, 6], sr: [5, 6] }] };
/** how she sits: knees round his waist, shins hanging, chest on his back, cheek by his ear */
export const RIDE: Move = { loop: true, alive: 0.9, drag: 0.07, step: false, keys: [
  { t: 0, p: [0, 0, 0], r: [-6, 0, 0], c: [5, 8, -15], h: [-12, 12, -14], sl: [14, 10], sr: [8, 6], fl: [0.27, 0.24, 14, 0.26, 24], fr: [0.27, 0.24, 14, 0.26, 24], kl: 40, kr: 40 },
  { t: 1.9, p: [0, 0, 0], r: [-6, 0, 0], c: [7, 8, -16], h: [-10, 10, -16], sl: [14, 10], sr: [8, 6], fl: [0.265, 0.21, 12, 0.265, 28], fr: [0.275, 0.26, 16, 0.255, 20], kl: 40, kr: 40 },
  { t: 3.8, p: [0, 0, 0], r: [-6, 0, 0], c: [5, 8, -15], h: [-12, 12, -14], sl: [14, 10], sr: [8, 6], fl: [0.27, 0.24, 14, 0.26, 24], fr: [0.27, 0.24, 14, 0.26, 24], kl: 40, kr: 40 }] };
/** asleep, or nearly */
export const DOZE: Move = { loop: true, alive: 0.4, drag: 0.09, step: false, keys: [
  { t: 0, p: [0, 0, 0], r: [-4, 0, 0], c: [9, 8, -16], h: [12, 22, -10], sl: [14, 10], sr: [8, 6], fl: [0.27, 0.22, 12, 0.26, 30], fr: [0.27, 0.22, 12, 0.26, 30], kl: 40, kr: 40 },
  { t: 2.2, p: [0, 0, 0], r: [-4, 0, 0], c: [11, 8, -17], h: [15, 21, -8], sl: [14, 10], sr: [8, 6], fl: [0.27, 0.22, 12, 0.26, 32], fr: [0.27, 0.22, 12, 0.26, 30], kl: 40, kr: 40 }, { t: 4.4, p: [0, 0, 0], r: [-4, 0, 0], c: [9, 8, -16], h: [12, 22, -10], sl: [14, 10], sr: [8, 6], fl: [0.27, 0.22, 12, 0.26, 30], fr: [0.27, 0.22, 12, 0.26, 30], kl: 40, kr: 40 }] };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), d = V(), e = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m = new THREE.Matrix4(), SIDES: Side[] = ['L', 'R'], F = V(0, 0, 1);
export class Ride {
  on = true; /** 0..1 how much of his body gives way to her weight */ k = 1; /** which of his hands is busy with something else */ busy: Partial<Record<Side, boolean>> = {}; /** her hands: around his neck unless told otherwise */ loose: Partial<Record<Side, boolean>> = {}; /** she shifts on his back: x left, y up */ slip = V(); private tr: Track | null = null; private y = 0; private vy = 0; private z = 0; private vz = 0; private px = V(); private had = false; private hw: Record<Side, number> = { L: 1, R: 1 }; private lw: Record<Side, number> = { L: 1, R: 1 };
  /** 0 she sits high .. 1 she has slid as far as she will */ sag = 0; private hop = -1; private hop0 = 0; private dip = 0; onHitch?: (beat: 'dip' | 'up' | 'land') => void; private beat = 0;
  /** knees, a breath, and up: he bounces her back to where she belongs */ hitch() { if (this.hop >= 0) return false; this.hop = 0; this.hop0 = this.sag; this.beat = 0; return true; }
  get hitching() { return this.hop >= 0; }
  constructor(public a: Actor, public b: Actor) { this.mount(); }
  /** up she goes (again) */
  mount() { const { a, b } = this; this.on = true; this.had = false; this.tr = null; this.hop = -1; this.sag = 0; this.busy = {}; this.loose = {}; this.slip.set(0, 0, 0); a.hands = {}; b.hands = {}; a.ride = this; b.under = this; b.feet.air = true; b.look.chest = 0.05; b.anim.clear(); b.play(RIDE, { fade: 0, loop: true }); a.stoop = 0.24 * this.k; this.place(0); b.update(0, this); b.settle(); return this; }
  /** let go of each other. Whoever calls this puts her somewhere */
  free() { this.on = false; const { a, b } = this; if (a.ride === this) a.ride = undefined; if (b.under === this) b.under = undefined; b.feet.air = false; b.feet.reset(); this.tr?.stop(0.4); a.stoop = 0; a.crouch = 0; this.hop = -1; this.sag = 0; for (const s of SIDES) { delete a.hands[s]; delete b.hands[s]; } b.root.rotation.set(0, b.root.rotation.y, 0, 'XYZ'); }
  /** called by him, at the end of his own frame */
  update(dt: number) {
    const { a, b } = this; if (!this.tr || !a.anim.over.includes(this.tr)) this.tr = a.play(CARRY, { layer: 'over', mask: 'upper', loop: true, fade: this.had ? 0.3 : 0 }); this.tr.target = this.k; a.stoop = damp(a.stoop, (0.24 + this.bend) * this.k, 14, dt || 1); this.had = true; this.weigh(dt); this.place(dt); this.hands(dt); b.update(dt, this); this.hold(dt);
  }
  /** she slides; he feels it in his back; then the hop: down (0 .. 0.24 s), up (.. 0.40), and she lands a little after he does (.. 0.78) */
  private weigh(dt: number) {
    const a = this.a, H = a.body.hipH, hb = this.b.body.hipH / 0.591, io = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); }; let low = this.sag, up = 0, sink = 0.012 * this.sag, bend = 0.05 * this.sag;
    if (this.hop >= 0) { const t = (this.hop += dt); if (t > 0.02 && this.beat < 1) { this.beat = 1; this.onHitch?.('dip'); } if (t > 0.24 && this.beat < 2) { this.beat = 2; this.onHitch?.('up'); } if (t > 0.52 && this.beat < 3) { this.beat = 3; this.onHitch?.('land'); }
      const down = io(t / 0.24) * (1 - io((t - 0.24) / 0.13)), rise = io((t - 0.25) / 0.17), fall = io((t - 0.42) / 0.13), give = Math.sin(Math.PI * clamp((t - 0.50) / 0.30)); low = this.hop0 * (1 - rise); up = 0.062 * rise * (1 - fall) - 0.014 * give; sink = 0.012 * this.hop0 * (1 - rise) + 0.105 * down + 0.030 * give; bend = 0.05 * this.hop0 * (1 - rise) + 0.13 * down - 0.05 * rise * (1 - fall); this.sag = low; if (t > 0.82) { this.hop = -1; this.sag = 0; } }
    this.dip = dt > 0 ? damp(this.dip, sink * H, 38, dt) : sink * H; a.crouch = this.dip; this.slip.y = (-0.095 * low + up) * hb; this.slip.z = -0.020 * low * hb; this.bend = dt > 0 ? damp(this.bend, bend, 22, dt) : bend;
  }
  private bend = 0;
  private place(dt: number) {
    const A = this.a, B = this.b, ha = A.body.hipH / 1.043, hb = B.body.hipH / 0.591; A.worldPos('upperArmL', c); A.worldPos('upperArmR', d); const S = c.add(d).multiplyScalar(0.5); A.bone('chest').getWorldQuaternion(q0); A.root.getWorldQuaternion(q1); d.copy(F).applyQuaternion(q0).applyQuaternion(q2.copy(q1).invert()); const pit = Math.atan2(-d.y, Math.hypot(d.x, d.z)), yaw = Math.atan2(d.x, d.z);
    // in his own frame: behind him, and a little to the right so that her face clears his hair
    A.root.worldToLocal(S); const back = -(0.125 * ha + 0.052 * hb), p = clamp(pit, -0.2, 1.1) * 0.94, P = e.set(-0.040 * hb + this.slip.x, 0.138 * hb + this.slip.y, back + this.slip.z).applyAxisAngle(b_.set(1, 0, 0), p).add(S); P.x += Math.sin(yaw) * back * 0.4;
    // her weight is on a spring: she comes down after he does
    if (dt > 0) { const f = 26, z = 7.5, n = 3, h = dt / n; for (let i = 0; i < n; i++) { this.vy += ((P.y - this.y) * f * f * 0.8 - (this.vy - (P.y - this.px.y) / dt) * z * 2) * h; this.y += this.vy * h; this.vz += ((P.z - this.z) * f * f - (this.vz - (P.z - this.px.z) / dt) * z * 2) * h; this.z += this.vz * h; } this.y = clamp(this.y, P.y - 0.05, P.y + 0.05); this.z = clamp(this.z, P.z - 0.03, P.z + 0.03); } else { this.y = P.y; this.z = P.z; this.vy = this.vz = 0; } this.px.copy(P);
    P.y = this.y; P.z = this.z; const R = B.root; R.rotation.order = 'YXZ'; R.rotation.set(p, A.root.rotation.y + yaw * 0.7, 0); const sh = B.body.rest[7 * 3 + 1] || B.body.hipH * 1.43; b.set(0, sh, 0).applyEuler(R.rotation); A.root.localToWorld(P); R.position.copy(P).sub(b); R.updateMatrixWorld(true);
  }
  /** her arms, over his shoulders and crossed on his chest */
  private hands(dt: number) {
    const A = this.a, B = this.b, k = A.body.hipH / 1.043, uc = A.bone('upperChest'); uc.getWorldQuaternion(q0); for (const s of SIDES) { const g = s === 'L' ? 1 : -1; this.lw[s] = damp(this.lw[s], this.loose[s] ? 0 : 1, 7, dt || 1); if (this.lw[s] < 0.01) { if (B.hands[s]?.pos === this.hp[s]) delete B.hands[s]; continue; } A.worldPos('upperChest', this.hp[s], e.set((g * 0.030 - 0.018) * k, (s === 'L' ? 0.118 : 0.150) * k, (s === 'L' ? 0.150 : 0.136) * k)); this.hr[s].copy(q0).multiply(handRot('id/b', s, q1)); const h = (B.hands[s] ??= { pos: this.hp[s], w: 1 }); h.pos = this.hp[s]; h.rot = this.hr[s]; h.w = this.lw[s]; h.world = true; h.pole = (this.pl[s]).set(g * 1.0, s === 'L' ? 1.5 : 0.75, 0.1); h.fingers = s === 'L' ? 'hold' : 'relax'; }
  }
  private hp: Record<Side, THREE.Vector3> = { L: V(), R: V() }; private hr: Record<Side, THREE.Quaternion> = { L: new THREE.Quaternion(), R: new THREE.Quaternion() }; private pl: Record<Side, THREE.Vector3> = { L: V(), R: V() };
  /** his hands, under her knees (used in his next frame) */
  private hold(dt: number) {
    const A = this.a, B = this.b, kb = B.body.hipH / 0.591; for (const s of SIDES) { const g = s === 'L' ? 1 : -1; this.hw[s] = damp(this.hw[s], this.busy[s] ? 0 : 1, 7, dt || 1); if (this.hw[s] < 0.01) { if (A.hands[s]?.pos === this.up[s]) delete A.hands[s]; continue; } B.worldPos('upperLeg' + s, b); B.worldPos('lowerLeg' + s, c); const p = this.up[s].copy(b).lerp(c, 0.66); A.root.worldToLocal(p); p.y -= 0.050 * kb; p.x += g * 0.010 * kb; handRot('fi/u', s, this.ur[s]); if (this.busy[s]) continue; const h = (A.hands[s] ??= { pos: p, w: 1 }); h.pos = p; h.rot = this.ur[s]; h.w = this.hw[s] * this.k; h.world = false; h.pole = this.pu[s].set(g * 0.32, -0.3, -1); h.fingers = 'cup'; }
  }
  private up: Record<Side, THREE.Vector3> = { L: V(), R: V() }; private ur: Record<Side, THREE.Quaternion> = { L: new THREE.Quaternion(), R: new THREE.Quaternion() }; private pu: Record<Side, THREE.Vector3> = { L: V(), R: V() };
}
const b_ = V(); void m; void a; void q2;
