// Painted ground. tools/fx/ground.py repaints scanned earth, mud, leaves, pebbles and paving by hand, so to speak: calm tones, every
// pebble and leaf with a lit side and a drawn edge. A place chooses up to four kinds; each lies in its own layer here. Which one
// shows where is a rule of the place (Cover.mix), and where two meet, the higher things win: pebbles stand out of the mud, leaves
// gather between them. The painted light comes from one side, so the whole pattern is turned until that side is the sun's.
// Far away everything melts into the ground's own colour by itself.
import * as THREE from 'three/webgpu';
import { url } from '../core/assets';
import { noise, noiseAt } from './noise';
import { abs, cameraPosition, dFdx, dFdy, float, int, length, max, mix, normalize, saturate, smoothstep, texture, vec2, vec3, vec4, type N } from './tsl';

export type GroundKind = /** dry, crumbs and stones */ 'earth' | /** dried out and cracked */ 'mud' | /** trodden, a few pebbles */ 'way' | /** dead leaves and twigs on dark mould */ 'leaves' | /** a stony shore */ 'pebbles' | /** old, broken flagstones */ 'flags' | /** a street */ 'cobbles';
/** metres that one picture covers */ const SIZE: Record<GroundKind, number> = { earth: 3.3, mud: 3.6, way: 3.4, leaves: 2.7, pebbles: 1.9, flags: 4.4, cobbles: 2.6 };
/** how far its things stand out of it */ const HIGH: Record<GroundKind, number> = { earth: 0.5, mud: 0.1, way: 0.45, leaves: 0.55, pebbles: 0.7, flags: 0.5, cobbles: 0.6 };
/** how smooth: damp mud and pebbles shine, crumbs of earth do not */ const SLEEK: Record<GroundKind, number> = { earth: 0.12, mud: 0.40, way: 0.20, leaves: 0.30, pebbles: 0.42, flags: 0.44, cobbles: 0.46 };
export const SLOTS = 4; const small = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 500;
const TS = small ? 512 : 1024, data = new Uint8Array(TS * TS * 4 * SLOTS); for (let i = 0; i < data.length; i += 4) { data[i] = 128; data[i + 2] = data[i + 3] = 128; }
/** red = tone, green = things, blue and alpha = lean */ export const GROUND = new THREE.DataArrayTexture(data, TS, TS, SLOTS);
GROUND.format = THREE.RGBAFormat; GROUND.type = THREE.UnsignedByteType; GROUND.colorSpace = THREE.NoColorSpace; GROUND.wrapS = GROUND.wrapT = THREE.RepeatWrapping; GROUND.magFilter = THREE.LinearFilter; GROUND.minFilter = THREE.LinearMipmapLinearFilter; GROUND.generateMipmaps = true; GROUND.anisotropy = 8; GROUND.needsUpdate = true;
const held: (GroundKind | null)[] = [null, null, null, null];
/** bring these kinds in, one layer each, in this order. What is there already stays */
export async function loadGround(kinds: GroundKind[]) {
  await Promise.all(kinds.slice(0, SLOTS).map(async (k, i) => { if (held[i] === k) return; held[i] = k;
    const b = await createImageBitmap(await (await fetch(url(`world/ground/${k}.webp`))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), w = b.width / 2, c = Object.assign(document.createElement('canvas'), { width: TS, height: TS }).getContext('2d', { willReadFrequently: true })!, o = i * TS * TS * 4; c.imageSmoothingQuality = 'high';
    for (let q = 0; q < 4; q++) { c.drawImage(b, (q % 2) * w, (q >> 1) * w, w, w, 0, 0, TS, TS); const d = c.getImageData(0, 0, TS, TS).data; for (let p = 0; p < d.length; p += 4) data[o + p + q] = d[p]; } b.close();
  })); GROUND.needsUpdate = true;
}

export interface Cover {
  /** up to four kinds, the first one is what lies there when nothing else does */ kinds: GroundKind[];
  /** how much of the second, third and fourth lies at a point, 0..1 each (a little noise is added so that no border is ever a line) */ mix(x: number, z: number, h: number, ny: number): [number, number, number];
  /** for each kind: what its earth is multiplied with, and the colour of the things in it */ colors: [string, string][];
  /** where the light comes from in this place, degrees round from +z (the painted light is turned that way) */ sun: number;
  /** water that stands in its hollows after rain: how much of the level ground lies under it, 0..1 (up to 2 where nearly everything does), the same everywhere or by a rule */ pools?: number | ((x: number, z: number, h: number) => number);
  /** larger or smaller than life */ size?: number; /** how strongly it is painted */ k?: number; /** how strongly things catch the light */ relief?: number;
}
const C = (h: string): N => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
/** how much water there is about a point */ export const wetness = (o: Cover, x: number, z: number, h: number) => (typeof o.pools === 'function' ? o.pools(x, z, h) : o.pools ?? 0);
/** does somebody who steps here step into water? The large shape of the puddles, without the single stones */
export const pooled = (o: Cover, x: number, z: number, h: number) => { const w = wetness(o, x, z, h); return w > 0 && (noiseAt(x * 0.105 + 0.31, z * 0.105 + 0.31) * 0.66 + noiseAt(x * 0.39, z * 0.39) * 0.34 - 0.70 + w * 0.22) * 4.2 > 0.16; };
/** what the ground looks like at P: `at` = how much of the 2nd, 3rd and 4th kind (0..1 each) and half of how wet it is, interpolated over the mesh.
    `low`: how much deeper than its neighbours this very point lies, where something is laid on it */
export function covered(o: Cover, P: N, at: N, low?: N) {
  // turned so that the painted light (upper left, a little more from above) falls the way the sun does here
  const a = (o.sun * Math.PI) / 180, w = [Math.sin(a), Math.cos(a)], t = [-0.663, -0.748], cs = t[0] * w[0] + t[1] * w[1], sn = t[0] * w[1] - t[1] * w[0], turn = (v: N): N => vec2(v.x.mul(cs).add(v.y.mul(sn)), v.y.mul(cs).sub(v.x.mul(sn))), back = (v: N): N => vec2(v.x.mul(cs).sub(v.y.mul(sn)), v.y.mul(cs).add(v.x.mul(sn)));
  const q = turn(P.xz), n = o.kinds.length, size = o.size ?? 1, wob = noise(P.xz.mul(0.21)).sub(0.5).add(noise(P.xz.mul(0.83)).sub(0.5).mul(0.6)).toVar(), L: N[] = [], W: N[] = [];
  for (let i = 0; i < n; i++) L.push(texture(GROUND, q.div(SIZE[o.kinds[i]] * size).add(vec2(i * 0.37, i * 0.61))).depth(int(i)).toVar());
  // the first kind takes what the others leave; then whoever stands higher at this very point comes out on top
  const share = [float(1)] as N[]; for (let i = 1; i < n; i++) { const m = i === 1 ? at.x : i === 2 ? at.y : at.z, b = i === 1 ? wob.x : i === 2 ? wob.y : wob.z; const s = saturate(m.add(b.mul(0.9).mul(smoothstep(0, 0.12, m)).mul(smoothstep(1, 0.88, m)))); for (let j = 0; j < i; j++) share[j] = share[j].mul(s.oneMinus()); share.push(s); }
  const H = L.map((l, i) => l.g.mul(HIGH[o.kinds[i]]).add(l.r.sub(0.5).mul(0.8)).add(share[i].mul(1.6)).mul(smoothstep(0, 0.06, share[i]))), top = H.reduce((x, y) => max(x, y)).toVar(); let sum: N = float(0); for (const h of H) { const x = max(h.sub(top.sub(0.22)), 0).toVar(); W.push(x); sum = sum.add(x); } sum = max(sum, 1e-4).toVar();
  const s = W.reduce((x, y, i) => x.add(L[i].mul(y)), vec4(0) as N).div(sum).toVar(), /* far off it is a calm wash again: the shapes of the land speak there, not its crumbs */ far = smoothstep(16, 60, length(P.sub(cameraPosition))).mul(0.6).oneMinus(), k = far.mul(o.k ?? 1).toVar();
  // water stands where the ground is level, in patches, and only between what sticks out of it. Round it everything is dark with damp
  const deep = o.pools ? (noise(P.xz.mul(0.105).add(0.31)).r.mul(0.66).add(noise(P.xz.mul(0.39)).r.mul(0.34)).sub(float(0.70).sub(at.w.mul(0.44))).mul(4.2).sub(s.g.mul(low ? 0.12 : 0.30)).sub(s.r.sub(0.5).mul(low ? 0.15 : 0.35)).add(low ?? 0).toVar() as N) : null, /* its edge is never sharper than a point of the picture */ soft = deep ? (abs(dFdx(deep)).add(abs(dFdy(deep))).mul(0.75).clamp(0.045, 0.35).toVar() as N) : float(0.05), level = (nw: N): N => smoothstep(0.978, 0.996, nw.y).mul(smoothstep(0.004, 0.03, at.w)), pool = (nw: N): N => smoothstep(soft.negate(), soft, deep!.sub(0.05)).mul(level(nw)), damp = (nw: N): N => smoothstep(-0.34, -0.02, deep!).mul(level(nw));
  return {
    /** 0..1: does water stand here? */ stands: (nw: N): N | null => deep ? pool(nw) : null,
    /** how smooth it is, where the ground itself leans along `nw` */ smooth(nw: N): N { return this.sleek(this.dry(), nw); }, /** without any water */ dry: (): N => { let f: N = float(0); for (let i = 0; i < n; i++) f = f.add(W[i].mul(SLEEK[o.kinds[i]])); return f.div(sum).add(s.r.sub(0.5).mul(0.24)); }, /** what water makes of something this smooth */ sleek: (f: N, nw: N): N => (deep ? mix(mix(f, /* (leaves and pebbles lie at every angle: smoother than this they would glitter like foil) */ float(0.60).sub(s.g.mul(0.34)), damp(nw).mul(0.85)), float(0.95), pool(nw)) : f),
    /** what water leaves of the light on it: damp earth is darker, the bottom of a puddle darker still, but its stones can be seen */ soak: (c: N, nw: N): N => deep ? c.mul(mix(vec3(1), vec3(0.52, 0.53, 0.57), damp(nw))).mul(mix(vec3(1), vec3(0.60, 0.70, 0.75), pool(nw))) : c,
    /** the painted colour, `base` being the ground's own */ albedo: (base: N): N => { let earth: N = vec3(0), thing: N = vec3(0); for (let i = 0; i < n; i++) { const f = W[i].div(sum); earth = earth.add(C(o.colors[i][0]).mul(f)); thing = thing.add(C(o.colors[i][1]).mul(f)); } const own = wob.w.mul(0.35).add(1), c = mix(base.mul(earth), mix(thing, base.mul(1.35), 0.35).mul(own), s.g.mul(0.92).mul(k)), x = s.r.sub(0.5).mul(k); return c.mul(max(x.mul(1.25).add(1), 0.14)).mul(vec3(x.mul(0.22).add(1), x.mul(0.03).add(1), float(1).sub(x.mul(0.26)))); },
    /** and how it leans */ normal: (nw: N): N => { const l = back(s.ba.sub(0.5).mul(2)); const lean = vec3(l.x, 0, l.y).mul(far).mul(o.relief ?? 0.5); return normalize(nw.add(deep ? lean.mul(pool(nw).mul(0.96).oneMinus()) : lean)); },
  };
}
