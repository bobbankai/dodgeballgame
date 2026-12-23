// Small things on a string: they hang from a hand or a sash, swing when it moves, and come to rest against whoever carries them.
import * as THREE from 'three/webgpu';
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), l = V(), UP = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), r = new THREE.Quaternion();
export class Pendulum {
  /** Where the weight is and how fast it moves, in the world. */
  p = V(); v = V(); private from = V(); private still = true;
  /** `len`: from the knot to the weight, in metres. */
  constructor(public len: number) {}
  /** `at`: the knot now. `body`: how whoever carries it is turned, `front`: how far ahead of the knot, at least, the weight must stay so as not to sink into them. */
  step(dt: number, at: THREE.Vector3, body?: THREE.Quaternion, front = -9) {
    if (this.still || this.from.distanceToSquared(at) > .5) { this.still = false; this.from.copy(at); this.p.copy(at).addScaledVector(UP, -this.len); this.v.set(0, 0, 0); if (body) this.p.add(a.set(0, 0, Math.max(0, front)).applyQuaternion(body)); }
    const n = Math.max(1, Math.min(12, Math.ceil(dt * 240))), h = dt / n; if (h <= 1e-6) return; if (body) r.copy(body).invert();
    for (let i = 1; i <= n; i++) { b.copy(this.from).lerp(at, i / n); c.copy(this.p); this.v.y -= 9.8 * h; this.v.multiplyScalar(Math.exp(-h * 1.9)); this.p.addScaledVector(this.v, h); a.copy(this.p).sub(b).setLength(this.len); if (body) { l.copy(a).applyQuaternion(r); if (l.z < front) { l.z = front; l.setLength(this.len); a.copy(l.applyQuaternion(body)); } } this.p.copy(b).add(a); this.v.copy(this.p).sub(c).multiplyScalar(1 / h); const m = this.v.length(); if (m > 3.2) this.v.multiplyScalar(3.2 / m); }
    this.from.copy(at);
  }
  /** Turns and places `o`, whose own y axis runs from the weight (at `down` below its origin) up to the knot. */
  pose(o: THREE.Object3D, at: THREE.Vector3, face: THREE.Quaternion) { a.copy(at).sub(this.p).normalize(); b.copy(UP).applyQuaternion(face); q.setFromUnitVectors(b, a).multiply(face); const P = o.parent!; P.getWorldQuaternion(r).invert(); o.quaternion.copy(r).multiply(q); o.position.copy(this.p); P.worldToLocal(o.position); }
  reset() { this.still = true; }
}
