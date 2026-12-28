// A hanging bridge: boards on ropes, and it is really hung up. Two rows of points under gravity, tied to each other and to the
// two ends. It gives under a foot, swings in the wind, and when somebody cuts it, it falls the way a bridge falls.
import * as THREE from 'three/webgpu';
import { CelMaterial } from '../render/cel';
import { movers } from '../render/motion';
import { G } from '../render/globals';
import { Rng, clamp } from '../core/math';
import type { Wires } from './glows';

const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V(), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
export class Ropeway {
  mesh: THREE.InstancedMesh; p: THREE.Vector3[] = []; private q: THREE.Vector3[] = []; private rest: THREE.Vector3[]; private inv: number[] = []; private L0: number; private sleep = 0; private lines: number[] = []; /** 0 hanging, 1 the near end is cut, 2 the far end is cut, 3 both */ cuts = 0; private size: number[] = []; private acc = 0;
  /** from A to B, `n` boards, `w` wide */
  constructor(parent: THREE.Object3D, private wires: Wires, public A: THREE.Vector3, public B: THREE.Vector3, public n = 44, public w = 1.7, sag = 2.4) {
    const dir = B.clone().sub(A).setY(0).normalize(), side = new THREE.Vector3(dir.z, 0, -dir.x), R = new Rng(23); for (let i = 0; i <= n; i++) { const u = i / n, m = A.clone().lerp(B, u); m.y -= sag * 4 * u * (1 - u); for (const s of [1, -1]) { const x = m.clone().addScaledVector(side, (s * w) / 2); this.p.push(x); this.q.push(x.clone()); this.inv.push(i === 0 || i === n ? 0 : 1); } } let L = 0; for (let i = 0; i < n; i++) L += this.p[i * 2].distanceTo(this.p[i * 2 + 2]); this.L0 = (L / n) * 1.0008; this.rest = this.p.map((x) => x.clone());
    const board = new THREE.BoxGeometry(w + 0.16, 0.06, 1, 4, 1, 1), P = board.attributes.position, col = new Float32Array(P.count * 4), k = new THREE.Color(); for (let i = 0; i < P.count; i++) { P.setY(i, P.getY(i) - 0.0 + Math.sin(P.getX(i) * 5) * 0.004); k.set(P.getY(i) > 0 ? '#6d5133' : '#3a2817'); col.set([k.r, k.g, k.b, 1], i * 4); } board.setAttribute('color', new THREE.BufferAttribute(col, 4));
    this.mesh = new THREE.InstancedMesh(board, new CelMaterial({ kind: 'world', vc: true, detail: 0.5 }), n - 1); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'hanging bridge'; for (let i = 0; i < n - 1; i++) { this.size.push(R.range(0.66, 0.82)); this.mesh.setColorAt(i, new THREE.Color('#ffffff').multiplyScalar(R.range(0.72, 1.12))); } parent.add(this.mesh); movers(this.mesh);
    for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) { this.lines.push(wires.n); wires.line(this.p[i * 2 + (s % 2)], this.p[i * 2 + 2 + (s % 2)], 0.028, 0); } for (let i = 0; i <= n; i += 2) for (let s = 0; s < 2; s++) { this.lines.push(wires.n); wires.line(this.p[i * 2 + s], this.p[i * 2 + s], 0.014, 0); }
    this.draw();
  }
  /** somebody puts a foot down at x: it gives way a little there */ step(x: THREE.Vector3, k = 1) { for (let i = 0; i < this.p.length; i++) { const r = this.p[i].distanceTo(x); if (r < 2.2) this.q[i].y += 0.010 * k * (1 - r / 2.2); } this.sleep = 0; }
  /** cut it at one end: 1 near (A), 2 far (B) */ cut(end: 1 | 2) { this.cuts |= end; const n = this.n; if (end === 1) this.inv[0] = this.inv[1] = 1; else this.inv[n * 2] = this.inv[n * 2 + 1] = 1; for (let i = 0; i < this.q.length; i++) this.q[i].copy(this.p[i]).y += 0.004; this.sleep = 0; }
  mend() { this.cuts = 0; this.rest.forEach((x, i) => { this.p[i].copy(x); this.q[i].copy(x); this.inv[i] = i < 2 || i >= this.n * 2 ? 0 : 1; }); this.sleep = 0; this.draw(); }
  /** how high its boards are at the middle of (x, z), or -Infinity beside it */
  at(x: number, z: number) { if (this.cuts) return -Infinity; const n = this.n; let best = -Infinity; for (let i = 0; i < n; i++) { a.copy(this.p[i * 2]).add(this.p[i * 2 + 1]).multiplyScalar(0.5); b.copy(this.p[i * 2 + 2]).add(this.p[i * 2 + 3]).multiplyScalar(0.5); const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz, t = ((x - a.x) * dx + (z - a.z) * dz) / l2; if (t < -0.02 || t > 1.02) continue; const s = Math.abs((x - a.x) * dz - (z - a.z) * dx) / Math.sqrt(l2); if (s < this.w / 2 - 0.18) best = Math.max(best, a.y + (b.y - a.y) * clamp(t)); } return best; }
  update(dt: number) { if (this.sleep > 2 && !this.cuts) return; this.acc += Math.min(dt, 0.05); let moved = 0, did = false; while (this.acc >= 1 / 90) { this.acc -= 1 / 90; did = true; moved = this.solve(1 / 90); } if (!did) return; this.sleep = moved < 0.0004 ? this.sleep + dt : 0; this.draw(); }
  private solve(h: number) {
    const n = this.n, damp = this.cuts ? 0.9985 : 0.992, w = G.wind.value as THREE.Vector3, t = G.time.value as number; let most = 0; for (let i = 0; i < this.p.length; i++) { if (!this.inv[i]) continue; const p = this.p[i], q = this.q[i]; c.copy(p); const gust = Math.sin(t * 1.3 + p.x * 0.12) * 0.25 + 0.1; p.x += (p.x - q.x) * damp + w.x * gust * h * h; p.z += (p.z - q.z) * damp + w.z * gust * h * h; p.y += (p.y - q.y) * damp - 9.8 * h * h; most = Math.max(most, c.distanceToSquared(q)); q.copy(c); if (p.y < -78) p.y = -78; }
    const tie = (i: number, j: number, L: number, k = 1) => { const wi = this.inv[i], wj = this.inv[j], s = wi + wj; if (!s) return; d.copy(this.p[j]).sub(this.p[i]); const l = d.length(); if (l < 1e-6) return; d.multiplyScalar(((l - L) / l / s) * k); this.p[i].addScaledVector(d, wi); this.p[j].addScaledVector(d, -wj); };
    for (let it = 0; it < 14; it++) { const back = it % 2; for (let e = 0; e < n; e++) { const i = back ? n - 1 - e : e; tie(i * 2, i * 2 + 2, this.L0); tie(i * 2 + 1, i * 2 + 3, this.L0); } for (let i = 0; i <= n; i++) tie(i * 2, i * 2 + 1, this.w); }
    return Math.sqrt(most) / h > 0.02 ? 1 : 0;
  }
  private draw() {
    const n = this.n, up = V(), ax = V(), side = V(), H = 1.02; for (let i = 1; i < n; i++) { const l = this.p[i * 2], r = this.p[i * 2 + 1]; side.copy(l).sub(r).normalize(); ax.copy(this.p[i * 2 + 2]).sub(this.p[i * 2 - 2]).normalize(); up.crossVectors(ax, side).normalize(); ax.crossVectors(side, up); M.makeBasis(side, up, ax); a.copy(l).add(r).multiplyScalar(0.5).addScaledVector(up, 0.02); M.setPosition(a); M.scale(ONE.set(1, 1, this.size[i - 1])); this.mesh.setMatrixAt(i - 1, M); } this.mesh.instanceMatrix.needsUpdate = true;
    const rail = (i: number, s: number, o: THREE.Vector3) => { const l = this.p[i * 2], r = this.p[i * 2 + 1], e = i < n ? 1 : -1; side.copy(l).sub(r).normalize(); ax.copy(this.p[(i + e) * 2]).sub(this.p[i * 2]).multiplyScalar(e).normalize(); up.crossVectors(ax, side).normalize(); if (this.cuts) up.y -= 0.55; return o.copy(this.p[i * 2 + s]).addScaledVector(up, H - (this.cuts ? 0.2 : 0)); };
    let k = 0; for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) { if (s < 2) this.wires.set(this.lines[k++], this.p[i * 2 + s], this.p[i * 2 + 2 + s]); else this.wires.set(this.lines[k++], rail(i, s - 2, a), rail(i + 1, s - 2, b)); } for (let i = 0; i <= n; i += 2) for (let s = 0; s < 2; s++) this.wires.set(this.lines[k++], this.p[i * 2 + s], rail(i, s, a));
  }
}
