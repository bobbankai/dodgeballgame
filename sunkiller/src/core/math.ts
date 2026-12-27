import * as THREE from 'three/webgpu';

export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const inv = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
export const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rad = (d: number) => (d * Math.PI) / 180;
export const wrapPi = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU);
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt));
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const p = Math.pow;
export const Ease = {
  linear: (t: number) => t,
  in: (t: number) => t * t, out: (t: number) => 1 - (1 - t) * (1 - t), io: (t: number) => (t < 0.5 ? 2 * t * t : 1 - p(-2 * t + 2, 2) / 2),
  in3: (t: number) => t * t * t, out3: (t: number) => 1 - p(1 - t, 3), io3: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - p(-2 * t + 2, 3) / 2),
  in5: (t: number) => p(t, 5), out5: (t: number) => 1 - p(1 - t, 5), io5: (t: number) => (t < 0.5 ? 16 * p(t, 5) : 1 - p(-2 * t + 2, 5) / 2),
  inX: (t: number) => (t <= 0 ? 0 : p(2, 10 * t - 10)), outX: (t: number) => (t >= 1 ? 1 : 1 - p(2, -10 * t)),
  ioX: (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? p(2, 20 * t - 10) / 2 : (2 - p(2, -20 * t + 10)) / 2),
  sine: (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t),
  back: (t: number) => 1 + 2.70158 * p(t - 1, 3) + 1.70158 * p(t - 1, 2),
  inBack: (t: number) => 2.70158 * t * t * t - 1.70158 * t * t,
  elastic: (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : p(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
  /** up and back down */
  pulse: (t: number) => Math.sin(Math.PI * clamp(t)),
  hold: (t: number) => (t >= 1 ? 1 : 0),
};
export type EaseName = keyof typeof Ease;
export const ease = (e: EaseName | ((t: number) => number) | undefined, t: number) => (typeof e === 'function' ? e : Ease[e ?? 'io'])(clamp(t));

/** small deterministic generator: cutscenes and captures replay identically */
export class Rng {
  constructor(private s = 1) {}
  next() { this.s = (this.s + 0x6d2b79f5) | 0; let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a = 0, b = 1) { return a + (b - a) * this.next(); }
  sign() { return this.next() < 0.5 ? -1 : 1; }
  pick<T>(a: readonly T[]) { return a[Math.floor(this.next() * a.length)]; }
  sphere(out = v3()) { const z = this.range(-1, 1), a = this.range(0, TAU), r = Math.sqrt(1 - z * z); return out.set(r * Math.cos(a), z, r * Math.sin(a)); }
}
const h1 = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** smooth noise in -1..1 */
export const noise1 = (x: number, seed = 0) => { const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10); return lerp(h1(i + seed * 57.3), h1(i + 1 + seed * 57.3), u) * 2 - 1; };
export const h2 = (x: number, y: number) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const noise2 = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v);
};
export const fbm2 = (x: number, y: number, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, y); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; };

// scratch objects
export const Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion();
export const V0 = v3(), V1 = v3(), V2 = v3(), V3 = v3(), V4 = v3(), V5 = v3();
/** something heavy lands and whoever holds the camera is thrown one way, swings back and settles: one body, one weight, never a tremble (at 24 pictures a second a tremble is only noise).
 *  `q` seconds since, `d` how long until it is over, `f` how light the blow was (12 the ground itself, 18 a knock), `n` which blow. Returns sideways, up, roll, each about -1..1 */
export const thud = (q: number, d: number, f: number, n: number): [number, number, number] => {
  if (q < 0 || q >= d) return [0, 0, 0]; const w = TAU * clamp(f * 0.29, 2.8, 5.6), end = 1 - (q / d) * (q / d), a = Math.exp((-3.4 * q) / d) * end, an = 1.05 + noise1(n * 1.7, 5) * 0.75, s = n % 2 ? 1 : -1, x = Math.sin(w * q) * a, y = Math.sin(w * 0.63 * q) * a * 0.45;
  return [(Math.cos(an) * x - Math.sin(an) * y) * s, Math.sin(an) * x + Math.cos(an) * y, Math.sin(w * 0.8 * q + 0.25) * a * end * s * 0.7];
};
/** the ground going on shaking under him, about -1..1: a rumble that can be followed by eye */
export const rumble = (t: number, n: number) => noise1(t * 4.4, n) * 0.85 + noise1(t * 7.4, n + 7) * 0.22;
