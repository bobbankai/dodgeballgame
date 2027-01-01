// The relief of things: which way every spot of a surface leans, how deep it lies and how smooth it is (tools/world/relief.py).
// A painted picture alone stays flat paint whichever way the light turns. With these the sun catches the edge of every brick and
// plank, a lamp picks out the chips in a stone, joints stay dark, and what many hands and feet have worn shines a little more.
//   the building kits: one layer for every picture that has a relief, read where the thing's own picture is read
//   painted stone:     one layer for each kind (stone.ts), laid on from three sides like its colour
// Far away the pictures melt into level ground by themselves (mip levels), so nothing glitters in the distance.
import * as THREE from 'three/webgpu';
import { url } from '../core/assets';
import { cross, dFdx, dFdy, dot, float, int, inverseSqrt, max, mix, normalize, sin, smoothstep, texture, vec2, vec3, type N } from './tsl';

/** the kits' pictures that have a relief, in the order of tools/world/relief.py. The kit keeps the layers FIRST, FIRST + 1 .. of its picture array for them */
const KIT = ['WoodTrim', 'Plaster', 'UnevenBrick', 'Brick', 'RoundTiles', 'RockTrim', 'Trim_Cloth', 'Trim_Furniture', 'Trim_Metal', 'Trim_Props', 'Bark_NormalTree', 'Bark_DeadTree', 'Bark_TwistedTree'];
export const FIRST = 2, LAST = FIRST + KIT.length - 1;
/** the layer kept for a picture, or -1 */ export const keptFor = (picture: string) => { const i = KIT.indexOf(picture.replace(/^T_|_BaseColor.*$|_png$/g, '')); return i < 0 ? -1 : FIRST + i; };

const small = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 500;
const array = (size: number, layers: number) => { const d = new Uint8Array(size * size * 4 * layers); for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = 128; d[i + 2] = 255; d[i + 3] = 70; } const t = new THREE.DataArrayTexture(d, size, size, layers); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return { t, d, size }; };
// red, green = lean (0.5 = level; to the right, up the picture), blue = 1 open .. 0 deep, alpha = smoothness (0 .. 0.45, for metal 0.55 .. 1)
const kitA = array(512, 16), /* four kinds of stone, and a whole rock face as seen from far away */ stoneA = array(small ? 512 : 1024, 5), BLUFF = 4;
/** cut one grey picture of `nx` by `ny` fields into layers of four channels: field f belongs to layer at(f), channel f % 4 or as `ch` says */
async function bring(file: string, A: ReturnType<typeof array>, nx: number, ny: number, at: (f: number) => [number, number]) {
  const b = await createImageBitmap(await (await fetch(url(`world/relief/${file}.webp`))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), n = A.size, w = b.width / nx, h = b.height / ny, c = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d', { willReadFrequently: true })!; c.imageSmoothingQuality = 'high';
  for (let f = 0; f < nx * ny; f++) { const [l, k] = at(f); if (l < 0) continue; c.drawImage(b, (f % nx) * w, Math.floor(f / nx) * h, w, h, 0, 0, n, n); const s = c.getImageData(0, 0, n, n).data, o = l * n * n * 4 + k; for (let p = 0; p < s.length; p += 4) A.d[o + p] = s[p]; } b.close();
}
let kits: Promise<void> | null = null, stones: Promise<void> | null = null;
export const loadKitRelief = () => (kits ??= Promise.all([0, 1, 2, 3].map((i) => bring('kit' + i, kitA, 4, 4, (f) => { const l = i * 4 + (f >> 2); return [l < KIT.length ? l : -1, f % 4]; }))).then(() => { kitA.t.needsUpdate = true; }));
export const loadStoneRelief = () => (stones ??= Promise.all(['stone0', 'stone1', 'stone2', 'stone3', 'bluff'].map((n, i) => bring(n, stoneA, 2, 2, (f) => [i, f]))).then(() => { stoneA.t.needsUpdate = true; }));

/** what a relief says at a point */
export interface Relief { /** how far it leans, -1 .. 1: x to the right, y up the picture */ lean: N; /** 1 open .. 0 deep in a joint */ open: N; /** 0 raw .. 1 a mirror */ smooth: N; /** 1 = metal */ metal: N }
const said = (t: N): Relief => { const me = smoothstep(0.47, 0.53, t.w); return { lean: t.xy.mul(2).sub(1.0039), open: t.z, smooth: t.w.mul(2).mul(me.oneMinus()).add(t.w.sub(0.55).div(0.45).clamp(0, 1).mul(me)), metal: me }; };
/** `st` = where on the picture, `layer` = the layer in the KIT's picture array. Only means something where keptFor() gave that layer */
export const kitRelief = (st: N, layer: N): Relief => said(texture(kitA.t, st).depth(layer.sub(FIRST).clamp(0, 15).add(0.5).toInt()).toVar());
/** leans a normal the way a picture says, for a surface that carries the picture by its own uv `st` (v down). The directions of the picture on the surface come from how both change from one point of the screen to the next */
export const leaned = (n: N, P: N, st: N, lean: N): N => { const q0 = dFdx(P), q1 = dFdy(P), a = dFdx(st), b = dFdy(st), p1 = cross(q1, n), p0 = cross(n, q0), T = p1.mul(a.x).add(p0.mul(b.x)), B = p1.mul(a.y).add(p0.mul(b.y)), k = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-14)); return normalize(n.add(T.mul(lean.x).sub(B.mul(lean.y)).mul(k))); };
/** stone from three sides. `by` = to be added to a normal, in the same directions as P and n */
export const stoneRelief = (kind: number, P: N, n: N, metres: number): { by: N; open: N; smooth: N } => {
  const q = P.div(metres), w = n.abs().pow(6), t = w.x.add(w.y).add(w.z), L = int(kind), T = (a: N, b: N): N => texture(stoneA.t, vec2(a, b)).depth(L).toVar(), X = T(q.z, q.y.negate()), Y = T(q.x, q.z), Z = T(q.x, q.y.negate()), l = (s: N): N => s.xy.mul(2).sub(1.0039), lx = l(X), ly = l(Y), lz = l(Z);
  return { by: vec3(0, lx.y, lx.x).mul(w.x).add(vec3(ly.x, 0, ly.y.negate()).mul(w.y)).add(vec3(lz.x, lz.y, 0).mul(w.z)).div(t), open: X.z.mul(w.x).add(Y.z.mul(w.y)).add(Z.z.mul(w.z)).div(t), smooth: X.w.mul(w.x).add(Y.w.mul(w.y)).add(Z.w.mul(w.z)).div(t).mul(2) };
};
/** a rock face of 24 by 24 metres (tools/world/bluff.py): beds, broken blocks, ledges, long cracks. For steep land, seen from the two sides a wall can have. `tone` 0.5 = as it is */
export const bluffRelief = (P: N, n: N, metres = 24): { by: N; open: N; tone: N } => {
  const drift = sin(P.x.mul(0.031).add(P.z.mul(0.047))).mul(2.6) /* no two places alike */, v = P.y.add(P.x.mul(0.05)).sub(P.z.mul(0.02)).add(drift.mul(0.4)).div(metres).negate(), a = n.x.abs(), b = n.z.abs(), w = smoothstep(0.42, 0.58, a.div(a.add(b).add(1e-4))).toVar(), T = (u: N): N => texture(stoneA.t, vec2(u.add(drift).div(metres), v)).depth(int(BLUFF)).toVar(), X = T(P.z), Z = T(P.x), l = (s: N): N => s.xy.mul(2).sub(1.0039).mul(1.667), x = l(X), z = l(Z);
  return { by: mix(vec3(z.x, z.y, 0), vec3(0, x.y, x.x), w), open: mix(Z.z, X.z, w), tone: mix(Z.w, X.w, w) };
};
/** the same for a level floor with its own picture coordinates (one side only): `right` = where on the ground the picture's x points, as an xz direction */
export const floorRelief = (kind: number, st: N, right: N): { by: N; open: N; smooth: N } => { const t = texture(stoneA.t, st).depth(int(kind)).toVar() as N, l = t.xy.mul(2).sub(1.0039), up = vec2(right.y, right.x.negate()), v = right.mul(l.x).add(up.mul(l.y)); return { by: vec3(v.x, 0, v.y), open: t.z, smooth: t.w.mul(2) }; };
