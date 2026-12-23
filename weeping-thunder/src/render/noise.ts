// Tiling noise made once at start-up: R value fbm, G fine value noise, B ridged, A cells; plus a brush-stroke map.
import * as THREE from 'three/webgpu';
import { texture, dFdx, dFdy, vec2, vec3, Fn, fract, dot, float, sin, floor, mix, select, uint, floatBitsToUint, attribute, saturate } from './tsl';
/** Anisotropic filtering is slow in the software renderer used by tests, so tests go without. */
export const ANISO = (n: number) => typeof location !== 'undefined' && /[?&]test\b/.test(location.search) ? 1 : n;
function rng(s: number) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function layer(S: number, f: number, r: () => number) {
  const g = Float32Array.from({ length: f * f }, r), o = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S * f, v = y / S * f, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * a * (a * (a * 6 - 15) + 10); b = b * b * b * (b * (b * 6 - 15) + 10);
    const i1 = (i + 1) % f, j1 = (j + 1) % f; o[y * S + x] = (g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b;
  } return o;
}
function make() {
  const S = 256, r = rng(7), d = new Uint8Array(S * S * 4);
  const fb = [4, 8, 16, 32, 64].map(f => layer(S, f, r)), hi = [16, 32, 64, 128].map(f => layer(S, f, r)), rd = [5, 10, 20, 40].map(f => layer(S, f, r));
  const pts = Array.from({ length: 64 }, (_, i) => [(i % 8 + r()) / 8, (Math.floor(i / 8) + r()) / 8]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = y * S + x; let a = 0, b = 0, c = 0, w = .5;
    for (let o = 0; o < 5; o++, w *= .5) { a += fb[o][k] * w; if (o < 4) { b += hi[o][k] * w; c += (1 - Math.abs(rd[o][k] * 2 - 1)) * w; } }
    let m = 9; const u = x / S, v = y / S; for (const p of pts) { let dx = Math.abs(u - p[0]), dy = Math.abs(v - p[1]); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); m = Math.min(m, dx * dx + dy * dy); }
    d[k * 4] = 255 * Math.min(1, Math.max(0, (a / .97 - .5) * 1.7 + .5)); d[k * 4 + 1] = 255 * Math.min(1, Math.max(0, (b / .94 - .5) * 1.6 + .5)); d[k * 4 + 2] = 255 * Math.min(1, c / .94); d[k * 4 + 3] = 255 * Math.min(1, Math.sqrt(m) * 8);
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO(4); t.needsUpdate = true; return t;
}
/** Overlapping dabs of a loaded brush: RG = tilt of the dab, B = value, A = bristle. */
function makeBrush() {
  const S = 512, r = rng(21), d = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) { d[i * 4] = d[i * 4 + 1] = 128; d[i * 4 + 2] = 128; d[i * 4 + 3] = 128; }
  for (let n = 0; n < 900; n++) {
    const cx = r() * S, cy = r() * S, a = r() * Math.PI, L = 26 + r() * 44, W = 7 + r() * 12, ca = Math.cos(a), sa = Math.sin(a), tx = (r() - .5) * 2, ty = (r() - .5) * 2, v = r(), br = Array.from({ length: 24 }, r);
    for (let y = -L | 0; y <= L; y++) for (let x = -L | 0; x <= L; x++) {
      const u = (x * ca + y * sa) / L, w = (-x * sa + y * ca) / W; const b = br[Math.min(23, Math.max(0, (w * .5 + .5) * 24 | 0))]; const e = u * u * u * u + w * w * w * w + b * .25 * Math.max(0, u);
      if (e > 1) continue; const k = ((((cy + y) | 0) + S) % S * S + (((cx + x) | 0) + S) % S) * 4, o = Math.min(1, (1 - e) * 3) * .85;
      d[k] += (128 + tx * 110 - d[k]) * o; d[k + 1] += (128 + ty * 110 - d[k + 1]) * o; d[k + 2] += (255 * v - d[k + 2]) * o; d[k + 3] += (255 * b - d[k + 3]) * o;
    }
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO(4); t.needsUpdate = true; return t;
}
export const noiseTex = make(), brushTex = makeBrush();
export const nz = (p: any) => texture(noiseTex, p);
/** A look-up inside a branch that only some pixels take. Beside the branch's edge the chip may pick a wrong size of the picture, so it is for things that begin at nothing there.
 *  Firefox refuses such a look-up unless it is told how the point runs across the screen; that is slower, so only Firefox is told. */
export const within = (t: any, p: any) => typeof navigator !== 'undefined' && /Firefox/.test(navigator.userAgent) ? t.grad(dFdx(p), dFdy(p)) : t;
export const brush = (p: any) => texture(brushTex, p);
export const hash12 = Fn(([p]: any) => { const q = fract(vec3(p.x, p.y, p.x).mul(.1031)).toVar(); q.addAssign(dot(q, q.yzx.add(33.33))); return fract(q.x.add(q.y).mul(q.z)); });
export const ign = Fn(([p]: any) => fract(float(52.9829189).mul(fract(dot(p, vec2(.06711056, .00583715))))));

/** What is painted on the corners, and never more than was painted there. At the rim of a sliver the chip reads on past the corners, and a colour three times too bright, squared, burns as a dot; in still water such a dot is a white blot that is gone a frame later. */
export const painted = (n: string) => saturate(attribute(n, 'vec4'));
/** A colour no later pass can be poisoned by: one bad pixel must not bloom into a blot. Whether it is a number at all is read from its bits: Apple's fast arithmetic may take a comparison for granted. */
export const sane = (c: any) => { const l = c.r.add(c.g).add(c.b); return select(floatBitsToUint(l).bitAnd(uint(0x7f800000)).notEqual(uint(0x7f800000)).and(l.greaterThan(-1)).and(l.lessThan(3000)), c.max(0), vec3(0)); };
