import { NB, Pose, qblend } from './rig';
import { loadBin, loadJson } from '../core/assets';

/** baked motion: local rotations for every bone and the hips' path in units of hip height */
export interface Clip { name: string; n: number; fps: number; dur: number; loop: boolean; q: Float32Array; p: Float32Array; ev?: [number, string][]; /** ground speed of an in-place walk, hip heights per second */ v?: number }

export function sampleClip(c: Clip, t: number, out: Pose, hipH: number, loop = c.loop) {
  let x = loop ? ((t % c.dur) + c.dur) % c.dur : Math.min(Math.max(t, 0), c.dur); x *= c.fps; const i = Math.min(Math.floor(x), c.n - 1), j = Math.min(i + 1, c.n - 1), u = x - i, a = i * NB * 4, b = j * NB * 4;
  if (u < 1e-4 || i === j) out.q.set(c.q.subarray(a, a + NB * 4)); else for (let k = 0; k < NB * 4; k += 4) qblend(out.q, k, c.q, a + k, c.q, b + k, u);
  const p = c.p, v = 1 - u; out.p.set((p[i * 3] * v + p[j * 3] * u) * hipH, (p[i * 3 + 1] * v + p[j * 3 + 1] * u) * hipH, (p[i * 3 + 2] * v + p[j * 3 + 2] * u) * hipH);
}

export const LIB: Record<string, Clip> = {};
export async function loadLibrary() {
  await Promise.all(['lib', 'act'].map(async (f) => { const [h, b] = await Promise.all([loadJson<any>(`anim/${f}.json`), loadBin(`anim/${f}.bin`)]); unpack(h, b); }));
}
function unpack(h: any, b: ArrayBuffer) {
  for (const [name, c] of Object.entries<any>(h.clips)) {
    const p = new Float32Array(b, c.o, c.n * 3).slice(), q = new Float32Array(c.n * NB * 4); let o = c.o + c.n * 12;
    for (let k = 0; k < NB; k++) { const m = c.st[k] ? 1 : c.n, s = new Int16Array(b, o, m * 4); o += m * 8; for (let f = 0; f < c.n; f++) for (let e = 0; e < 4; e++) q[(f * NB + k) * 4 + e] = s[(c.st[k] ? 0 : f) * 4 + e] / 32767; }
    LIB[name] = { name, n: c.n, fps: h.fps, dur: c.d, loop: !!c.loop, q, p, v: c.v };
  }
}
/** left <-> right */
export function mirrorClip(c: Clip, name: string, map: number[]): Clip {
  const q = new Float32Array(c.q.length), p = c.p.slice(); for (let f = 0; f < c.n; f++) { p[f * 3] *= -1; for (let k = 0; k < NB; k++) { const a = (f * NB + map[k]) * 4, b = (f * NB + k) * 4; q[b] = c.q[a]; q[b + 1] = -c.q[a + 1]; q[b + 2] = -c.q[a + 2]; q[b + 3] = c.q[a + 3]; } } return { ...c, name, q, p };
}
