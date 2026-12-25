// Something enormous. The body is sculpted, rigged and animated in Blender; here it gets its material, its weight in the
// world (rags and lanterns that swing, a head that finds you) and the moments the cutscenes ask of it.
import * as THREE from 'three/webgpu';
import { CelMaterial, Glow, OutlineMaterial } from '../render/cel';
import { G } from '../render/globals';
import { noise } from '../render/noise';
import { Fn, cameraPosition, dot, float, mix, normalWorld, normalize, positionWorld, saturate, smoothstep, uniform, vec2, vec3, vec4, type N } from '../render/tsl';
import type { Glb } from '../core/assets';
import { clamp, damp, noise1, wrapPi } from '../core/math';
import { Lanterns } from './lanterns';

const v = () => new THREE.Vector3(), a = v(), b = v(), c = v(), d = v(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3();
interface Rag { bones: THREE.Object3D[]; len: number[]; p: THREE.Vector3[]; o: THREE.Vector3[]; dir: THREE.Vector3[] }
export interface GiantOpts { name: string; scale?: number; neck?: string[]; eye?: string; heart?: string; ragWind?: number; outline?: number }

export class Giant {
  root = new THREE.Group(); model: THREE.Group; name: string; mixer: THREE.AnimationMixer; clips: Record<string, THREE.AnimationClip> = {}; glow = new Glow(); act: THREE.AnimationAction | null = null; time = 0; speed = 1; info: any; scale: number;
  /** eyes and the thing in its chest */ eye = uniform(1) as N; eyeCol = uniform(new THREE.Color('#cfe6ff')) as N; heart = uniform(0.55) as N; heartCol = uniform(new THREE.Color('#9fc8ff')) as N;
  look: { at: THREE.Vector3 | null; w: number; speed: number; yaw: number; pitch: number } = { at: null, w: 1, speed: 1.6, yaw: 1.1, pitch: 0.8 }; private lw = 0; private ly = 0; private lp = 0; private neck: THREE.Object3D[]; rags: Rag[] = []; lanterns?: Lanterns; private fresh = true; private acc = 0; ragWind: number; freeze = false; meshes: THREE.Mesh[] = []; ink: THREE.Mesh[] = []; onStep?: (foot: string, at: THREE.Vector3) => void; private lt = 0;
  constructor(public glb: Glb, o: GiantOpts) {
    this.name = this.root.name = o.name; this.model = glb.scene; this.root.add(this.model); this.scale = o.scale ?? 1; this.root.scale.setScalar(this.scale); this.ragWind = o.ragWind ?? 1; this.info = {}; this.model.traverse((x: any) => { if (x.userData?.info) this.info = JSON.parse(x.userData.info); }); this.mixer = new THREE.AnimationMixer(this.model); for (const k of (glb as any).animations ?? []) this.clips[k.name] = k; this.neck = (o.neck ?? ['neck1', 'neck2', 'neck3', 'neck4', 'head']).map((n) => this.bone(n)).filter(Boolean);
    const lit = (u: N, col: N) => { const m = new THREE.NodeMaterial(); m.name = 'giant-glow'; m.lights = false; (m as any).fog = false; m.fragmentNode = Fn(() => { const V = normalize(cameraPosition.sub(positionWorld)), f = saturate(dot(normalize(normalWorld), V)), n = noise(vec2(positionWorld.x.add(positionWorld.z).mul(0.21), positionWorld.y.mul(0.25).sub(G.time.mul(0.12)))).r; const ring = smoothstep(0.30, 0.52, f).mul(float(1).sub(smoothstep(0.74, 0.86, f))), haze = smoothstep(0.0, 0.5, f).mul(0.35); return vec4(mix(col, vec3(1), ring.mul(0.55)).mul(ring.mul(n.mul(1.6).add(2.2)).add(haze.mul(float(1).sub(smoothstep(0.74, 0.86, f))))).mul(u).add(0.002), 1); })(); return m; };
    const ink: any[] = []; this.model.traverse((x: any) => {
      if (!x.isMesh) return; x.frustumCulled = false; x.castShadow = x.receiveShadow = true; this.meshes.push(x); const n: string = x.name;
      if (n.startsWith(o.eye ?? 'eyes')) { x.material = lit(this.eye, this.eyeCol); x.castShadow = false; } else if (n.startsWith(o.heart ?? 'heart')) { x.material = lit(this.heart, this.heartCol); x.castShadow = false; } else x.material = new CelMaterial({ kind: 'giant', vc: true, glow: this.glow, detail: 0.35, side: n.startsWith('rag') ? THREE.DoubleSide : THREE.FrontSide, rim: 1.15 }); if (o.outline && !n.startsWith("rag") && x.geometry.attributes.color) ink.push(x);
    });
    for (const x of ink) { const m = x.clone(false); m.material = new OutlineMaterial({ glow: this.glow, width: o.outline }); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.name = x.name + '_ink'; m.bind(x.skeleton, x.bindMatrix); x.parent.add(m); this.ink.push(m); }
    this.root.updateMatrixWorld(true); for (const names of this.info.rags ?? []) { const bones = names.map((n: string) => this.bone(n)).filter(Boolean) as THREE.Object3D[]; if (!bones.length) continue; const r: Rag = { bones, len: [], p: [], o: [], dir: [] }; bones.forEach((k, i) => { const nx = bones[i + 1]?.position.clone() ?? r.dir[i - 1].clone().multiplyScalar(r.len[i - 1]); r.len.push(nx.length()); r.dir.push(nx.normalize()); r.p.push(v()); r.o.push(v()); }); this.rags.push(r); }
    if (this.info.hooks) { this.lanterns = new Lanterns(this.info.hooks.map((h: number[]) => new THREE.Vector3(...(h as [number, number, number]))), this.bone('head'), [0.75, 1.35]); }
  }
  bone(n: string) { return this.model.getObjectByName(n)!; }
  get pos() { return this.root.position; } get yaw() { return this.root.rotation.y; } set yaw(k: number) { this.root.rotation.y = k; }
  addTo(s: THREE.Object3D) { s.add(this.root); if (this.lanterns) s.add(this.lanterns.mesh); return this; }
  remove() { this.root.removeFromParent(); this.lanterns?.mesh.removeFromParent(); }
  show(on: boolean) { this.root.visible = on; if (this.lanterns) this.lanterns.mesh.visible = on; }
  at(x: number, y: number, z: number, deg?: number) { this.root.position.set(x, y, z); if (deg !== undefined) this.root.rotation.y = (deg * Math.PI) / 180; this.fresh = true; this.lanterns?.reset(); return this; }
  worldPos(n: string, out = v(), o?: THREE.Vector3) { const k = this.bone(n); k.updateWorldMatrix(true, false); return o ? out.copy(o).applyMatrix4(k.matrixWorld) : out.setFromMatrixPosition(k.matrixWorld); }
  play(name: string, o: { fade?: number; loop?: boolean; speed?: number; at?: number } = {}) {
    const k = this.clips[name]; if (!k) { console.warn('giant: no clip', name); return null; } const n = this.mixer.clipAction(k.name === this.act?.getClip().name ? (k as any).twin ?? ((k as any).twin = k.clone()) : k), old = this.act, loop = o.loop ?? !!this.info.loops?.includes(name); n.reset(); n.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); n.clampWhenFinished = true; n.timeScale = o.speed ?? 1; n.time = o.at ?? 0; n.enabled = true; n.setEffectiveWeight(1); n.play(); const f = o.fade ?? 0.4; if (old && old !== n) { if (f > 0) n.crossFadeFrom(old, f, false); else old.stop(); } this.act = n; this.lt = n.time; return n;
  }
  /** seconds into the current clip, and how long it is */ get t() { return this.act?.time ?? 0; } get dur() { return this.act?.getClip().duration ?? 1; } get done() { return !this.act || (!this.act.isRunning() && this.act.time >= this.dur - 1e-3); } get clip() { return this.act?.getClip().name ?? ''; }
  private steps() { const ev = this.info.events?.[this.clip]; if (!ev || !this.onStep) return; const t = this.t, w = t < this.lt - 1e-4; for (const [k, foot] of ev) if (w ? k > this.lt || k <= t : k > this.lt && k <= t) this.onStep(foot, this.worldPos(this.bone(foot) ? foot : foot === 'surface' || foot === 'roar' ? 'head' : 'chest', v())); this.lt = t; }
  update(dt: number) {
    if (!this.freeze) { this.time += dt; this.mixer.update(dt * this.speed); this.steps(); } this.root.updateMatrixWorld(true); this.aim(dt); this.cloth(this.freeze ? 0 : dt); this.lanterns?.update(this.freeze ? 0 : dt, this.time);
  }
  private aim(dt: number) {
    this.lw = damp(this.lw, this.look.at ? this.look.w : 0, this.look.speed, dt); const h = this.neck[this.neck.length - 1]; if (!h || this.lw < 0.002) return; if (this.look.at) { a.setFromMatrixPosition(h.matrixWorld); b.copy(this.look.at).sub(a); h.getWorldQuaternion(qa); c.set(0, -1, 0).applyQuaternion(qa); const y = wrapPi(Math.atan2(b.x, b.z) - Math.atan2(c.x, c.z)), p = Math.atan2(b.y, Math.hypot(b.x, b.z)) - Math.atan2(c.y, Math.hypot(c.x, c.z)); this.ly = damp(this.ly, clamp(y, -this.look.yaw, this.look.yaw), this.look.speed * 2, dt); this.lp = damp(this.lp, clamp(p, -this.look.pitch, this.look.pitch), this.look.speed * 2, dt); }
    const n = this.neck.length; X.set(1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(qa)); this.neck.forEach((k, i) => { const w = (this.lw / n) * (0.6 + (0.8 * i) / (n - 1)); qb.setFromAxisAngle(Y, this.ly * w).multiply(qc.setFromAxisAngle(X, -this.lp * w)); k.parent!.getWorldQuaternion(qa); qc.copy(qa).invert().multiply(qb).multiply(qa); k.quaternion.premultiply(qc); k.updateMatrixWorld(true); });
  }
  private cloth(dt: number) {
    const fresh = this.fresh; this.fresh = false; this.acc = Math.min(this.acc + dt, 0.1); let n = 0; while (this.acc >= 1 / 60) { this.acc -= 1 / 60; n++; } const h = 1 / 60, W = G.wind.value as THREE.Vector3, sc = this.scale;
    this.rags.forEach((r, ri) => { for (let i = 0; i < r.bones.length; i++) { const k = r.bones[i], par = k.parent!; par.updateWorldMatrix(false, false); par.getWorldQuaternion(qa); a.copy(k.position).applyMatrix4(par.matrixWorld); const L = r.len[i] * sc, p = r.p[i], o = r.o[i]; b.copy(r.dir[i]).applyQuaternion(qa); if (fresh) { p.copy(a).addScaledVector(b, L); o.copy(p); }
      for (let s = 0; s < n; s++) { d.copy(p).sub(o).multiplyScalar(0.985); if (d.length() > 0.5) d.setLength(0.5); o.copy(p); p.add(d); p.y -= 9.8 * h * h; const g = (0.25 + noise1(this.time * 0.55 + ri * 0.9 + i * 0.35, 4) * 1.5) * this.ragWind * 5 * h * h; p.x += W.x * g; p.z += W.z * g; p.addScaledVector(b, 1.6 * h * h * 9.8 * 0.35); d.copy(p).sub(a).normalize(); p.copy(a).addScaledVector(d, L); } if (p.y < 0.05) p.y = 0.05;
      d.copy(p).sub(a).normalize(); qb.setFromUnitVectors(b, d); qc.copy(qa).invert().multiply(qb).multiply(qa); k.quaternion.copy(qc); k.updateMatrix(); k.matrixWorld.multiplyMatrices(par.matrixWorld, k.matrix); } });
  }
  settle() { this.fresh = true; this.lanterns?.reset(); this.root.updateMatrixWorld(true); }
  void() { void smoothstep; void float; }
}
