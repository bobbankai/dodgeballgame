// What makes a slope look like land and not like a cushion: beds of rock that come out of it as steps, and the walls people
// once piled up between their fields, fallen in here and there.
import * as THREE from 'three/webgpu';
import { clamp, fbm2, h2, noise2, sstep, type Rng } from '../core/math';
import type { Put } from './kit';

/** the ground at height h, broken into beds of rock `H` metres thick that lie at a tilt. `k` = how much of it (0 = as it was) */
export function beds(h: number, x: number, z: number, k: number, H = 3) {
  if (k <= 0) return h; const t = h / H + x * 0.046 - z * 0.018 + (fbm2(x * 0.028 - 4, z * 0.028 + 7) - 0.5) * 2.2, i = Math.floor(t), f = t - i, /* hard beds stand out as walls, soft ones lie as slopes, and no ledge goes on for ever */ hard = h2(i, 17), w = sstep(0.28, 0.50, fbm2(x * 0.043 + 31, z * 0.043)) * (0.35 + 0.65 * sstep(0.36, 0.58, fbm2(x * 0.115 + i * 5.3, z * 0.115 - i * 2.9))) * (0.45 + 0.75 * hard); return h + (sstep(0.24, 0.62, f) - f) * H * 0.9 * k * Math.min(w, 1);
}

const PIECE = 1.92;
/** stones laid without mortar along a line of points (kit file 'walls'): whole pieces, pieces that have slid down at one end, heaps, gaps. They follow the slope, but every stone stays upright. Put each list down with Batch.many */
export function fieldWall(R: Rng, o: { pts: [number, number][]; at(x: number, z: number): number; h?: number; /** how much of it has fallen, 0..1 */ torn?: number }): Map<string, Put[]> {
  const out = new Map<string, Put[]>(), L: [number, number][] = [o.pts[0]]; let left = PIECE; for (let i = 1; i < o.pts.length; i++) { let [ax, az] = o.pts[i - 1]; const [bx, bz] = o.pts[i]; let d = Math.hypot(bx - ax, bz - az); while (d >= left) { ax += ((bx - ax) * left) / d; az += ((bz - az) * left) / d; L.push([ax, az]); d = Math.hypot(bx - ax, bz - az); left = PIECE; } left -= d; }
  const seed = R.range(0, 90), torn = o.torn ?? 0.35, n = L.length - 1, tall = (i: number) => sstep(torn - 0.10, torn + 0.10, noise2(i * 0.41 + seed, 3.7)) * (i === 0 || i === n ? 0 : 1);
  for (let i = 0; i < n; i++) {
    const a = tall(i), b = tall(i + 1), m = (a + b) / 2, name = m > 0.72 ? (R.next() < 0.5 ? 'fwall0' : 'fwall1') : m > 0.30 ? 'fwall2' : 'fwall3'; if (name === 'fwall3' && R.next() < 0.45) continue; let p = L[i], q = L[i + 1]; if (name === 'fwall2' ? b > a : R.next() < 0.5) [p, q] = [q, p];
    const y0 = o.at(...p), y1 = o.at(...q); if (Math.abs(y1 - y0) > 2.4) continue; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = PIECE / 2, x = (q[0] - p[0]) / l, z = (q[1] - p[1]) / l, h = (o.h ?? 1) * R.range(0.92, 1.1), w = R.range(0.92, 1.12), M = new THREE.Matrix4().makeBasis(new THREE.Vector3(x * k, (y1 - y0) / 2, z * k), new THREE.Vector3(0, h, 0), new THREE.Vector3(-z * w, 0, x * w)); M.setPosition((p[0] + q[0]) / 2, (y0 + y1) / 2 - 0.03, (p[1] + q[1]) / 2); let list = out.get(name); if (!list) out.set(name, (list = [])); list.push({ m: M, tint: `#${new THREE.Color().setScalar(clamp(R.range(0.8, 1))).getHexString()}` });
  } return out;
}
