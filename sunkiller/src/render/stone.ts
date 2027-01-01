// Painted stone. tools/fx/paint.py repaints scanned rock by hand, so to speak: calm planes, a few long cracks, light on the
// edges. Four kinds lie in one file; here each becomes a layer that repeats without a seam, laid onto things from three sides.
// Far away the picture melts into one tone by itself, so walls in the distance stay quiet.
import * as THREE from 'three/webgpu';
import { url } from '../core/assets';
import { cos, float, int, mix, sin, texture, vec2, vec3, type N } from './tsl';
import { loadStoneRelief, stoneRelief } from './relief';

const KINDS = { /** worked blocks, columns, slabs */ cut: 0, /** boulders, loose stones */ wild: 1, /** jointed rock faces */ cliff: 2, /** rough masonry in courses */ wall: 3 } as const;
export type StoneKind = keyof typeof KINDS;
/** metres that one picture covers */ const SIZE: Record<StoneKind, number> = { cut: 3.6, wild: 4.4, cliff: 7.5, wall: 5.2 };
const TS = 1024, data = new Uint8Array(TS * TS * 4 * 4); for (let i = 0; i < data.length; i += 4) { data[i] = 128; data[i + 2] = 128; data[i + 3] = 255; }
export const STONE = new THREE.DataArrayTexture(data, TS, TS, 4);
STONE.format = THREE.RGBAFormat; STONE.type = THREE.UnsignedByteType; STONE.colorSpace = THREE.NoColorSpace; STONE.wrapS = STONE.wrapT = THREE.RepeatWrapping; STONE.magFilter = THREE.LinearFilter; STONE.minFilter = THREE.LinearMipmapLinearFilter; STONE.generateMipmaps = true; STONE.anisotropy = 4; STONE.needsUpdate = true;
let ready: Promise<void> | null = null;
export const loadStone = () => (ready ??= (async () => {
  const relief = loadStoneRelief(), b = await createImageBitmap(await (await fetch(url('world/rock.webp'))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = Object.assign(document.createElement('canvas'), { width: TS, height: TS }).getContext('2d', { willReadFrequently: true })!;
  for (let i = 0; i < 4; i++) { c.drawImage(b, (i % 2) * TS, (i >> 1) * TS, TS, TS, 0, 0, TS, TS); data.set(c.getImageData(0, 0, TS, TS).data, i * TS * TS * 4); } b.close(); STONE.needsUpdate = true; await relief;
})());

/** the picture at a point of a surface: r = lighter or darker than the stone's own colour (0.5 = as it is), g = drawn cracks, b = height, 0 low .. 1 high */
export const stoneAt = (kind: StoneKind, P: N, n: N, size = 1): N => { const q = P.div(SIZE[kind] * size), w = n.abs().pow(6), t = w.x.add(w.y).add(w.z), L = int(KINDS[kind]), T = (a: N, b: N): N => texture(STONE, vec2(a, b)).depth(L).rgb; return T(q.z, q.y.negate()).mul(w.x).add(T(q.x, q.z).mul(w.y)).add(T(q.x, q.y.negate()).mul(w.z)).div(t); };
/** the same, but in the thing's own directions: `yaw` how it is turned (radians), `at` a number of its own, so that no two show the same cracks */
export const stoneOn = (kind: StoneKind, P: N, n: N, yaw: N, at: N, size = 1): N => { const c = cos(yaw), s = sin(yaw), turn = (v: N): N => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c))); return stoneAt(kind, turn(P).add(vec3(at.mul(17.3), 0, at.mul(29.1))), turn(n), size); };
/** the relief at the same points (relief.ts): `by` leans a normal, `open` is dark in the cracks, `smooth` */
export const reliefAt = (kind: StoneKind, P: N, n: N, size = 1) => stoneRelief(KINDS[kind], P, n, SIZE[kind] * size);
export const reliefOn = (kind: StoneKind, P: N, n: N, yaw: N, at: N, size = 1) => { const c = cos(yaw), s = sin(yaw), turn = (v: N): N => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c))), r = reliefAt(kind, turn(P).add(vec3(at.mul(17.3), 0, at.mul(29.1))), turn(n), size), b = r.by.toVar() as N; return { ...r, by: vec3(b.x.mul(c).add(b.z.mul(s)), b.y, b.z.mul(c).sub(b.x.mul(s))) as N }; };
/** a colour, painted as that stone. Light parts turn a little warmer, dark ones cooler, the way a painter would mix them */
export const painted = (c: N, s: N, k = 1, cracks = k): N => { const t = s.x.sub(0.5).mul(k); return c.mul(t.mul(1.7).add(1)).mul(vec3(t.mul(0.24).add(1), t.mul(0.03).add(1), float(1).sub(t.mul(0.26)))).mul(mix(vec3(1), vec3(0.24, 0.215, 0.29), s.y.mul(cracks))); };
