// The building kit. Every stone, house, prop and plant comes from a handful of GLBs, and all their pictures live in one
// array texture, so a whole street merges into one draw per 40 m cell. `Batch` is how things are put down:
//
//   const kit = await loadKit('stone_a', 'props'), b = new Batch({ ground });
//   b.add('pillar', { x: 3, z: 8, yaw: 40, solid: true });          // y omitted: stands on `ground`
//   b.many('rubble0', puts);                                         // hundreds of the same thing: instanced
//   b.block({ x, y, z, w: 2, h: 0.4, d: 1, color: STONE });          // a hand-cut stone block
//   b.build(place.group); place.solids.push(...b.solids);
//
// `Place` is the scaffolding every location stands on (spots, solids, lamps, updates, tidy disposal).
import { addLod, dropLod, lodsOf } from './lod';
import * as THREE from 'three/webgpu';
import { CelMaterial, fogged } from '../render/cel';
import { triNoise, noise, shoved } from '../render/noise';
import { peeking } from '../render/peek';
import { changed, dozes, loose, shadowOnly, still, swaying } from '../render/shade';
import { Herd } from './herd';
import { G } from '../render/globals';
import { horizon } from '../render/sky';
import { KIND } from '../render/ink';
import { loadStone, painted, reliefOn, stoneOn, type StoneKind } from '../render/stone';
import { FIRST, LAST, keptFor, kitRelief, leaned, loadKitRelief } from '../render/relief';
import { QUALITY, type Mood, type Stage } from '../render/stage';
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, dot, float, fract, hash, instanceIndex, max, mix, mod, normalWorld, normalize, positionGeometry, positionLocal, positionWorld, pow, saturate, sin, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4, type N, length, interleavedGradientNoise, screenCoordinate } from '../render/tsl';
import { loadGlb } from '../core/assets';
import { Rng, clamp, rad } from '../core/math';
import type { Lamp, Solid, Spot, Surface, World } from '../game/types';

export type KitFile = 'stone_a' | 'stone_b' | 'stone_c' | 'houses' | 'props' | 'nature' | 'rocks' | 'walls';

// ── pictures: one array, a layer each. layer 0 is plain white, layer 1 is window glass ──
const TS = 512, LAYERS = 28, GLASS = 1;
export const ATLAS = new THREE.DataArrayTexture(new Uint8Array(TS * TS * 4 * LAYERS), TS, TS, LAYERS);
ATLAS.format = THREE.RGBAFormat; ATLAS.type = THREE.UnsignedByteType; ATLAS.colorSpace = THREE.SRGBColorSpace; ATLAS.wrapS = ATLAS.wrapT = THREE.RepeatWrapping; ATLAS.magFilter = THREE.LinearFilter; ATLAS.minFilter = THREE.LinearMipmapLinearFilter; ATLAS.generateMipmaps = true; ATLAS.anisotropy = 4; (ATLAS.image.data as unknown as Uint8Array).fill(255, 0, TS * TS * 8); ATLAS.needsUpdate = true;
const layerOf = new Map<string, number>([['white', 0], ['glass', GLASS]]); /** the full name of a picture some loaded kit brought along */ export const pictureLike = (r: RegExp) => [...layerOf.keys()].find((n) => r.test(n)); let free = LAST + 1; // (FIRST .. LAST are kept for the pictures that have a relief)
let cv: CanvasRenderingContext2D | null = null;
function layer(name: string, img: any) {
  const had = layerOf.get(name); if (had !== undefined) return had; const kept = keptFor(name), i = kept < 0 ? free++ : kept; if (i >= LAYERS) throw new Error('kit: no texture layer left for ' + name); layerOf.set(name, i);
  cv ??= Object.assign(document.createElement('canvas'), { width: TS, height: TS }).getContext('2d', { willReadFrequently: true })!; cv.clearRect(0, 0, TS, TS); cv.drawImage(img, 0, 0, TS, TS); const d = cv.getImageData(0, 0, TS, TS).data;
  // cut-out leaves: give the empty texels the average leaf colour, or the smaller mip levels get dark fringes
  let r = 0, g = 0, b = 0, n = 0, holes = false; for (let k = 0; k < d.length; k += 16) if (d[k + 3] > 128) { r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; } else holes = true; if (holes && n) for (let k = 0; k < d.length; k += 4) if (d[k + 3] < 60) { d[k] = r / n; d[k + 1] = g / n; d[k + 2] = b / n; }
  (ATLAS.image.data as unknown as Uint8Array).set(d, i * TS * TS * 4); ATLAS.needsUpdate = true; return i;
}

// ── pieces ──
/** how smooth things are, by the name of their picture: 0 raw .. 1 a mirror; and metal: 1 + that */
const SMOOTH: [RegExp, number][] = [[/MetalOrn/, 1.62], [/Metal/, 0.62], [/Furniture/, 0.44], [/RoundTiles/, 0.46], [/Glass/, 0.1], [/WoodTrim/, 0.34], [/Props/, 0.36], [/Cloth|Banner/, 0.06], [/RockTrim/, 0.36], [/Plaster/, 0.20], [/Brick/, 0.24], [/Bark/, 0.16]], smoothOf = (name: string) => SMOOTH.find(([r]) => r.test(name))?.[1] ?? 0.28;
/** flat arrays, one vertex = position 3, normal 3, picture 4 (u, v, layer, sway; for solid things how smooth they are), colour 4 (linear rgb, occlusion) */
export interface Geo { pos: Float32Array; nor: Float32Array; tuv: Float32Array; col: Float32Array; idx: Uint32Array | number[]; cloth?: Uint8Array; /** the same piece with fewer triangles, for far away */ lods?: Uint16Array[]; /** its tuv already say which stone each point belongs to, and how that is turned */ own?: boolean }
export interface Piece { name: string; solid: Geo | null; leaf: Geo | null; box: THREE.Box3; tris: number }
export const PIECES = new Map<string, Piece>();
const files = new Map<string, Promise<void>>(), srgb = (h: string) => new THREE.Color(h);
const join = (L: Geo[]): Geo | null => {
  if (!L.length) return null; if (L.length === 1) return L[0]; const nv = L.reduce((a, g) => a + g.pos.length / 3, 0), ni = L.reduce((a, g) => a + g.idx.length, 0), o: Geo = { pos: new Float32Array(nv * 3), nor: new Float32Array(nv * 3), tuv: new Float32Array(nv * 4), col: new Float32Array(nv * 4), idx: new Uint32Array(ni), cloth: new Uint8Array(nv) }; let v = 0, i = 0;
  for (const g of L) { o.pos.set(g.pos, v * 3); o.nor.set(g.nor, v * 3); o.tuv.set(g.tuv, v * 4); o.col.set(g.col, v * 4); if (g.cloth) o.cloth!.set(g.cloth, v); for (let k = 0; k < g.idx.length; k++) (o.idx as Uint32Array)[i++] = g.idx[k] + v; v += g.pos.length / 3; } return o;
};
/** stone things with parts of brass on them, told by their colour */ const BRASS = /^(lamp|gate|pillar|statue|cradle|disc|hearth)$/;
function read(m: THREE.Mesh, H: number, soft: number, brass = false): { g: Geo; leaf: boolean } {
  const g = m.geometry, M = m.material as any, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, n = P.count, name = (M.name as string).split('.')[0], glass = /Glass/.test(name), leaf = !glass && (M.alphaTest > 0 || M.transparent) && !/^Bark/.test(name), cloth = /Cloth|Banner/.test(name);
  const lay = glass ? GLASS : M.map?.image ? layer(M.map.name || M.map.image.name || name, M.map.image) : 0, o: Geo = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), tuv: new Float32Array(n * 4), col: new Float32Array(n * 4), idx: g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i), cloth: new Uint8Array(n).fill(cloth ? 1 : 0) }, k = M.color as THREE.Color;
  for (let i = 0; i < n; i++) {
    o.pos.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3); o.nor.set([Nn.getX(i), Nn.getY(i), Nn.getZ(i)], i * 3); const h = clamp(P.getY(i) / Math.max(H, 0.1)); o.tuv.set([U ? U.getX(i) : 0, U ? U.getY(i) : 0, lay, leaf ? 0.25 + 0.75 * h : smoothOf(M.map?.name || name)], i * 4);
    if (glass) o.col.set([0, 0, 0, C && C.itemSize > 3 ? C.getW(i) : 1], i * 4); else o.col.set([(C ? C.getX(i) : 1) * k.r, (C ? C.getY(i) : 1) * k.g, (C ? C.getZ(i) : 1) * k.b, C && C.itemSize > 3 ? C.getW(i) : 1], i * 4);
  }
  if (lay === 0 && !glass && brass) for (let i = 0; i < n; i++) if (o.col[i * 4] > 0.03 && o.col[i * 4] > o.col[i * 4 + 2] * 2.2) o.tuv[i * 4 + 3] = 1.60; // gilded parts of a stone thing
  if (leaf) { // a crown is a ball: dark inside and underneath, light on top
    const c = [0, 0, 0]; let y0 = 1e9, y1 = -1e9, R = 0.1; for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) c[a] += o.pos[i * 3 + a] / n; y0 = Math.min(y0, o.pos[i * 3 + 1]); y1 = Math.max(y1, o.pos[i * 3 + 1]); } for (let i = 0; i < n; i++) R = Math.max(R, Math.hypot(o.pos[i * 3] - c[0], (o.pos[i * 3 + 1] - c[1]) * 0.8, o.pos[i * 3 + 2] - c[2]));
    for (let i = 0; i < n; i++) { const r = Math.hypot(o.pos[i * 3] - c[0], (o.pos[i * 3 + 1] - c[1]) * 0.8, o.pos[i * 3 + 2] - c[2]) / R, h = (o.pos[i * 3 + 1] - y0) / Math.max(0.1, y1 - y0); o.col[i * 4 + 3] = clamp(0.30 + 0.45 * Math.min(1, r * 1.5) * (0.6 + 0.4 * r) + 0.30 * h); }
  } else if (soft) for (let i = 0; i < n; i++) o.col[i * 4 + 3] = soft + (1 - soft) * Math.sqrt(o.col[i * 4 + 3]);
  return { g: o, leaf };
}
/** load these files (once) and hand back the pieces in them. `PIECES.get('houseA')` */
export async function loadKit(...names: KitFile[]) {
  const stone = Promise.all([loadStone(), loadKitRelief()]);
  await Promise.all(names.map((f) => { let p = files.get(f); if (!p) files.set(f, (p = (async () => {
    const glb = await loadGlb(`world/${f}.glb`); for (const top of [...glb.scene.children]) {
      const name = String((top as any).userData?.name ?? top.name).replace(/[._]?0\d\d$/, ''), S: Geo[] = [], L: Geo[] = [], ms: THREE.Mesh[] = []; top.traverse((o: any) => o.isMesh && ms.push(o)); const box = new THREE.Box3(); for (const m of ms) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!); }
      for (const m of ms) { const r = read(m, box.max.y, f === 'houses' ? 0.5 : f === 'props' ? 0.35 : 0, BRASS.test(name)); (r.leaf ? L : S).push(r.g); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } const solid = join(S), leaf = join(L); if (solid) solid.lods = await lodsOf(name, 's', solid.pos.length / 3, solid.idx.length); if (leaf) leaf.lods = await lodsOf(name, 'l', leaf.pos.length / 3, leaf.idx.length); PIECES.set(name, { name, solid, leaf, box, tris: ((solid?.idx.length ?? 0) + (leaf?.idx.length ?? 0)) / 3 });
    }
  })())); return p; })); await stone;
  return PIECES;
}

// ── what the surfaces look like ──
export interface Skin {
  /** broad brushy variation, 0..1 */ detail?: number; /** painted stone on everything that brings no picture of its own: which kind, how strongly 0..1, how large (1 = life size), how cracked (as strongly, if left out) */ stone?: [StoneKind, number, number?, number?];
  /** thin enough for the sun to shine through it, 0..1 */ sheer?: number;
  /** the ground it stands in (r = height, gba = colour): earth lies against its foot, so nothing looks merely put down */ soil?: Soil;
  /** something settled on everything that faces up: ash, moss, snow. k = how much */ top?: { col: string; k: number; from?: number };
  /** stained and darkened below this height (a drowned house). `line` = pale tide mark */ wet?: { y: number; h?: number; col?: string; k?: number; line?: number };
  /** repaint by picture: { Roof: ['#3c4a4e', 1] } turns everything whose texture name contains 'Roof' that colour, keeping its light and dark */ paint?: Record<string, [string, number]>;
  /** wash everything towards one colour, 0..1 */ wash?: [string, number]; /** multiply */ tint?: string;
  /** how smooth bare stone is, 0 raw .. 1 a mirror (0.3): steps that many feet have worn, wet rock. Things with a picture bring their own */ smooth?: number;
  /** how deep its relief is, 1 = as it was sculpted */ relief?: number; /** what the years did to brass and gilding: 0 = polished, 1 = brown old bronze, green in its hollows (0.4) */ old?: number;
  /** brightness of the lit windows (shared uniform, so they can go out together) */ win?: N; gloss?: number; sway?: number; /** thin things that may stand between the camera and him: they dissolve instead of hiding him */ peek?: boolean;
}
export interface Soil { read(xz: N): N }
const V3 = (h: string) => { const c = srgb(h); return vec3(c.r, c.g, c.b); };
export const tuv = () => attribute('tuv', 'vec4') as N;
/** how leaves, grass and cloth move: metres of sideways lean at a point, from the shared wind */
export const sway = (P: N, k: N) => { const t = G.time, g = noise(P.xz.mul(0.018).sub(G.wind.xz.mul(t.mul(0.045)))).r, a = g.mul(1.9).sub(0.35).mul(G.wind.y.add(0.35)), f = sin(t.mul(2.3).add(P.x.mul(0.9)).add(P.z.mul(0.7))).mul(0.22).add(sin(t.mul(5.1).add(P.x.mul(2.1)).sub(P.z.mul(1.6))).mul(0.09)); const b = shoved(P).mul(3.4); return vec3(G.wind.x, 0, G.wind.z).mul(a.add(f.mul(0.8))).add(b).sub(vec3(0, b.length().mul(0.42), 0)).mul(k); };
/** false where a fragment is in the way of the one we are watching, or right in front of the lens */
const mats = new Map<string, CelMaterial>(); let uid = 0;
export function kitMaterial(kind: 'solid' | 'leaf', s: Skin = {}, inst = false) {
  const key = kind + inst + JSON.stringify({ ...s, win: s.win ? ((s.win as any).__id ??= ++uid) : 0, soil: s.soil ? ((s.soil as any).__id ??= ++uid) : 0 }), had = mats.get(key); if (had) return had;
  const T = tuv(), pic = texture(ATLAS, T.xy).depth(T.z.add(0.5).toInt()), glass = step(abs(T.z.sub(GLASS)), 0.5), solid = kind === 'solid', /* made of metal, as its name or its colour says */ brass: N = solid ? step(1, T.w) : float(0), bare = step(T.z, 0.5).mul(brass.oneMinus());
  // the relief of its picture, or of the stone it is cut from
  const has = solid ? step(FIRST - 0.5, T.z).mul(step(T.z, LAST + 0.5)) : float(0), rel = solid ? kitRelief(T.xy, T.z) : null, cut = s.stone && solid ? reliefOn(s.stone[0], positionWorld, normalWorld, T.y, T.x, s.stone[2] ?? 1) : null, open = rel ? (mix(mix(float(1), rel.open, has), cut ? cut.open : float(1), bare).toVar() as N) : float(1);
  // bare stone brings no picture: its uv say how it is turned and give it a number of its own (Batch.build)
  const st = s.stone ? (stoneOn(s.stone[0], positionWorld, normalWorld, T.y, T.x, s.stone[2] ?? 1).toVar() as N) : null, low = st ? st.z.sub(0.5) : float(0), wide = noise(positionWorld.xz.add(positionWorld.y.mul(0.37)).mul(0.23)).r;
  const bed = s.soil ? (s.soil.read(positionWorld.xz).toVar() as N) : null, buried = bed ? (smoothstep(0.34, 0.03, positionWorld.y.sub(bed.x).add(wide.sub(0.5).mul(0.62)).add(low.mul(0.22))).toVar() as N) : null;
  // what stands out of a stone is worn smooth, what lies deep and the cracks are not; pale, worn edges of wood and iron shine more than their dark hollows; below the tide mark all of it is wet
  let slick: N = mix(T.w.sub(brass).add(dot(pic.rgb, vec3(0.3, 0.59, 0.11)).sub(0.22).mul(0.30)), cut ? float(s.smooth ?? 0.30).add(cut.smooth.sub(0.36).mul(1.1)) : float(s.smooth ?? 0.30), bare); if (rel) slick = mix(slick, rel.smooth, has); const aged = s.old ?? 0.4, green: N = solid ? smoothstep(0.44, 0.27, cut ? cut.smooth : wide.mul(0.5).add(0.1)).mul(aged).toVar() : float(0); if (solid) slick = mix(slick, slick.add(0.10 - aged * 0.16).sub(green.mul(0.28)).add(cut ? cut.smooth.sub(0.36).mul(0.8) : float(0)), brass); let metal: N = rel ? max(brass.mul(green.mul(0.85).oneMinus()), rel.metal.mul(has)) : float(0); if (s.top) { const k = smoothstep(s.top.from ?? 0.45, 0.92, normalWorld.y).mul(s.top.k); slick = slick.sub(k.mul(0.12)); metal = metal.mul(k.oneMinus()); } if (s.wet) slick = mix(slick, float(0.74), smoothstep((s.wet.h ?? 1.1) * 0.8, 0, positionWorld.y.sub(s.wet.y).add(wide.sub(0.5).mul(0.7))).mul(s.wet.k ?? 0.85)); if (buried) { slick = mix(slick, float(0.14), buried); metal = metal.mul(buried.oneMinus()); }
  const m = new CelMaterial({
    kind: 'world', vc: true, side: THREE.DoubleSide, foliage: kind === 'leaf', gloss: s.gloss ?? 0.05, smooth: s.gloss !== undefined ? undefined : kind === 'leaf' ? 0.30 : slick, lines: buried && kind === 'solid' ? mix(float(KIND.solid), float(KIND.ground), smoothstep(0.25, 0.75, buried)) : undefined, ao: solid ? attribute('color', 'vec4').a.mul(open.mul(0.8).add(0.2)) : undefined, metal: solid ? metal : undefined, normal: solid ? (n0) => { let n: N = rel ? leaned(n0, positionWorld, T.xy, rel.lean.mul(has).mul(s.relief ?? 1)) : n0; if (cut) n = normalize(n.add(cut.by.mul(bare).mul(s.relief ?? 1))); if (!buried) return n; /* the earth against its foot takes light as the slope does, not as a level floor would */ const e = 0.8, X = s.soil!.read(positionWorld.xz.add(vec2(e, 0))).x, Z = s.soil!.read(positionWorld.xz.add(vec2(0, e))).x; return normalize(mix(n, normalize(vec3(bed!.x.sub(X), e, bed!.x.sub(Z))), buried.mul(0.92))); } : undefined,
    albedo: ({ P, N: Nw, base }) => {
      let c: N = mix(base.mul(mix(pic.rgb, vec3(1), bare)), vec3(0.012, 0.016, 0.022), glass); const n = triNoise(P, Nw, 0.17);
      for (const [k, [col, a]] of Object.entries(s.paint ?? {})) for (const [nm, i] of layerOf) if (nm.includes(k)) c = mix(c, V3(col).mul(dot(c, vec3(0.3, 0.59, 0.11)).mul(3.2)), step(abs(T.z.sub(i)), 0.5).mul(a));
      if (s.tint) c = c.mul(V3(s.tint)); if (s.wash) c = mix(c, V3(s.wash[0]).mul(c.r.add(c.g).add(c.b).mul(0.9).add(0.25)), s.wash[1]);
      if (s.detail) { const d = st ? n.r : n.r.mul(0.6).add(triNoise(P, Nw, 1.3).b.mul(0.4)); c = c.mul(mix(float(1), d.mul(1.5).add(0.25), s.detail)); }
      if (st) c = mix(c, painted(c, st, s.stone![1], s.stone![3] ?? s.stone![1]), bare); if (solid) { const g = dot(c, vec3(0.3, 0.59, 0.11)), old = mix(c, mix(vec3(1.32, 0.96, 0.62).mul(g), c, 0.35).mul(0.46), aged); c = mix(c, mix(old, vec3(0.62, 1.0, 0.86).mul(g.mul(0.5).add(0.035)), green), brass); } if (rel) c = c.mul(mix(vec3(0.62, 0.57, 0.60), vec3(1), open)); // dirt stays in the joints
      if (s.top) { const k = smoothstep(s.top.from ?? 0.45, 0.92, Nw.y.add(n.r.sub(0.5).mul(0.9)).sub(low.mul(0.5))).mul(s.top.k).mul(glass.oneMinus()); c = mix(c, V3(s.top.col).mul(n.g.mul(0.5).add(0.72)), k); }
      if (s.wet) { const h = P.y.sub(s.wet.y).add(n.r.sub(0.5).mul(0.7)), k = smoothstep(s.wet.h ?? 1.1, 0, h); c = mix(c, c.mul(V3(s.wet.col ?? '#5a6d70')), k.mul(s.wet.k ?? 0.85)); if (s.wet.line) c = mix(c, V3('#9aa7a2'), smoothstep(0.10, 0.02, abs(h.sub((s.wet.h ?? 1.1) * 0.86))).mul(s.wet.line)); }
      if (bed) c = mix(c, bed.yzw.mul(n.r.mul(0.7).add(0.65)), buried);
      return c;
    },
    emissive: kind === 'leaf' ? undefined : ({ P, N: Nw, V }) => { const lit = attribute('color', 'vec4').rgb, fr = pow(float(1).sub(saturate(dot(Nw, V))), 3), R = normalize(V.negate().sub(Nw.mul(dot(V.negate(), Nw).mul(2)))), f = noise(P.xy.mul(0.6).add(P.z.mul(0.4))).r.mul(0.7).add(0.55); const w = glass.mul(lit.mul(f).mul(s.win ?? 1).mul(2.6).add(horizon(R).mul(fr.mul(0.7).add(0.10)))); return s.sheer ? w.add(through(lit, Nw, s.sheer)) : w; },
    position: kind === 'leaf' ? positionLocal.add(sway(inst ? positionWorld : positionLocal, T.w.mul(s.sway ?? 0.16))) : undefined,
    mask: kind === 'leaf' ? (s.peek === false ? pic.a.greaterThan(0.42) : pic.a.greaterThan(0.42).and(peeking())) : s.peek ? peeking() : undefined,
  });
  m.name = 'kit-' + kind; mats.set(key, m); return m;
}

// ── putting things down ──
export interface Put {
  x?: number; /** omitted: on the batch's ground */ y?: number; z?: number; /** added to the ground height */ dy?: number;
  /** degrees */ yaw?: number; pitch?: number; roll?: number; s?: number | [number, number, number]; /** instead of all of the above */ m?: THREE.Matrix4;
  /** multiplies the colours */ tint?: string; /** repaint cloth and banners */ cloth?: string; /** colour of light in the windows, and how strong */ win?: string; winI?: number;
  /** also something to walk around; a number shrinks or grows its footprint */ solid?: boolean | number;
}
/** footprints smaller than the bounding box: [radius] or [half x, half z, offset x, offset z] ... in the piece's own metres */
const FOOT: Record<string, number[][]> = {
  houseA: [[3.1, 4.1]], houseB: [[2.1, 3.1]], houseC: [[3.1, 3.1]], houseD: [[4.1, 5.1]], houseE: [[2.1, 4.1]], houseF: [[2.1, 2.1]], tower: [[2.15, 2.15]], pillar: [[0.85]], pillarB: [[0.8]], pillarC: [[0.8]], gate: [[1.5, 1.4, 5.55, 0], [1.5, 1.4, -5.55, 0]], lamp: [[0.45]], statue: [[1.15, 1.05]], rail: [[1.55, 0.26]], hearth: [[6.2]], sunflower: [], sunflowerDead: [], sunflowerDead2: [],
  DeadTree_1: [[0.45]], DeadTree_2: [[0.5]], DeadTree_3: [[0.55]], DeadTree_4: [[0.5]], DeadTree_5: [[0.6]], CommonTree_1: [[0.4]], CommonTree_3: [[0.4]], CommonTree_4: [[0.4]], TwistedTree_1: [[1.1]], Pine_4: [[0.4]], Pine_5: [[0.4]], Rock_Medium_1: [[1.35]], Rock_Medium_2: [[1.2]], Rock_Medium_3: [[1.4]], Prop_Wagon: [[0.95, 1.5, 0, 0.2]],
  crag0: [[6.0, 3.6]], crag1: [[6.8, 2.8]], crag2: [[3.2]], crag3: [[4.4, 3.0]], crag4: [[5.4, 2.6]], boulder0: [[1.0, 1.5]], boulder1: [[1.1]], boulder2: [[1.2, 0.9]], boulder3: [[0.8, 1.3]], boulder4: [[1.2, 0.85]], roots: [],
};
export const E3 = new THREE.Euler(), M4 = new THREE.Matrix4(), QU = new THREE.Quaternion(); const P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), N3 = new THREE.Matrix3(), C3 = new THREE.Color();
/** petals and paper with the sun behind them: the light comes through in their own colour */ export const through = (base: N, Nw: N, k: number): N => base.mul(G.key).mul(saturate(G.key.r.sub(0.4))).mul(saturate(dot(Nw, G.sunDir).negate().mul(1.1).add(0.08))).mul(k);
export const matrixOf = (p: Put, ground?: (x: number, z: number) => number, out = new THREE.Matrix4()) => { if (p.m) return out.copy(p.m); const s = p.s ?? 1, y = p.y ?? (ground ? ground(p.x ?? 0, p.z ?? 0) : 0) + (p.dy ?? 0); return out.compose(P3.set(p.x ?? 0, y, p.z ?? 0), QU.setFromEuler(E3.set(rad(p.pitch ?? 0), rad(p.yaw ?? 0), rad(p.roll ?? 0), 'YXZ')), typeof s === 'number' ? S3.set(s, s, s) : S3.set(...s)); };
export interface BlockOpts extends Put { w: number; h: number; d: number; /** chamfer */ bevel?: number; /** how far corners wander */ jitter?: number; /** [deep, body, worn top] */ color: [string, string, string]; seed?: number; /** the block's origin: 0 its underside, 0.5 its middle, 1 its top */ at?: number; vary?: number }
interface Cell { x: number; z: number; list: { g: Geo; m: THREE.Matrix4; tint: THREE.Color | null; cloth: THREE.Color | null; win: THREE.Color | null }[] }

export class Batch {
  solids: Solid[] = []; tris = 0; meshes: THREE.Mesh[] = []; private cells = new Map<string, Cell>(); private inst: { name: string; geo: Geo; leaf: boolean; ms: THREE.Matrix4[]; tints: (string | undefined)[]; cast: boolean; skin?: Skin }[] = []; rng: Rng;
  constructor(public o: { /** height of the floor, for things put down without a y, and for the darkening where they touch it */ ground?: (x: number, z: number) => number; cell?: number; skin?: Skin; cast?: boolean; /** what is built belongs to something that moves: a gate, a swing */ moves?: boolean; seed?: number; /** darken this many metres above the ground */ contact?: number; /** random brightness from thing to thing */ vary?: number } = {}) { this.rng = new Rng(o.seed ?? 7); }
  has(name: string) { return PIECES.has(name); }
  private push(g: Geo, m: THREE.Matrix4, leaf: boolean, tint: THREE.Color | null, cloth: THREE.Color | null, win: THREE.Color | null) {
    const S = this.o.cell ?? 40, e = m.elements, cx = Math.floor(e[12] / S), cz = Math.floor(e[14] / S), key = `${leaf ? 'l' : 's'}${cx},${cz}`; let c = this.cells.get(key); if (!c) this.cells.set(key, (c = { x: cx, z: cz, list: [] })); c.list.push({ g, m, tint, cloth, win }); this.tris += g.idx.length / 3;
  }
  private vary() { const v = this.o.vary ?? 0.10; return 1 + (this.rng.next() - 0.5) * 2 * v; }
  /** put one piece down */
  add(name: string, p: Put = {}) {
    const q = PIECES.get(name); if (!q) throw new Error('kit: no piece called ' + name); const m = matrixOf(p, this.o.ground), t = (p.tint ? srgb(p.tint) : new THREE.Color(1, 1, 1)).multiplyScalar(this.vary()), c = p.cloth ? srgb(p.cloth) : null, w = p.win ? srgb(p.win).multiplyScalar(p.winI ?? 1) : null;
    if (q.solid) this.push(q.solid, m, false, t, c, w); if (q.leaf) this.push(q.leaf, m, true, t, null, null); if (p.solid) this.foot(name, m, typeof p.solid === 'number' ? p.solid : 1); return this;
  }
  /** the ground a piece covers, as something to walk around */
  foot(name: string, m: THREE.Matrix4, k = 1) {
    const q = PIECES.get(name)!, e = m.elements, sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]), yaw = (Math.atan2(e[8], e[10]) * 180) / Math.PI, b = q.box, y0 = e[13] - 0.6, y1 = e[13] + b.max.y * sy;
    for (const f of FOOT[name] ?? [[(b.max.x - b.min.x) / 2, (b.max.z - b.min.z) / 2, (b.max.x + b.min.x) / 2, (b.max.z + b.min.z) / 2]]) {
      if (f.length === 1) { this.solids.push({ x: e[12], z: e[14], r: f[0] * Math.max(sx, sz) * k, y0, y1 }); continue; }
      const [hx, hz, ox = 0, oz = 0] = f; this.solids.push({ x: e[12] + e[0] * ox + e[8] * oz, z: e[14] + e[2] * ox + e[10] * oz, hx: hx * sx * k, hz: hz * sz * k, yaw, y0, y1 });
    }
  }
  /** many of the same small thing: one instanced draw (two if it has leaves) */
  many(name: string, ps: Put[], o: { cast?: boolean; skin?: Skin } = {}) {
    const q = PIECES.get(name); if (!q) throw new Error('kit: no piece called ' + name); if (!ps.length) return this; const ms = ps.map((p) => matrixOf(p, this.o.ground)), tints = ps.map((p) => p.tint); for (const [g, leaf] of [[q.solid, false], [q.leaf, true]] as [Geo | null, boolean][]) if (g) { this.inst.push({ name, geo: g, leaf, ms, tints, cast: o.cast ?? false, skin: o.skin }); this.tris += (g.idx.length / 3) * ms.length; } ps.forEach((p, i) => p.solid && this.foot(name, ms[i], typeof p.solid === 'number' ? p.solid : 1)); return this;
  }
  /** any geometry made elsewhere (position, normal, optional uv and rgba colour) */
  geo(g: THREE.BufferGeometry, p: Put = {}, o: { color?: string; layer?: string; ao?: number } = {}) {
    const P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, n = P.count, c = srgb(o.color ?? '#ffffff'), l = layerOf.get(o.layer ?? 'white') ?? 0, k: Geo = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), tuv: new Float32Array(n * 4), col: new Float32Array(n * 4), idx: g.index ? Array.from(g.index.array as any) : Array.from({ length: n }, (_, i) => i) };
    for (let i = 0; i < n; i++) { k.pos.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3); k.nor.set([Nn.getX(i), Nn.getY(i), Nn.getZ(i)], i * 3); k.tuv.set([U ? U.getX(i) : 0, U ? U.getY(i) : 0, l, 0], i * 4); k.col.set([(C ? C.getX(i) : 1) * c.r, (C ? C.getY(i) : 1) * c.g, (C ? C.getZ(i) : 1) * c.b, (C && C.itemSize > 3 ? C.getW(i) : 1) * (o.ao ?? 1)], i * 4); }
    this.push(k, matrixOf(p, this.o.ground), false, (p.tint ? srgb(p.tint) : new THREE.Color(1, 1, 1)).multiplyScalar(this.vary()), null, null); return this;
  }
  /** a shape in the kit's own form, such as a wall from masonry.ts */ raw(g: Geo, p: Put = {}) { this.push(g, matrixOf(p, this.o.ground), false, p.tint ? srgb(p.tint) : null, null, null); return this; }
  /** a hand-cut block: chamfered, corners a little off, no two alike. 44 triangles */
  block(b: BlockOpts) {
    const R = this.rng, w = b.w / 2, d = b.d / 2, h = b.h, bv = Math.min(b.bevel ?? 0.03, w * 0.45, d * 0.45, h * 0.45), j = b.jitter ?? 0.012, y0 = -h * (b.at ?? 0), pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], [c0, c1, c2] = b.color.map((c) => srgb(c));
    const crn: number[][] = []; for (let i = 0; i < 8; i++) crn.push([(i & 1 ? w : -w) + R.range(-j, j), y0 + (i & 2 ? h : 0) + (i & 2 ? R.range(-j, j) : 0), (i & 4 ? d : -d) + R.range(-j, j)]);
    const v: number[][] = []; for (let i = 0; i < 8; i++) { v.push([]); for (let ax = 0; ax < 3; ax++) { const p = crn[i].slice(), sg = [i & 1 ? -1 : 1, i & 2 ? -1 : 1, i & 4 ? -1 : 1]; for (let k = 0; k < 3; k++) if (k !== ax) p[k] += sg[k] * bv * (1 + R.range(-0.25, 0.25)); v[i].push(pos.length / 3); pos.push(...p); const n = [0, 0, 0]; n[ax] = -sg[ax]; nor.push(...n); const up = ax === 1 && i & 2, lo = !(i & 2), k = R.range(0.9, 1.08); C3.copy(up ? c2 : c1).lerp(c0, lo ? 0.55 : up ? 0 : 0.12); col.push(C3.r * k, C3.g * k, C3.b * k, lo ? 0.55 : up ? 1 : 0.9); } }
    const q = (a: number, b_: number, c: number, e: number) => { const A = pos.slice(a * 3, a * 3 + 3), B = pos.slice(b_ * 3, b_ * 3 + 3), D = pos.slice(c * 3, c * 3 + 3), ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, s = nx * (nor[a * 3] + nor[c * 3]) + ny * (nor[a * 3 + 1] + nor[c * 3 + 1]) + nz * (nor[a * 3 + 2] + nor[c * 3 + 2]); if (s >= 0) idx.push(a, b_, c, a, c, e); else idx.push(a, c, b_, a, e, c); };
    for (let ax = 0; ax < 3; ax++) { const u = 1 << ((ax + 1) % 3), t = 1 << ((ax + 2) % 3); for (const s of [0, 1 << ax]) q(v[s][ax], v[s | u][ax], v[s | u | t][ax], v[s | t][ax]); } // faces
    for (let ax = 0; ax < 3; ax++) { const a = (ax + 1) % 3, c = (ax + 2) % 3; for (const sa of [0, 1 << a]) for (const sc of [0, 1 << c]) { const i = sa | sc, k = i | (1 << ax); q(v[i][a], v[k][a], v[k][c], v[i][c]); } } // edges
    for (let i = 0; i < 8; i++) { const [a, b_, c] = v[i], A = pos.slice(a * 3, a * 3 + 3), B = pos.slice(b_ * 3, b_ * 3 + 3), D = pos.slice(c * 3, c * 3 + 3), nx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), ny = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), nz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (nx * nor[a * 3] + ny * nor[b_ * 3 + 1] + nz * nor[c * 3 + 2] >= 0) idx.push(a, b_, c); else idx.push(a, c, b_); }
    // from afar it is a plain box: twelve triangles on corners of their own, since the chamfered ones would leave gaps
    const near = idx.splice(0), far: number[] = []; for (let ax = 0; ax < 3; ax++) { const u = 1 << ((ax + 1) % 3), t = 1 << ((ax + 2) % 3); for (const s of [0, 1 << ax]) { const f = [s, s | u, s | u | t, s | t].map((i) => { const k = v[i][ax]; pos.push(...crn[i]); nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); col.push(col[k * 4], col[k * 4 + 1], col[k * 4 + 2], col[k * 4 + 3]); return pos.length / 3 - 1; }); q(f[0], f[1], f[2], f[3]); } } far.push(...idx.splice(0)); idx.push(...near);
    const n = pos.length / 3, t = new Float32Array(n * 4); this.push({ pos: new Float32Array(pos), nor: new Float32Array(nor), tuv: t, col: new Float32Array(col), idx, lods: [Uint16Array.from(far), Uint16Array.from(far)] }, matrixOf(b, this.o.ground), false, (b.tint ? srgb(b.tint) : new THREE.Color(1, 1, 1)).multiplyScalar(1 + (R.next() - 0.5) * 2 * (b.vary ?? 0.12)), null, null);
    if (b.solid) { const e = M4.copy(matrixOf(b, this.o.ground)).elements; this.solids.push({ x: e[12], z: e[14], hx: w, hz: d, yaw: b.yaw ?? 0, y0: e[13] + y0 - 0.3, y1: e[13] + y0 + h }); } return this;
  }
  /** merge everything that was put down and hang it on `parent` */
  build(parent: THREE.Object3D) {
    const ground = this.o.ground, con = this.o.contact ?? 0.5, v = new THREE.Vector3();
    for (const [key, c] of this.cells) {
      const nv = c.list.reduce((a, x) => a + x.g.pos.length / 3, 0), lens = [0, 1, 2].map((k) => c.list.reduce((a, x) => a + (k && x.g.lods ? x.g.lods[k - 1].length : x.g.idx.length), 0)), three = lens[2] < lens[0] * 0.95, ni = three ? lens[0] + lens[1] + lens[2] : lens[0], at = [0, lens[0], lens[0] + lens[1]], pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), tu = new Float32Array(nv * 4), col = new Uint16Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let a = 0, i = 0;
      for (const { g, m, tint, cloth, win } of c.list) {
        const n = g.pos.length / 3, flip = m.determinant() < 0; N3.getNormalMatrix(m);
        for (let k = 0; k < n; k++) {
          v.fromArray(g.pos, k * 3).applyMatrix4(m); v.toArray(pos, (a + k) * 3); const y = v.y, sh = ground && con > 0 ? 0.62 + 0.38 * clamp((y - ground(v.x, v.z)) / con) : 1; v.fromArray(g.nor, k * 3).applyMatrix3(N3).normalize(); nor[(a + k) * 4] = Math.round(v.x * 127); nor[(a + k) * 4 + 1] = Math.round(v.y * 127); nor[(a + k) * 4 + 2] = Math.round(v.z * 127); const isC = cloth && g.cloth?.[k], glass = g.tuv[k * 4 + 2] === GLASS, b = (a + k) * 4;
          for (let q = 0; q < 3; q++) { const t = q === 0 ? 'r' : q === 1 ? 'g' : 'b', x = glass ? (win ? win[t] : 0) : (isC ? cloth[t] : g.col[k * 4 + q]) * (tint ? tint[t] : 1); col[b + q] = clamp(x) * 65535; } col[b + 3] = clamp(g.col[k * 4 + 3] * sh) * 65535;
        }
        tu.set(g.tuv, a * 4); if (key[0] !== 'l' && !g.own) { const e = m.elements, flat = Math.hypot(e[8], e[10]) > 0.3 * Math.hypot(e[8], e[9], e[10]), yaw = flat ? Math.atan2(e[8], e[10]) : Math.atan2(-e[2], e[0]), own = Math.abs(Math.sin(e[12] * 12.9898 + e[14] * 78.233 + e[13] * 37.719) * 43758.5453) % 1; for (let k = 0; k < n; k++) if (g.tuv[k * 4 + 2] === 0) { tu[(a + k) * 4] = own; tu[(a + k) * 4 + 1] = yaw; } } for (let q = 0; q < (three ? 3 : 1); q++) { const I = q && g.lods ? g.lods[q - 1] : g.idx; i = at[q]; for (let k = 0; k < I.length; k += 3) { idx[i++] = I[k] + a; idx[i++] = I[k + (flip ? 2 : 1)] + a; idx[i++] = I[k + (flip ? 1 : 2)] + a; } at[q] = i; } a += n;
      }
      const G_ = new THREE.BufferGeometry(); G_.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G_.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); G_.setAttribute('tuv', new THREE.BufferAttribute(tu, 4)); G_.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); G_.setIndex(new THREE.BufferAttribute(idx, 1)); G_.computeBoundingSphere(); if (key[0] === 'l') G_.boundingSphere!.radius += 1;
      const mesh = new THREE.Mesh(G_, kitMaterial(key[0] === 'l' ? 'leaf' : 'solid', this.o.skin)); mesh.name = 'kit ' + key; mesh.castShadow = this.o.cast ?? true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; if (this.o.moves) { loose(mesh); dozes(mesh); } else if (key[0] === 'l') swaying(mesh); else still(mesh); parent.add(mesh); this.meshes.push(mesh); if (three) addLod(mesh, [[0, lens[0]], [lens[0], lens[1]], [lens[0] + lens[1], lens[2]]], G_.boundingSphere!.center, G_.boundingSphere!.radius);
    }
    for (const q of this.inst) {
      // by neighbourhood, so what is behind the camera is not drawn at all and what is far is drawn lightly
      const base = toBuffer(q.geo), L = q.geo.lods, n0 = q.geo.idx.length, CELL = 46, part = new Map<string, number[]>(); q.ms.forEach((m, i) => { const k = Math.floor(m.elements[12] / CELL) + ',' + Math.floor(m.elements[14] / CELL), l = part.get(k); if (l) l.push(i); else part.set(k, [i]); }); if (L) { const u = new (q.geo.pos.length / 3 > 65535 ? Uint32Array : Uint16Array)(n0 + L[0].length + L[1].length); u.set(q.geo.idx as any); u.set(L[0], n0); u.set(L[1], n0 + L[0].length); base.setIndex(new THREE.BufferAttribute(u, 1)); }
      const runs: [number, number][] = L ? [[0, n0], [n0, L[0].length], [n0 + L[0].length, L[1].length]] : [[0, n0]], mat = kitMaterial(q.leaf ? 'leaf' : 'solid', q.skin ?? this.o.skin, true), cols = q.ms.map((_, j) => new THREE.Color(q.tints[j] ?? '#ffffff').multiplyScalar(this.vary())); if (!this.o.moves) { this.meshes.push(...new Herd(parent, { name: 'kit× ' + q.name, geo: base, runs, mat, ms: q.ms, cols, slack: q.leaf ? 0.6 : 0 }).meshes); if (!q.cast) continue; }
      const small: number[] = []; for (const [k, l] of [...part]) if (l.length < 3 && part.size > 1) { part.delete(k); small.push(...l); } if (small.length) part.set('rest', small);
      for (const [k, list] of part) {
        const g = part.size > 1 ? new THREE.BufferGeometry() : base; if (g !== base) { for (const n of ['position', 'normal', 'tuv', 'color']) g.setAttribute(n, base.attributes[n]); g.setIndex(base.index); g.boundingSphere = base.boundingSphere!.clone(); } const mesh = new THREE.InstancedMesh(g, mat, list.length); list.forEach((j, i) => { mesh.setMatrixAt(i, q.ms[j]); mesh.setColorAt(i, cols[j]); });
        mesh.name = 'kit× ' + q.name + ' ' + k; mesh.castShadow = q.cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.computeBoundingSphere(); if (q.leaf) mesh.boundingSphere!.radius += 1; if (this.o.moves) loose(mesh); else shadowOnly(mesh, q.leaf); parent.add(mesh); this.meshes.push(mesh); if (L) addLod(mesh, runs, mesh.boundingSphere!.center, mesh.boundingSphere!.radius);
      }
    }
    this.cells.clear(); this.inst = []; return this;
  }
}
/** the arrays of a piece as a geometry of its own */
export function toBuffer(g: Geo) { const n = g.pos.length / 3, col = new Uint16Array(n * 4); for (let i = 0; i < col.length; i++) col[i] = clamp(g.col[i]) * 65535; const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3)); b.setAttribute('tuv', new THREE.BufferAttribute(g.tuv, 4)); b.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); b.setIndex(Array.from(g.idx as any)); b.computeBoundingSphere(); return b; }
/** one piece as its own mesh(es), for things that move */
export function pieceMesh(name: string, skin?: Skin) { const q = PIECES.get(name)!, g = new THREE.Group(); g.name = name; for (const [x, k] of [[q.solid, 'solid'], [q.leaf, 'leaf']] as [Geo | null, 'solid' | 'leaf'][]) if (x) { const G_ = toBuffer(x), m = new THREE.Mesh(G_, kitMaterial(k, skin)); m.castShadow = m.receiveShadow = true; loose(m); dozes(m); g.add(m); if (x.lods) { const n = x.idx.length, [a, b] = x.lods, u = new (x.pos.length / 3 > 65535 ? Uint32Array : Uint16Array)(n + a.length + b.length); u.set(x.idx as any); u.set(a, n); u.set(b, n + a.length); G_.setIndex(new THREE.BufferAttribute(u, 1)); G_.computeBoundingSphere(); addLod(m, [[0, n], [n, a.length], [n + a.length, b.length]], null, G_.boundingSphere!.radius * 0.5); } } return g; }

// ── things in the air ──
export interface DriftOpts { n: number; /** half size of the box around the camera */ box?: [number, number, number]; color: string | [string, string]; /** glows (true) or is lit (false) */ add?: boolean; size?: [number, number]; /** metres per second, up is + */ rise?: number; wind?: number; flutter?: number; bright?: number; alpha?: number; /** 0 dot, 1 flake, 2 petal */ shape?: number; /** nothing below this height */ floor?: number }
/** ash, petals, pollen, embers: a box of motes that travels with the camera and wraps round. One draw */
export function drift(o: DriftOpts) {
  const [bx, by, bz] = o.box ?? [14, 8, 14], cols = Array.isArray(o.color) ? o.color : [o.color, o.color], [s0, s1] = o.size ?? [0.012, 0.03], add = o.add ?? false, k = uniform(1) as N, sh = o.shape ?? (add ? 0 : 1), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = o.n;
  const m = new THREE.NodeMaterial(); m.name = 'drift'; m.transparent = true; m.depthWrite = false; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = add ? THREE.ZeroFactor : THREE.OneFactor; m.blendDstAlpha = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
  const i = instanceIndex.toFloat(), h = (q: number) => hash(i.mul(1.37).add(q * 91.7)), t = G.time, B = vec3(bx, by, bz).mul(2), W = vec3(G.wind.x, 0, G.wind.z).mul(o.wind ?? 0.7), fl = o.flutter ?? 0.35, ph = h(4).mul(40);
  const base = vec3(h(1), h(2), h(3)).mul(B).add(W.mul(t).mul(h(5).mul(0.6).add(0.7))).add(vec3(0, t.mul(o.rise ?? -0.25).mul(h(6).mul(0.7).add(0.65)), 0)).add(vec3(sin(t.mul(0.9).add(ph)), sin(t.mul(1.3).add(ph.mul(1.7))).mul(0.4), cos(t.mul(0.7).add(ph.mul(1.3)))).mul(fl));
  const rel = mod(base.sub(cameraPosition).add(B.mul(0.5)), B).sub(B.mul(0.5)), P0 = cameraPosition.add(rel), bl = shoved(P0), P = P0.add(bl.mul(1.5)).add(vec3(0, bl.length().mul(0.7), 0)), e = max(max(abs(rel.x).div(bx), abs(rel.y).div(by)), abs(rel.z).div(bz)), edge = smoothstep(1, 0.7, e).mul(smoothstep(0.25, 1.1, rel.length())).mul(o.floor === undefined ? 1 : smoothstep(o.floor, o.floor + 0.4, P.y));
  const vp = cameraViewMatrix.mul(vec4(P, 1)).xyz, sz = mix(float(s0), s1, h(7).mul(h(7))), an = ph.add(t.mul(h(8).sub(0.5).mul(3))), fold = sh > 0 ? abs(sin(t.mul(h(9).mul(2).add(1.2)).add(ph))).mul(0.8).add(0.2) : float(1), q = positionGeometry.xy.mul(vec2(1, fold)), rot = vec2(q.x.mul(cos(an)).sub(q.y.mul(sin(an))), q.x.mul(sin(an)).add(q.y.mul(cos(an)))); m.vertexNode = cameraProjectionMatrix.mul(vec4(vp.add(vec3(rot.mul(sz).mul(edge.greaterThan(0.001).select(1, 0)), 0)), 1));
  const vq = varying(positionGeometry.xy), ve = varying(edge), vc = varying(mix(V3(cols[0]), V3(cols[1]), h(10))), vP = varying(P), tw = varying(sin(t.mul(h(11).mul(2).add(0.6)).add(ph)).mul(0.35).add(0.75)), nn = varying(h(12));
  m.fragmentNode = Fn(() => { const r = vq.length(); let a: N = sh === 0 ? pow(saturate(float(1).sub(r)), 2) : sh === 1 ? step(r.add(sin(vq.x.mul(5).add(nn.mul(9))).mul(0.16)), 0.72) : step(abs(vq.x), float(1).sub(vq.y.mul(vq.y)).mul(0.62).mul(vq.y.mul(0.35).add(0.8))); a = a.mul(ve).mul(k).mul(o.alpha ?? 1); if (sh) a.lessThan(0.02).discard(); if (add) return vec4(vc.mul(a).mul(tw).mul(o.bright ?? 2), a.mul(0.2)); const L = G.up.mul(1.1).add(G.key.mul(0.7)).add(0.01); let pl: N = vec3(0); for (let z = 0; z < 4; z++) { const l = G.lp.element(z), d = l.xyz.sub(vP), D = d.length(), s = saturate(float(1).sub(D.div(l.w))); pl = pl.add(G.lc.element(z).rgb.mul(s.mul(s)).mul(0.5)); } return vec4(fogged(vc.mul(L.add(pl)).mul(vq.y.mul(0.2).add(0.9)).mul(o.bright ?? 1), vP).mul(a), a); })();
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 18; mesh.name = 'drift'; void fract; return { mesh, /** 0..1 how much of it there is */ amount: k };
}

/** make a piece out of shapes built in code, so it can be put down like any other */
export function makePiece(name: string, parts: { g: THREE.BufferGeometry; color: string; layer?: string; ao?: (x: number, y: number, z: number) => number; leaf?: boolean }[]) {
  const S: Geo[] = [], L: Geo[] = [], box = new THREE.Box3(); for (const q of parts) { const g = q.g, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, n = P.count, c = srgb(q.color), l = layerOf.get(q.layer ?? 'white') ?? 0, k: Geo = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), tuv: new Float32Array(n * 4), col: new Float32Array(n * 4), idx: g.index ? Array.from(g.index.array as any) : Array.from({ length: n }, (_, i) => i), cloth: new Uint8Array(n) }; g.computeBoundingBox(); box.union(g.boundingBox!); for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); k.pos.set([x, y, z], i * 3); k.nor.set([Nn.getX(i), Nn.getY(i), Nn.getZ(i)], i * 3); k.tuv.set([U ? U.getX(i) : 0, U ? U.getY(i) : 0, l, q.leaf ? y : 0], i * 4); k.col.set([c.r, c.g, c.b, q.ao?.(x, y, z) ?? 1], i * 4); } (q.leaf ? L : S).push(k); g.dispose(); }
  const solid = join(S), leaf = join(L), p: Piece = { name, solid, leaf, box, tris: ((solid?.idx.length ?? 0) + (leaf?.idx.length ?? 0)) / 3 }; PIECES.set(name, p); return p;
}
// ── the scaffolding of a place ──
/** how far a camera may travel from -> to before it meets a tall solid or the ground */
export function clearPath(w: { solids: Solid[]; ground(x: number, z: number, y?: number): number }, from: THREE.Vector3, to: THREE.Vector3, r = 0.28) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z; let best = 1;
  for (const s of w.solids) {
    if (s.on === false || (s.y1 ?? 9) - (s.y0 ?? 0) < 1.5) continue; let t = 2;
    if (s.r !== undefined) { const R = s.r + r, fx = from.x - s.x, fz = from.z - s.z, a = dx * dx + dz * dz, b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - R * R; if (c < 0 || a < 1e-8) continue; const D = b * b - 4 * a * c; if (D < 0) continue; t = (-b - Math.sqrt(D)) / (2 * a); }
    else { const c = Math.cos(rad(s.yaw ?? 0)), n = Math.sin(rad(s.yaw ?? 0)), lx = (from.x - s.x) * c - (from.z - s.z) * n, lz = (from.x - s.x) * n + (from.z - s.z) * c, ex = dx * c - dz * n, ez = dx * n + dz * c, X = (s.hx ?? 0.5) + r, Z = (s.hz ?? 0.5) + r; if (Math.abs(lx) < X && Math.abs(lz) < Z) continue; const t1 = (-X - lx) / ex, t2 = (X - lx) / ex, t3 = (-Z - lz) / ez, t4 = (Z - lz) / ez, lo = Math.max(ex ? Math.min(t1, t2) : Math.abs(lx) < X ? -9 : 9, ez ? Math.min(t3, t4) : Math.abs(lz) < Z ? -9 : 9), hi = Math.min(ex ? Math.max(t1, t2) : 9, ez ? Math.max(t3, t4) : 9); if (lo > hi) continue; t = lo; }
    if (t < 0 || t >= best) continue; const y = from.y + dy * t; if (y > (s.y0 ?? -9) && y < (s.y1 ?? 9)) best = t;
  }
  for (let i = 1; i <= 8; i++) { const t = i / 8; if (t > best) break; const y = from.y + dy * t, g = w.ground(from.x + dx * t, from.z + dz * t, y); if (g > -1e5 && y < g + r) { best = Math.max(0, (i - 1) / 8 + 0.02); break; } }
  return best;
}
export class Place implements World {
  group = new THREE.Group(); moods: Record<string, Mood> = {}; spots: Record<string, Spot> = {}; solids: Solid[] = []; lamps: Lamp[] = []; ambience?: string; time = 0; /** called every frame */ on: ((dt: number, t: number) => void)[] = []; /** called when the place is taken down */ off: (() => void)[] = []; q: number;
  /** what the cut stone and the brass of this place have in common: single pieces (a lamp) take it over */ skin: Skin = {};
  constructor(public stage: Stage, public name: string, public mood: Mood) { this.group.name = name; this.q = QUALITY[stage.q].fx; stage.scene.add(this.group); }
  ground(_x: number, _z: number, _y?: number): number { return 0; }
  surface(_x: number, _z: number): Surface { return 'stone'; }
  /** somewhere people stand. yaw in degrees, 0 looks towards +z */ spot(name: string, x: number, z: number, yaw = 0, y?: number) { return (this.spots[name] = { p: new THREE.Vector3(x, y ?? this.ground(x, z), z), yaw }); }
  round(x: number, z: number, r: number, y0?: number, y1?: number) { const s: Solid = { x, z, r, y0, y1 }; this.solids.push(s); return s; }
  box(x: number, z: number, hx: number, hz: number, yaw = 0, y0?: number, y1?: number) { const s: Solid = { x, z, hx, hz, yaw, y0, y1 }; this.solids.push(s); return s; }
  /** a wall nobody can walk through, along a line of points */ fence(pts: [number, number][], half = 0.4, y0?: number, y1?: number) { for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i], L = Math.hypot(c - a, d - b); this.box((a + c) / 2, (b + d) / 2, half, L / 2 + half * 0.5, (Math.atan2(c - a, d - b) * 180) / Math.PI, y0, y1); } }
  /** floors in the air: bridges, stairs, landings. y0 at the -z end, y1 at the +z end (before turning) */ decks: { x: number; z: number; hx: number; hz: number; c: number; s: number; y0: number; y1: number }[] = [];
  deck(x: number, z: number, hx: number, hz: number, y0: number, y1 = y0, yaw = 0) { const d = { x, z, hx, hz, c: Math.cos(rad(yaw)), s: Math.sin(rad(yaw)), y0, y1 }; this.decks.push(d); return d; }
  /** the highest deck under (x, z) that is not above y */ onDeck(x: number, z: number, y = 1e9) { let b = -Infinity; for (const d of this.decks) { const dx = x - d.x, dz = z - d.z, lx = dx * d.c - dz * d.s, lz = dx * d.s + dz * d.c; if (Math.abs(lx) > d.hx || Math.abs(lz) > d.hz) continue; const h = d.y0 + ((d.y1 - d.y0) * (lz + d.hz)) / (2 * d.hz); if (h <= y + 0.6 && h > b) b = h; } return b; }
  /** the edge of the place: moves a point back inside */ limit?(p: { x: number; z: number }): void;
  update(dt: number) { this.time += dt; for (const l of this.lamps) l.update?.(dt); for (const f of this.on) f(dt, this.time); }
  clear(from: THREE.Vector3, to: THREE.Vector3) { return clearPath(this, from, to); }
  dispose() { changed(); dropLod(this.group); for (const f of this.off) f(); this.group.removeFromParent(); this.group.traverse((o: any) => { o.geometry?.dispose?.(); if (o.isInstancedMesh) o.dispose(); }); }
}
