// One tiling RGBA noise texture used everywhere (clouds, fog, dissolves, ground detail):
// r = smooth fbm, g = cellular fbm (puffy), b = ridged fbm, a = fine value noise.
import * as THREE from 'three/webgpu';
import { cos, exp, float, length, max, step, texture, vec2, vec3, type N } from './tsl';
import { G } from './globals';

const S = 256; let raw: Uint8Array;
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
  raw = d; const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const noiseTex = make();
export const noise = (p: N, bias?: N) => (bias !== undefined ? texture(noiseTex, p).level(bias) : texture(noiseTex, p));
/** three planar lookups blended by normal, for surfaces without uvs */
export const triNoise = (p: N, n: N, s: number) => { const w = n.abs().pow(4), t = w.x.add(w.y).add(w.z); return noise(p.zy.mul(s)).mul(w.x).add(noise(p.xz.mul(s)).mul(w.y)).add(noise(p.xy.mul(s)).mul(w.z)).div(t); };
/** cheap 3D-ish noise for effects: two moving planes */
export const flow = (p: N, t: N, s: number) => noise(p.xz.mul(s).add(vec2(t.mul(0.03), t.mul(-0.05)))).r.add(noise(p.xy.mul(s * 1.3).add(vec2(t.mul(-0.04), t.mul(-0.07)))).r).mul(0.5);
/** the same picture read on this side of the wire, 0..1 (c = channel) */
export function noiseAt(x: number, y: number, c = 0) { const u = (((x % 1) + 1) % 1) * S - 0.5, v = (((y % 1) + 1) % 1) * S - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (p: number, q: number) => raw[((((q % S) + S) % S) * S + (((p % S) + S) % S)) * 4 + c] / 255; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; }
/** triNoise on this side of the wire */
export function triAt(p: THREE.Vector3, n: THREE.Vector3, s: number, c = 0) { const x = Math.abs(n.x) ** 4, y = Math.abs(n.y) ** 4, z = Math.abs(n.z) ** 4, t = x + y + z || 1; return (noiseAt(p.z * s, p.y * s, c) * x + noiseAt(p.x * s, p.z * s, c) * y + noiseAt(p.x * s, p.y * s, c) * z) / t; }
/** how a passing blast shoves whatever stands at P: along the ground, 1 = hard. It hits, whips back and rocks itself quiet */
export const shoved = (P: N): N => { let o: N = vec3(0); for (let i = 0; i < 3; i++) { const b = G.blast.element(i), d = P.xz.sub(b.xy), r = max(length(d), 0.05), x = b.z.sub(r), hit = exp(x.mul(x).mul(-0.8)), wake = step(0, x).mul(exp(x.mul(-0.30))).mul(cos(x.mul(1.3).sub(G.time.mul(8)))).mul(0.42); o = o.add(vec3(d.x, 0, d.y).div(r).mul(hit.add(wake)).mul(b.w).div(r.mul(0.07).add(1))); } return o; };
void float;
