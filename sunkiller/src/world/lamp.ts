// Fire that means something. `Flames` draws every flame of a place in one go (candles, bowls, torches, hearths);
// `SunLamp` is the brass sun-ring lamp of the Vigil: a checkpoint, a place to heal, the edge of safety.
import * as THREE from 'three/webgpu';
import { G, PointLight } from '../render/globals';
import { noise } from '../render/noise';
import { fogged } from '../render/cel';
import type { Stage } from '../render/stage';
import type { Fx } from '../vfx/fx';
import type { Lamp } from '../game/types';
import { Fn, abs, atan, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, exp, float, fract, length, max, mix, normalize, positionGeometry, positionWorld, pow, saturate, sin, smoothstep, step, uniform, uv, varying, vec2, vec3, vec4, type N } from '../render/tsl';
import { TAU, clamp, damp, ease, noise1 } from '../core/math';
import { pieceMesh, type Place, type Skin } from './kit';

/** every flame of a place, one draw. Each stands upright, faces the camera, and has its own size, strength and lean */
export class Flames {
  mesh: THREE.Mesh; n = 0; private a: Float32Array; private ib: any;
  constructor(public cap = 64, o: { hot?: string; mid?: string; edge?: string } = {}) {
    this.a = new Float32Array(cap * 8); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.ib = new THREE.InstancedInterleavedBuffer(this.a, 8); this.ib.setUsage(THREE.DynamicDrawUsage); g.setAttribute('fa', new THREE.InterleavedBufferAttribute(this.ib, 4, 0)); g.setAttribute('fb', new THREE.InterleavedBufferAttribute(this.ib, 4, 4)); g.instanceCount = 0;
    const m = new THREE.NodeMaterial(); m.name = 'flame'; m.transparent = true; m.depthWrite = false; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = m.blendSrcAlpha = THREE.OneFactor; m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = true;
    const A = attribute('fa', 'vec4'), B = attribute('fb', 'vec4'), t = G.time, seed = B.y, k = B.x, size = A.w.mul(k.min(1.6).mul(0.35).add(0.65)).mul(step(0.004, k)), q = positionGeometry.xy, to = cameraPosition.sub(A.xyz), side = normalize(vec3(to.z, 0, to.x.negate()));
    const lean = sin(t.mul(1.7).add(seed.mul(9))).mul(0.10).add(sin(t.mul(4.3).add(seed.mul(5))).mul(0.05)).add(B.z), H = size.mul(k.clamp(0.25, 2.2).mul(0.55).add(0.55)), P = A.xyz.add(side.mul(q.x.mul(size.mul(0.55)))).add(vec3(0, q.y.sub(0.10).mul(H).mul(1.55), 0)).add(vec3(G.wind.x, 0, G.wind.z).mul(q.y.mul(q.y)).mul(size).mul(0.12)).add(side.mul(lean.mul(q.y.mul(q.y)).mul(size))).add(normalize(to).mul(size.mul(0.12)));
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(P, 1)); const v = varying(q), vb = varying(B), vP = varying(P), C = (h: string) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
    m.fragmentNode = Fn(() => {
      const y = v.y, s = vb.y.mul(3.7), n1 = noise(vec2(v.x.mul(0.16).add(s), y.mul(0.22).sub(t.mul(0.42)))).r.sub(0.5), n2 = noise(vec2(v.x.mul(0.38).sub(s), y.mul(0.40).sub(t.mul(0.85)))).g.sub(0.55), x = v.x.add(n1.mul(1.5).mul(y)).add(n2.mul(0.35).mul(y)), top = float(1).sub(n2.mul(0.5)).sub(y);
      const w = pow(saturate(top), 0.72).mul(smoothstep(-0.02, 0.24, y)).mul(0.80), d = abs(x).div(max(w, 0.001)), d2 = abs(x).div(max(pow(saturate(top.sub(0.16)), 0.8).mul(smoothstep(0.0, 0.26, y)).mul(0.58), 0.001)), d3 = abs(x).div(max(pow(saturate(top.sub(0.36)), 0.9).mul(smoothstep(0.02, 0.24, y)).mul(0.36), 0.001));
      const a = smoothstep(1, 0.72, d), b = smoothstep(1, 0.62, d2), c = smoothstep(1, 0.4, d3), halo = exp(length(vec2(x.mul(1.1), y.sub(0.30).mul(1.4))).mul(-4.2)).mul(0.35).mul(smoothstep(1, 0.55, abs(v.x))).mul(smoothstep(0, 0.12, y)).mul(smoothstep(1, 0.7, y)), pw = vb.x.min(1).mul(0.8).add(0.2).mul(vb.x.max(1).mul(0.6).add(0.4));
      const col = mix(mix(C(o.edge ?? '#ff6a12').mul(1.7), C(o.mid ?? '#ffb23a').mul(2.6), b), C(o.hot ?? '#fff1c8').mul(3.6), c).mul(pw), al = max(a.mul(0.92), halo.mul(0.2)); al.add(halo).lessThan(0.004).discard();
      return vec4(fogged(col, vP, 0.35).mul(a).add(C(o.edge ?? '#ff8a2a').mul(halo).mul(pw)), al.mul(0.9));
    })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 17; this.mesh.name = 'flames';
  }
  /** a flame with its root at p. returns its number */
  add(p: THREE.Vector3, size = 0.5, k = 1, lean = 0) { const i = this.n++; if (i >= this.cap) throw new Error('flames: raise the capacity'); this.a.set([p.x, p.y, p.z, size, k, (i * 0.618034) % 1, lean, 0], i * 8); (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.n; this.ib.needsUpdate = true; return i; }
  /** 0 out .. 1 burning .. 2 flaring */ set(i: number, k: number) { if (this.a[i * 8 + 4] === k) return; this.a[i * 8 + 4] = k; this.ib.needsUpdate = true; }
  move(i: number, p: THREE.Vector3) { this.a[i * 8] = p.x; this.a[i * 8 + 1] = p.y; this.a[i * 8 + 2] = p.z; this.ib.needsUpdate = true; }
  get(i: number) { return this.a[i * 8 + 4]; }
}

// the ring of safety on the ground: a thin sun drawn in light, clinging to whatever it lies on
const ud = (k: string, v: any): N => uniform(v).onObjectUpdate(({ object }: any) => object.userData[k]); let ringMat: THREE.NodeMaterial | null = null;
function safeRing() {
  if (ringMat) return ringMat; const m = (ringMat = new THREE.NodeMaterial()); m.name = 'safe-ring'; m.transparent = true; m.depthWrite = false; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = m.blendDst = m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor; m.premultipliedAlpha = true; const K = ud('k', new THREE.Vector4(1, 0, 0, 0));
  m.fragmentNode = Fn(() => { const q = uv().mul(2).sub(1), r = length(q), a = atan(q.y, q.x).div(TAU), edge = K.y, w = 0.014, line = smoothstep(w, 0, abs(r.sub(edge.mul(0.93)))).add(smoothstep(w * 0.6, 0, abs(r.sub(edge.mul(0.90)))).mul(0.4)), rays = fract(a.mul(48).add(G.time.mul(0.05))), tick = smoothstep(0.16, 0.05, abs(rays.sub(0.5))).mul(smoothstep(edge.mul(0.94), edge.mul(0.945), r)).mul(smoothstep(edge.mul(mix(0.965, 1.0, step(0.5, fract(a.mul(24).add(G.time.mul(0.025)))))), edge.mul(0.955), r)), pool = smoothstep(1, 0, r.div(max(edge, 0.01))).pow(2).mul(0.05), br = noise(vec2(a.mul(6), G.time.mul(0.02))).r.mul(1.1).add(0.35), c = vec3(1, 0.62, 0.20).mul(line.add(tick.mul(0.8)).mul(br).mul(0.55).add(pool)).mul(K.x).mul(step(r, 1)); return vec4(c.mul(max(G.sil, G.silW).oneMinus()), 0); })();
  return m;
}

export interface LampOpts { id: string; x: number; z: number; y?: number; yaw?: number; lit?: boolean; /** how far its safety reaches */ radius?: number; s?: number; /** leave out the brass lamp and only make the fire */ body?: boolean; /** height of the flame above the foot */ flameY?: number; size?: number; color?: string; i?: number; skin?: Skin; /** draw the ring on the ground */ ring?: boolean }
const V = new THREE.Vector3();
export class SunLamp implements Lamp {
  id: string; p: THREE.Vector3; flame: THREE.Vector3; lit = false; radius: number; pt: PointLight; root = new THREE.Group(); private ring: THREE.Mesh | null = null; private fi: number; private k = 0; private vel = 0; private to = 0; private t = 0; private seed: number; private acc = 0; private amp: number; private coal = 0.10; private wave = 9;
  constructor(public place: Place, public fx: Fx, public flames: Flames, o: LampOpts) {
    const s = o.s ?? 1, y = o.y ?? place.ground(o.x, o.z); this.id = o.id; this.p = new THREE.Vector3(o.x, y, o.z); this.flame = new THREE.Vector3(o.x, y + (o.flameY ?? 1.98) * s, o.z); this.radius = o.radius ?? 7; this.amp = o.i ?? 3.6; this.seed = o.x * 3.1 + o.z;
    if (o.body !== false) { const b = pieceMesh('lamp', o.skin); b.position.copy(this.p); b.rotation.y = ((o.yaw ?? 0) * Math.PI) / 180; b.scale.setScalar(s); this.root.add(b); place.round(o.x, o.z, 0.42 * s, y - 0.5, y + 1.4); }
    this.fi = flames.add(V.copy(this.flame).setY(this.flame.y - 0.10 * s), (o.size ?? 0.62) * s, 0); this.pt = place.stage.lights.add({ color: new THREE.Color(o.color ?? '#ffab4f'), intensity: 0, radius: this.radius * 1.55, flicker: 0.10, glow: 1, on: false }); this.pt.pos.copy(this.flame).setY(this.flame.y + 0.25 * s); place.off.push(() => place.stage.lights.remove(this.pt));
    if (o.ring !== false) { // a disc that follows the ground
      const R = this.radius, NR = 7, NA = 48, pos: number[] = [], u: number[] = [], ix: number[] = []; for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) { const r = R * Math.pow(i / NR, 0.8), a = (j / NA) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, h = place.ground(o.x + x, o.z + z, y); pos.push(x, (h > -1e5 && Math.abs(h - y) < 4 ? h - y : 0) + 0.045 + r * 0.004, z); u.push(0.5 + (x / R) * 0.5, 0.5 + (z / R) * 0.5); } for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); this.ring = new THREE.Mesh(g, safeRing()); this.ring.position.copy(this.p); this.ring.renderOrder = 3; this.ring.userData.k = new THREE.Vector4(0, 0, 0, 0); this.ring.visible = false; this.root.add(this.ring);
    }
    place.group.add(this.root); if (o.lit) this.light(true, true); this.update(0);
  }
  /** set it burning (it catches, flares up, settles) or put it out. quiet: no show, straight to the end */
  light(on: boolean, quiet = false) {
    if (on === this.lit && !quiet) return; this.lit = on; this.to = on ? 1 : 0; this.t = 0; if (quiet) { this.k = this.to; this.vel = 0; this.wave = on ? 9 : 0; return; } const f = this.flame, fx = this.fx;
    if (on) {
      this.wave = 0; this.vel = 9; fx.burst({ n: 46, p: f, r: 0.1, dir: V.set(0, 1, 0).clone(), cone: 0.75, speed: [1.2, 5.2], life: [0.5, 1.5], size: [0.012, 0.035], color: ['#ffe2a0', '#ffb23a', '#ff7a1a'], bright: 5, drag: 1.6, grav: 2.4, stretch: 1.6, spr: 'dot', cool: 1 }); fx.burst({ n: 14, p: f, r: 0.2, speed: [0.2, 0.7], life: [1.6, 3.4], size: [0.02, 0.04], color: '#ffc860', bright: 4, drag: 0.8, grav: -0.5, swirl: 0.3, spr: 'ember', cool: 1 });
      fx.flare({ p: f, size: 2.6, life: 0.55, i: 2.2, color: '#ffc25a', streak: 1.2 }); fx.ring({ p: V.copy(this.p).setY(this.p.y + 0.08).clone(), r: [0.4, this.radius], life: 0.9, i: 1.7, w: 0.12, n: 7 });
    } else { this.wave = 0; fx.burst({ n: 10, p: f, r: 0.12, speed: [0.1, 0.5], life: [1.2, 2.6], size: [0.10, 0.2], grow: 3, color: '#3a3f4a', alpha: 0.35, add: 0, bright: 1, drag: 0.6, grav: -0.6, spr: 'smoke', spin: 0.4, fadeIn: 0.2 }); fx.burst({ n: 12, p: f, r: 0.15, speed: [0.3, 1.4], life: [0.5, 1.2], size: [0.012, 0.02], color: '#ff7a2a', bright: 3, drag: 1, grav: 3, cool: 1 }); }
  }
  update(dt: number) {
    this.t += dt; this.wave += dt; const h = Math.min(dt, 0.05); // a stiff little spring: catches, overshoots, settles; dies without a bounce
    if (this.lit) { this.vel += ((this.to - this.k) * 60 - this.vel * 7.5) * h; this.k = Math.max(0, this.k + this.vel * h); } else { this.vel = 0; this.k = damp(this.k, 0, 5, dt); if (this.k < 0.01) this.k = 0; }
    const tt = this.place.time, br = 1 + noise1(tt * 1.3, this.seed) * 0.08 + noise1(tt * 6.1, this.seed + 3) * 0.05, k = this.k; this.flames.set(this.fi, k > 0.01 ? k * br : 0);
    this.pt.on = k > 0.01; this.pt.intensity = this.amp * Math.min(2.2, k) * br; this.pt.pos.set(this.flame.x + noise1(tt * 2.1, this.seed + 8) * 0.05, this.flame.y + 0.28 + noise1(tt * 2.7, this.seed + 5) * 0.05, this.flame.z + noise1(tt * 1.9, this.seed + 6) * 0.05);
    if (this.ring) { const e = this.lit ? ease('out3', clamp(this.wave / 1.1)) : 1, a = this.lit ? clamp(this.wave * 2) : Math.max(0, 1 - this.wave * 2.2); this.ring.visible = a > 0.002 && (this.lit || this.wave < 0.6); (this.ring.userData.k as THREE.Vector4).set(a * (1 + 2.5 * Math.max(0, 1 - this.wave * 0.9)), e, 0, 0); }
    if (this.lit && dt > 0) { this.acc += dt * 2.6; if (this.acc > 1) { this.acc -= 1; const c = this.place.stage.cam.position; if (c.distanceToSquared(this.p) < 1600) this.fx.burst({ n: 1, p: this.flame, r: 0.14, dir: V.set(0, 1, 0).clone(), cone: 0.5, speed: [0.3, 0.9], life: [1.2, 2.8], size: [0.010, 0.020], color: ['#ffd27a', '#ff9a30'], bright: 4, drag: 0.6, grav: -0.5, swirl: 0.35, spr: 'dot', cool: 1 }); } }
    void this.coal; void cos; void positionWorld;
  }
}
