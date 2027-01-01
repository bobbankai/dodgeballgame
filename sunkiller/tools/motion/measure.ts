// Measures how smooth a movement is: pops (a joint changing speed within one frame), sliding feet, frozen holds,
// loop seams. Runs in Node on the same code the game plays.
import fs from 'node:fs';
import { B, BONES, Body, Fk, NB, Pose } from '../../src/anim/rig';
import { LIB, sampleClip, type Clip, unpack } from '../../src/anim/clip';
import { bakeMove, type Move } from '../../src/anim/pose';
import { Feet, floorOf } from '../../src/anim/feet';
import { Matrix4 } from 'three/webgpu';

/** a character's skeleton, straight from its GLB */
export function bodyOf(file: string): Body {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), par = new Map<number, number>(); j.nodes.forEach((x: any, i: number) => (x.children ?? []).forEach((c: number) => par.set(c, i)));
  const at = (i: number): number[] => { const t = j.nodes[i].translation ?? [0, 0, 0], p = par.get(i); if (p === undefined) return t; const q = at(p); return [t[0] + q[0], t[1] + q[1], t[2] + q[2]]; }, r = new Float32Array(NB * 3); BONES.forEach((name, k) => { const i = j.nodes.findIndex((x: any) => x.name === name); if (i >= 0) r.set(at(i), k * 3); }); return new Body(r);
}
export function loadLib(dir: string) { for (const f of ['lib', 'act', 'gait', 'perf']) { const h = JSON.parse(fs.readFileSync(`${dir}/${f}.json`, 'utf8')), b = fs.readFileSync(`${dir}/${f}.bin`); unpack(h, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); } return LIB; }

export interface Report { name: string; dur: number; /** worst change of speed in one frame, m/s, and where */ pop: number; popAt: string; pops: number; /** worst slide of a planted foot, cm */ slide: number; slideAt: string; /** longest dead hold, s */ still: number; stillAt: number; /** loop seam: gap in cm and change of speed in m/s */ seam?: [number, number]; top: number }
const JOINTS = ['hips', 'upperChest', 'head', 'lowerArmL', 'lowerArmR', 'handL', 'handR', 'lowerLegL', 'lowerLegR', 'footL', 'footR', 'middle3L', 'middle3R'];
export interface Frames { n: number; fps: number; P: Float32Array[]; R: Float32Array[] }
export function frames(c: Clip, body: Body, fps = 60): Frames {
  const n = Math.round(c.dur * fps) + 1, fk = new Fk(body), p = new Pose(), P: Float32Array[] = [], R: Float32Array[] = []; for (let f = 0; f < n; f++) { sampleClip(c, Math.min(f / fps, c.dur), p, body.hipH, false); if (c.v) p.p.z += c.v * body.hipH * (f / fps); fk.run(p); P.push(fk.P.slice()); R.push(fk.R.slice()); } return { n, fps, P, R };
}
export function judge(name: string, F: Frames, body: Body, loop = false, travel = 0): Report {
  const { n, fps, P, R } = F, d = (a: Float32Array, b: Float32Array, i: number) => Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]); let pop = 0, popAt = '', pops = 0, top = 0; const S = body.hipH / 1.04;
  for (const j of JOINTS) { const k = B[j] * 3, acc: number[] = [0]; for (let f = 1; f < n - 1; f++) { const a = Math.hypot(P[f + 1][k] - 2 * P[f][k] + P[f - 1][k], P[f + 1][k + 1] - 2 * P[f][k + 1] + P[f - 1][k + 1], P[f + 1][k + 2] - 2 * P[f][k + 2] + P[f - 1][k + 2]) * fps; acc.push(a); top = Math.max(top, d(P[f], P[f - 1], k) * fps); }
    for (let f = 1; f < n - 1; f++) { const near = Math.max(acc[f - 3] ?? 0, acc[f + 3] ?? 0, acc[f - 2] ?? 0, acc[f + 2] ?? 0), lone = acc[f] - near * 1.6; if (lone > 0.35 * S) pops++; if (lone > pop) { pop = lone; popAt = `${j}@${(f / fps).toFixed(2)}`; } } }
  let slide = 0, slideAt = ''; const lows = [0, 0]; ['L', 'R'].forEach((s, q) => { let m = 9; for (let f = 0; f < n; f++) m = Math.min(m, P[f][B['toes' + s] * 3 + 1]); lows[q] = m; });
  ['L', 'R'].forEach((s, q) => { const k = B['toes' + s] * 3; let x0 = 0, z0 = 0, on = -1, w = 0; const close = (f: number) => { if (on >= 0 && f - on > fps * 0.1 && w > slide) { slide = w; slideAt = `${s}@${(on / fps).toFixed(2)}-${(f / fps).toFixed(2)}`; } on = -1; w = 0; };
    for (let f = 1; f < n; f++) { const y = P[f][k + 1], vy = Math.abs(P[f][k + 1] - P[f - 1][k + 1]) * fps, planted = y < lows[q] + 0.012 * S && vy < 0.12 * S; if (planted) { if (on < 0) { on = f; x0 = P[f][k]; z0 = P[f][k + 2]; } w = Math.max(w, Math.hypot(P[f][k] - x0, P[f][k + 2] - z0) * 100); } else close(f); } close(n - 1); });
  let still = 0, stillAt = 0, run = 0; for (let f = 1; f < n; f++) { let m = 0; for (const j of JOINTS) m = Math.max(m, d(P[f], P[f - 1], B[j] * 3) * fps); let w = 0; for (const j of ['head', 'upperChest', 'handL', 'handR']) { const i = B[j] * 4, a = R[f], b = R[f - 1]; w = Math.max(w, 2 * Math.acos(Math.min(1, Math.abs(a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3]))) * fps * 57.3); } if (m < 0.012 && w < 1.2) { run++; if (run / fps > still) { still = run / fps; stillAt = (f - run) / fps; } } else run = 0; }
  let seam: [number, number] | undefined; if (loop) { let g = 0, dv = 0; const hz = travel; for (const j of JOINTS) { const k = B[j] * 3, a = P[0], b = P[n - 1]; g = Math.max(g, Math.hypot(a[k] - b[k], a[k + 1] - b[k + 1], a[k + 2] - b[k + 2] + hz) * 100); dv = Math.max(dv, Math.hypot(P[1][k] - P[0][k] - (P[n - 1][k] - P[n - 2][k]), P[1][k + 1] - P[0][k + 1] - (P[n - 1][k + 1] - P[n - 2][k + 1]), P[1][k + 2] - P[0][k + 2] - (P[n - 1][k + 2] - P[n - 2][k + 2])) * fps); } seam = [g, dv]; }
  return { name, dur: (n - 1) / fps, pop, popAt, pops, slide, slideAt, still, stillAt, seam, top };
}
/** speed of an in-place walk: how fast the standing foot slides back, in metres per second for this body */
export function stance(c: Clip, body: Body) {
  const F = frames({ ...c, v: 0 }, body), k = [B.toesL * 3, B.toesR * 3], lo = k.map((i) => Math.min(...F.P.map((p) => p[i + 1]))), V: number[] = []; for (let f = 1; f < F.n; f++) k.forEach((i, q) => { if (F.P[f][i + 1] < lo[q] + 0.014 && F.P[f - 1][i + 1] < lo[q] + 0.014) V.push(-(F.P[f][i + 2] - F.P[f - 1][i + 2]) * F.fps); }); V.sort((a, b) => a - b); return V[Math.floor(V.length * 0.5)] ?? 0;
}
/** the same clip as the game shows it: moving over the ground, feet held by the planting system */
export const floor = (c: Clip, body: Body) => floorOf(c, body, (t, q) => sampleClip(c, t, q, body.hipH, false));
export function framesFeet(c: Clip, body: Body, speed: number, loops = 3, fps = 60): Frames {
  const lift = floor(c, body);
  const N = Math.round(c.dur * (c.loop ? loops : 1) * fps) + 1, fk = new Fk(body), p = new Pose(), feet = new Feet(body), M = new Matrix4(), P: Float32Array[] = [], R: Float32Array[] = []; for (let f = 0; f < N; f++) { sampleClip(c, f / fps, p, body.hipH, c.loop); p.p.y -= lift; M.makeTranslation(0, 0, speed * (f / fps)); fk.run(p); feet.update(f ? 1 / fps : 0, p, fk, M); fk.run(p); const A = fk.P.slice(); for (let i = 0; i < NB; i++) A[i * 3 + 2] += speed * (f / fps); P.push(A); R.push(fk.R.slice()); } const cut = c.loop ? Math.round(c.dur * fps) : 0; return { n: N - cut, fps, P: P.slice(cut), R: R.slice(cut) };
}
export const line = (r: Report) => `${r.name.padEnd(20)} ${r.dur.toFixed(2).padStart(6)}s top ${r.top.toFixed(1).padStart(5)} m/s | pop ${r.pop.toFixed(2).padStart(5)} x${String(r.pops).padEnd(3)} ${r.popAt.padEnd(16)}| slide ${r.slide.toFixed(1).padStart(5)} cm ${r.slideAt.padEnd(13)}| still ${r.still.toFixed(2)}s${r.seam ? ` | seam ${r.seam[0].toFixed(1)} cm ${r.seam[1].toFixed(2)} m/s` : ''}`;
export const bad = (r: Report) => (r.pop > 0.8 && r.pop > r.top * 0.16) || r.slide > 5 || r.still > 0.45 || (r.seam && (r.seam[0] > 2.5 || r.seam[1] > 0.8));
export const measureClip = (c: Clip, body: Body) => judge(c.name, frames(c, body), body, c.loop, c.loop && c.v ? c.v * body.hipH * c.dur : 0);
export const measureMove = (name: string, m: Move, body: Body, feet = false) => { const c = bakeMove(m, body, name); return judge(name, feet ? framesFeet(c, body, 0) : frames(c, body), body, c.loop); };
export const measureFeet = (c: Clip, body: Body) => judge(c.name, framesFeet(c, body, c.v ? c.v * body.hipH : c.loop && /Walk|Jog|Sprint|Fwd/.test(c.name) ? stance(c, body) : 0), body);
export { LIB, bakeMove };
export const framesRaw = (c: Clip, b: Body) => frames({ ...c, v: 0 }, b), idx = (n: string) => B[n];
