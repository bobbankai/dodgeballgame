// The way round. A small map of how many steps each spot is from the hero, for whoever cannot walk straight at them.
import * as THREE from 'three/webgpu'; import type { Game } from './game';
const N = 72, C = .4, FAR = 65535, STEP = .66;
export class Paths {
  private d = new Uint16Array(N * N); private h = new Float32Array(N * N); private q = new Uint16Array(N * N); private x0 = 0; private z0 = 0; private at = -9;
  constructor(private g: Game) {}
  /** Nothing in the way between two points on the ground? */
  straight(a: THREE.Vector3, bx: number, bz: number) {
    const P = this.g.place; if (!P) return true; const dx = bx - a.x, dz = bz - a.z, n = Math.ceil(Math.hypot(dx, dz) / .25); let y = P.height(a.x, a.z) ?? a.y;
    for (let i = 1; i < n; i++) { const h = P.height(a.x + dx * i / n, a.z + dz * i / n); if (h === null || Math.abs(h - y) > STEP) return false; y = h; } return true;
  }
  /** Steps outward from the hero over everything that can be walked. */
  private map() {
    const g = this.g, P = g.place!, p = g.player.pos; if (Math.abs(g.time - this.at) < .4) return; this.at = g.time; this.x0 = p.x - N * C / 2; this.z0 = p.z - N * C / 2; const { d, h, q } = this;
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const v = P.height(this.x0 + (i + .5) * C, this.z0 + (j + .5) * C); h[k] = v === null ? NaN : v; d[k] = FAR; }
    let a = 0, b = 0; const m = N / 2; for (let j = m - 2; j < m + 2; j++) for (let i = m - 2; i < m + 2; i++) { const k = j * N + i; if (Math.abs(h[k] - p.y) < 1) { d[k] = 0; q[b++] = k; } }
    while (a < b) { const k = q[a++], i = k % N, j = (k / N) | 0; for (let e = 0; e < 4; e++) { const I = i + (e === 0 ? 1 : e === 1 ? -1 : 0), J = j + (e === 2 ? 1 : e === 3 ? -1 : 0); if (I < 0 || J < 0 || I >= N || J >= N) continue; const n = J * N + I; if (d[n] === FAR && Math.abs(h[n] - h[k]) < STEP) { d[n] = d[k] + 1; q[b++] = n; } } }
  }
  /** Which way to set off from `a` to reach the hero round whatever is between; false when there is no way. */
  way(a: THREE.Vector3, o: THREE.Vector3) {
    if (!this.g.place) return false; this.map(); const { d } = this; let i = Math.floor((a.x - this.x0) / C), j = Math.floor((a.z - this.z0) / C); if (i < 2 || j < 2 || i >= N - 2 || j >= N - 2) return false;
    if (d[j * N + i] === FAR) { let b = FAR, bi = i, bj = j; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const v = d[(j + y) * N + i + x]; if (v < b) { b = v; bi = i + x; bj = j + y; } } if (b === FAR) return false; i = bi; j = bj; }
    let gx = this.x0 + (i + .5) * C, gz = this.z0 + (j + .5) * C, first = true;
    for (let s = 0; s < 9; s++) { // walk down the map as far as the eye still sees straight
      let b = d[j * N + i], bi = i, bj = j; if (!b) break; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const I = i + x, J = j + y; if (I < 0 || J < 0 || I >= N || J >= N) continue; const v = d[J * N + I]; if (v < b && (!x || !y || d[j * N + I] < FAR && d[J * N + i] < FAR)) { b = v; bi = I; bj = J; } }
      if (bi === i && bj === j) break; i = bi; j = bj; const x = this.x0 + (i + .5) * C, z = this.z0 + (j + .5) * C; if (!first && !this.straight(a, x, z)) break; first = false; gx = x; gz = z;
    }
    o.set(gx - a.x, 0, gz - a.z); if (o.lengthSq() < 1e-4) return false; o.normalize(); return true;
  }
}
