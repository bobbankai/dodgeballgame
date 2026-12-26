// Solid ground and solid walls, seen from above: circles and turned boxes. Used by the player and by everything that hunts him.
import type * as THREE from 'three/webgpu';
import type { Solid, World } from './types';
import { rad } from '../core/math';

const out = { x: 0, z: 0 };
/** push a circle at (x, z) out of one solid */
export function shove(s: Solid, x: number, z: number, r: number) {
  out.x = x; out.z = z;
  if (s.r !== undefined) { const dx = x - s.x, dz = z - s.z, R = r + s.r, d2 = dx * dx + dz * dz; if (d2 >= R * R) return false; const d = Math.sqrt(d2); if (d < 1e-4) { out.x = x + R; return true; } out.x = s.x + (dx / d) * R; out.z = s.z + (dz / d) * R; return true; }
  const c = Math.cos(rad(s.yaw ?? 0)), n = Math.sin(rad(s.yaw ?? 0)), dx = x - s.x, dz = z - s.z, lx = dx * c - dz * n, lz = dx * n + dz * c, X = s.hx ?? 0.5, Z = s.hz ?? 0.5, px = Math.max(-X, Math.min(X, lx)), pz = Math.max(-Z, Math.min(Z, lz)); let ox = lx - px, oz = lz - pz, nx: number, nz: number; const d2 = ox * ox + oz * oz;
  if (d2 > 1e-8) { if (d2 >= r * r) return false; const d = Math.sqrt(d2); nx = px + (ox / d) * r; nz = pz + (oz / d) * r; } else { const ex = X - Math.abs(lx), ez = Z - Math.abs(lz); if (ex < ez) { nx = Math.sign(lx || 1) * (X + r); nz = lz; } else { nx = lx; nz = Math.sign(lz || 1) * (Z + r); } }
  out.x = s.x + nx * c + nz * n; out.z = s.z - nx * n + nz * c; return true;
}
export const near = (s: Solid, y: number, h: number) => s.on !== false && y + h > (s.y0 ?? -1e9) && y + 0.45 < (s.y1 ?? 1e9);
const lim = { x: 0, z: 0 }, hit = { x: 0, z: 0, wall: false, floor: 0 };
/** walk a body of radius r from p by (dx, dz): it slides along walls, climbs steps up to `step`, and never leaves the floor. The result is reused */
export function walk(w: World, p: THREE.Vector3, dx: number, dz: number, r: number, h = 1.7, step = 0.55, drop = 1e9) {
  hit.wall = false; let x = p.x, z = p.z; const len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / 0.3)), y0 = w.ground(p.x, p.z, p.y); let y = Number.isFinite(y0) ? Math.min(p.y, y0 + 0.6) : p.y;
  for (let i = 0; i < n; i++) {
    const ok = (a: number, b: number) => { const g = w.ground(a, b, y); return Number.isFinite(g) && g > -1e5 && g - y < step && y - g < drop ? g : null; }; let a = x + dx / n, b = z + dz / n;
    for (let k = 0; k < 3; k++) { let any = false; for (const s of w.solids) if (near(s, y, h) && shove(s, a, b, r)) { a = out.x; b = out.z; any = hit.wall = true; } if (!any) break; }
    if (w.limit) { lim.x = a; lim.z = b; w.limit(lim); if (lim.x !== a || lim.z !== b) hit.wall = true; a = lim.x; b = lim.z; } let g = ok(a, b); if (g === null) { hit.wall = true; g = ok(a, z); if (g !== null) b = z; else { g = ok(x, b); if (g !== null) a = x; else break; } } x = a; z = b; y = g;
  }
  hit.x = x; hit.z = z; hit.floor = y; return hit;
}
/** is there a tall wall between two points? */
export function blocked(w: World, a: THREE.Vector3, b: THREE.Vector3) { for (let i = 1; i < 12; i++) { const t = i / 12, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t; for (const s of w.solids) if (s.on !== false && (s.y1 ?? 9) > y + 1.2 && (s.y0 ?? -9) < y + 1 && shove(s, x, z, 0.05)) return true; } return false; }
