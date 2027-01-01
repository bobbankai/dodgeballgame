// What ten thousand years of rain do to a hill: water runs down, takes earth along where it is steep and drops it where it gets slow.
// Gullies, ribs of rock between them and fans of rubble at their feet come out by themselves, which is why the hill afterwards
// looks like one. Runs once while a place is built, on the grid of its heights (terrain.ts), and always gives the same hill.
import { Rng, clamp } from '../core/math';

export interface Weather { /** how many drops for each square of the grid */ rain?: number; /** how much one drop may take along */ load?: number; /** how fast it takes and drops */ bite?: number; settle?: number; /** squares a drop lives */ life?: number; /** 0 = runs straight down, 1 = goes on in its own direction */ drift?: number; seed?: number; /** loose slopes slide until they are no steeper than this (rise over run) */ loose?: number }
/** `H` = heights, row by row; `step` = metres between two of them; `free(i, j)` = 0 nothing changes .. 1 the rain may do what it wants */
export function weather(H: Float32Array, nx: number, nz: number, step: number, free: (i: number, j: number) => number, o: Weather = {}) {
  const n = nx * nz, M = new Float32Array(n), R = new Rng(o.seed ?? 5), life = o.life ?? 34, drift = o.drift ?? 0.12, load = o.load ?? 5.5, bite = o.bite ?? 0.30, settle = o.settle ?? 0.26, open: number[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const m = i < 2 || j < 2 || i > nx - 3 || j > nz - 3 ? 0 : clamp(free(i, j)); M[j * nx + i] = m; if (m > 0.3) open.push(j * nx + i); } if (!open.length) return;
  // what a drop takes it takes from the nine points round it, so no pits of a single point appear
  const W = [1, 2, 1, 2, 4, 2, 1, 2, 1].map((x) => x / 16), O = [-nx - 1, -nx, -nx + 1, -1, 0, 1, nx - 1, nx, nx + 1];
  for (let d = Math.round(open.length * (o.rain ?? 1.6)); d > 0; d--) {
    const c = open[Math.floor(R.next() * open.length)]; let x = (c % nx) + R.next(), z = Math.floor(c / nx) + R.next(), vx = 0, vz = 0, speed = 1, water = 1, held = 0;
    for (let s = 0; s < life; s++) {
      const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, k = j * nx + i, a = H[k], b = H[k + 1], e = H[k + nx], f = H[k + nx + 1], gx = ((b - a) * (1 - v) + (f - e) * v) / step, gz = ((e - a) * (1 - u) + (f - b) * u) / step, h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + e * (1 - u) * v + f * u * v;
      vx = vx * drift - gx * (1 - drift); vz = vz * drift - gz * (1 - drift); const l = Math.hypot(vx, vz); if (l < 1e-4) break; vx /= l; vz /= l; const X = x + vx, Z = z + vz; if (X < 1.5 || Z < 1.5 || X > nx - 2.5 || Z > nz - 2.5) break;
      const I = Math.floor(X), J = Math.floor(Z), U = X - I, V = Z - J, K = J * nx + I, h1 = H[K] * (1 - U) * (1 - V) + H[K + 1] * U * (1 - V) + H[K + nx] * (1 - U) * V + H[K + nx + 1] * U * V, dh = h1 - h0, can = Math.max(-dh / step, 0.012) * speed * water * load * 0.08;
      if (held > can || dh > 0) { const put = dh > 0 ? Math.min(dh, held) : (held - can) * settle; held -= put; const m = put; H[k] += m * (1 - u) * (1 - v) * M[k]; H[k + 1] += m * u * (1 - v) * M[k + 1]; H[k + nx] += m * (1 - u) * v * M[k + nx]; H[k + nx + 1] += m * u * v * M[k + nx + 1]; }
      else { const take = Math.min((can - held) * bite, -dh); for (let q = 0; q < 9; q++) { const t = k + O[q]; H[t] -= take * W[q] * M[t]; } held += take; }
      speed = Math.sqrt(Math.max(0.05, speed * speed - (dh / step) * 1.6)); if (speed > 6) speed = 6; water *= 0.972; x = X; z = Z;
    }
  }
  // what is steeper than loose rubble can lie slides a little
  const steep = (o.loose ?? 2.6) * step; for (let r = 0; r < 3; r++) for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i, m = M[k]; if (m <= 0) continue; let lo = k, dl = 0; for (const q of [-1, 1, -nx, nx]) { const d = H[k] - H[k + q]; if (d > dl) { dl = d; lo = k + q; } } if (dl > steep && M[lo] > 0) { const t = (dl - steep) * 0.35 * Math.min(m, M[lo]); H[k] -= t; H[lo] += t; } }
}
