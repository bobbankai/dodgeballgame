// Cuts that stay in the air. He goes through something faster than anybody can see, and the way he went is still there: one straight
// stroke of a pen, full in the middle and running out to nothing at both ends; white where it is new, then gold, then a wire that only
// just glows. They wait. Then they can all be called at once. One draw call.
import * as THREE from 'three/webgpu';
import { G } from '../render/globals';
import { noise } from '../render/noise';
import { Fn, abs, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cross, distance, dot, exp, float, instanceIndex, max, mix, normalize, positionGeometry, pow, saturate, smoothstep, step, uniformArray, varying, vec2, vec3, vec4, type N } from '../render/tsl';
import { clamp } from '../core/math';

const MAX = 16;
export interface StrokeOpts { a: THREE.Vector3; b: THREE.Vector3; /** half its width in the middle, metres */ w?: number; /** seconds the head needs to get across */ grow?: number; /** seconds until it has cooled to a wire */ cool?: number; /** how hot the wire stays, 0..1 */ rest?: number; i?: number; /** goes out by itself after so long */ life?: number; delay?: number }
/** one of them, for whoever drew it */
export class Stroke {
  a = new THREE.Vector3(); b = new THREE.Vector3(); w = 0.05; t = 0; grow = 0.05; cool = 0.3; rest = 0.3; i = 1; life = 1e9; /** seconds since it was told to burst, or -1 */ out = -1; /** how long that takes */ fade = 0.35; on = true; /** makes it flare up again: 0..1 */ stir = 0;
  /** all the light in it at once, and gone */ burst(fade = 0.35) { if (this.out < 0) { this.out = 0; this.fade = fade; } }
  /** a place on it, 0 where it begins, 1 where it ends */ at(u: number, p = new THREE.Vector3()) { return p.lerpVectors(this.a, this.b, u); }
}

export class Strokes {
  mesh: THREE.Mesh; list: Stroke[] = []; private A = uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4())) as N; private B = uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4())) as N; private C = uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4())) as N;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 2, 32, 1); g.setIndex(pl.index); g.setAttribute('position', pl.getAttribute('position')); g.setAttribute('uv', pl.getAttribute('uv')); g.instanceCount = 0;
    const m = new THREE.NodeMaterial(); m.name = 'stroke'; m.transparent = true; m.depthWrite = false; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = m.blendSrcAlpha = THREE.OneFactor; m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    const A = this.A.element(instanceIndex), B = this.B.element(instanceIndex), C = this.C.element(instanceIndex), q = positionGeometry, s = q.x.add(0.5).mul(C.x), P = mix(A.xyz, B.xyz, s), ax = normalize(B.xyz.sub(A.xyz)), full = pow(saturate(s.mul(float(1).sub(s)).mul(4)), 0.62), W = A.w.mul(full).mul(C.w.mul(7).add(1)), /* never thinner than a pixel and a half: then it only gets fainter, instead of falling apart into beads */ px = distance(P, cameraPosition).mul(G.pixel).mul(1.5).div(cameraProjectionMatrix.element(1).element(1)), wide = max(W, px), side = normalize(cross(cameraPosition.sub(P), ax));
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(P.add(side.mul(q.y).mul(wide).mul(6)), 1)); const vy = varying(q.y), vs = varying(s), vC = varying(C), vi = varying(B.w), vL = varying(distance(A.xyz, B.xyz)), thin = varying(W.div(max(wide, 1e-6)).mul(smoothstep(0, 0.02, full))), sd = varying(A.x.mul(0.37).add(B.y.mul(0.71))), low = varying(dot(P, G.slice.xyz).sub(G.slice.w));
    m.fragmentNode = Fn(() => {
      const h = vC.y, y = abs(vy).mul(6), n = noise(vec2(vs.mul(vL).mul(0.24).add(sd), sd.mul(3).add(vy.mul(0.10)))).b, n2 = noise(vec2(vs.mul(vL).mul(0.9).sub(G.time.mul(0.5)).add(sd), sd)).a, /* the edge of an old one is dry */ dry = smoothstep(n.sub(0.16), n.add(0.16), h.mul(1.3).add(0.30)), core = smoothstep(1.0, 0.50, y).mul(dry), sheath = exp(y.sub(0.8).max(0).mul(-1.05)).mul(smoothstep(6, 3.6, y)), head = exp(vC.x.sub(vs).abs().mul(-14)).mul(vC.z);
      const hot = mix(mix(vec3(0.95, 0.20, 0.022), vec3(2.3, 1.20, 0.30), smoothstep(0.06, 0.38, h)), vec3(4.2, 3.7, 2.8), smoothstep(0.45, 0.95, h)), k = saturate(h.mul(1.15).add(0.12)), c = hot.mul(core).mul(n2.mul(0.35).add(0.85)).mul(1.15).add(vec3(1.9, 0.92, 0.22).mul(sheath).mul(k).mul(0.40)).add(vec3(4.2, 3.6, 2.6).mul(sheath).mul(head)), fade = float(1).sub(vC.w).mul(vi).mul(mix(float(1), smoothstep(-0.35, 0.05, low), G.sliceLow));
      return vec4(c.mul(fade).mul(thin), core.mul(k).mul(0.6).mul(fade).mul(thin)).mul(step(0.0001, vC.x)); })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; this.mesh.name = 'strokes'; this.mesh.visible = false;
  }
  add(o: StrokeOpts) { const s = new Stroke(); s.a.copy(o.a); s.b.copy(o.b); s.w = o.w ?? 0.05; s.grow = o.grow ?? 0.05; s.cool = o.cool ?? 0.35; s.rest = o.rest ?? 0.32; s.i = o.i ?? 1; s.life = o.life ?? 1e9; s.t = -(o.delay ?? 0); if (this.list.length >= MAX) this.list.shift(); this.list.push(s); this.update(0); return s; }
  update(dt: number) {
    const L = this.list; if (!L.length) { this.mesh.visible = false; return; }
    for (const s of L) { s.t += dt; if (s.out >= 0) s.out += dt; else if (s.t > s.life) s.burst(0.2); if (s.out > s.fade) s.on = false; } if (L.some((s) => !s.on)) this.list = L.filter((s) => s.on);
    this.list.forEach((s, i) => { const g = clamp(s.t / s.grow), x = Math.max(0, s.t - s.grow), new_ = Math.exp(-x / s.cool), o = s.out < 0 ? 0 : clamp(s.out / s.fade), h = Math.max(s.rest + (1 - s.rest) * new_, s.stir, o > 0 ? 1 - o * 0.6 : 0); (this.A.array[i] as THREE.Vector4).set(s.a.x, s.a.y, s.a.z, s.w * (0.30 + 0.70 * Math.max(new_, s.stir * 0.8))); (this.B.array[i] as THREE.Vector4).set(s.b.x, s.b.y, s.b.z, s.i); (this.C.array[i] as THREE.Vector4).set(s.t <= 0 ? 0 : g * (2 - g), h, g < 1 ? 1 : Math.exp(-x / 0.05), o > 0 ? 1 - (1 - o) * (1 - o) : 0); });
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.list.length; this.mesh.visible = this.list.length > 0;
  }
  clear() { this.list = []; (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 0; this.mesh.visible = false; }
}
