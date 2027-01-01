// Heaped clouds. They were sculpted as mist (tools/fx/clouds.py) and photographed five times, each time lit from another side; here the
// five pictures are mixed for wherever the light stands, so the same cloud answers the sun, its breaking, and the night that follows.
import * as THREE from 'three/webgpu';
import { G } from '../render/globals';
import { away, horizon } from '../render/sky';
import { url } from '../core/assets';
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dot, exp, float, length, max, mix, normalize, positionGeometry, saturate, sin, smoothstep, step, texture, varying, vec2, vec3, vec4, type N } from '../render/tsl';
import type { cloudsea } from './clouds';

export type HeapKind = 'tower' | 'heap' | 'bank';
/** in the pictures: first row, rows; how tall for its width */ const ROW: Record<HeapKind, [number, number, number]> = { tower: [0, 512 / 1152, 0.5], heap: [512 / 1152, 320 / 1152, 0.3125], bank: [832 / 1152, 320 / 1152, 0.3125] };
export interface Heap { x: number; /** its flat foot */ y: number; z: number; /** metres wide */ w: number; kind: HeapKind; /** the left or the right one of its kind */ v?: number; flip?: boolean; /** taller or flatter than it was sculpted */ tall?: number }
let pics: Promise<[THREE.Texture, THREE.Texture]> | null = null;
/** the two sheets; at half size on weak machines */
export const loadHeaps = (small = false) => (pics ??= Promise.all(['a', 'b'].map(async (k) => { const b = await (await fetch(url(`fx/clouds_${k}.webp`))).blob(), i = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(small ? { resizeWidth: 1024, resizeHeight: 576, resizeQuality: 'high' as const } : {}) }), t = new THREE.Texture(i as any); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })) as Promise<[THREE.Texture, THREE.Texture]>);

export class Heaps {
  mesh: THREE.Mesh; private A: Float32Array; private B: Float32Array; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private at = new THREE.Vector3(1e9, 0, 0);
  /** lives on a sea of cloud: same sun, same colours, same night */
  constructor(public list: Heap[], sheets: [THREE.Texture, THREE.Texture], sea: ReturnType<typeof cloudsea>, private camera: THREE.Camera) {
    const n = list.length, g = new THREE.InstancedBufferGeometry(); /* a few columns: at each one it asks how high the mist stands */ const K = 8, pos: number[] = [], ix: number[] = []; for (let i = 0; i <= K; i++) pos.push(i / K - 0.5, 0, 0, i / K - 0.5, 1, 0); for (let i = 0; i < K; i++) { const a = i * 2; ix.push(a, a + 2, a + 3, a, a + 3, a + 1); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix); g.instanceCount = n; this.A = new Float32Array(n * 4); this.B = new Float32Array(n * 4); this.a = new THREE.InstancedBufferAttribute(this.A, 4); this.b = new THREE.InstancedBufferAttribute(this.B, 4); this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('ha', this.a); g.setAttribute('hb', this.b);
    const m = new THREE.NodeMaterial(); m.name = 'heaps'; m.transparent = true; m.depthWrite = false; /* a few metres before the mist it stands in: that one must not cut it */ m.polygonOffset = false; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    const A = attribute('ha', 'vec4'), B = attribute('hb', 'vec4'), t = G.time, seed = A.x.mul(0.37).add(A.z.mul(0.11)), C0 = vec3(A.x.add(sin(t.mul(0.03).add(seed)).mul(7)), A.y, A.z), flat = cameraPosition.xz.sub(C0.xz), far = max(length(flat), 0.01), to = vec3(flat.x.div(far), 0, flat.y.div(far)), right = vec3(to.z, 0, to.x.negate()), q = positionGeometry.xy, tall = B.w.abs(), P0 = C0.add(right.mul(q.x.mul(A.w))).add(vec3(0, q.y.mul(tall), 0));
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(P0, 1));
    const flip = step(0, B.w).mul(2).sub(1), v = varying(vec4(B.x.add(q.x.mul(flip).add(0.5).mul(0.5)), B.y.add(float(1).sub(q.y).mul(B.z)), q.y, flip)), P = varying(P0), T3 = varying(to), R3 = varying(right), mist = varying(sea.high(P0.xz)), dist = varying(far), soft = varying(smoothstep(22, 52, far));
    const col = (h: string): N => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); }, c = sea.cols, e = sea.back;
    m.fragmentNode = Fn(() => {
      const a = texture(sheets[0], v.xy).toVar(), b = texture(sheets[1], v.xy).toVar(), foot = smoothstep(0.02, 0.30, P.y.sub(mist).div(A.w).mul(3.2).add(a.b.sub(0.5).mul(0.20))), k = b.b.mul(foot).mul(soft).toVar(); k.lessThan(0.004).discard();
      const L0 = sea.sun.sub(P), D = length(L0), L = L0.div(D).toVar(), lx = dot(L, R3).mul(v.w), lz = dot(L, T3), side = mix(a.g, a.r, step(0, lx)), fr = saturate(lz).pow(2), bk = saturate(lz.negate()).pow(2), /* lit from where we stand a cloud is a flat thing: then the sky above it has to carve it */ l = side.mul(lx.mul(lx)).add(a.b.mul(L.y.mul(L.y))).add(b.r.mul(bk)).add(b.g.mul(fr).mul(0.81)).add(a.b.mul(fr.mul(0.515).add(0.18))).sub(fr.mul(0.405)).toVar();
      const V = normalize(P.sub(cameraPosition)), w = away(V).toVar(), glow = exp(D.mul(-0.0062));
      // with the sun before us: periwinkle, peach, cream. With the sun behind us: evening
      const deep = mix(c.deep, e.deep, w), shade = mix(c.shade, e.shade, w), mid = mix(c.mid, e.mid, w), lit = mix(c.lit, e.lit, w);
      let x: N = mix(deep, shade, smoothstep(0.08, 0.30, l)); x = mix(x, mid, smoothstep(0.26, 0.52, l)); x = mix(x, lit, smoothstep(0.50, 0.80, l)); x = x.mul(glow.mul(0.46).add(0.70)).add(col('#ffb45e').mul(b.r.mul(b.r)).mul(saturate(lz.negate())).mul(glow).mul(0.55));
      const Rn = length(P.xz.sub(sea.night.xy)), kn = smoothstep(sea.night.z, sea.night.z.sub(60), Rn).mul(sea.night.w), dark = mix(col('#070b17'), col('#22304a'), smoothstep(0.25, 0.8, a.b)); x = mix(x, dark, kn).add(col('#ff5a1e').mul(exp(Rn.sub(sea.night.z).mul(0.08).abs().negate())).mul(sea.night.w).mul(smoothstep(0, 20, sea.night.z)).mul(0.12));
      const f = float(1).sub(exp(max(dist.sub(60), 0).mul(-0.0024))); x = mix(x, horizon(V), f.mul(f).mul(0.92).mul(kn.mul(0.4).oneMinus())); return vec4(mix(x, G.silBg, G.silW).mul(k), k);
    })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.name = 'heaps'; this.mesh.renderOrder = -3; this.update();
  }
  /** far ones first; looked at again whenever the camera has gone a few steps */
  update() {
    const p = this.camera.position; if (this.at.distanceToSquared(p) < 30) return; this.at.copy(p); const L = this.list, o = L.map((h, i) => [i, (h.x - p.x) ** 2 + (h.z - p.z) ** 2]).sort((a, b) => b[1] - a[1]);
    o.forEach(([i], k) => { const h = L[i], [v0, vh, r] = ROW[h.kind], tall = h.w * r * (h.tall ?? 1); this.A.set([h.x, h.y, h.z, h.w], k * 4); this.B.set([(h.v ?? i) % 2 ? 0.5 : 0, v0, vh, h.flip ? -tall : tall], k * 4); }); this.a.needsUpdate = this.b.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
