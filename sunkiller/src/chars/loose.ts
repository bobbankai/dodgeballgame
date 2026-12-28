// A long thing that is usually in somebody's fist, and sometimes is not: held so that it points where they mean it to, thrown, left
// shivering in whatever it hit, sent whirling through the air, and caught again. Its own +y runs from the butt to the point; its
// origin is where the fist closes. `update` comes after the body has been worked out for this picture.
import * as THREE from 'three/webgpu';
import type { Actor } from './actor';
import { clamp, ease } from '../core/math';

const Y = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(), O = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), M = new THREE.Matrix4(), W = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
type Way = (t: number, p: THREE.Vector3, q: THREE.Quaternion) => void;

export class Loose {
  /** where its origin is and how it lies, in the world */ p = new THREE.Vector3(); q = new THREE.Quaternion(); /** seconds since it left the hand, or came to rest, or was sent flying */ t = 0;
  /** 0: as the fist holds it … 1: pointing at `to`, whatever the wrist does */ aim = 0; /** metres it is pushed through the fist toward its point */ slide = 0; to: (() => THREE.Vector3) | null = null; free = false;
  private way: Way | null = null; private rest = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() }; private melt = 0; private meltT = 1; private p0 = new THREE.Vector3(); private q0 = new THREE.Quaternion(); private shake: { a: number; f: number; k: number; t: number; ax: THREE.Vector3 } | null = null; private after: (() => void) | null = null; private T = 0;
  /** `len` = from the origin to the point */
  constructor(public a: Actor, public o: THREE.Object3D, public len = 1.83) { this.rest.p.copy(o.position); this.rest.q.copy(o.quaternion); this.rest.s.copy(o.scale); }
  /** as the hand has it, in the world */ private held(p: THREE.Vector3, q: THREE.Quaternion) { const g = this.o.parent!; g.updateWorldMatrix(true, false); M.compose(O.copy(this.rest.p).setZ(this.rest.p.z + this.slide), this.rest.q, ONE).premultiply(g.matrixWorld).decompose(p, q, S); if (this.aim > 0.001 && this.to) { D.copy(this.to()).sub(p).normalize(); O.copy(Y).applyQuaternion(q); R.setFromUnitVectors(O, D); Q.identity().slerp(R, clamp(this.aim)); q.premultiply(Q); } }
  /** a place on it, metres from the origin toward the point (−0.94 the butt, 1.04 the lantern, 1.83 the tip) */ at(y: number, out = new THREE.Vector3()) { return out.set(0, y, 0).applyQuaternion(this.q).add(this.p); }
  /** which way it points */ dir(out = new THREE.Vector3()) { return out.copy(Y).applyQuaternion(this.q); }
  private go(way: Way, sec: number, after?: () => void) { this.p0.copy(this.p); this.q0.copy(this.q); this.way = way; this.t = 0; this.T = sec; this.free = true; this.after = after ?? null; this.shake = null; return this; }
  /** let go of: in `sec` its point is `deep` metres inside `to`; it turns about its own length as it goes */
  throw(to: THREE.Vector3, sec: number, o: { deep?: number; turns?: number; late?: number; hit?: () => void; arc?: number } = {}) {
    const from = this.p.clone(), d = to.clone().sub(from).normalize(), end = to.clone().addScaledVector(d, (o.deep ?? 0.3) - this.len), turns = o.turns ?? 1.5, aim = new THREE.Quaternion(), up = o.arc ?? 0; O.copy(Y).applyQuaternion(this.q); aim.setFromUnitVectors(O, d).multiply(this.q);
    this.go((t, p, q) => { const u = clamp(t / sec); p.lerpVectors(from, end, u); p.y += 4 * up * u * (1 - u); q.copy(this.q0).slerp(aim, clamp(u * 5)); Q.setFromAxisAngle(d, u * turns * Math.PI * 2); q.premultiply(Q); }, sec, () => { this.shiver(0.07); o.hit?.(); }); this.t = o.late ?? 0; return this;
  }
  /** what holds the point still lets the rest of it swing */
  shiver(a = 0.07, f = 9, k = 4.2) { D.copy(Y).applyQuaternion(this.q); O.set(D.z, 0.35, -D.x).cross(D).normalize(); this.shake = { a, f, k, t: 0, ax: O.clone() }; }
  /** left where it is */ lie(p: THREE.Vector3, dir: THREE.Vector3) { this.p.copy(p); this.q.setFromUnitVectors(Y, D.copy(dir).normalize()); const P = this.p.clone(), q1 = this.q.clone(); return this.go((_t, a, b) => { a.copy(P); b.copy(q1); }, 0); }
  /** sent whirling, end over end; whoever owns it has it again after `sec` */
  whirl(sec: number, o: { up?: number; turns?: number; axis?: THREE.Vector3; late?: number; hit?: () => void } = {}) {
    const from = this.p.clone(), up = o.up ?? 1.5, turns = o.turns ?? 2, ax = (o.axis ?? D.copy(Y).applyQuaternion(this.q).cross(Y)).clone().normalize(), hp = new THREE.Vector3(), hq = new THREE.Quaternion(), back = new THREE.Quaternion();
    // it is thrown so that its last turn ends in the hand
    this.go((t, p, q) => { const u = clamp(t / sec); this.held(hp, hq); p.lerpVectors(from, hp, u); p.y += 4 * up * u * (1 - u); back.setFromAxisAngle(ax, -(1 - u) * turns * Math.PI * 2); q.copy(hq).premultiply(back); if (u < 0.18) { Q.copy(q); q.copy(this.q0).slerp(Q, ease('io', u / 0.18)); } }, sec, () => { o.hit?.(); this.grab(0.06); }); this.t = o.late ?? 0; return this;
  }
  /** back in the fist, from wherever it is */ grab(sec = 0.10) { this.p0.copy(this.p); this.q0.copy(this.q); this.free = false; this.way = null; this.shake = null; this.after = null; this.melt = 1; this.meltT = Math.max(1e-3, sec); return this; }
  update(dt: number) {
    const o = this.o;
    if (this.free && this.way) {
      this.t += dt; this.way(this.t, this.p, this.q); if (this.after && this.t >= this.T) { const f = this.after; this.after = null; f(); }
      if (this.free && this.shake) { const s = this.shake; s.t += dt; const an = s.a * Math.exp(-s.t * s.k) * Math.sin(s.t * s.f * Math.PI * 2); if (Math.abs(an) > 1e-5) { this.at(this.len - 0.25, D); Q.setFromAxisAngle(s.ax, an); this.p.sub(D).applyQuaternion(Q).add(D); this.q.premultiply(Q); } }
    }
    if (!this.free) { this.held(this.p, this.q); if (this.melt > 0) { this.melt = Math.max(0, this.melt - dt / this.meltT); const k = ease('io', this.melt); this.p.lerp(this.p0, k); this.q.slerp(this.q0, k); } else if (this.aim <= 0.001) { o.position.copy(this.rest.p); o.position.z += this.slide; o.quaternion.copy(this.rest.q); o.scale.copy(this.rest.s); return; } }
    const g = o.parent!; g.updateWorldMatrix(true, false); W.compose(this.p, this.q, ONE); M.copy(g.matrixWorld).invert().multiply(W).decompose(o.position, o.quaternion, o.scale);
  }
  /** as if nothing had happened */ reset() { this.free = false; this.way = null; this.shake = null; this.after = null; this.melt = 0; this.aim = 0; this.slide = 0; this.to = null; this.o.position.copy(this.rest.p); this.o.quaternion.copy(this.rest.q); this.o.scale.copy(this.rest.s); }
}
