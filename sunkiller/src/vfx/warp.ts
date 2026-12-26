// The air itself. Shock fronts, heat, the pull before a blow, and the dark cracking like glass: each is a card that writes how
// far the finished picture is pushed aside at that spot (xy, screen heights) and where a facet catches the light (z). The last
// pass bends the frame by it. When nothing is alive nothing is drawn and the last pass does not even look.
import * as THREE from 'three/webgpu';
import { noise } from '../render/noise';
import type { Post } from '../render/post';
import { G } from '../render/globals';
import { Fn, If, abs, atan, attribute, fwidth, log, cameraProjectionMatrix, cameraViewMatrix, cross, dot, exp, float, floor, fract, length, max, min, mix, normalize, positionGeometry, saturate, screenCoordinate, screenSize, select, sin, smoothstep, varying, vec2, vec3, vec4, type N } from '../render/tsl';
import { TAU, clamp, ease, lerp, type EaseName } from '../core/math';

export type WarpKind = 'ring' | 'haze' | 'pinch' | 'glass';
const KIND: Record<WarpKind, number> = { ring: 0, haze: 1, pinch: 2, glass: 3 }, CAP = 20, ST = 12;
export interface WarpOpts {
  kind?: WarpKind; p: THREE.Vector3 | (() => THREE.Vector3); /** metres, born and gone */ r: [number, number]; life: number; /** strength: 1 pushes the picture by a tenth of the effect's own size */ k?: number;
  /** ring: how thick the front is (0..1); glass: how many facets across; haze: how tall it is for its width */ w?: number; /** lies in this plane instead of facing the lens */ up?: THREE.Vector3; delay?: number; e?: EaseName; /** strength over its life (default: full at once, dying away) */ curve?: (u: number) => number; /** light caught by the facets (below 0: cold) */ glint?: number;
}
const rnd2 = (p: N): N => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453));

export class Warps {
  scene = new THREE.Scene(); live: { o: WarpOpts; t: number; seed: number }[] = []; private a = new Float32Array(CAP * ST); private ib: any; private g = new THREE.InstancedBufferGeometry(); private n = 1; private v = new THREE.Vector3(); get count() { return this.g.instanceCount; }
  constructor(post: Post) {
    const g = this.g; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.ib = new THREE.InstancedInterleavedBuffer(this.a, ST); this.ib.setUsage(THREE.DynamicDrawUsage); 'ABC'.split('').forEach((k, i) => g.setAttribute('w' + k, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4))); g.instanceCount = 0;
    const m = new THREE.NodeMaterial(); m.name = 'warp'; m.transparent = true; m.depthTest = m.depthWrite = false; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = m.blendDst = m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor;
    const A = attribute('wA', 'vec4'), B = attribute('wB', 'vec4'), C = attribute('wC', 'vec4'), q = positionGeometry.xy, R = A.w, kind = B.x, tall = select(kind.equal(1), B.z, float(1)), flat = C.w.abs().greaterThan(5), up = normalize(C.xyz.add(vec3(0, 1e-5, 0))), t1 = normalize(cross(select(abs(up.y).lessThan(0.9), vec3(0, 1, 0), vec3(1, 0, 0)), up)), t2 = cross(up, t1);
    const v0 = cameraViewMatrix.mul(vec4(A.xyz, 1)).xyz, vp = select(flat, cameraViewMatrix.mul(vec4(A.xyz.add(t1.mul(q.x.mul(R))).add(t2.mul(q.y.mul(R))), 1)).xyz, v0.add(vec3(q.x.mul(R), q.y.mul(R).mul(tall), 0))), cp = cameraProjectionMatrix.mul(vec4(v0, 1)), pos = cameraProjectionMatrix.mul(vec4(vp, 1)); m.vertexNode = pos;
    const vq = varying(q), vc = varying(vec3(cp.xy, max(cp.w, 0.01))), vh = varying(R.mul(cameraProjectionMatrix.element(1).element(1)).div(max(v0.z.negate(), 0.2)).mul(0.5)), vB = varying(B), vG = varying(C.w), vz = varying(vp.z.negate()), depthAt = post.viewZ;
    m.fragmentNode = Fn(() => {
      const su = screenCoordinate.xy.div(screenSize), asp = screenSize.x.div(screenSize.y), c = vec2(vc.x.div(vc.z).mul(0.5).add(0.5), float(0.5).sub(vc.y.div(vc.z).mul(0.5))), d = su.sub(c).mul(vec2(asp, 1)), dir = d.div(max(length(d), 1e-4)), r = length(vq), k = vB.y, w = vB.z, seed = vB.w, h = min(vh, 1.2), D = vec2(0).toVar(), z = float(0).toVar(), gl = select(abs(vG).greaterThan(5), vG.sub(vG.sign().mul(10)), vG);
      If(vB.x.lessThan(0.5), () => { const x = r.sub(float(1).sub(w.mul(1.3))).div(w), n = noise(vq.mul(0.35).add(seed)).r.mul(0.7).add(0.65); D.assign(dir.mul(exp(x.mul(x).mul(-1)).sub(exp(x.add(1.5).mul(x.add(1.5)).mul(-1)).mul(0.4))).mul(k).mul(h).mul(0.1).mul(n)); })
        .ElseIf(vB.x.lessThan(1.5), () => { const n = noise(vec2(vq.x.mul(0.30).add(seed), vq.y.mul(0.20).mul(w).add(G.time.mul(0.55)))).rg.sub(0.5).add(noise(vec2(vq.x.mul(0.85).sub(seed), vq.y.mul(0.55).mul(w).add(G.time.mul(1.15)))).rg.sub(0.5).mul(0.45)); D.assign(n.mul(k).mul(min(h, 0.5)).mul(0.30).mul(smoothstep(1, 0.25, r))); })
        .ElseIf(vB.x.lessThan(2.5), () => { D.assign(dir.negate().mul(r).mul(saturate(float(1).sub(r))).mul(4).mul(smoothstep(1, 0.8, r)).mul(k).mul(h).mul(0.1)); })
        .Else(() => { // facets: every cell of a broken pane shows a slightly different piece of the world
          // long splinters running out from the middle, crossed by rings: the way a pane breaks where it was struck
          const an = atan(vq.y, vq.x).div(TAU), N_ = floor(w.mul(3.4)), p = vec2(an.add(0.5).mul(N_), log(r.add(0.10)).mul(1.9).add(seed.mul(7))), i0 = floor(p), f0 = fract(p), m1 = float(9).toVar(), m2 = float(9).toVar(), id = vec2(0).toVar(), wrap = (i: N): N => vec2(i.x.add(N_).mod(N_), i.y); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const o = vec2(x, y), l = length(o.add(rnd2(wrap(i0.add(o))).mul(0.95)).sub(f0).mul(vec2(1.25, 1))), near = l.lessThan(m1); m2.assign(select(near, m1, min(m2, l))); id.assign(select(near, wrap(i0.add(o)), id)); m1.assign(min(m1, l)); }
          const e = rnd2(id).sub(0.5), e2 = rnd2(id.add(31)), mk = smoothstep(1, 0.80, r.add(e2.x.sub(0.5).mul(0.5))), sw = fwidth(m2.sub(m1)).mul(0.9).add(0.018), edge = smoothstep(sw, 0.0, m2.sub(m1)); D.assign(e.mul(2).add(dir.mul(0.7)).mul(k).mul(h).mul(0.1).mul(mk)); z.assign(mk.mul(edge.mul(float(1.2).sub(r)).add(smoothstep(0.86, 0.98, e2.y).mul(0.22))).mul(gl)); });
      const vis = smoothstep(-0.35, 0.1, depthAt(su).sub(vz)); return vec4(D.x.div(asp).negate().mul(vis), D.y.negate().mul(vis), z.mul(vis), 0);
    })();
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.scene.add(mesh); void fract; void mix;
  }
  add(o: WarpOpts) { this.n = (this.n * 1.618 + 0.37) % 5; const l = { o, t: -(o.delay ?? 0), seed: this.n }; this.live.push(l); if (this.live.length > CAP) this.live.shift(); return l; }
  update(dt: number) {
    let n = 0; const a = this.a, keep: Warps['live'] = [];
    for (const l of this.live) { l.t += dt; const o = l.o; if (l.t < 0) { keep.push(l); continue; } const u = l.t / o.life; if (u >= 1) continue; keep.push(l); const p = typeof o.p === 'function' ? o.p() : o.p, k = (o.k ?? 1) * (o.curve ? o.curve(u) : (1 - u) * (1 - u) * clamp(u * 24)), j = n * ST; if (Math.abs(k) < 1e-4) continue; a[j] = p.x; a[j + 1] = p.y; a[j + 2] = p.z; a[j + 3] = Math.max(0.01, lerp(o.r[0], o.r[1], ease(o.e ?? 'out3', u))); a[j + 4] = KIND[o.kind ?? 'ring']; a[j + 5] = k; a[j + 6] = o.w ?? (o.kind === 'glass' ? 3.6 : o.kind === 'haze' ? 1.6 : 0.2); a[j + 7] = l.seed; const up = o.up, gl = (o.glint ?? 0) * clamp(1 - u); a[j + 8] = up?.x ?? 0; a[j + 9] = up?.y ?? 1; a[j + 10] = up?.z ?? 0; a[j + 11] = up ? gl + (gl < 0 ? -10 : 10) : gl; n++; }
    this.live = keep; this.g.instanceCount = n; if (n) this.ib.needsUpdate = true; void this.v;
  }
  clear() { this.live = []; this.g.instanceCount = 0; this.n = 1; }
}
