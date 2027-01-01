// Laid stone as one skin. A wall put together from separate blocks lets light through its joints, and every edge of every block glitters.
// Here the joints are dark grooves pressed into a single surface: the lit face stays calm, and only where a stone is missing does the wall
// show how thick it is. Rows and stones differ a little in size, as they do when somebody lays them by hand.
import * as THREE from 'three/webgpu';
import { lerp, type Rng } from '../core/math';
import type { Geo } from './kit';

export interface Laid {
  /** the outer face at u (0..1 along it), v metres up, in this row: where it is and the way it looks (level, length 1) */ at: (u: number, v: number, row: number) => [x: number, z: number, nx: number, nz: number];
  /** metres along u */ len: number; /** its end meets its beginning */ round?: boolean; height: number;
  /** size of a stone */ w?: number; h?: number; /** how thick the wall is */ depth?: number;
  /** is this stone still there? u and v of its middle */ stands?: (u: number, v: number, row: number) => boolean; /** seen from behind as well */ back?: boolean;
  /** in the joints, on the face, on worn edges */ color: [string, string, string]; /** how deep the joints are, how uneven the face, how different the stones */ groove?: number; rough?: number; vary?: number;
}
interface Row { v0: number; v1: number; cut: number[]; on: boolean[] }

export function masonry(R: Rng, o: Laid): Geo {
  const w = o.w ?? 1.25, h = o.h ?? 0.6, D = o.depth ?? 0.7, gr = o.groove ?? 0.035, ro = o.rough ?? 0.022, va = o.vary ?? 0.10, n = Math.max(1, Math.round(o.len / w)), [c0, c1, c2] = o.color.map((c) => new THREE.Color(c)), C = new THREE.Color();
  const rows: Row[] = []; let v = 0; while (v < o.height - 0.05) { const k = rows.length, v1 = Math.min(v + h * R.range(0.9, 1.1), o.height), cut: number[] = [], m = n + (!o.round && k % 2 ? 1 : 0); for (let i = 0; i <= m; i++) { let u = (i + (k % 2 ? (o.round ? 0.5 : -0.5) : 0)) / n; if (o.round ? i < m : i > 0 && i < m) u += R.range(-0.13, 0.13) / n; cut.push(o.round ? u : Math.min(1, Math.max(0, u))); } if (o.round) cut[m] = cut[0] + 1; rows.push({ v0: v, v1, cut, on: cut.slice(1).map((b, i) => (b - cut[i]) * o.len > 0.12 && (!o.stands || o.stands((((b + cut[i]) / 2) % 1 + 1) % 1, (v + v1) / 2, k))) }); v = v1; }
  const pos: number[] = [], nor: number[] = [], col: number[] = [], tuv: number[] = [], idx: number[] = []; let own = 0, yaw = 0, tone = 1;
  const P = (u: number, y: number, row: number, off: number, nn: [number, number, number] | null, c: THREE.Color, k: number, ao: number, lean?: [number, number]) => { const [x, z, nx, nz] = o.at(u, y, row); let N: [number, number, number] = nn ?? [nx, 0, nz]; if (lean) { const a = nx + nz * lean[0], b = lean[1], d = nz - nx * lean[0], l = Math.hypot(a, b, d); N = [a / l, b / l, d / l]; } pos.push(x + nx * off, y, z + nz * off); nor.push(...N); C.copy(c); col.push(C.r * k * tone, C.g * k * tone, C.b * k * tone, ao); tuv.push(own, yaw, 0, 0); return pos.length / 3 - 1; };
  const tri = (a: number, b: number, c: number) => { const p = (i: number, k: number) => pos[i * 3 + k], ux = p(b, 0) - p(a, 0), uy = p(b, 1) - p(a, 1), uz = p(b, 2) - p(a, 2), vx = p(c, 0) - p(a, 0), vy = p(c, 1) - p(a, 1), vz = p(c, 2) - p(a, 2), s = (uy * vz - uz * vy) * nor[a * 3] + (uz * vx - ux * vz) * nor[a * 3 + 1] + (ux * vy - uy * vx) * nor[a * 3 + 2]; if (s >= 0) idx.push(a, b, c); else idx.push(a, c, b); }, quad = (a: number, b: number, c: number, d: number) => { tri(a, b, c); tri(a, c, d); };
  /** is anything missing next to it, in the row above or below? */ const open = (q: Row | undefined, a: number, b: number) => { if (!q) return true; for (let i = 0; i < q.on.length; i++) for (const s of o.round ? [-1, 0, 1] : [0]) if (!q.on[i] && Math.min(q.cut[i + 1] + s, b) - Math.max(q.cut[i] + s, a) > 0.01 / n) return true; return false; };
  const step = (u: number, y: number, a: number, b: number) => { const p = o.at(u, y, a), q = o.at(u, y, b); return (p[0] - q[0]) * p[2] + (p[1] - q[1]) * p[3]; };
  const U3: [number, number, number] = [0, 1, 0], L3: [number, number, number] = [0, -1, 0];
  rows.forEach((q, k) => q.on.forEach((on, i) => {
    if (!on) return; const a = q.cut[i], b = q.cut[i + 1], m = (a + b) / 2, gu = Math.min(0.045 / o.len, (b - a) * 0.3), gv = Math.min(0.045, (q.v1 - q.v0) * 0.3), f = o.at(m, (q.v0 + q.v1) / 2, k), bulge = R.range(-0.5, 1) * ro, slant = R.range(-0.4, 0.4) * ro; own = R.next(); yaw = Math.atan2(f[2], f[3]); tone = 1 + R.range(-va, va);
    // the face: a cushion with its edges pressed into the joint
    const us = [a, a + gu, m, b - gu, b], vs = [q.v0, q.v0 + gv, q.v1 - gv, q.v1], g: number[][] = vs.map((y, j) => us.map((u, e) => { const rim = j === 0 || j === 3 || e === 0 || e === 4; if (rim) return P(u, y, k, -gr, null, c0, 1, 0.5); const jx = R.range(-0.4, 0.4) * gu, jy = R.range(-0.35, 0.35) * gv; return P(e === 2 ? u : u + jx, y + jy, k, bulge + slant * (e - 2), null, C.copy(c1).lerp(c2, j === 2 ? 0.45 : 0.12).clone(), j === 1 ? 0.93 : 1, 0.96, [0, j === 2 ? 0.20 : -0.12]); }));
    for (let j = 0; j < 3; j++) for (let e = 0; e < 4; e++) quad(g[j][e], g[j][e + 1], g[j + 1][e + 1], g[j + 1][e]);
    const lid = (y: number, N: [number, number, number], c: THREE.Color, ao: number, d: number) => { const r = [a, m, b].map((u) => [P(u, y, k, -gr, N, c, 1, ao), P(u, y, k, -d, N, c, 0.9, ao)]); for (let e = 0; e < 2; e++) quad(r[e][0], r[e + 1][0], r[e + 1][1], r[e][1]); };
    const up = rows[k + 1], dn = rows[k - 1]; if (open(up, a, b)) lid(q.v1, U3, c2, 1, D); else if (step(m, q.v1, k, k + 1) > 0.05) lid(q.v1, U3, c2, 0.9, 0.35); if (dn && open(dn, a, b)) lid(q.v0, L3, c0, 0.5, D); else if (dn && step(m, q.v0, k, k - 1) > 0.05) lid(q.v0, L3, c0, 0.5, 0.35);
    const N = q.on.length; for (const [u, s, t] of [[a, -1, i - 1], [b, 1, i + 1]] as const) { if (o.round ? q.on[(t + N) % N] : t >= 0 && t < N && q.on[t]) continue; const e = 0.002, p0 = o.at(u - e, q.v0, k), p1 = o.at(u + e, q.v0, k), l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1, S3: [number, number, number] = [((p1[0] - p0[0]) / l) * s, 0, ((p1[1] - p0[1]) / l) * s]; quad(P(u, q.v0, k, -gr, S3, c1, 0.8, 0.7), P(u, q.v1, k, -gr, S3, c1, 1, 0.9), P(u, q.v1, k, -D, S3, c1, 0.95, 0.8), P(u, q.v0, k, -D, S3, c1, 0.7, 0.6)); }
    if (o.back) { const r = [a, m, b].map((u) => { const t = o.at(u, q.v0, k), B: [number, number, number] = [-t[2], 0, -t[3]]; return [P(u, q.v0, k, -D, B, c1, 0.7, 0.6), P(u, q.v1, k, -D, B, c1, 0.85, 0.8)]; }); for (let e = 0; e < 2; e++) quad(r[e][0], r[e + 1][0], r[e + 1][1], r[e][1]); }
  }));
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), tuv: new Float32Array(tuv), col: new Float32Array(col.map((x) => Math.min(1, Math.max(0, x)))), idx, own: true };
}
/** a round tower that narrows a little, stands on a foot and carries a crown. `torn` 0..1 = how much of it has fallen, `side` = where (radians) */
export function towerOf(R: Rng, o: { r: number; H: number; torn?: number; side?: number; color: Laid['color']; noise: (x: number, y: number) => number }): Geo {
  const { r, H } = o, torn = o.torn ?? 0, sd = o.side ?? 0, h = 0.6, last = Math.round(H / h);
  return masonry(R, { len: Math.PI * 2 * r, round: true, height: H, w: 1.15, h, depth: 0.75, color: o.color, back: torn > 0.1,
    at: (u, v, k) => { const a = u * Math.PI * 2, q = r * (1.05 - 0.11 * (v / H)) + (k < 2 ? 0.16 : 0) + (torn < 0.1 && k >= last - 4 ? 0.20 : 0), s = Math.sin(a), c = Math.cos(a); return [s * q, c * q, s, c]; },
    stands: (u, v, k) => { const a = u * Math.PI * 2; if (torn > 0.1) return v < H * (1 - torn * Math.min(1, Math.max(0, 0.5 + 0.5 * Math.cos(a - sd) + (o.noise(u * 9 + sd, 3) - 0.5) * 0.6 + (o.noise(u * 23, v * 0.9) - 0.5) * 0.35))); if (k >= last - 1) return Math.sin(a * 6) > -0.15; return !(k === last - 7 && Math.abs(((a - sd + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.24); } });
}
/** a straight wall between two points. `front` = the way it looks, `top(t)` = how high it still stands there */
export function wallOf(R: Rng, o: { a: [number, number]; b: [number, number]; front: [number, number]; H: number; top?: (t: number) => number; depth?: number; w?: number; h?: number; color: Laid['color']; back?: boolean }): Geo {
  const L = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]), f = Math.hypot(...o.front); return masonry(R, { len: L, height: o.H, w: o.w ?? 1.25, h: o.h ?? 0.6, depth: o.depth ?? 0.8, color: o.color, back: o.back, at: (u) => [lerp(o.a[0], o.b[0], u), lerp(o.a[1], o.b[1], u), o.front[0] / f, o.front[1] / f], stands: o.top ? (u, v) => v < o.top!(u) : undefined });
}
