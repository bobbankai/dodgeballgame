// Light that many small lamps lay on a place. A graphics card is asked for eight lamps at a time; a market has sixty. So the light of
// every lamp that stands still is worked out once, seen from above: how much of it arrives at each spot, from which side, and how high
// the lamp hangs. What stands in the way throws its shadow. Whoever walks through is lit by it like everything else (cel.ts).
import * as THREE from 'three/webgpu';
import { G, POOL_H, POOL_W, poolTex } from './globals';
import type { Solid } from '../game/types';

interface Lit { x: number; y: number; z: number; k: number; r: number }
/** does s stand between a point on the floor and a lamp? (what the point itself lies in does not count: that is the top of a table) */
function blocks(s: Solid, x: number, y: number, z: number, l: Lit) {
  const dx = l.x - x, dz = l.z - z, dy = l.y - y; let a = 0, b = 1;
  if (s.r !== undefined && s.hx === undefined) { const ox = x - s.x, oz = z - s.z, A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - s.r * s.r; if (C < 0 || A < 1e-6) return false; const D = B * B - A * C; if (D <= 0) return false; const q = Math.sqrt(D); a = (-B - q) / A; b = (-B + q) / A; }
  else { const c = Math.cos(((s.yaw ?? 0) * Math.PI) / 180), n = Math.sin(((s.yaw ?? 0) * Math.PI) / 180), ox = x - s.x, oz = z - s.z, px = ox * c - oz * n, pz = ox * n + oz * c, vx = dx * c - dz * n, vz = dx * n + dz * c, hx = s.hx ?? 0.5, hz = s.hz ?? 0.5; if (Math.abs(px) < hx && Math.abs(pz) < hz) return false;
    for (const [p, v, h] of [[px, vx, hx], [pz, vz, hz]]) { if (Math.abs(v) < 1e-6) { if (Math.abs(p) > h) return false; continue; } const t0 = (-h - p) / v, t1 = (h - p) / v; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); } }
  if (a >= b || b <= 0.02 || a >= 0.98) return false; const ya = y + dy * Math.max(0, a), yb = y + dy * Math.min(1, b); return Math.min(ya, yb) < (s.y1 ?? 99) && Math.max(ya, yb) > (s.y0 ?? -99);
}
export class Pools {
  list: Lit[] = [];
  constructor(public x0: number, public z0: number, public x1: number, public z1: number) {}
  /** a lamp: where, how bright, how far it reaches */ add(p: THREE.Vector3, k = 1.6, r = 9) { this.list.push({ x: p.x, y: p.y, z: p.z, k, r }); }
  bake(ground: (x: number, z: number, y?: number) => number, solids: Solid[]) {
    const W = POOL_W, H = POOL_H, sx = (this.x1 - this.x0) / W, sz = (this.z1 - this.z0) / H; let A = new Float32Array(W * H * 4), B = new Float32Array(W * H * 4);
    for (const l of this.list) {
      const near = solids.filter((s) => s.on !== false && Math.hypot(s.x - l.x, s.z - l.z) < l.r + (s.r ?? Math.hypot(s.hx ?? 0, s.hz ?? 0)) && (s.y0 ?? -99) < l.y - 0.1 && (s.y1 ?? 99) > l.y - 5 && Math.hypot(s.x - l.x, s.z - l.z) > (s.r ?? 0) + 0.02);
      const i0 = Math.max(1, Math.floor((l.x - l.r - this.x0) / sx)), i1 = Math.min(W - 2, Math.ceil((l.x + l.r - this.x0) / sx)), j0 = Math.max(1, Math.floor((l.z - l.r - this.z0) / sz)), j1 = Math.min(H - 2, Math.ceil((l.z + l.r - this.z0) / sz));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = this.x0 + (i + 0.5) * sx, z = this.z0 + (j + 0.5) * sz, dx = l.x - x, dz = l.z - z, d2 = dx * dx + dz * dz; if (d2 >= l.r * l.r) continue; const f = ground(x, z, l.y + 0.4), y = Number.isFinite(f) && f > l.y - 7 ? f + 0.05 : l.y - 4, w = 1 - d2 / (l.r * l.r); let v = (l.k * w * w) / (1 + 0.09 * d2); for (const s of near) if (blocks(s, x, y, z, l)) { v *= 0.10; break; } const q = (j * W + i) * 4; A[q] += v; A[q + 1] += v * dx; A[q + 2] += v * dz; A[q + 3] += v * l.y; }
    }
    // a lamp is not a point: its shadows have soft edges
    for (const d of [4, W * 4]) { for (let q = W * 4 + 4; q < A.length - W * 4 - 4; q++) B[q] = (A[q - d] + 2 * A[q] + A[q + d]) / 4; [A, B] = [B, A]; }
    const D = poolTex.image.data as unknown as Uint16Array, h = THREE.DataUtils.toHalfFloat; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = (j * W + i) * 4, edge = i < 2 || j < 2 || i > W - 3 || j > H - 3; for (let c = 0; c < 4; c++) D[q + c] = edge ? 0 : h(A[q + c]); }
    poolTex.needsUpdate = true; return this;
  }
  /** from now on this is the light that lies here */ use(k = 1, col = '#ffa24a') { G.pool.value.set(this.x0, this.z0, 1 / (this.x1 - this.x0), 1 / (this.z1 - this.z0)); G.poolCol.value.set(col); G.poolK.value = k; G.poolTop.value = 500; }
  drop() { G.poolK.value = 0; }
}
