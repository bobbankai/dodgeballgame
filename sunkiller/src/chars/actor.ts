// A character on stage: model, materials, ink line, animation, face, hair and cloth, with a simple surface for
// cutscenes and gameplay: place it, play something, tell it where to look, give its hands something to hold.
import * as THREE from 'three/webgpu';
import { CelMaterial, Glow, OutlineMaterial } from '../render/cel';
import { B, BONES, Body, Fk, NB, type Side } from '../anim/rig';
import { Animator, Loco, type PlayOpts } from '../anim/animator';
import { bakeMove, handRot, type Move } from '../anim/pose';
import { LIB, type Clip } from '../anim/clip';
import { Cloth, Springs } from '../anim/dynamics';
import { Face, type Emotion } from '../anim/face';
import type { Glb } from '../core/assets';
import { clamp, damp, rad } from '../core/math';

export interface ActorOpts { name: string; glow?: Glow; walk?: boolean; outline?: number; scale?: number; mats?: Partial<Record<'body' | 'face' | 'hair', any>>; shadow?: boolean }
export interface HandGoal { pos: THREE.Vector3; rot?: THREE.Quaternion; w: number; /** world space */ world?: boolean; pole?: THREE.Vector3 }
const v = () => new THREE.Vector3(), V0 = v(), V1 = v(), V2 = v(), V3 = v(), F = new THREE.Vector3(0, 0, 1), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m0 = new THREE.Matrix4();
const cache = new WeakMap<Move, Map<string, Clip>>();

export class Actor {
  root = new THREE.Group(); model: THREE.Group; name: string; body: Body; fk: Fk; anim: Animator; loco = new Loco(); bones: THREE.Object3D[]; face?: Face; hair?: Springs; cloths: Cloth[] = []; clothMeshes: THREE.Mesh[] = []; glow: Glow; ink: THREE.Mesh[] = []; skins: THREE.Mesh[] = []; time = 0;
  /** where to look (world), how much, and how strongly the body joins in */ look: { at: THREE.Vector3 | null; w: number; chest: number; speed: number } = { at: null, w: 1, chest: 0.18, speed: 7 }; private lw = 0; private ld = new THREE.Vector3(0, 0, 1);
  hands: Partial<Record<Side, HandGoal>> = {}; lean = { pitch: 0, roll: 0, twist: 0 }; crouch = 0; ground?: (x: number, z: number) => number; footW = 0; private fo = { L: 0, R: 0, hip: 0 }; breath = 1; freeze = false; props: Record<string, THREE.Object3D> = {}; sizeKey: string;
  constructor(public glb: Glb, o: ActorOpts) {
    this.name = this.root.name = o.name; this.glow = o.glow ?? new Glow(); this.model = glb.scene; this.root.add(this.model); if (o.scale) this.root.scale.setScalar(o.scale); this.model.updateMatrixWorld(true); const find = (n: string) => this.model.getObjectByName(n); this.bones = BONES.map((b) => find(b)!); this.root.scale.setScalar(1); this.root.updateMatrixWorld(true); this.body = Body.from(find); if (o.scale) this.root.scale.setScalar(o.scale); this.fk = new Fk(this.body); this.anim = new Animator(this.body); if (o.walk !== false) this.anim.loco = this.loco; this.sizeKey = this.body.hipH.toFixed(3);
    const T = glb.textures, add: any[] = []; this.model.traverse((x: any) => {
      if (!x.isMesh) return; x.frustumCulled = false; x.castShadow = x.receiveShadow = o.shadow !== false; const n = x.name, g = this.glow; this.skins.push(x);
      if (n.startsWith('body')) { x.material = new CelMaterial({ kind: 'char', map: T.body, emi: T.body_emi, glow: g, alphaTest: 0.5, ...o.mats?.body }); add.push(x); } else if (n === 'face') { x.material = new CelMaterial({ kind: 'face', map: T.face, emi: T.face_emi, glow: g, ...o.mats?.face }); add.push(x); }
      else if (n === 'face_overlay') { x.material = new CelMaterial({ kind: 'overlay', map: T.overlay, glow: g }); x.castShadow = false; x.renderOrder = 2; } else if (n === 'hair') { x.material = new CelMaterial({ kind: 'hair', map: T.hair, glow: g, alphaTest: 0.5, ...o.mats?.hair }); add.push(x); }
    });
    if (o.outline !== 0) for (const x of add) { const m = x.clone(false); m.material = new OutlineMaterial({ map: x.material.o.map, glow: this.glow, width: o.outline ?? 1.5 }); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.name = x.name + '_ink'; if (m.isSkinnedMesh) m.bind(x.skeleton, x.bindMatrix); m.morphTargetInfluences = x.morphTargetInfluences; m.morphTargetDictionary = x.morphTargetDictionary; x.parent.add(m); this.ink.push(m); }
    if (this.skins.some((x) => x.morphTargetDictionary)) this.face = new Face(this.model, [find('eyeL'), find('eyeR')]); if (glb.extras.chains?.length) this.hair = new Springs(this.model, glb.extras);
  }
  bone(n: string) { return this.model.getObjectByName(n)!; }
  get pos() { return this.root.position; } get yaw() { return this.root.rotation.y; } set yaw(a: number) { this.root.rotation.y = a; }
  at(x: number, y: number, z: number, yawDeg?: number) { this.root.position.set(x, y, z); if (yawDeg !== undefined) this.root.rotation.y = rad(yawDeg); return this; }
  worldPos(n: string, out = v(), o?: THREE.Vector3) { const b = this.bone(n); b.updateWorldMatrix(true, false); return o ? out.copy(o).applyMatrix4(b.matrixWorld) : out.setFromMatrixPosition(b.matrixWorld); }
  /** bake a move for these proportions (once) */
  clip(m: Move | Clip | string, name = 'move'): Clip { if (typeof m === 'string') { const c = LIB[m]; if (!c) throw new Error('no clip ' + m); return c; } if (!('keys' in m)) return m; let c = cache.get(m); if (!c) cache.set(m, (c = new Map())); let k = c.get(this.sizeKey); if (!k) c.set(this.sizeKey, (k = bakeMove(m, this.body, name))); return k; }
  play(m: Move | Clip | string, o?: PlayOpts) { return this.anim.play(this.clip(m), o); }
  feel(e: Emotion, amt = 1, time = 0.35) { this.face?.set(e, amt, time); }
  /** settle hair and cloth after a teleport or a cut */
  settle() { this.hair?.reset(); for (const c of this.cloths) c.reset(); this.ld.set(0, 0, 0); this.fo.L = this.fo.R = this.fo.hip = 0; }
  addCloth(c: Cloth, mat: THREE.Material, ink?: number, bias = 0) { const m = new THREE.Mesh(c.geo, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.cloths.push(c); this.clothMeshes.push(m); if (ink) { const k = new THREE.Mesh(c.geo, new OutlineMaterial({ glow: this.glow, width: ink, color: '#1a1208', bias })); k.frustumCulled = false; m.add(k); } return m; }
  show(on: boolean) { this.root.visible = on; for (const m of this.clothMeshes) m.visible = on; }
  addTo(s: THREE.Object3D) { s.add(this.root); for (const m of this.clothMeshes) s.add(m); return this; }
  remove() { this.root.removeFromParent(); for (const m of this.clothMeshes) m.removeFromParent(); }

  update(dt: number) {
    if (this.freeze) dt = 0; this.time += dt; const P = this.anim.update(dt), fk = this.fk, q = P.q, t = this.time; const rotBone = (i: number, r: THREE.Quaternion) => { q0.fromArray(q as any, i * 4); r.multiply(q0).toArray(q as any, i * 4); }; // local, applied in the parent's frame
    const br = Math.sin(t * 1.75) * 0.011 * this.breath; q1.setFromAxisAngle(V0.set(1, 0, 0), -br); rotBone(B.chest, q1); q1.setFromAxisAngle(V0.set(1, 0, 0), br * 0.8); rotBone(B.neck, q1); for (const s of ['L', 'R'] as Side[]) { q1.setFromAxisAngle(V0.set(0, 0, 1), (s === 'L' ? 1 : -1) * br * 0.9); rotBone(B['shoulder' + s], q1); }
    if (this.lean.pitch || this.lean.roll || this.lean.twist) { const e = new THREE.Euler(this.lean.pitch, 0, -this.lean.roll, 'YXZ'); q1.setFromEuler(e); rotBone(0, q1); q1.setFromAxisAngle(V0.set(0, 1, 0), this.lean.twist * 0.5); rotBone(B.spine, q1); }
    P.p.y -= this.crouch; fk.run(P);
    // eyes, then head, then shoulders turn toward what matters
    const lk = this.look; this.lw = damp(this.lw, lk.at ? lk.w : 0, 5, dt || 0); let gx = 0, gy = 0;
    if (lk.at && this.lw > 0.01) {
      this.root.updateMatrixWorld(); m0.copy(this.root.matrixWorld).invert(); fk.pos('head', V1); V1.y += 0.07 * (this.body.hipH / 1.04); V0.copy(lk.at).applyMatrix4(m0).sub(V1).normalize(); fk.rot('upperChest', q1); V2.copy(V0).applyQuaternion(q2.copy(q1).invert()); // relative to the chest
      const yaw = clamp(Math.atan2(V2.x, V2.z), -1.25, 1.25), pit = clamp(Math.asin(clamp(V2.y, -1, 1)), -0.62, 0.7); V2.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)).applyQuaternion(q1); if (this.ld.lengthSq() < 0.5) this.ld.copy(V2); this.ld.lerp(V2, 1 - Math.exp(-lk.speed * dt)).normalize();
      const turn = (i: number, k: number) => { fk.rot(i, q1); V3.copy(F).applyQuaternion(fk.rot('head', q2)); q0.setFromUnitVectors(V3, this.ld); q2.identity().slerp(q0, k * this.lw); q2.multiply(q1); fk.setWorld(P, i, q2); fk.run(P, i, 6); }; if (lk.chest) turn(B.upperChest, lk.chest); turn(B.neck, 0.45); turn(B.head, 0.92); fk.run(P, B.shoulderL);
      fk.rot('head', q1); V3.copy(V0).applyQuaternion(q1.invert()); gx = (clamp(Math.atan2(V3.x, V3.z), -0.6, 0.6) * 57.3) * this.lw; gy = (-Math.asin(clamp(V3.y, -1, 1)) * 57.3) * this.lw;
    }
    // feet on uneven ground
    if (this.ground && this.footW > 0.01) this.plant(dt);
    // hands that hold something
    for (const s of ['L', 'R'] as Side[]) { const h = this.hands[s]; if (!h || h.w < 0.005) continue; V0.copy(h.pos); if (h.rot) q1.copy(h.rot); if (h.world) { m0.copy(this.root.matrixWorld).invert(); V0.applyMatrix4(m0); if (h.rot) q1.premultiply(this.root.getWorldQuaternion(q2).invert()); } fk.pos('hand' + s, V1); fk.rot('hand' + s, q2); const g = s === 'L' ? 1 : -1; V1.lerp(V0, h.w); if (h.rot) q2.slerp(q1, h.w); V2.copy(h.pole ?? V2.set(0.45 * g, -1, -0.6)); fk.rot('upperChest', q0); V2.applyQuaternion(q0); fk.arm(P, s, V1.clone(), V2.clone(), q2.clone()); }
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.fromArray(q as any, i * 4); this.bones[0].position.copy(P.p); if (this.bones[0].parent && (this.bones[0].parent as any).isBone) this.bones[0].position.sub(this.bones[0].parent.position); this.root.updateMatrixWorld(true);
    if (!this.freeze) { this.hair?.update(dt, t); for (const c of this.cloths) c.update(dt, t); } if (this.face) { this.face.gaze.set(gx, gy); this.face.update(dt, t); }
  }
  private plant(dt: number) {
    const P = this.anim.pose, fk = this.fk, g = this.ground!, y0 = this.root.position.y, want: Record<string, number> = {}; let lo = 0; for (const s of ['L', 'R'] as Side[]) { fk.pos('foot' + s, V0); V1.copy(V0).applyMatrix4(this.root.matrixWorld); const o = clamp(g(V1.x, V1.z) - y0, -0.45, 0.45), up = clamp(1 - (V0.y - this.body.ankle) / 0.35); want[s] = o * up; lo = Math.min(lo, want[s]); }
    this.fo.hip = damp(this.fo.hip, lo * this.footW, 12, dt); P.p.y += this.fo.hip; fk.run(P);
    for (const s of ['L', 'R'] as Side[]) { this.fo[s] = damp(this.fo[s], want[s] * this.footW, 16, dt); if (Math.abs(this.fo[s] - this.fo.hip) < 0.002) continue; fk.pos('foot' + s, V0); fk.rot('foot' + s, q1); V0.y += this.fo[s] - this.fo.hip; fk.rot('lowerLeg' + s, q2); V1.set(0, 0.05, 1).applyQuaternion(fk.rot('upperLeg' + s, q2)); fk.leg(P, s, V0.clone(), V1.clone(), q1.clone()); fk.run(P, B['toes' + s], B['toes' + s] + 1); }
  }
  /** a hand held somewhere, written like a pose key: position in character space and 'fingers/palm' */
  hold(s: Side, pos: THREE.Vector3 | null, orient?: string, w = 1) { if (!pos) { delete this.hands[s]; return; } this.hands[s] = { pos, rot: orient ? handRot(orient, s, new THREE.Quaternion()) : undefined, w }; }
}
