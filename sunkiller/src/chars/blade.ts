// The blade Lior pulls out of his own hand: a sliver of dawn. `len` grows it, `power` lights it, and it can come apart.
import * as THREE from 'three/webgpu';
import { G } from '../render/globals';
import { movers, told } from '../render/motion';
import { noise } from '../render/noise';
import { Fn, abs, cameraPosition, dot, float, mix, normalWorld, normalize, positionGeometry, positionLocal, positionWorld, pow, saturate, smoothstep, step, uniform, uv, vec2, vec3, vec4, type N } from '../render/tsl';
import type { Actor } from './actor';

export const BLADE_LEN = 1.28;
export class Blade {
  group = new THREE.Group(); private lie = 0; len = uniform(0) as N; power = uniform(1) as N; gone = uniform(0) as N; /** how far the light has run up it (0 hilt .. 1.3 all of it) */ fill = uniform(1.3) as N; /** how much hotter than usual it is up to there */ hot = uniform(0) as N; col = uniform(new THREE.Color('#ffae35')) as N; private hilt: THREE.Mesh; private core: THREE.Mesh; private halo: THREE.Mesh; hand: THREE.Object3D; base = new THREE.Vector3(0, 0, 0.10); tip = new THREE.Vector3(0, 0, BLADE_LEN);
  constructor(actor: Actor, side: 'L' | 'R' = 'R') {
    const hand = (this.hand = actor.bone('hand' + side)); this.group.position.set(side === 'R' ? -0.078 : 0.078, -0.028, 0.012); hand.add(this.group); this.group.name = 'blade'; this.group.rotation.y = this.lie = (side === 'R' ? -1 : 1) * 0.42; // a sword lies across the palm, not square to it
    // a slim leaf: diamond section, long taper, slight curve
    const S = 40, P: number[] = [], U: number[] = [], I: number[] = []; for (let i = 0; i <= S; i++) { const t = i / S, w = 0.030 * Math.pow(1 - t, 0.55) * (0.72 + 0.5 * Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.62)) + 0.0004, d = w * 0.30, bow = 0.075 * t * t; for (const [y, x] of [[w, 0], [0, d], [-w, 0], [0, -d]]) { P.push(x, y + bow, t); U.push(t, y === 0 ? 0.5 : y > 0 ? 1 : 0); } } for (let i = 0; i < S; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + ((k + 1) % 4); I.push(a, b, a + 4, b, b + 4, a + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const mk = (halo: boolean) => { const m = new THREE.NodeMaterial(); m.name = halo ? 'blade-halo' : 'blade'; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; const p = positionGeometry, L = this.len.mul(BLADE_LEN - 0.10), k = halo ? 2.7 : 1; m.positionNode = told(vec3(p.x.mul(k * (halo ? 2.2 : 1)), p.y.sub(p.z.mul(p.z).mul(0.075)).mul(k).add(p.z.mul(p.z).mul(0.075).mul(this.len)), p.z.mul(L).add(0.10))); const lit = (z: N): N => { const b = smoothstep(this.fill.add(0.02), this.fill.sub(0.24), z), front = smoothstep(0.13, 0.0, abs(z.sub(this.fill))); return mix(float(1).sub(this.hot.mul(0.38)), float(1).add(this.hot.mul(0.9)), b).add(front.mul(this.hot).mul(1.4)); }; const n = noise(vec2(p.z.mul(0.55).sub(G.time.mul(0.8)), p.y.mul(3).add(0.3))).b, cut = noise(positionLocal.zy.mul(vec2(1.4, 5))).g.mul(0.6).add(uv().x.oneMinus().mul(0.4));
      if (halo) { m.transparent = true; m.depthWrite = false; m.blending = THREE.AdditiveBlending; m.side = THREE.FrontSide; m.fragmentNode = Fn(() => { const V = normalize(cameraPosition.sub(positionWorld)), f = saturate(abs(dot(normalize(normalWorld), V))); return vec4(this.col.mul(pow(f, 1.8)).mul(n.mul(1.3).add(0.3)).mul(0.75).mul(this.power).mul(lit(uv().x)).mul(this.gone.oneMinus()).mul(step(0.01, this.len)), 1); })(); }
      else m.fragmentNode = Fn(() => { step(cut, this.gone.mul(1.05)).mul(step(0.001, this.gone)).greaterThan(0.5).discard(); const e = abs(uv().y.sub(0.5)).mul(2), edge = smoothstep(0.25, 1, e), c = mix(vec3(1, 0.97, 0.88).mul(3.4), this.col.mul(3.4), edge.mul(n.mul(0.6).add(0.55))), burn = smoothstep(this.gone.add(0.14), this.gone, cut).mul(step(0.001, this.gone)); return vec4(c.mul(this.power).mul(lit(uv().x)).add(this.col.mul(burn).mul(6)), 1); })(); return m; };
    this.core = new THREE.Mesh(g, mk(false)); this.halo = new THREE.Mesh(g, mk(true)); this.halo.renderOrder = 17; for (const m of [this.core, this.halo]) { m.frustumCulled = false; this.group.add(m); }
    // the grip is made of the same light, darker
    const h = new THREE.CylinderGeometry(0.011, 0.0135, 0.20, 8).rotateX(Math.PI / 2), hm = new THREE.NodeMaterial(); hm.lights = false; (hm as any).fog = false; hm.fragmentNode = vec4(mix(vec3(0.28, 0.11, 0.02), this.col.mul(1.6), smoothstep(0.4, 0.7, noise(uv().mul(vec2(1, 2))).r)).mul(this.power.mul(0.7).add(0.3)), 1); this.hilt = new THREE.Mesh(h, hm); this.group.add(this.hilt); const gd = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.0055, 6, 20).scale(0.55, 1, 1).translate(0, 0, 0.10), hm); this.group.add(gd); movers(this.core, this.hilt, gd); this.show(0);
  }
  /** he turns the light round in his fist: the point comes out below, for driving it down into something */ flip(on: boolean) { this.group.rotation.y = this.lie + (on ? Math.PI : 0); }
  show(len: number, power = this.power.value, gone = 0) { this.len.value = len; this.power.value = power; this.gone.value = gone; this.group.visible = len > 0.001 && gone < 0.999; }
  /** world positions of the ends, for trails */ ends(a: THREE.Vector3, b: THREE.Vector3) { this.group.updateWorldMatrix(true, false); a.copy(this.base).applyMatrix4(this.group.matrixWorld); b.set(0, 0.075 * this.len.value, 0.10 + (BLADE_LEN - 0.10) * this.len.value).applyMatrix4(this.group.matrixWorld); }
  void() { void float; }
}
