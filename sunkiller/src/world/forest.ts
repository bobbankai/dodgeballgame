// The dead forest on the hills. Nothing has grown for seven years, but the trunks still stand: grey firs with the stumps of their
// branches, some snapped off half way up, some lying where they fell. They stand in groups where there is earth to stand in, never on
// bare rock, never on the road, and from afar they are what one measures the hills by.
import * as THREE from 'three/webgpu';
import { Rng, TAU, clamp, fbm2, sstep } from '../core/math';
import { PIECES, makePiece, pictureLike, type Put } from './kit';

interface Fir { name: string; tall: number; thick: number; /** where the branches begin, 0..1 of the height */ from: number; whorls: number; reach: number; /** snapped off at the top */ broken: boolean; seed: number }
const FIRS: Fir[] = [
  { name: 'fir0', tall: 14.5, thick: 0.27, from: 0.20, whorls: 13, reach: 2.1, broken: false, seed: 11 },
  { name: 'fir1', tall: 11.0, thick: 0.22, from: 0.30, whorls: 10, reach: 1.6, broken: false, seed: 23 },
  { name: 'fir2', tall: 7.2, thick: 0.30, from: 0.34, whorls: 6, reach: 1.7, broken: true, seed: 37 },
];
/** one dead fir, with two lighter versions of itself */
function fir(o: Fir) {
  const R = new Rng(o.seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], L: number[][] = [[], [], []], up = new THREE.Vector3(0, 1, 0), wob = R.next() * 9, line = (t: number) => new THREE.Vector3(Math.sin(t * 3.1 + wob) * 0.16 * t * o.tall * 0.09, t * o.tall, Math.cos(t * 2.3 + wob) * 0.13 * t * o.tall * 0.09), thin = (t: number) => o.thick * (o.broken ? 1 - 0.42 * t : Math.pow(1 - t, 0.78) * 0.97 + 0.03) * (1 + 0.75 * Math.pow(Math.max(0, 1 - t * 7), 2));
  const put = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u, v); return pos.length / 3 - 1; };
  // the trunk, three times
  ([[8, 9, 0], [5, 5, 1], [3, 2, 2]] as const).forEach(([sides, rows, l]) => { let last: number[] = []; for (let j = 0; j <= rows; j++) { const t = Math.pow(j / rows, 1.25), c = line(t), r = thin(t), ring: number[] = []; for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU, k = i % sides, bump = l < 2 ? 1 + 0.10 * Math.sin(k * 2.7 + j * 1.3) : 1, top = o.broken && j === rows ? (k % 3) * 0.32 - 0.1 : 0, n = new THREE.Vector3(Math.sin(a), 0.05, Math.cos(a)); ring.push(put(c.clone().addScaledVector(n, r * bump).add(new THREE.Vector3(0, top, 0)), n.normalize(), (i / sides) * 1.0, (t * o.tall) / 2.4)); } for (let i = 0; i < sides && last.length; i++) L[l].push(last[i], last[i + 1], ring[i + 1], last[i], ring[i + 1], ring[i]); last = ring; } if (o.broken) { const m = put(line(0.94), up, 0.5, 0.5); for (let i = 0; i < sides; i++) L[l].push(last[i], last[i + 1], m); } });
  // the branches: they come out in rings, hang down and turn up again at the tip; most have lost their end
  const stick = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, l: number) => { const d = b.clone().sub(a).normalize(), s = new THREE.Vector3().crossVectors(d, up).normalize(), q = new THREE.Vector3().crossVectors(s, d), ring = (p: THREE.Vector3, r: number, v: number) => [0, 1, 2].map((i) => { const w = (i / 3) * TAU + 0.5, n = s.clone().multiplyScalar(Math.sin(w)).addScaledVector(q, Math.cos(w)); return put(p.clone().addScaledVector(n, r), n, i / 3, v); }), A = ring(a, r0, 0), B = ring(b, r1, 1); for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; L[l].push(A[i], A[j], B[j], A[i], B[j], B[i]); } };
  const flat = (a: THREE.Vector3, b: THREE.Vector3, w: number, l: number) => { const d = b.clone().sub(a).normalize(), s = new THREE.Vector3().crossVectors(d, up).normalize(), n = new THREE.Vector3().crossVectors(s, d).normalize(), A = put(a.clone().addScaledVector(up, w), n, 0, 0), B = put(a.clone().addScaledVector(up, -w), n, 0, 1), C = put(b, n, 1, 0.5); L[l].push(A, B, C, A, C, B); };
  for (let w = 0; w < o.whorls; w++) {
    const t = o.from + (0.97 - o.from) * Math.pow((w + 0.5) / o.whorls, 0.92), n = 2 + Math.floor(R.next() * 3), a0 = R.next() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + R.range(-0.4, 0.4), full = o.reach * (1.12 - t * 0.95), len = full * (R.next() < 0.45 ? R.range(0.18, 0.5) : R.range(0.6, 1.05)), out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), p0 = line(t).addScaledVector(out, thin(t) * 0.6), p1 = p0.clone().addScaledVector(out, len * 0.55).add(new THREE.Vector3(0, -len * R.range(0.16, 0.34), 0)), p2 = p1.clone().addScaledVector(out, len * 0.45).add(new THREE.Vector3(R.range(-0.1, 0.1) * len, len * R.range(-0.10, 0.14), R.range(-0.1, 0.1) * len)), r = 0.018 + 0.022 * (len / o.reach);
      stick(p0, p1, r, r * 0.72, 0); stick(p1, p2, r * 0.72, r * 0.25, 0); for (let k = 0; k < 2 && len > full * 0.5; k++) { const s = p0.clone().lerp(k ? p2 : p1, R.range(0.5, 0.95)), b = a + (k ? 1 : -1) * R.range(0.5, 1.0); flat(s, s.clone().add(new THREE.Vector3(Math.sin(b), R.range(-0.5, 0.1), Math.cos(b)).multiplyScalar(len * R.range(0.18, 0.36))), r * 0.5, 0); }
      flat(p0, p2, r * 1.5, 1); if (i < 2 && len > full * 0.45) flat(p0, p2, r * 2.1, 2);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(L[0]);
  const p = makePiece(o.name, [{ g, color: '#6f6a6d', layer: pictureLike(/Bark_DeadTree/), ao: (_, y) => clamp(0.55 + y * 0.35) }]); p.solid!.lods = [Uint16Array.from(L[1]), Uint16Array.from(L[2])]; return p;
}

/** where the dead forest stands. `room(x, z)` = 0 nothing may stand here .. 1 good ground; gives the trunks, by kind */
export function forest(o: { x0: number; z0: number; x1: number; z1: number; /** metres between two trunks at least */ apart: number; many: number; seed: number; room(x: number, z: number): number }) {
  for (const f of FIRS) if (!PIECES.has(f.name)) fir(f); const R = new Rng(o.seed), S = o.apart, at = new Map<string, [number, number][]>(), out: Record<string, Put[]> = {}; let n = 0;
  for (let i = 0; i < o.many * 40 && n < o.many; i++) {
    const x = R.range(o.x0, o.x1), z = R.range(o.z0, o.z1), group = sstep(0.44, 0.62, fbm2(x * 0.045 + 13, z * 0.045 - 8)), k = R.next(); if (k > o.room(x, z) * (0.10 + 0.90 * group)) continue; const cx = Math.floor(x / S), cz = Math.floor(z / S); let free = true; for (let a = -1; a < 2 && free; a++) for (let b = -1; b < 2 && free; b++) for (const q of at.get(cx + a + ',' + (cz + b)) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < S) { free = false; break; } if (!free) continue; const key = cx + ',' + cz; at.get(key)?.push([x, z]) ?? at.set(key, [[x, z]]); n++;
    const u = R.next(), kind = u < 0.42 ? 'fir0' : u < 0.80 ? 'fir1' : 'fir2', fell = kind !== 'fir2' && R.next() < 0.07, s = R.range(0.78, 1.22), g = R.range(0.72, 1.12), tint = new THREE.Color(g, g * R.range(0.94, 1.0), g * R.range(0.94, 1.04));
    (out[kind] ??= []).push({ x, z, yaw: R.range(0, 360), pitch: fell ? R.range(80, 88) : R.range(-5, 5), roll: fell ? 0 : R.range(-5, 5), dy: fell ? 0.16 : -0.25, s: [s, s * R.range(0.92, 1.12), s], tint: '#' + tint.getHexString() });
  } return out;
}
