// The small things that make a city out of the dark: hundreds of far lamps, the strings and chains between the houses, and the
// paper suns the children hang on them. Everything here is instanced: one draw for all lamps, one for all wires, one for all suns.
import * as THREE from 'three/webgpu';
import { G } from '../render/globals';
import { CelMaterial, fogged, hazed } from '../render/cel';
import { Fn, abs, atan, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, dot, float, floor, fract, length, max, min, mix, normalize, positionGeometry, positionLocal, pow, saturate, sin, smoothstep, step, uniform, uv, varying, vec2, vec3, vec4, type N } from '../render/tsl';
import { sway } from './kit';
import { TAU } from '../core/math';

/** which lights are still burning: everything above this height has gone out (all of them at -100) */
export const DARK = uniform(500) as N;
/** 1 where the lights still burn, 0 where the dark has come down; it does not come down evenly */
export const burning = (P: N, seed: N = float(0)): N => smoothstep(3.5, -3.5, P.y.add(sin(P.x.mul(0.21).add(P.z.mul(0.13))).mul(5)).add(seed.mul(7)).sub(DARK));
const C = (h: string) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
const quad = (k = 0) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(k ? [0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0] : [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
/** how wide one pixel is where this point stands, metres */
const pixel = (P: N): N => cameraViewMatrix.mul(vec4(P, 1)).z.negate().max(0.05).mul(2).div(cameraProjectionMatrix.element(1).element(1)).mul(G.pixel);

/** lamps: a bright grain with a soft ring of light round it. Never smaller than a pixel and a half, only fainter */
export class Glows {
  mesh: THREE.Mesh; n = 0; private a: Float32Array; private ib: THREE.InstancedInterleavedBuffer; private g = quad(); /** all of them */ k = uniform(1) as N;
  constructor(public cap: number, o: { hot?: string; warm?: string; swing?: number } = {}) {
    this.a = new Float32Array(cap * 8); this.ib = new THREE.InstancedInterleavedBuffer(this.a, 8); this.ib.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('ga', new THREE.InterleavedBufferAttribute(this.ib, 4, 0)); this.g.setAttribute('gb', new THREE.InterleavedBufferAttribute(this.ib, 4, 4));
    const m = new THREE.NodeMaterial(); m.name = 'glows'; m.transparent = true; m.depthWrite = false; m.lights = false; (m as any).fog = false; m.blending = THREE.CustomBlending; m.blendSrc = m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    const A = attribute('ga', 'vec4'), B = attribute('gb', 'vec4'), P0 = o.swing ? A.xyz.add(sway(A.xyz, float(o.swing))) : A.xyz, R = A.w.mul(3.2), w = max(R, pixel(P0).mul(4.2)), thin = pow(min(R.div(w), 1), 1.25).max(0.10), to = normalize(cameraPosition.sub(P0)), r = normalize(cross(vec3(0, 1, 0), to)), u = cross(to, r), q = positionGeometry.xy, P = P0.add(r.mul(q.x).add(u.mul(q.y)).mul(w)).add(to.mul(0.15));
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(P, 1)); const t = G.time, fl = sin(t.mul(5.1).add(B.y.mul(40))).mul(0.06).add(sin(t.mul(13.7).add(B.y.mul(91))).mul(0.05)).add(sin(t.mul(0.9).add(B.y.mul(17))).mul(0.07)).add(1), v = varying(q), k = varying(B.x.mul(fl).mul(thin).mul(burning(P0, B.y)).mul(this.k).mul(float(1).sub(hazed(P0).mul(0.72)))), tone = varying(B.z);
    m.fragmentNode = Fn(() => { const d = length(v); d.greaterThan(1).or(k.lessThan(0.004)).discard(); const core = smoothstep(0.40, 0.20, d), ring = pow(saturate(float(1).sub(d)), 2.6); const c = mix(C(o.warm ?? '#ff8a2a'), C(o.hot ?? '#ffc978'), core.mul(0.6).add(tone.mul(0.4))); return vec4(c.mul(core.mul(1.7).add(ring.mul(0.46))).mul(k), core.mul(0.6)); })();
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 16; this.mesh.name = 'glows';
  }
  /** size = radius of the lamp itself, metres. tone 0 = orange, 1 = pale */
  add(p: THREE.Vector3, size = 0.12, k = 1, tone = 0.3) { const i = this.n++; if (i >= this.cap) throw new Error('glows: raise the capacity'); this.a.set([p.x, p.y, p.z, size, k, (i * 0.618034) % 1, tone, 0], i * 8); this.g.instanceCount = this.n; this.ib.needsUpdate = true; return i; }
  set(i: number, k: number) { this.a[i * 8 + 4] = k; this.ib.needsUpdate = true; }
  move(i: number, p: THREE.Vector3) { this.a.set([p.x, p.y, p.z], i * 8); this.ib.needsUpdate = true; }
}

/** strings, washing lines, far chains: never thinner than a pixel, and they swing with what hangs on them */
export class Wires {
  mesh: THREE.Mesh; n = 0; private a: Float32Array; private ib: THREE.InstancedInterleavedBuffer; private g = quad(1);
  constructor(public cap: number, swing = 0.10, col = '#15120f') {
    this.a = new Float32Array(cap * 8); this.ib = new THREE.InstancedInterleavedBuffer(this.a, 8); this.ib.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('wa', new THREE.InterleavedBufferAttribute(this.ib, 4, 0)); this.g.setAttribute('wb', new THREE.InterleavedBufferAttribute(this.ib, 4, 4));
    const m = new THREE.NodeMaterial(); m.name = 'wires'; m.transparent = true; m.depthWrite = false; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = m.blendSrcAlpha = THREE.OneFactor; m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    const A0 = attribute('wa', 'vec4'), B0 = attribute('wb', 'vec4'), A = A0.xyz.add(sway(A0.xyz, B0.w.mul(swing))), B = B0.xyz.add(sway(B0.xyz, B0.w.mul(swing))), q = positionGeometry, ax = normalize(B.sub(A)), M = mix(A, B, q.x), side = normalize(cross(ax, normalize(cameraPosition.sub(M)))), px = pixel(M), w = max(A0.w, px.mul(0.55)), P = M.add(side.mul(q.y).mul(w));
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(P, 1)); const vP = varying(P), al = varying(min(A0.w.div(px.mul(0.55)), 1)); m.fragmentNode = Fn(() => { const a = al.mul(0.92); return vec4(fogged(C(col), vP).mul(a), a); })();
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.name = 'wires';
  }
  /** one straight piece. r = half its thickness, loose = how much the wind moves it */
  line(a: THREE.Vector3, b: THREE.Vector3, r = 0.012, loose = 1) { const i = this.n++; if (i >= this.cap) throw new Error('wires: raise the capacity'); this.a.set([a.x, a.y, a.z, r, b.x, b.y, b.z, loose], i * 8); this.g.instanceCount = this.n; this.ib.needsUpdate = true; }
  set(i: number, a: THREE.Vector3, b: THREE.Vector3) { const k = i * 8, D = this.a; D[k] = a.x; D[k + 1] = a.y; D[k + 2] = a.z; D[k + 4] = b.x; D[k + 5] = b.y; D[k + 6] = b.z; this.ib.needsUpdate = true; }
  /** a string hung between two points. Hands back `n` places on it, for things to hang there */
  string(a: THREE.Vector3, b: THREE.Vector3, sag: number, n: number, r = 0.012, loose = 1) { const at = (u: number) => a.clone().lerp(b, u).setY(a.y + (b.y - a.y) * u - sag * 4 * u * (1 - u)), S = Math.max(4, n + 1), out: THREE.Vector3[] = []; let q = a.clone(); for (let i = 1; i <= S; i++) { const p = at(i / S); this.line(q, p, r, loose); q = p; } for (let i = 0; i < n; i++) out.push(at((i + 1) / (n + 1))); return out; }
}

/** suns cut out of yellow paper, a candle stub behind each. They turn a little on their strings */
export function paperSuns(list: { p: THREE.Vector3; s: number; yaw: number }[], swing = 0.10) {
  const pos: number[] = [0, 0, 0], u: number[] = [0, 0], ix: number[] = [], S = 48; for (let i = 0; i < S; i++) { const a = (i / S) * TAU, r = 0.64 + 0.36 * Math.pow(Math.abs(((i / 4) % 1) * 2 - 1), 0.8); pos.push(Math.sin(a) * r, Math.cos(a) * r, 0); u.push(Math.sin(a) * r, Math.cos(a) * r); ix.push(0, i + 1, ((i + 1) % S) + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
  // a face drawn with a wide brush: two dots and a smile, or shut eyes, or none
  const q = uv(), r = length(q), face = (sd: N): N => { const e = smoothstep(0.075, 0.045, length(vec2(abs(q.x).sub(0.20), q.y.sub(0.10)).mul(vec2(1, mix(float(1), float(2.6), step(0.5, sd)))))), sm = smoothstep(0.04, 0.02, abs(length(q.sub(vec2(0, 0.02))).sub(0.27))).mul(step(q.y, -0.08)); return max(e, sm).mul(step(0.22, fract(sd.mul(7.3)))); };
  const id = attribute('sid', 'float'), mat = new CelMaterial({ kind: 'world', side: THREE.DoubleSide, color: '#e9a63c', detail: 0, position: positionLocal.add(sway(positionLocal, float(swing))), albedo: ({ base }) => base.mul(float(1).sub(face(id).mul(0.75))).mul(mix(float(1), float(0.72), smoothstep(0.62, 0.66, r))), emissive: ({ P }) => C('#ff9d2e').mul(mix(float(1.35), float(0.30), smoothstep(0.05, 0.95, r))).mul(float(1).sub(face(id).mul(0.72))).mul(burning(P, id)).mul(sin(G.time.mul(3.1).add(id.mul(50))).mul(0.06).add(0.94)) });
  const m = new THREE.InstancedMesh(g, mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ids = new Float32Array(list.length); list.forEach((o, i) => { m.setMatrixAt(i, M.compose(o.p, Q.setFromEuler(E.set(0, o.yaw, ((i * 37) % 11) * 0.03 - 0.15)), new THREE.Vector3(o.s, o.s, o.s))); ids[i] = (i * 0.618034) % 1; }); g.setAttribute('sid', new THREE.InstancedBufferAttribute(ids, 1)); m.name = 'paper suns'; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; return m;
}
void floor; void dot; void cos; void atan;
