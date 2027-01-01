import { B, BONES, NB, Pose } from './rig';
import { loadBin, loadJson } from '../core/assets';

/** baked motion: local rotations for every bone and the hips' path in units of hip height */
export interface Clip { name: string; n: number; fps: number; dur: number; loop: boolean; q: Float32Array; p: Float32Array; ev?: [number, string][]; /** ground speed of an in-place walk, hip heights per second */ v?: number }

/** four frames at a time (Catmull-Rom), so speed stays continuous between stored frames */
export function sampleClip(c: Clip, t: number, out: Pose, hipH: number, loop = c.loop) {
  let x = loop ? ((t % c.dur) + c.dur) % c.dur : Math.min(Math.max(t, 0), c.dur); x *= c.fps; const N = c.n - 1, i = Math.min(Math.floor(x), N), j = Math.min(i + 1, N), u = x - i, S = NB * 4, a = i * S, b = j * S, p = c.p, Q = c.q, O = out.q;
  if (u < 1e-4 || i === j) { O.set(Q.subarray(a, a + S)); out.p.set(p[i * 3] * hipH, p[i * 3 + 1] * hipH, p[i * 3 + 2] * hipH); return; }
  const wrap = loop && c.loop, h = i > 0 ? i - 1 : wrap ? N - 1 : -1, k = j < N ? j + 1 : wrap ? 1 : -1, u2 = u * u, u3 = u2 * u, w0 = -0.5 * u3 + u2 - 0.5 * u, w1 = 1.5 * u3 - 2.5 * u2 + 1, w2 = -1.5 * u3 + 2 * u2 + 0.5 * u, w3 = 0.5 * u3 - 0.5 * u2, W0 = h * S, W3 = k * S;
  for (let e = 0; e < S; e += 4) {
    const x1 = Q[a + e], y1 = Q[a + e + 1], z1 = Q[a + e + 2], q1 = Q[a + e + 3]; let g = Q[b + e] * x1 + Q[b + e + 1] * y1 + Q[b + e + 2] * z1 + Q[b + e + 3] * q1 < 0 ? -1 : 1; const x2 = Q[b + e] * g, y2 = Q[b + e + 1] * g, z2 = Q[b + e + 2] * g, q2 = Q[b + e + 3] * g; let x0, y0, z0, q0, x3, y3, z3, q3;
    if (h >= 0) { g = Q[W0 + e] * x1 + Q[W0 + e + 1] * y1 + Q[W0 + e + 2] * z1 + Q[W0 + e + 3] * q1 < 0 ? -1 : 1; x0 = Q[W0 + e] * g; y0 = Q[W0 + e + 1] * g; z0 = Q[W0 + e + 2] * g; q0 = Q[W0 + e + 3] * g; } else { x0 = 2 * x1 - x2; y0 = 2 * y1 - y2; z0 = 2 * z1 - z2; q0 = 2 * q1 - q2; }
    if (k >= 0) { g = Q[W3 + e] * x2 + Q[W3 + e + 1] * y2 + Q[W3 + e + 2] * z2 + Q[W3 + e + 3] * q2 < 0 ? -1 : 1; x3 = Q[W3 + e] * g; y3 = Q[W3 + e + 1] * g; z3 = Q[W3 + e + 2] * g; q3 = Q[W3 + e + 3] * g; } else { x3 = 2 * x2 - x1; y3 = 2 * y2 - y1; z3 = 2 * z2 - z1; q3 = 2 * q2 - q1; }
    const X = x0 * w0 + x1 * w1 + x2 * w2 + x3 * w3, Y = y0 * w0 + y1 * w1 + y2 * w2 + y3 * w3, Z = z0 * w0 + z1 * w1 + z2 * w2 + z3 * w3, W = q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3, L = 1 / (Math.hypot(X, Y, Z, W) || 1); O[e] = X * L; O[e + 1] = Y * L; O[e + 2] = Z * L; O[e + 3] = W * L;
  }
  // a looping walk that travels keeps travelling across the seam
  const at = (e: number) => { const p1 = p[i * 3 + e], p2 = p[j * 3 + e], d = p[N * 3 + e] - p[e], p0 = h >= 0 ? p[h * 3 + e] - (i === 0 ? d : 0) : 2 * p1 - p2, p3 = k >= 0 ? p[k * 3 + e] + (j === N ? d : 0) : 2 * p2 - p1; return (p0 * w0 + p1 * w1 + p2 * w2 + p3 * w3) * hipH; }; out.p.set(at(0), at(1), at(2));
}

/** only where the hips are, metres, on the same curve `sampleClip` draws */
export function hipsAt(c: Clip, t: number, H: number, out: { x: number; y: number; z: number }) {
  const x = Math.min(Math.max(t, 0), c.dur) * c.fps, N = c.n - 1, i = Math.min(Math.floor(x), N), j = Math.min(i + 1, N), u = x - i, u2 = u * u, u3 = u2 * u, w0 = -0.5 * u3 + u2 - 0.5 * u, w1 = 1.5 * u3 - 2.5 * u2 + 1, w2 = -1.5 * u3 + 2 * u2 + 0.5 * u, w3 = 0.5 * u3 - 0.5 * u2, P = c.p;
  const at = (e: number) => { const p1 = P[i * 3 + e], p2 = P[j * 3 + e], p0 = i > 0 ? P[(i - 1) * 3 + e] : 2 * p1 - p2, p3 = j < N ? P[(j + 1) * 3 + e] : 2 * p2 - p1; return (p0 * w0 + p1 * w1 + p2 * w2 + p3 * w3) * H; }; out.x = at(0); out.y = at(1); out.z = at(2); return out;
}
/** which way the hips face at a moment of a clip, radians */
export function hipsYaw(c: Clip, t: number) { const i = Math.min(c.n - 1, Math.max(0, Math.round(t * c.fps))) * NB * 4, q = c.q; const x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3]; return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)); }

export const LIB: Record<string, Clip> = {};
export async function loadLibrary() {
  await Promise.all(['lib', 'act', 'gait', 'perf'].map(async (f) => { const [h, b] = await Promise.all([loadJson<any>(`anim/${f}.json`), loadBin(`anim/${f}.bin`)]); unpack(h, b); })); mirrored();
}
const more = new Map<string, Promise<void>>();
/** a set of clips only some chapters need */
export function loadMore(f: string) { let p = more.get(f); if (!p) more.set(f, (p = Promise.all([loadJson<any>(`anim/${f}.json`), loadBin(`anim/${f}.bin`)]).then(([h, b]) => { unpack(h, b); }))); return p; }
/** some pieces are needed starting on either foot */
export function mirrored() { const map = BONES.map((b) => (/[LR]$/.test(b) ? B[b.slice(0, -1) + (b.endsWith('L') ? 'R' : 'L')] : B[b])); for (const n of ['Stop', 'StopB', 'StopJog', 'Start']) if (LIB[n]) LIB[n + '_'] = mirrorClip(LIB[n], n + '_', map); }
export function unpack(h: any, b: ArrayBuffer) {
  for (const [name, c] of Object.entries<any>(h.clips)) {
    const p = new Float32Array(b, c.o, c.n * 3).slice(), q = new Float32Array(c.n * NB * 4); let o = c.o + c.n * 12;
    for (let k = 0; k < NB; k++) { const m = c.st[k] ? 1 : c.n, s = new Int16Array(b, o, m * 4); o += m * 8; for (let f = 0; f < c.n; f++) for (let e = 0; e < 4; e++) q[(f * NB + k) * 4 + e] = s[(c.st[k] ? 0 : f) * 4 + e] / 32767; }
    hinge((LIB[name] = { name, n: c.n, fps: h.fps, dur: c.d, loop: !!c.loop, q, p, v: c.v })); elbow(LIB[name]);
  }
}
/** Knees are hinges. Where a stored movement bends one sideways, the thigh is turned about its own length until the bend is a clean one: no joint moves, only the twist */
function hinge(c: Clip) {
  const n = c.n, w = new Float32Array(n), f = new Float32Array(n), g = new Float32Array(n), q = c.q, R = 14; for (const s of ['L', 'R']) {
    const a = B['upperLeg' + s], b = B['lowerLeg' + s]; let any = 0;
    for (let i = 0; i < n; i++) { const k = (i * NB + b) * 4, x = q[k], y = q[k + 1], z = q[k + 2], o = q[k + 3], dx = -2 * (x * y - o * z), dz = -2 * (y * z + o * x), m = Math.hypot(dx, dz), u = Math.min(1, Math.max(0, (m - 0.05) / 0.28)); w[i] = dz < 0 ? u * u * (3 - 2 * u) : 0; f[i] = Math.max(-1.15, Math.min(1.15, Math.atan2(-dx, -dz))); any = Math.max(any, w[i] * Math.abs(f[i])); }
    if (any < 0.02) continue;
    for (let i = 0; i < n; i++) { let A = 0, W = 1e-4; for (let j = -R; j <= R; j++) { let e = i + j; if (c.loop) e = ((e % (n - 1)) + n - 1) % (n - 1); else if (e < 0 || e >= n) continue; const k = w[e] * (Math.exp(-(j * j) / 5) + 0.012); A += f[e] * k; W += k; } g[i] = A / W; }
    for (let i = 0; i < n; i++) { const h = g[i] / 2, sn = Math.sin(h), cs = Math.cos(h); let k = (i * NB + a) * 4, x = q[k], y = q[k + 1], z = q[k + 2], o = q[k + 3]; q[k] = x * cs - z * sn; q[k + 1] = y * cs + o * sn; q[k + 2] = z * cs + x * sn; q[k + 3] = o * cs - y * sn; k = (i * NB + b) * 4; x = q[k]; y = q[k + 1]; z = q[k + 2]; o = q[k + 3]; q[k] = x * cs - z * sn; q[k + 1] = y * cs - o * sn; q[k + 2] = z * cs + x * sn; q[k + 3] = o * cs + y * sn; }
  }
}
/** an elbow never bends backwards: where a stored whip-crack does, the forearm is held straight (its twist is kept) */
function elbow(c: Clip) {
  const n = c.n, q = c.q; for (const s of ['L', 'R']) {
    const b = B['lowerArm' + s], S = s === 'L' ? 1 : -1; for (let i = 0; i < n; i++) {
      const k = (i * NB + b) * 4, x = q[k], y = q[k + 1], z = q[k + 2], o = q[k + 3], dx = S * (1 - 2 * (y * y + z * z)), dz = S * 2 * (x * z - y * o), back = Math.atan2(-dz, Math.hypot(dx, S * 2 * (x * y + z * o))); if (back < 0.10) continue;
      const t = (back - 0.06) / 2, sn = -S * Math.sin(t), cs = Math.cos(t); q[k] = cs * x + sn * z; q[k + 1] = cs * y + sn * o; q[k + 2] = cs * z - sn * x; q[k + 3] = cs * o - sn * y;
    }
  }
}
/** left <-> right */
export function mirrorClip(c: Clip, name: string, map: number[]): Clip {
  const q = new Float32Array(c.q.length), p = c.p.slice(); for (let f = 0; f < c.n; f++) { p[f * 3] *= -1; for (let k = 0; k < NB; k++) { const a = (f * NB + map[k]) * 4, b = (f * NB + k) * 4; q[b] = c.q[a]; q[b + 1] = -c.q[a + 1]; q[b + 2] = -c.q[a + 2]; q[b + 3] = c.q[a + 3]; } } return { ...c, name, q, p };
}
