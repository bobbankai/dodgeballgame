// Hanging lanterns, as many as you like in one draw call: each is a real pendulum. They can be dead or lit, and they
// can let go of their hooks and rise.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G } from '../render/globals';
import { fogged } from '../render/cel';
import { Fn, attribute, cameraPosition, dot, float, mix, normalWorld, normalize, positionWorld, saturate, smoothstep, vec3, vec4 } from '../render/tsl';
import { Rng, clamp, noise1 } from '../core/math';

const part = (g: THREE.BufferGeometry, c: number) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count; g.setAttribute('glass', new THREE.Float32BufferAttribute(new Float32Array(n).fill(c), 1)); return g; };
let shape: THREE.BufferGeometry | null = null;
/** hook at the origin, lamp below it: about 0.95 tall */
export function lanternShape() {
  if (shape) return shape; const L: THREE.BufferGeometry[] = [], box = (w: number, h: number, d: number, x: number, y: number, z: number, c = 0) => L.push(part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c));
  box(0.014, 0.40, 0.014, 0, -0.20, 0); L.push(part(new THREE.TorusGeometry(0.055, 0.012, 4, 10).translate(0, -0.44, 0), 0)); L.push(part(new THREE.ConeGeometry(0.17, 0.14, 6).translate(0, -0.55, 0), 0)); L.push(part(new THREE.CylinderGeometry(0.105, 0.085, 0.27, 6).translate(0, -0.75, 0), 1)); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; box(0.018, 0.28, 0.018, Math.cos(a) * 0.112, -0.75, Math.sin(a) * 0.112); } L.push(part(new THREE.CylinderGeometry(0.135, 0.12, 0.05, 6).translate(0, -0.91, 0), 0)); L.push(part(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 6).translate(0, -0.62, 0), 0));
  return (shape = mergeGeometries(L)!);
}
const v = () => new THREE.Vector3(), a = v(), b = v(), d = v(), D = new THREE.Vector3(0, -1, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), s = v();

export class Lanterns {
  mesh: THREE.InstancedMesh; lit: Float32Array; free: Float32Array; pos: THREE.Vector3[] = []; private p: THREE.Vector3[] = []; private o: THREE.Vector3[] = []; private sc: number[] = []; private yaw: number[] = []; private at: THREE.InstancedBufferAttribute; private fresh = true; n: number; private age: number[] = []; /** rise speed once free */ rise = 1.4; glow = 1; wind = 1; private acc = 0; gone = 0;
  constructor(public hooks: THREE.Vector3[], public host: THREE.Object3D | null, scale = [0.8, 1.25], seed = 5) {
    const r = new Rng(seed), n = (this.n = hooks.length); this.lit = new Float32Array(n); this.free = new Float32Array(n); for (let i = 0; i < n; i++) { this.p.push(v()); this.o.push(v()); this.pos.push(v()); this.sc.push(r.range(scale[0], scale[1])); this.yaw.push(r.range(0, 6)); this.age.push(0); }
    const g = lanternShape().clone(); this.at = new THREE.InstancedBufferAttribute(this.lit, 1); this.at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('lit', this.at); const m = new THREE.NodeMaterial(); m.name = 'lanterns'; m.lights = false; (m as any).fog = false;
    m.fragmentNode = Fn(() => { const nw = normalize(normalWorld), gl = attribute('glass', 'float'), on = attribute('lit', 'float'), h = dot(nw, G.sunDir).mul(0.5).add(0.5), L = mix(G.down, G.up, nw.y.mul(0.5).add(0.5)).add(G.key.mul(smoothstep(0.5, 0.56, h).mul(0.9))), V = normalize(cameraPosition.sub(positionWorld)), rim = smoothstep(0.55, 0.75, float(1).sub(saturate(dot(nw, V)))).mul(smoothstep(0, 0.5, dot(nw, G.rimDir))), iron = vec3(0.055, 0.045, 0.05).mul(L).add(G.rim.mul(rim).mul(0.25)).add(vec3(0.5, 0.22, 0.05).mul(on).mul(0.10)), glass = mix(vec3(0.05, 0.07, 0.10).mul(L).add(G.rim.mul(rim).mul(0.3)), mix(vec3(3.2, 1.35, 0.30), vec3(4.6, 3.2, 1.6), saturate(dot(nw, V)).pow(3)).mul(on), saturate(on.mul(3))); return vec4(fogged(mix(iron, glass, gl), positionWorld, float(1).sub(on.mul(gl).mul(0.7))), 1); })();
    this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.castShadow = true;
  }
  reset() { this.fresh = true; }
  /** let one go */ release(i: number) { this.free[i] = 1; this.age[i] = 0; }
  update(dt: number, t: number) {
    const H = this.host; H?.updateWorldMatrix(true, false); const W = G.wind.value as THREE.Vector3; let steps = 0; this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; steps++; } const h = 1 / 60;
    for (let i = 0; i < this.n; i++) {
      const L = 0.8 * this.sc[i], p = this.p[i], o = this.o[i];
      if (!this.free[i]) { a.copy(this.hooks[i]); if (H) a.applyMatrix4(H.matrixWorld); if (this.fresh) { p.copy(a); p.y -= L; o.copy(p); } for (let k = 0; k < steps; k++) { b.copy(p).sub(o).multiplyScalar(0.992); if (b.lengthSq() > 0.16) b.setLength(0.4); o.copy(p); p.add(b); p.y -= 9.8 * h * h; const g = (0.4 + noise1(t * 0.7 + i * 1.7, 9) * 1.2) * this.wind * 1.6 * h * h; p.x += W.x * g; p.z += W.z * g; d.copy(p).sub(a).normalize(); p.copy(a).addScaledVector(d, L); } d.copy(p).sub(a).normalize(); this.pos[i].copy(p); }
      else { // loose: it drifts up, swaying, upright again
        this.age[i] += dt; const u = clamp(this.age[i] / 2.5); a.copy(p).addScaledVector(d.set(0, 1, 0), L); p.y += dt * this.rise * u * (0.7 + 0.6 * this.sc[i]); p.x += dt * Math.sin(t * 0.6 + i) * 0.35 * u + dt * W.x * 0.3 * u; p.z += dt * Math.cos(t * 0.5 + i * 1.3) * 0.35 * u + dt * W.z * 0.3 * u; o.copy(p); d.set(Math.sin(t * 1.1 + i) * 0.10, -1, Math.cos(t * 0.9 + i * 2) * 0.10).normalize(); a.copy(p).addScaledVector(d, -L); this.pos[i].copy(p); }
      q.setFromUnitVectors(D, d); q2.setFromAxisAngle(Y, this.yaw[i] + (this.free[i] ? this.age[i] * 0.3 : Math.sin(t * 0.5 + i) * 0.4)); this.mesh.setMatrixAt(i, M.compose(a, q.multiply(q2), s.setScalar(this.sc[i] * (1 - this.gone))));
    }
    this.fresh = false; this.mesh.instanceMatrix.needsUpdate = true; this.at.needsUpdate = true; this.mesh.visible = this.gone < 1;
  }
}
