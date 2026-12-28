// Smoke, dust and fire as solid drawn shapes: swelling cauliflower balls, cel-shaded by the scene's light, glowing in the
// creases while they are hot, eaten away by holes as they die. All motion happens on the GPU; one draw call.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G } from '../render/globals';
import { triNoise } from '../render/noise';
import { fogged } from '../render/cel';
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cross, dot, exp, float, length, luminance, max, mix, normalize, pow, positionGeometry, saturate, select, smoothstep, step, varying, vec3, vec4, type N } from '../render/tsl';

export interface PuffOpts { p: THREE.Vector3; v?: THREE.Vector3; /** radius when born and when gone */ r: [number, number]; life: number; /** 0 smoke .. 1.5 fireball; below 0 is dust, down to -1: smoother, and wearing thin almost at once */ heat?: number; dark?: string; light?: string; drag?: number; /** metres per second it keeps drifting up */ rise?: number; delay?: number; seed?: number }
const worley = (TSL as any).mx_worley_noise_float as (p: N) => N, ST = 20, tint = new THREE.Color();

export class Puffs {
  mesh: THREE.Mesh; private a: Float32Array; private ib: any; private head = 0; private used = 0; private dirty = false; private n = 0;
  constructor(private cap = 220, detail = 7) {
    this.a = new Float32Array(cap * ST); for (let i = 0; i < cap; i++) this.a[i * ST + 3] = -1e4;
    const src = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal')), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', src.attributes.position); g.setIndex(src.index); this.ib = new THREE.InstancedInterleavedBuffer(this.a, ST); this.ib.setUsage(THREE.DynamicDrawUsage); 'ABCDE'.split('').forEach((k, i) => g.setAttribute('q' + k, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4))); g.instanceCount = 0;
    const m = new THREE.NodeMaterial(); m.name = 'puffs'; m.lights = false; (m as any).fog = false; const [A, B, C, D, E] = 'ABCDE'.split('').map((k) => attribute('q' + k, 'vec4'));
    const t = G.time.sub(A.w), u = t.div(B.w), on = step(0, t).mul(step(u, 1)), uu = clamp(u, 0, 1), sd = vec3(C.z, C.z.mul(1.7).add(3.1), C.z.mul(-0.9).add(7.7)), k = max(D.w, 0.05), swell = float(1).sub(pow(float(1).sub(uu), 5)), R = mix(C.x, C.y, swell).mul(on), at = A.xyz.add(B.xyz.mul(float(1).sub(exp(t.mul(k).negate())).div(k))).add(vec3(0, E.w.mul(t), 0));
    const roll = vec3(0, t.mul(-0.30).div(max(C.y.mul(0.5), 0.35)), 0), bump = (d: N) => float(1).sub(pow(saturate(worley(d.mul(1.42).add(sd).add(roll))), 1.5)).mul(0.82).add(float(1).sub(pow(saturate(worley(d.mul(3.0).add(sd.mul(1.7)).add(roll.mul(1.6)))), 1.5)).mul(0.18)), soft = saturate(C.w.negate()), A0 = mix(float(0.62), float(0.40), soft), A1 = mix(float(0.58), float(0.70), soft), at1 = (d: N) => d.mul(bump(d).mul(A0).add(A1));
    const d0 = normalize(positionGeometry), ax = select(abs(d0.y).lessThan(0.9), vec3(0, 1, 0), vec3(1, 0, 0)), t1 = normalize(cross(ax, d0)), t2 = cross(d0, t1), e = 0.085, b0 = bump(d0), f0 = d0.mul(b0.mul(A0).add(A1)), f1 = at1(normalize(d0.add(t1.mul(e)))), f2 = at1(normalize(d0.add(t2.mul(e)))), nn = normalize(cross(f1.sub(f0), f2.sub(f0))), P = at.add(f0.mul(R));
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(P, 1)); const vN = varying(nn), vD = varying(d0), vB = varying(b0), vU = varying(uu), vP = varying(P), vC = varying(C), vDk = varying(D.xyz), vLt = varying(E.xyz), vS = varying(sd);
    m.fragmentNode = Fn(() => {
      const nw = normalize(vN), q = normalize(vD), er = triNoise(q.mul(0.42).add(vS.mul(0.13)), q, 1).g.mul(0.62).add(triNoise(q.mul(1.1).add(vS.mul(0.31)), q, 1).r.mul(0.38)), sf = saturate(vC.w.negate()), eat = smoothstep(mix(float(0.42), float(0.0), sf), 1, vU).mul(0.92).add(sf.mul(0.16)).add(smoothstep(0.92, 1, vU).mul(0.3)); er.lessThan(eat).discard();
      const crease = saturate(float(0.80).sub(vB).mul(2.4)).mul(float(1).sub(sf.mul(0.5))), h = dot(nw, G.sunDir).mul(0.5).add(0.5).sub(crease.mul(0.20)).add(er.sub(0.5).mul(0.10)), lit = smoothstep(0.50, 0.545, h).mul(0.62).add(smoothstep(0.76, 0.80, h).mul(0.38)); let L: N = mix(G.down, G.up, nw.y.mul(0.5).add(0.5)).mul(1.25).add(0.012).add(G.key.mul(lit.mul(0.95).add(0.06)));
      for (let i = 0; i < 4; i++) { const p = G.lp.element(i), o = G.lc.element(i), v = p.xyz.sub(vP), r = length(v), w = saturate(float(1).sub(r.div(p.w).pow(2))), n2 = dot(nw, v.div(max(r, 0.01))); L = L.add(o.rgb.mul(w.mul(w).div(r.mul(r).mul(0.18).add(1))).mul(smoothstep(-0.05, 0.12, n2).mul(0.7).add(smoothstep(-0.4, 1, n2).mul(0.3)))); }
      L = L.div(luminance(L).mul(0.42).add(1));
      const V = normalize(cameraPosition.sub(vP)), f = float(1).sub(saturate(dot(nw, V))), rim = smoothstep(0.58, 0.74, f).mul(smoothstep(0, 0.5, dot(nw, G.rimDir))); let col: N = mix(vDk, vLt, lit.mul(0.85).add(nw.y.mul(0.5).add(0.5).mul(0.15))).mul(L).add(vLt.mul(G.rim).mul(rim).mul(0.6)); col = fogged(col, vP);
      // heat lives in the creases, then sinks out of sight
      const hv = vC.w.mul(exp(vU.mul(-4.6))), z = hv.mul(1.85).sub(vB.mul(0.66)).add(er.sub(0.5).mul(0.55)).sub(0.12), fire = mix(mix(vec3(0.40, 0.03, 0.004), vec3(1.5, 0.36, 0.02), smoothstep(0, 0.16, z)), mix(vec3(2.3, 1.12, 0.10), vec3(4.4, 3.4, 1.5), smoothstep(0.45, 0.95, z)), smoothstep(0.16, 0.40, z)); col = mix(col, fire, smoothstep(-0.03, 0.03, z).mul(step(0.01, vC.w)));
      return vec4(mix(col, vec3(0), G.silW), 1); })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.name = 'puffs';
  }
  spawn(o: PuffOpts) {
    const i = this.head, j = i * ST, a = this.a; this.head = (i + 1) % this.cap; this.used = Math.max(this.used, i + 1); this.n++; a[j] = o.p.x; a[j + 1] = o.p.y; a[j + 2] = o.p.z; a[j + 3] = G.time.value + (o.delay ?? 0); a[j + 4] = o.v?.x ?? 0; a[j + 5] = o.v?.y ?? 0; a[j + 6] = o.v?.z ?? 0; a[j + 7] = o.life; a[j + 8] = o.r[0]; a[j + 9] = o.r[1]; a[j + 10] = o.seed ?? (this.n * 7.31) % 61; a[j + 11] = o.heat ?? 0;
    tint.set(o.dark ?? '#2a2832'); a[j + 12] = tint.r; a[j + 13] = tint.g; a[j + 14] = tint.b; a[j + 15] = o.drag ?? 2.2; tint.set(o.light ?? '#8d8791'); a[j + 16] = tint.r; a[j + 17] = tint.g; a[j + 18] = tint.b; a[j + 19] = o.rise ?? 0; this.dirty = true;
  }
  clear() { for (let i = 0; i < this.used; i++) this.a[i * ST + 3] = -1e4; this.head = this.used = this.n = 0; this.dirty = true; }
  flush() { if (!this.dirty) return; this.dirty = false; (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.used; this.ib.needsUpdate = true; }
}
