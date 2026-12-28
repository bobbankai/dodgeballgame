// Something enormous. The body is sculpted, rigged and animated in Blender; here it gets its material, its weight in the
// world (rags and lanterns that swing, a head that finds you) and the moments the cutscenes ask of it.
import * as THREE from 'three/webgpu';
import { CelMaterial, Glow, OutlineMaterial, SCARS, Scars } from '../render/cel';
import { clearing } from '../render/peek';
import { G, tread } from '../render/globals';
import { movers } from '../render/motion';
import { addFolk } from '../world/lod';
import { noise } from '../render/noise';
import { Fn, cameraPosition, dot, float, mix, normalWorld, normalize, positionWorld, saturate, smoothstep, uniform, vec2, vec3, vec4, type N } from '../render/tsl';
import type { Glb } from '../core/assets';
import { clamp, damp, noise1, wrapPi } from '../core/math';
import { qdiff, qturn } from '../anim/rig';
import { Lanterns } from './lanterns';

const v = () => new THREE.Vector3(), a = v(), b = v(), c = v(), d = v(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3();
const D0 = new Float32Array(3), D1 = new Float32Array(3);
interface Rag { bones: THREE.Object3D[]; len: number[]; p: THREE.Vector3[]; o: THREE.Vector3[]; dir: THREE.Vector3[] }
export interface GiantOpts { name: string; scale?: number; neck?: string[]; eye?: string; heart?: string; ragWind?: number; outline?: number; /** small ones: eyes that are simply lit, not a ring round a dark sun */ dots?: boolean; /** big enough for cuts that stay open */ scars?: boolean }

export class Giant {
  root = new THREE.Group(); model: THREE.Group; name: string; mixer: THREE.AnimationMixer; clips: Record<string, THREE.AnimationClip> = {}; glow = new Glow(); act: THREE.AnimationAction | null = null; time = 0; speed = 1; info: any; scale: number;
  /** eyes and the thing in its chest */ eye = uniform(1) as N; eyeCol = uniform(new THREE.Color('#cfe6ff')) as N; heart = uniform(0.55) as N; heartCol = uniform(new THREE.Color('#9fc8ff')) as N;
  look: { at: THREE.Vector3 | null; w: number; speed: number; yaw: number; pitch: number } = { at: null, w: 1, speed: 1.6, yaw: 1.1, pitch: 0.8 }; private lw = 0; private ly = 0; private lp = 0; private neck: THREE.Object3D[]; rags: Rag[] = []; lanterns?: Lanterns; private hooves?: THREE.Object3D[][]; private fresh = true; private acc = 0; ragWind: number; freeze = false; meshes: THREE.Mesh[] = []; /** what it is made of, without eyes and heart */ skins: THREE.Mesh[] = []; ink: THREE.Mesh[] = []; onStep?: (foot: string, at: THREE.Vector3) => void; private lt = 0;
  constructor(public glb: Glb, o: GiantOpts) {
    this.name = this.root.name = o.name; this.model = glb.scene; this.root.add(this.model); this.scale = o.scale ?? 1; this.root.scale.setScalar(this.scale); this.ragWind = o.ragWind ?? 1; if (o.scars) this.glow.scars = new Scars(); this.info = {}; this.model.traverse((x: any) => { if (x.userData?.info) this.info = JSON.parse(x.userData.info); }); this.mixer = new THREE.AnimationMixer(this.model); for (const k of (glb as any).animations ?? []) this.clips[k.name] = k; this.neck = (o.neck ?? ['neck1', 'neck2', 'neck3', 'neck4', 'head']).map((n) => this.bone(n)).filter(Boolean);
    const lit = (u: N, col: N) => { const m = new THREE.NodeMaterial(); m.name = 'giant-glow'; m.lights = false; (m as any).fog = false; m.fragmentNode = Fn(() => { const V = normalize(cameraPosition.sub(positionWorld)), f = saturate(dot(normalize(normalWorld), V)), n = noise(vec2(positionWorld.x.add(positionWorld.z).mul(0.21), positionWorld.y.mul(0.25).sub(G.time.mul(0.12)))).r; const ring = smoothstep(0.30, 0.52, f).mul(float(1).sub(smoothstep(0.74, 0.86, f))), haze = smoothstep(0.0, 0.5, f).mul(0.35); if (o.dots) return vec4(mix(col, vec3(1), smoothstep(0.35, 0.8, f).mul(0.8)).mul(smoothstep(0.05, 0.6, f).mul(3.2)).mul(u).add(0.002), 1); return vec4(mix(col, vec3(1), ring.mul(0.55)).mul(ring.mul(n.mul(1.6).add(2.2)).add(haze.mul(float(1).sub(smoothstep(0.74, 0.86, f))))).mul(u).add(0.002), 1); })(); return m; };
    const ink: any[] = []; this.model.traverse((x: any) => {
      if (!x.isMesh) return; x.frustumCulled = false; x.castShadow = x.receiveShadow = true; this.meshes.push(x); const n: string = x.name;
      if (n.startsWith(o.eye ?? 'eyes')) { x.material = lit(this.eye, this.eyeCol); x.castShadow = false; } else if (n.startsWith(o.heart ?? 'heart')) { x.material = lit(this.heart, this.heartCol); x.castShadow = false; } else { this.skins.push(x); x.material = new CelMaterial({ kind: 'giant', vc: true, glow: this.glow, mask: clearing(), detail: 0.35, side: n.startsWith('rag') ? THREE.DoubleSide : THREE.FrontSide, rim: 1.15 }); } if (o.outline && !n.startsWith("rag") && x.geometry.attributes.color) ink.push(x);
    });
    for (const x of ink) { const m = x.clone(false); m.material = new OutlineMaterial({ glow: this.glow, width: o.outline, mask: clearing() }); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.name = x.name + '_ink'; m.bind(x.skeleton, x.bindMatrix); x.parent.add(m); this.ink.push(m); } movers(this.model); { const B = ['head', 'chest', 'hips', 'body'].map((n) => this.bone(n)).filter(Boolean), g = this.meshes[0]?.geometry; let hi = 1.7; for (const m of this.skins) { m.geometry.computeBoundingBox(); hi = Math.max(hi, m.geometry.boundingBox!.max.y - m.geometry.boundingBox!.min.y); } if (g && B.length) addFolk(this.meshes, B, Math.min(6, (hi / 1.7) * this.scale)); }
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
    const k = this.clips[name]; if (!k) { console.warn('giant: no clip', name); return null; } const n = this.mixer.clipAction(k), loop = o.loop ?? !!this.info.loops?.includes(name), f = o.fade ?? 0.4, at = o.at ?? (loop && f > 0 && this.seen ? this.match(k) : 0); this.act?.stop();
    n.reset(); n.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); n.clampWhenFinished = true; n.timeScale = o.speed ?? 1; n.time = at; n.enabled = true; n.setEffectiveWeight(1); n.play(); this.act = n; this.lt = n.time; this.carry = f; return n;
  }
  /** Nothing cross-fades. When the clip changes, how far each bone is from the new one, and how much faster it is going, is carried on top and melts away (as in anim/animator.ts) */
  private moving: THREE.Object3D[] = []; private raw!: Float32Array; private now!: Float32Array; private was!: Float32Array; private off!: Float32Array; private vel!: Float32Array; private carry = -1; private hl = 0.1; private seen = 0; private odt = 1 / 60; private live = false; private legs = new Map<THREE.AnimationClip, { i: number; w: number; f: any }[]>();
  private list() { const names = new Set<string>(); for (const c of Object.values(this.clips)) for (const t of c.tracks) names.add(t.name.slice(0, t.name.lastIndexOf('.'))); this.moving = [...names].map((n) => this.bone(n)).filter(Boolean); const n = this.moving.length; this.raw = new Float32Array(n * 7); this.now = new Float32Array(n * 7); this.was = new Float32Array(n * 7); this.off = new Float32Array(n * 6); this.vel = new Float32Array(n * 6); this.take(this.raw); this.now.set(this.raw); this.was.set(this.raw); }
  private take(a: Float32Array) { this.moving.forEach((b, i) => { b.quaternion.toArray(a, i * 7); b.position.toArray(a, i * 7 + 4); }); }
  private put(a: Float32Array) { this.moving.forEach((b, i) => { b.quaternion.fromArray(a, i * 7); b.position.fromArray(a, i * 7 + 4); }); }
  /** where in a cycle its legs are most like they are now */
  private match(k: THREE.AnimationClip) {
    let L = this.legs.get(k); if (!L) { L = []; for (const t of k.tracks) { const m = /^(.*)\.quaternion$/.exec(t.name); if (!m || !/^([fh][0-3][LR]|hips|chest)$/.test(m[1])) continue; const i = this.moving.findIndex((b) => b.name === m[1]); if (i >= 0) L.push({ i, w: /^[fh][01]/.test(m[1]) ? 1 : 0.5, f: (t as any).createInterpolant() }); } this.legs.set(k, L); } if (!L.length) return 0;
    let best = 1e9, at = 0; for (let c = 0; c < 24; c++) { const t = (c / 24) * k.duration; let e = 0; for (const x of L) { const r = x.f.evaluate(t), j = x.i * 7, d = Math.abs(r[0] * this.now[j] + r[1] * this.now[j + 1] + r[2] * this.now[j + 2] + r[3] * this.now[j + 3]); e += x.w * (1 - d); } if (e < best) { best = e; at = t; } } return at;
  }
  private blend(dt: number) {
    if (!this.moving.length) this.list(); const N = this.moving.length, raw = this.raw, now = this.now, was = this.was, off = this.off, vel = this.vel, step = dt * this.speed; if (this.carry < 0) this.put(raw); /* the mixer only writes what changed since it last looked, so it must find what it left; after a change of clip it has already put the bones back itself */
    if (this.carry >= 0) {
      if (this.carry < 0.001 || !this.seen) { off.fill(0); vel.fill(0); this.live = false; this.mixer.update(step); this.take(raw); }
      else {
        this.mixer.update(0); const z = new Float32Array(raw.length); this.take(z); this.put(z); this.mixer.update(step); this.take(raw); const h = Math.max(step, 1e-3), k = 1 / Math.max(this.odt, 1e-3); this.hl = Math.max(0.018, this.carry * 0.36); this.live = true;
        for (let i = 0; i < N; i++) { const j = i * 7, e = i * 6; qdiff(off, e, now, j, z, j); qdiff(D0, 0, now, j, was, j); qdiff(D1, 0, raw, j, z, j); for (let q = 0; q < 3; q++) { vel[e + q] = clamp(D0[q] * k - (step > 0 ? D1[q] / h : 0), -14, 14); off[e + 3 + q] = now[j + 4 + q] - z[j + 4 + q]; vel[e + 3 + q] = clamp((now[j + 4 + q] - was[j + 4 + q]) * k - (step > 0 ? (raw[j + 4 + q] - z[j + 4 + q]) / h : 0), -40, 40); } }
      }
      this.carry = -1;
    } else { this.mixer.update(step); this.take(raw); }
    was.set(now); now.set(raw);
    if (this.live) { const y = 1.3863 / this.hl, e = Math.exp(-y * dt); let m = 0; for (let i = 0; i < N * 6; i++) { const j = vel[i] + off[i] * y; off[i] = e * (off[i] + j * dt); vel[i] = e * (vel[i] - j * y * dt); m = Math.max(m, Math.abs(off[i])); } if (m < 0.0004) this.live = false; for (let i = 0; i < N; i++) { const j = i * 7, q = i * 6; qturn(now, j, off[q], off[q + 1], off[q + 2]); now[j + 4] += off[q + 3]; now[j + 5] += off[q + 4]; now[j + 6] += off[q + 5]; } }
    if (!this.seen) was.set(now); this.seen = 1; if (dt > 0) this.odt = dt; this.put(now);
  }
  /** seconds into the current clip, and how long it is */ get t() { return this.act?.time ?? 0; } get dur() { return this.act?.getClip().duration ?? 1; } get done() { return !this.act || (!this.act.isRunning() && this.act.time >= this.dur - 1e-3); } get clip() { return this.act?.getClip().name ?? ''; }
  private steps() { const ev = this.info.events?.[this.clip]; if (!ev || !this.onStep) return; const t = this.t, w = t < this.lt - 1e-4; for (const [k, foot] of ev) if (w ? k > this.lt || k <= t : k > this.lt && k <= t) this.onStep(foot, this.worldPos(this.bone(foot) ? foot : foot === 'surface' || foot === 'roar' ? 'head' : 'chest', v())); this.lt = t; }
  update(dt: number) {
    if (!this.freeze) { this.time += dt; this.blend(dt); this.steps(); } else if (this.seen) this.put(this.now); this.root.updateMatrixWorld(true); this.aim(dt); if (this.cuts.length) this.burn(dt); this.cloth(this.freeze ? 0 : dt); this.lanterns?.update(this.freeze ? 0 : dt, this.time);
    if (this.root.visible && this.root.parent) for (const [up, low] of (this.hooves ??= ['h', 'f'].flatMap((k) => ['L', 'R'].map((s) => [this.bone(k + 2 + s), this.bone(k + 3 + s)])).filter((q) => q[0] && q[1]))) { a.setFromMatrixPosition(up.matrixWorld); b.setFromMatrixPosition(low.matrixWorld); const n = a.distanceTo(b); tread(b.x, b.y - n * 0.1, b.z, n * 0.62); }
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
  /** a cut that stays open: at a point of the world, in the part that `bone` moves. `along` is the way the edge went, `out` is away from the body, `len` metres from end to end */
  scar(bone: string, p: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3, len = 2.4, o: { deep?: number; grow?: number; burn?: number } = {}) {
    const S = this.glow.scars, m = this.skins.find((x) => (x as any).isSkinnedMesh) as THREE.SkinnedMesh | undefined; if (!S || !m) return; const i = m.skeleton.bones.findIndex((b) => b.name === bone); if (i < 0) return; let k = this.cuts.length; if (k >= SCARS) { k = this.cuts.reduce((x, y, j) => (y.t > this.cuts[x].t ? j : x), 0); }
    const M = new THREE.Matrix4().multiplyMatrices(m.skeleton.bones[i].matrixWorld, m.skeleton.boneInverses[i]).multiply(m.bindMatrix).invert(), z = v().setFromMatrixColumn(M, 0).length(), P = p.clone().applyMatrix4(M), D = along.clone().normalize(), O = out.clone().addScaledVector(D, -out.dot(D)).normalize(), N = v().crossVectors(D, O).normalize(); for (const x of [D, O, N]) x.transformDirection(M);
    S.c.array[k].set(P.x, P.y, P.z, (len / 2) * z); S.d.array[k].set(D.x, D.y, D.z, 1); S.n.array[k].set(N.x, N.y, N.z, 0); S.o.array[k].set(O.x, O.y, O.z, (o.deep ?? 1.1) * z); this.cuts[k] = { t: 0, grow: o.grow ?? 0.07, burn: o.burn ?? 1, bone, rest: P, dir: D, half: (len / 2) * z }; S.count.value = this.cuts.length; this.burn(0);
  }
  /** the open cuts, oldest first; `blaze` (0..1) makes all of them burn as if just made, above 1 they are about to burst */ cuts: { t: number; grow: number; burn: number; bone: string; rest: THREE.Vector3; dir: THREE.Vector3; half: number }[] = []; blaze = 0;
  /** they close */ heal() { this.cuts = []; this.blaze = 0; if (this.glow.scars) this.glow.scars.count.value = 0; }
  /** a place along cut `i` in the world: u from -1 to 1 */
  cutAt(i: number, u: number, out = v()) { const k = this.cuts[i], m = this.skins.find((x) => (x as any).isSkinnedMesh) as THREE.SkinnedMesh, j = m.skeleton.bones.findIndex((b) => b.name === k.bone); return out.copy(k.rest).addScaledVector(k.dir, k.half * u).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[j]).applyMatrix4(m.skeleton.bones[j].matrixWorld); }
  private burn(dt: number) { const S = this.glow.scars; if (!S) return; this.cuts.forEach((k, i) => { k.t += dt; const h = k.burn * (0.24 + 0.34 * Math.exp(-k.t / 1.6) + 0.42 * Math.exp(-k.t / 0.16)) * (0.94 + 0.06 * Math.sin(k.t * 9 + i * 2)); S.d.array[i].w = Math.max(h, this.blaze); S.n.array[i].w = clamp(k.t / k.grow); }); }
  settle() { this.fresh = true; this.lanterns?.reset(); this.root.updateMatrixWorld(true); }
  void() { void smoothstep; void float; }
}
