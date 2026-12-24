// One tiling RGBA noise texture used everywhere (clouds, fog, dissolves, ground detail):
// r = smooth fbm, g = cellular fbm (puffy), b = ridged fbm, a = fine value noise.
import * as THREE from 'three/webgpu';
import { texture, vec2, type N } from './tsl';

const S = 256;
const hh = (x: number, y: number, s: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function make() {
  const d = new Uint8Array(S * S * 4), per = (x: number, y: number, f: number, s: number) => {
    const u = (x / S) * f, v = (y / S) * f, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const g = (ii: number, jj: number, dx: number, dy: number) => { const t = hh(((ii % f) + f) % f, ((jj % f) + f) % f, s) * 6.2831853; return Math.cos(t) * dx + Math.sin(t) * dy; };
    const w = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), p = w(a), q = w(b);
    const x0 = g(i, j, a, b) * (1 - p) + g(i + 1, j, a - 1, b) * p, x1 = g(i, j + 1, a, b - 1) * (1 - p) + g(i + 1, j + 1, a - 1, b - 1) * p; return x0 * (1 - q) + x1 * q;
  };
  const wor = (x: number, y: number, f: number, s: number) => {
    const u = (x / S) * f, v = (y / S) * f, i = Math.floor(u), j = Math.floor(v); let m = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const ii = (((i + a) % f) + f) % f, jj = (((j + b) % f) + f) % f, dx = i + a + hh(ii, jj, s) - u, dy = j + b + hh(ii, jj, s + 7) - v; m = Math.min(m, dx * dx + dy * dy); }
    return 1 - Math.min(1, Math.sqrt(m));
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let f = 0, r = 0, w = 0, a = 0.5, fr = 4;
    for (let o = 0; o < 5; o++) { const n = per(x, y, fr, o); f += a * n; r += a * (1 - Math.abs(n) * 2.2); if (o < 4) w += a * wor(x, y, fr + 2, o + 20); a *= 0.5; fr *= 2; }
    const k = (y * S + x) * 4; d[k] = Math.max(0, Math.min(255, (f * 0.95 + 0.5) * 255)); d[k + 1] = Math.max(0, Math.min(255, w * 1.12 * 255)); d[k + 2] = Math.max(0, Math.min(255, r * 255)); d[k + 3] = (0.6 * hh(x >> 1, y >> 1, 3) + 0.4 * hh(x, y, 4)) * 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const noiseTex = make();
export const noise = (p: N, bias?: N) => (bias !== undefined ? texture(noiseTex, p).level(bias) : texture(noiseTex, p));
/** three planar lookups blended by normal, for surfaces without uvs */
export const triNoise = (p: N, n: N, s: number) => { const w = n.abs().pow(4), t = w.x.add(w.y).add(w.z); return noise(p.zy.mul(s)).mul(w.x).add(noise(p.xz.mul(s)).mul(w.y)).add(noise(p.xy.mul(s)).mul(w.z)).div(t); };
/** cheap 3D-ish noise for effects: two moving planes */
export const flow = (p: N, t: N, s: number) => noise(p.xz.mul(s).add(vec2(t.mul(0.03), t.mul(-0.05)))).r.add(noise(p.xy.mul(s * 1.3).add(vec2(t.mul(-0.04), t.mul(-0.07)))).r).mul(0.5);
