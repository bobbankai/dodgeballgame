// Hair, coats, scarves: chains of bones that lag, swing, catch the wind and stay out of the legs.
import * as THREE from 'three/webgpu';
type Joint = { bone: THREE.Bone; len: number; axis: THREE.Vector3; cur: THREE.Vector3; prev: THREE.Vector3 };
type Chain = { joints: Joint[]; parent: THREE.Object3D; k: number; drag: number; g: number; r: number; kind: string; seed: number };
export type Capsule = { a: THREE.Object3D; b: THREE.Object3D; r: number; off?: THREE.Vector3 };
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), pw = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), rest = new THREE.Vector3(), loc = new THREE.Vector3(), s0 = new THREE.Vector3();
export class Springs {
  chains: Chain[] = []; caps: Capsule[] = []; wind = new THREE.Vector3(); scale = 1; weight = 1; floor = -99; private warm = 0; private cw: { ax: number; ay: number; az: number; bx: number; by: number; bz: number; r: number }[] = [];
  constructor(root: THREE.Object3D, defs: any[]) {
    const get = (k: string) => root.getObjectByName(k) as THREE.Bone; let i = 0;
    for (const f of defs) {
      const bones = f.bones.map(get).filter(Boolean) as THREE.Bone[]; if (!bones.length || !bones[0].parent) continue; const js: Joint[] = [];
      bones.forEach((bn, k) => { const nx = bones[k + 1]; const v = nx ? nx.position.clone() : f.tip ? new THREE.Vector3(...f.tip) : bn.position.clone().multiplyScalar(k ? .8 : .0); if (v.length() < .008) { if (k === 0 && !nx) v.set(0, -.05, 0); else return; } js.push({ bone: bn, len: v.length(), axis: v.clone().normalize(), cur: new THREE.Vector3(), prev: new THREE.Vector3() }); });
      if (js.length) this.chains.push({ joints: js, parent: bones[0].parent, k: f.stiffness, drag: f.drag, g: f.gravity, r: f.radius, kind: f.kind, seed: i++ * 1.7 });
    }
  }
  reset() { this.warm = 0; }
  update(dt: number, time: number) {
    if (dt <= 0) return; const steps = dt > .024 ? 2 : 1, h = Math.min(dt, .05) / steps; const cw = this.cw; cw.length = this.caps.length;
    this.caps.forEach((c, i) => { a.setFromMatrixPosition(c.a.matrixWorld); b.setFromMatrixPosition(c.b.matrixWorld); if (c.off) { q0.setFromRotationMatrix(c.a.matrixWorld); d.copy(c.off).applyQuaternion(q0); a.add(d); b.add(d); } cw[i] = { ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, r: c.r * this.scale }; });
    const first = this.warm < 1; this.warm++;
    for (const c of this.chains) {
      c.parent.matrixWorld.decompose(pw, q0, s0); const sc = s0.x; const cloth = c.kind !== 'hair', scarf = c.kind === 'scarf';
      const gust = .55 + .45 * Math.sin(time * 1.9 + c.seed) + .3 * Math.sin(time * 5.3 + c.seed * 2.3); const wx = this.wind.x * gust, wy = this.wind.y * gust, wz = this.wind.z * gust; const wk = scarf ? 1.5 : cloth ? .5 : .16;
      const pq = q1.copy(q0); let px = pw.x, py = pw.y, pz = pw.z; void px; const Pm = c.parent.matrixWorld; let depth = 0;
      loc.copy(c.joints[0].bone.position).applyMatrix4(Pm);
      for (const j of c.joints) {
        rest.copy(j.axis).applyQuaternion(pq); const L = j.len * sc; depth++;
        if (first) { j.cur.copy(loc).addScaledVector(rest, L); j.prev.copy(j.cur); }
        for (let s = 0; s < steps; s++) {
          const dr = Math.pow(1 - c.drag, h * 60 * .55); t.copy(j.cur).sub(j.prev).multiplyScalar(dr); const st = c.k * h * (cloth ? 1.7 : 3.4) * sc, g = c.g * h * (cloth ? 1.5 : .5) * sc;
          n.copy(j.cur).add(t).addScaledVector(rest, st); n.y -= g; n.x += wx * h * wk; n.y += wy * h * wk; n.z += wz * h * wk;
          const lm = cloth ? Infinity : L * 1.2; if (n.distanceTo(loc) > lm * 4) n.copy(loc).addScaledVector(rest, L);
          n.sub(loc).setLength(L).add(loc);
          if (cloth) for (const k of cw) {
            const ex = k.bx - k.ax, ey = k.by - k.ay, ez = k.bz - k.az, ll = ex * ex + ey * ey + ez * ez || 1e-6; let u = ((n.x - k.ax) * ex + (n.y - k.ay) * ey + (n.z - k.az) * ez) / ll; u = u < 0 ? 0 : u > 1 ? 1 : u; const cx = k.ax + ex * u, cy = k.ay + ey * u, cz = k.az + ez * u; const dx = n.x - cx, dy = n.y - cy, dz = n.z - cz, D = Math.sqrt(dx * dx + dy * dy + dz * dz), R = k.r + c.r * sc * .5; if (D < R && D > 1e-5) { const f = R / D; n.set(cx + dx * f, cy + dy * f, cz + dz * f); n.sub(loc).setLength(L).add(loc); }
          }
          if (cloth && n.y < this.floor + .02) { n.y = this.floor + .02; n.sub(loc).setLength(L).add(loc); }
          j.prev.copy(j.cur); j.cur.copy(n);
        }
        d.copy(j.cur).sub(loc).normalize(); q0.setFromUnitVectors(rest, d); if (this.weight < 1) q0.slerp(new THREE.Quaternion(), 1 - this.weight);
        const wq = q0.multiply(pq); j.bone.quaternion.copy(pq).invert().multiply(wq); pq.copy(wq); const nx = c.joints[depth]; if (nx) { loc.add(d.copy(nx.bone.position).multiplyScalar(sc).applyQuaternion(pq)); }
        px = loc.x; py = loc.y; pz = loc.z; void py; void pz;
      }
    }
  }
}
