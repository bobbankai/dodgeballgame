// Hair, coats, scarves: chains of bones that lag, swing, catch the wind and stay out of the legs.
import * as THREE from 'three/webgpu';
type Joint = { bone: THREE.Bone; len: number; axis: THREE.Vector3; cur: THREE.Vector3; prev: THREE.Vector3 };
type Chain = { joints: Joint[]; parent: THREE.Object3D; k: number; drag: number; g: number; r: number; kind: string; /** paper over a face: it lifts off, it never goes in */ mask: boolean; seed: number; r0: THREE.Vector3; ride: { leg: THREE.Object3D; w: number; way: number }[] };
export type Capsule = { a: THREE.Object3D; b: THREE.Object3D; r: number; off?: THREE.Vector3 };
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), q4 = new THREE.Quaternion(), pw = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), rest = new THREE.Vector3(), ahd = new THREE.Vector3(), loc = new THREE.Vector3(), s0 = new THREE.Vector3();
type Arm = { ax: number; ay: number; az: number; bx: number; by: number; bz: number; r: number; /** Away from the body, at the elbow and at the palm. */ o: THREE.Vector3; q: THREE.Vector3 };
export class Springs {
  chains: Chain[] = []; /** Neighbouring strips of one garment. */ private links: [Chain, Chain][] = []; caps: Capsule[] = []; /** The forearms down to the palms: whatever hangs from the belt keeps out of the hands, as far as `mind` says (only in scenes, where somebody looks). */ arms: Capsule[] = []; mind = 0; private belt: THREE.Object3D | null = null; wind = new THREE.Vector3(); /** How fast the whole body is moving: cloth feels the wind against that. */ vel = new THREE.Vector3(); scale = 1; weight = 1; floor = -99; /** The edge somebody sits on: a point of it, and which way the legs hang. Cloth behind the edge lies on the seat, cloth before it hangs down. */ seat: { p: THREE.Vector3; f: THREE.Vector3 } | null = null; private warm = 0; private lastH = 1 / 60; private bank = 0; private cw: { ax: number; ay: number; az: number; bx: number; by: number; bz: number; r: number }[] = []; private aw: Arm[] = [];
  constructor(private root: THREE.Object3D, defs: any[]) {
    const get = (k: string) => root.getObjectByName(k) as THREE.Bone; let i = 0;
    for (const f of defs) {
      const bones = f.bones.map(get).filter(Boolean) as THREE.Bone[]; if (!bones.length || !bones[0].parent) continue; const js: Joint[] = [];
      bones.forEach((bn, k) => { const nx = bones[k + 1]; const v = nx ? nx.position.clone() : f.tip ? new THREE.Vector3(...f.tip) : bn.position.clone().multiplyScalar(k ? .8 : .0); if (v.length() < .008) { if (k === 0 && !nx) v.set(0, -.05, 0); else return; } js.push({ bone: bn, len: v.length(), axis: v.clone().normalize(), cur: new THREE.Vector3(), prev: new THREE.Vector3() }); });
      if (js.length) this.chains.push({ joints: js, parent: bones[0].parent, k: f.stiffness, drag: f.drag, g: f.gravity, r: f.radius, kind: f.kind, mask: /^rib_mask/.test(bones[0].name), seed: i++ * 1.7, r0: bones[0].position.clone(), ride: [] });
    }
    const sets = new Map<string, Chain[]>(); for (const c of this.chains) { const m = /^(.*_c)\d+_\d+$/.exec(c.joints[0].bone.name); if (m) (sets.get(m[1]) || sets.set(m[1], []).get(m[1])!).push(c); }
    for (const s of sets.values()) { const p = s.map(c => c.joints[0].bone.position), gap = p.slice(1).reduce((t, q, k) => t + q.distanceTo(p[k]), 0) / Math.max(1, p.length - 1); for (let k = 0; k + 1 < s.length; k++) this.links.push([s[k], s[k + 1]]); if (s.length > 3 && p[0].distanceTo(p[s.length - 1]) < gap * 1.4) this.links.push([s[s.length - 1], s[0]]); }
  }
  reset() { this.warm = 0; }
  /** Which way is off the body, at `p`. */
  private away(p: THREE.Vector3, o: THREE.Vector3) { let best = 1e9; for (const k of this.cw) { const ex = k.bx - k.ax, ey = k.by - k.ay, ez = k.bz - k.az, ll = ex * ex + ey * ey + ez * ez || 1e-6; let u = ((p.x - k.ax) * ex + (p.y - k.ay) * ey + (p.z - k.az) * ez) / ll; u = u < 0 ? 0 : u > 1 ? 1 : u; const dx = p.x - k.ax - ex * u, dy = p.y - k.ay - ey * u, dz = p.z - k.az - ez * u, D = Math.sqrt(dx * dx + dy * dy + dz * dz); if (D - k.r < best && D > 1e-4) { best = D - k.r; o.set(dx / D, dy / D, dz / D); } } }
  /** Cloth lies under an arm, never over it, whichever side of it the wind has blown it to: `d` is how the point (x, y, z) has to move for that. */
  private under(k: Arm, x: number, y: number, z: number, R: number) {
    const ex = k.bx - k.ax, ey = k.by - k.ay, ez = k.bz - k.az, ll = ex * ex + ey * ey + ez * ez || 1e-6; let u = ((x - k.ax) * ex + (y - k.ay) * ey + (z - k.az) * ez) / ll; u = u < 0 ? 0 : u > 1 ? 1 : u; let ox = k.o.x + (k.q.x - k.o.x) * u, oy = k.o.y + (k.q.y - k.o.y) * u, oz = k.o.z + (k.q.z - k.o.z) * u; const ol = Math.max(1e-4, Math.sqrt(ox * ox + oy * oy + oz * oz)); ox /= ol; oy /= ol; oz /= ol;
    const dx = x - k.ax - ex * u, dy = y - k.ay - ey * u, dz = z - k.az - ez * u, s = dx * ox + dy * oy + dz * oz; if (s > .3) return false; const lx = dx - ox * s, ly = dy - oy * s, lz = dz - oz * s, w = R * R - lx * lx - ly * ly - lz * lz; if (w <= 0) return false; const m = s + Math.sqrt(w); if (m <= 0) return false; d.set(ox, oy, oz).multiplyScalar(-Math.min(m, .03)); return true;
  }
  /** The front of a skirt rides on the thighs and the back of it on the hamstrings: strips hung from the hips turn part of the way with whichever leg is under them. */
  rideOn(hips: THREE.Object3D, legs: THREE.Object3D[]) {
    this.belt = hips;
    for (const c of this.chains) { if (c.kind !== 'cloth' || c.parent !== hips) continue; const a = Math.atan2(c.r0.x, c.r0.z); for (const leg of legs) { const s = Math.sign(leg.position.x) || 1; for (const way of [1, -1]) { const q = a * s - (way > 0 ? .6 : 2.45), w = Math.max(0, Math.min(1, 1.25 - Math.abs(Math.atan2(Math.sin(q), Math.cos(q))) / 1.05)); if (w > .02) c.ride.push({ leg, w, way }); } } }
  }
  update(dt: number, time: number) {
    this.bank += dt; if (this.bank < .0045 && this.warm) return; dt = this.bank; this.bank = 0; // in a hit-pause or deep slow motion the moments are saved up: cloth simply stays where it is on the body
    if (dt <= 0) return; const steps = dt > .024 ? 2 : 1, h = Math.min(dt, .05) / steps; const cw = this.cw; cw.length = this.caps.length; const arms = this.mind > .02 && !!this.belt ? this.arms : [], aw = this.aw; aw.length = arms.length;
    this.caps.forEach((c, i) => { a.setFromMatrixPosition(c.a.matrixWorld); b.setFromMatrixPosition(c.b.matrixWorld); if (c.off) { q0.setFromRotationMatrix(c.a.matrixWorld); d.copy(c.off).applyQuaternion(q0); a.add(d); b.add(d); } cw[i] = { ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, r: c.r * this.scale }; });
    arms.forEach((c, i) => { const w = aw[i] || (aw[i] = { ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, r: 0, o: new THREE.Vector3(), q: new THREE.Vector3() }); a.setFromMatrixPosition(c.a.matrixWorld); b.setFromMatrixPosition(c.b.matrixWorld); w.ax = a.x; w.ay = a.y; w.az = a.z; w.bx = b.x; w.by = b.y; w.bz = b.z; w.r = c.r * this.scale * this.mind; this.away(a, w.o); this.away(b, w.q); });
    const first = this.warm < 1; this.warm++; if (first) this.lastH = h;
    const carry = h / this.lastH, hf = h * h * 60, top = (this.vel.length() + 7.5) * h; this.lastH = h; // speeds are per second: cloth slows with slow motion, stops in a hit-pause, and moves alike at 60 and 120 frames
    // the cloth stretched between two strips keeps a knee out as well as the strips do
    if (!first) for (const [A, B] of this.links) {
      const n0 = Math.min(A.joints.length, B.joints.length), R0 = A.r * A.parent.matrixWorld.getMaxScaleOnAxis() * .5;
      for (let j = 0; j < n0; j++) for (let half = 0; half < (j ? 2 : 1); half++) {
        const a1 = A.joints[j], b1 = B.joints[j], a0 = half ? A.joints[j - 1] : a1, b0 = half ? B.joints[j - 1] : b1; const mx = (a1.cur.x + b1.cur.x + a0.cur.x + b0.cur.x) / 4, my = (a1.cur.y + b1.cur.y + a0.cur.y + b0.cur.y) / 4, mz = (a1.cur.z + b1.cur.z + a0.cur.z + b0.cur.z) / 4;
        for (const k of aw) if (this.under(k, mx, my, mz, k.r)) { a1.cur.add(d); a1.prev.add(d); b1.cur.add(d); b1.prev.add(d); }
        for (let i = 2; i < cw.length; i++) { const k = cw[i], ex = k.bx - k.ax, ey = k.by - k.ay, ez = k.bz - k.az, ll = ex * ex + ey * ey + ez * ez || 1e-6; let u = ((mx - k.ax) * ex + (my - k.ay) * ey + (mz - k.az) * ez) / ll; u = u < 0 ? 0 : u > 1 ? 1 : u; const dx = mx - k.ax - ex * u, dy = my - k.ay - ey * u, dz = mz - k.az - ez * u, D = Math.sqrt(dx * dx + dy * dy + dz * dz), R = k.r * 1.2 + R0; if (D < R && D > 1e-5) { d.set(dx, dy, dz).multiplyScalar((R - D) / D); a1.cur.add(d); a1.prev.add(d); b1.cur.add(d); b1.prev.add(d); } }
      }
    }
    for (const c of this.chains) {
      c.parent.matrixWorld.decompose(pw, q0, s0); const sc = s0.x; const cloth = c.kind !== 'hair', scarf = c.kind === 'scarf';
      const gust = Math.max(.1, .55 + .45 * Math.sin(time * 1.9 + c.seed) + .3 * Math.sin(time * 5.3 + c.seed * 2.3)); /* it may drop, but it never blows the other way: in a strong wind that threw a scarf right over his head */ const wx = this.wind.x * gust, wy = this.wind.y * gust, wz = this.wind.z * gust; const wk = scarf ? 1.5 : cloth ? .5 : .16, vk = scarf ? 1.05 : cloth ? .24 : .11; let ax = wx * wk - this.vel.x * vk, az = wz * wk - this.vel.z * vk; const ay = wy * wk - this.vel.y * vk * .6;
      let fx = 0, fz = 0; if (scarf) { d.set(0, 0, 1).applyQuaternion(q0); const M = this.root.matrixWorld.elements, lie = Math.max(0, .75 - Math.hypot(d.x, d.z)); d.x += M[8] * lie; d.z += M[10] * lie; /* bent double, the chest looks at the ground: then what counts is which way he stands */ const dl = Math.hypot(d.x, d.z) || 1; fx = d.x / dl; fz = d.z / dl; const over = ax * fx + az * fz + .35 * Math.hypot(ax, az); if (over > 0) { ax -= fx * over; az -= fz * over; } } // whatever the weather, a hero's scarf streams behind him and never through his chest
      if (c.mask) ahd.set(0, 0, 1).applyQuaternion(q0);
      const A = Math.hypot(ax, az), fl = scarf ? Math.min(A, 7) * .55 : cloth ? Math.min(A, 5) * .22 : 0, ux = A > .01 ? -az / A : 0, uz = A > .01 ? ax / A : 0;
      const hung = aw.length > 0 && cloth && c.parent === this.belt, pq = q1.copy(q0); q2.identity(); if (c.ride.length) { const B = c.joints[0].bone; B.position.copy(c.r0); for (const { leg, w, way } of c.ride) { d.set(0, -1, 0).applyQuaternion(leg.quaternion); const f = w * .88 * Math.max(0, Math.min(1, d.z * way * 2.2)); if (f < .004) continue; q3.identity().slerp(leg.quaternion, f); B.position.sub(leg.position).applyQuaternion(q3).add(leg.position); q2.premultiply(q3); } } const Pm = c.parent.matrixWorld; let depth = 0, hx = 0, hy = 0, hz = 0;
      loc.copy(c.joints[0].bone.position).applyMatrix4(Pm); const nx0 = loc.x, nz0 = loc.z;
      for (const j of c.joints) {
        q4.copy(pq); if (!depth) q4.multiply(q2); rest.copy(j.axis).applyQuaternion(q4); const L = j.len * sc; depth++;
        if (first) { j.cur.copy(loc).addScaledVector(rest, L); j.prev.copy(j.cur); }
        for (let s = 0; s < steps; s++) {
          const dr = Math.pow(1 - c.drag, h * 60 * .55); t.copy(j.cur).sub(j.prev).multiplyScalar(s ? dr : dr * carry); const tl = t.length(); if (tl > top) t.multiplyScalar(top / tl); let ahead = 0; if (scarf) { ahead = (j.cur.x - nx0) * fx + (j.cur.z - nz0) * fz; const go = t.x * fx + t.z * fz; if (ahead > -.06 && go > 0) { t.x -= fx * go * .6; t.z -= fz * go * .6; } /* when the wind drops and he is bent low it would swing past under his chin like a pendulum */ } const w1 = fl * Math.sin(time * 12.5 - depth * 1.3 + c.seed), w2 = fl * .8 * Math.cos(time * 9.1 - depth * 1.05 + c.seed * 1.7); const st = c.k * hf * (cloth ? 1.7 : 3.4) * sc, g = c.g * hf * (cloth ? 1.5 : .5) * sc;
          n.copy(j.cur).add(t).addScaledVector(rest, st); n.y += (ay + w2) * hf - g; n.x += (ax + ux * w1) * hf; n.z += (az + uz * w1) * hf; if (ahead > 0) { n.x -= fx * ahead * 3.3 * hf; n.z -= fz * ahead * 3.3 * hf; }
          const lm = cloth ? Infinity : L * 1.2; if (n.distanceTo(loc) > lm * 4) n.copy(loc).addScaledVector(rest, L);
          n.sub(loc).setLength(L);
          if (cloth && !scarf) { const lim = (depth > 1 ? .22 : .10) * L, c0 = n.dot(rest); if (c0 < lim) { n.addScaledVector(rest, -c0); const p = n.length(); if (p > 1e-5) n.multiplyScalar(Math.sqrt(L * L - lim * lim) / p).addScaledVector(rest, lim); else n.copy(rest).multiplyScalar(L); } } // a skirt may fly level with the belt, never over it
          if (c.mask) { const o = n.dot(ahd) - j.axis.z * L; if (o < 0) n.addScaledVector(ahd, -o).setLength(L); } // however the head jerks, the face stays behind its paper
          n.add(loc); hx = n.x; hy = n.y; hz = n.z;
          if (hung) for (const k of aw) if (this.under(k, n.x, n.y, n.z, k.r) || this.under(k, (n.x + loc.x) / 2, (n.y + loc.y) / 2, (n.z + loc.z) / 2, k.r)) n.add(d).sub(loc).setLength(L).add(loc); // the hands first: the body has the last word
          if (cloth) for (const k of cw) {
            const ex = k.bx - k.ax, ey = k.by - k.ay, ez = k.bz - k.az, ll = ex * ex + ey * ey + ez * ez || 1e-6; let u = ((n.x - k.ax) * ex + (n.y - k.ay) * ey + (n.z - k.az) * ez) / ll; u = u < 0 ? 0 : u > 1 ? 1 : u; const cx = k.ax + ex * u, cy = k.ay + ey * u, cz = k.az + ez * u; let dx = n.x - cx, dy = n.y - cy, dz = n.z - cz, D = Math.sqrt(dx * dx + dy * dy + dz * dz); const R = k.r + c.r * sc * .5; if (D < R && scarf) { const o = dx * fx + dz * fz; if (o > 0) { dx -= fx * o; dz -= fz * o; dy += o * .6; D = Math.sqrt(dx * dx + dy * dy + dz * dz); } } /* an arm or a shoulder puts it over or beside itself, never out in front: from there it would fly round his neck */ if (D < R && D > 1e-5) { const f = R / D; n.set(cx + dx * f, cy + dy * f, cz + dz * f); n.sub(loc).setLength(L).add(loc); }
          }
          if (cloth) for (const k of cw) { // and the stretch between two joints, or a raised knee goes straight through it
            const mx = (n.x + loc.x) / 2, my = (n.y + loc.y) / 2, mz = (n.z + loc.z) / 2, ex = k.bx - k.ax, ey = k.by - k.ay, ez = k.bz - k.az, ll = ex * ex + ey * ey + ez * ez || 1e-6; let u = ((mx - k.ax) * ex + (my - k.ay) * ey + (mz - k.az) * ez) / ll; u = u < 0 ? 0 : u > 1 ? 1 : u; let dx = mx - k.ax - ex * u, dy = my - k.ay - ey * u, dz = mz - k.az - ez * u, D = Math.sqrt(dx * dx + dy * dy + dz * dz); const R = k.r + c.r * sc * .35; if (D < R && scarf) { const o = dx * fx + dz * fz; if (o > 0) { dx -= fx * o; dz -= fz * o; dy += o * .6; D = Math.sqrt(dx * dx + dy * dy + dz * dz); } } if (D < R && D > 1e-5) { const f = (R - D) / D * 1.8; n.x += dx * f; n.y += dy * f; n.z += dz * f; n.sub(loc).setLength(L).add(loc); }
          }
          const low = this.seat && (n.x - this.seat.p.x) * this.seat.f.x + (n.z - this.seat.p.z) * this.seat.f.z < 0 ? Math.max(this.seat.p.y, this.floor) : this.floor; if (cloth && n.y < low + .02) { n.y = low + .02; n.sub(loc).setLength(L).add(loc); }
          j.prev.copy(j.cur); if (cloth) { j.prev.x += (n.x - hx) * .7; j.prev.y += (n.y - hy) * .7; j.prev.z += (n.z - hz) * .7; } j.cur.copy(n); // a knee moves the cloth aside, it does not kick it
        }
        d.copy(j.cur).sub(loc).normalize(); q0.setFromUnitVectors(rest, d); if (this.weight < 1) q0.slerp(new THREE.Quaternion(), 1 - this.weight);
        const wq = q0.multiply(q4); j.bone.quaternion.copy(pq).invert().multiply(wq); pq.copy(wq); const nx = c.joints[depth]; if (nx) { loc.add(d.copy(nx.bone.position).multiplyScalar(sc).applyQuaternion(pq)); }
      }
    }
  }
}
