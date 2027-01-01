// A character on stage: model, materials, ink line, animation, face, hair and cloth, with a simple surface for
// cutscenes and gameplay: place it, play something, tell it where to look, give its hands something to hold.
import * as THREE from 'three/webgpu';
import { CelMaterial, Glow, OutlineMaterial, before } from '../render/cel';
import { lens, tread } from '../render/globals';
import { movers } from '../render/motion';
import { addFolk } from '../world/lod';
import { float, texture, uv } from '../render/tsl';
import { B, BONES, Body, Fk, NB, type Side } from '../anim/rig';
import { Animator, Loco, type PlayOpts } from '../anim/animator';
import { bakeMove, handRot, setFingers, fingersOf, type Move } from '../anim/pose';
import { LIB, type Clip } from '../anim/clip';
import { Cloth, Springs } from '../anim/dynamics';
import { Face, type Emotion } from '../anim/face';
import { Feet } from '../anim/feet';
import type { Glb } from '../core/assets';
import type { Ride } from './ride';
import { clamp, damp, noise1, rad, wrapPi } from '../core/math';

export interface ActorOpts { name: string; glow?: Glow; walk?: boolean; outline?: number; scale?: number; mats?: Partial<Record<'body' | 'face' | 'hair', any>>; shadow?: boolean }
export interface HandGoal { pos: THREE.Vector3; rot?: THREE.Quaternion; w: number; /** world space */ world?: boolean; pole?: THREE.Vector3; /** a finger preset to close round it with */ fingers?: string }
const v = () => new THREE.Vector3(), V0 = v(), V1 = v(), V2 = v(), V3 = v(), F = new THREE.Vector3(0, 0, 1), UPV = new THREE.Vector3(0, 1, 0), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), E0 = new THREE.Euler();
const FP: Record<Side, THREE.Vector3> = { L: v(), R: v() }, FR: Record<Side, THREE.Quaternion> = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
/** how something long lies in a closed hand (cast.ts `hold`): a point of it, and which way it runs, in the hand's own space */
const GRIP: Record<Side, THREE.Vector3> = { L: new THREE.Vector3(0.078, -0.028, 0.012), R: new THREE.Vector3(-0.078, -0.028, 0.012) }, ALONG: Record<Side, THREE.Vector3> = { L: new THREE.Vector3(Math.sin(0.42), 0, Math.cos(0.42)), R: new THREE.Vector3(-Math.sin(0.42), 0, Math.cos(0.42)) };
const cache = new WeakMap<Move, Map<string, Clip>>();
/** which way the strands run, from root to tip: the pictures of the hair are laid along them. The shader lets the light lie across it */
function combed(g: THREE.BufferGeometry) {
  if (g.attributes.tangent) return; const P = g.attributes.position, U = g.attributes.uv, I = g.index!, n = P.count, A = new Float32Array(n * 3), out = new Int8Array(n * 4), a = v(), b = v(), c = v();
  for (let i = 0, m = g.userData.runs?.[0][1] ?? I.count; i < m; i += 3) { const x = I.getX(i), y = I.getX(i + 1), z = I.getX(i + 2); a.fromBufferAttribute(P as any, x); b.fromBufferAttribute(P as any, y).sub(a); c.fromBufferAttribute(P as any, z).sub(a); const u1 = U.getX(y) - U.getX(x), u2 = U.getX(z) - U.getX(x), d = u1 * (U.getY(z) - U.getY(x)) - u2 * (U.getY(y) - U.getY(x)); if (Math.abs(d) < 1e-9) continue; const ar = b.x * b.x + b.y * b.y + b.z * b.z; c.multiplyScalar(u1).addScaledVector(b, -u2).multiplyScalar(Math.sign(d)).normalize().multiplyScalar(Math.sqrt(ar)); for (const k of [x, y, z]) { A[k * 3] += c.x; A[k * 3 + 1] += c.y; A[k * 3 + 2] += c.z; } }
  for (let i = 0; i < n; i++) { const x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2], l = Math.hypot(x, y, z); if (l < 1e-9) out[i * 4 + 1] = -127; else { out[i * 4] = Math.round((x / l) * 127); out[i * 4 + 1] = Math.round((y / l) * 127); out[i * 4 + 2] = Math.round((z / l) * 127); } out[i * 4 + 3] = 127; } g.setAttribute('tangent', new THREE.BufferAttribute(out, 4, true));
}

export class Actor {
  root = new THREE.Group(); model: THREE.Group; name: string; body: Body; fk: Fk; anim: Animator; loco = new Loco(); bones: THREE.Object3D[]; face?: Face; hair?: Springs; cloths: Cloth[] = []; clothMeshes: THREE.Mesh[] = []; glow: Glow; ink: THREE.Mesh[] = []; skins: THREE.Mesh[] = []; time = 0;
  /** where to look (world), how much, and how strongly the body joins in */ look: { at: THREE.Vector3 | null; w: number; chest: number; speed: number } = { at: null, w: 1, chest: 0.18, speed: 7 }; private lw = 0; private ld = new THREE.Vector3(0, 0, 1);
  /** bent under a weight, radians */ stoop = 0; /** 0 when his hair should hide his eyes after all */ parted = 1; hands: Partial<Record<Side, HandGoal>> = {}; /** the left hand takes hold of what is in the right: how far along it, metres from the right hand toward its point (null: wherever it comes nearest), and how firmly. Worked out after the right hand is where it will be */ both: { at: number | null; w: number; s?: number } | null = null; lean = { pitch: 0, roll: 0, twist: 0 }; /** the whole body tipped over its feet, radians: x toward its left, y ahead. Weight thrown into a start, a turn, a stop */ tilt = new THREE.Vector2(); /** metres the pelvis sinks over feet that stay down */ crouch = 0; /** the ground speed the feet should believe in this frame, m/s (when something other than the clip drives the body) */ meant = -1; ground?: (x: number, z: number, y?: number) => number; feet: Feet; breath = 1; /** how much small life is added when nothing else moves, 0 = none */ alive = 1; /** 0 at ease .. 1 ready for a fight: quicker breath, weight on the balls of the feet */ alert = 0; private lifeK = 0; private seed = Math.random() * 50; private bt = Math.random() * 6; freeze = false; props: Record<string, THREE.Object3D> = {}; sizeKey: string;
  constructor(public glb: Glb, o: ActorOpts) {
    this.name = this.root.name = o.name; this.glow = o.glow ?? new Glow(); this.model = glb.scene; this.root.add(this.model); if (o.scale) this.root.scale.setScalar(o.scale); this.model.updateMatrixWorld(true); const find = (n: string) => this.model.getObjectByName(n); this.bones = BONES.map((b) => find(b)!); this.root.scale.setScalar(1); this.root.updateMatrixWorld(true); this.body = Body.from(find); if (o.scale) this.root.scale.setScalar(o.scale); this.fk = new Fk(this.body); this.feet = new Feet(this.body); this.anim = new Animator(this.body); this.loco.body = this.body; if (o.walk !== false) this.anim.loco = this.loco; this.sizeKey = this.body.hipH.toFixed(3);
    for (const s of ['L', 'R']) { const t = find('twist' + s), h = find('hand' + s); if (t && h) this.twist.push([t, h, h.position.clone().normalize()]); }
    const T = glb.textures, add: any[] = []; this.model.traverse((x: any) => {
      if (!x.isMesh) return; x.frustumCulled = false; x.castShadow = x.receiveShadow = o.shadow !== false; const n = x.name, g = this.glow; this.skins.push(x);
      if (n.startsWith('body')) { x.material = new CelMaterial({ kind: 'char', map: T.body, emi: T.body_emi, glow: g, alphaTest: 0.5, inner: true, ...o.mats?.body }); add.push(x); } else if (n === 'face') { x.material = new CelMaterial({ kind: 'face', map: T.face, emi: T.face_emi, glow: g, inner: true, ...o.mats?.face }); add.push(x); }
      else if (n === 'face_overlay') { x.material = new CelMaterial({ kind: 'overlay', map: T.overlay, glow: g }); x.castShadow = false; x.renderOrder = 2; } else if (n === 'hair') { combed(x.geometry); x.material = new CelMaterial({ kind: 'hair', map: T.hair, glow: g, alphaTest: 0.5, inner: true, mask: before(g).lessThan(0.02), ...o.mats?.hair }); add.push(x); }
    });
    if (o.outline !== 0) for (const x of add) { const m = x.clone(false); m.material = new OutlineMaterial({ map: x.material.o.map, glow: this.glow, width: o.outline ?? 1.5, mask: x.name === 'hair' ? before(this.glow).lessThan(0.02) : undefined }); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.name = x.name + '_ink'; if (m.isSkinnedMesh) m.bind(x.skeleton, x.bindMatrix); m.morphTargetInfluences = x.morphTargetInfluences; m.morphTargetDictionary = x.morphTargetDictionary; x.parent.add(m); this.ink.push(m); }
    if (this.skins.some((x) => x.morphTargetDictionary)) this.face = new Face(this.model, [find('eyeL'), find('eyeR')]); this.portrait(find('eyeL'), find('eyeR'), o); if (glb.extras.chains?.length) this.hair = new Springs(this.model, glb.extras); movers(this.root); addFolk(this.skins, [this.bone('head'), this.bone('hips'), this.bone('handL'), this.bone('handR')].filter(Boolean), Math.max(0.7, this.body.hipH / 0.95), () => [...this.skins, ...this.ink, ...this.glass, ...this.clothMeshes]);
  }
  /** the strands in front of the eyes, drawn once more as glass (close-ups only) */ glass: THREE.Mesh[] = []; private eyeB: THREE.Object3D[] = [];
  /** what a drawn face needs: light that turns on it like on an egg, not on every bump, and eyes that are never lost behind the fringe */
  private portrait(L: THREE.Object3D | undefined, R: THREE.Object3D | undefined, o: ActorOpts) {
    if (!L || !R) return; this.eyeB = [L, R]; const f = this.skins.find((x) => x.name === 'face'), h = this.skins.find((x) => x.name === 'hair'), a = v().setFromMatrixPosition(L.matrixWorld).add(v().setFromMatrixPosition(R.matrixWorld)).multiplyScalar(0.5 / (o.scale ?? 1));
    if (f && !f.geometry.userData.egg) { const G0 = f.geometry, P = G0.attributes.position, N0 = G0.attributes.normal, D = G0.attributes.color, n = P.count, out = new Float32Array(n * 3); let w = 0; for (let i = 0; i < n; i++) if (D.getZ(i) > 0.5 && P.getY(i) > a.y - 0.03) w = Math.max(w, Math.abs(P.getX(i))); const c = new THREE.Vector3(0, a.y - w * 0.25, a.z - w * 0.95), p = v(), q = v(); for (let i = 0; i < n; i++) { q.fromBufferAttribute(N0 as any, i); if (D.getZ(i) > 0.5) { p.fromBufferAttribute(P as any, i).sub(c); p.y *= 0.38; p.normalize(); q.lerp(p, 0.76).normalize(); } q.toArray(out, i * 3); } G0.setAttribute('normal', new THREE.BufferAttribute(out, 3)); G0.userData.egg = true; }
    if (f) { const P = f.geometry.attributes.position, U = f.geometry.attributes.uv; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let i = 0; i < P.count; i++) if (P.getX(i) > 0 && U.getX(i) > 0.5 && U.getY(i) < 0.5) { x0 = Math.min(x0, P.getX(i)); x1 = Math.max(x1, P.getX(i)); y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); } if (x1 > x0) this.glow.eyeAt.value.set((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0 + y1 - y0) / 4); }
    if (h) { const T = this.glb.textures.hair, zone = before(this.glow).greaterThanEqual(0.02).and(texture(T, uv()).a.greaterThan(0.5)), pre = new THREE.NodeMaterial(), m = new CelMaterial({ kind: 'hair', map: T, glow: this.glow, transparent: true, mask: zone }); pre.name = 'glass-depth'; pre.lights = false; (pre as any).fog = false; pre.colorWrite = false; pre.transparent = true; pre.depthWrite = true; pre.polygonOffset = true; pre.polygonOffsetFactor = 1; pre.polygonOffsetUnits = 2; (pre as any).maskNode = zone; m.depthWrite = true; (m as any).opacityNode = float(1).sub(before(this.glow).mul(0.60));
      for (const [mt, ro] of [[pre, 2.4], [m, 2.6]] as const) { const x = h.clone(false) as THREE.SkinnedMesh; x.material = mt; x.castShadow = false; x.frustumCulled = false; x.renderOrder = ro; x.visible = false; x.name = 'hair_glass'; if ((x as any).isSkinnedMesh) x.bind((h as THREE.SkinnedMesh).skeleton, (h as THREE.SkinnedMesh).bindMatrix); h.parent!.add(x); this.glass.push(x); } }
  }
  private see() { const g = this.glow, [L, R] = this.eyeB; if (!L) return; L.updateWorldMatrix(true, false); R.updateWorldMatrix(true, false); g.eyeL.value.setFromMatrixPosition(L.matrixWorld); g.eyeR.value.setFromMatrixPosition(R.matrixWorld); const c = lens.p, x = g.eyeL.value; let on = false; if (c && this.glass.length && g.spirit.value < 0.01 && g.dissolve.value < 0.01) { const dx = c.x - x.x, dy = c.y - x.y, dz = c.z - x.z, d = Math.hypot(dx, dy, dz); if (d < 3.4) { // open while the eye can see us: the near one until we stand at his ear, the far one until the nose is in the way
      const f = this.front(dx / d, dy / d, dz / d), e = this.bone('head').matrixWorld.elements, s = (e[0] * dx + e[1] * dy + e[2] * dz) / d / (Math.hypot(e[0], e[1], e[2]) || 1), w = (k: number) => { const u = clamp((0.991 * f + 0.131 * k * s - 0.334) / 0.246); return u * u * (3 - 2 * u); }; g.veil.value.set(w(1) * this.parted, w(-1) * this.parted); on = g.veil.value.x > 0.01 || g.veil.value.y > 0.01; } } if (!on) g.veil.value.set(0, 0); for (const m of this.glass) m.visible = on; }
  private front(x: number, y: number, z: number) { const e = this.bone('head').matrixWorld.elements, l = Math.hypot(e[8], e[9], e[10]) || 1; return (e[8] * x + e[9] * y + e[10] * z) / l; }
  /** someone on his back */ ride?: Ride; /** whose back she is on */ under?: Ride;
  bone(n: string) { return this.model.getObjectByName(n)!; }
  /** a joint half way down each forearm that shares the wrist's turning, as the two bones there do: [joint, hand, along the arm] */ private twist: [THREE.Object3D, THREE.Object3D, THREE.Vector3][] = [];
  get pos() { return this.root.position; } get yaw() { return this.root.rotation.y; } set yaw(a: number) { this.root.rotation.y = a; }
  at(x: number, y: number, z: number, yawDeg?: number) { this.root.position.set(x, y, z); if (yawDeg !== undefined) this.root.rotation.y = rad(yawDeg); return this; }
  worldPos(n: string, out = v(), o?: THREE.Vector3) { const b = this.bone(n); b.updateWorldMatrix(true, false); return o ? out.copy(o).applyMatrix4(b.matrixWorld) : out.setFromMatrixPosition(b.matrixWorld); }
  /** bake a move for these proportions (once) */
  clip(m: Move | Clip | string, name = 'move'): Clip { if (typeof m === 'string') { const c = LIB[m]; if (!c) throw new Error('no clip ' + m); return c; } if (!('keys' in m)) return m; let c = cache.get(m); if (!c) cache.set(m, (c = new Map())); let k = c.get(this.sizeKey); if (!k) c.set(this.sizeKey, (k = bakeMove(m, this.body, name))); return k; }
  play(m: Move | Clip | string, o?: PlayOpts) { return this.anim.play(this.clip(m), o); }
  /** light goes in here (a bone, as the body was modelled) and has run this far, metres */ pour(bone: string, r: number, k = 1) { const i = B[bone] * 3, R = this.body.rest; this.glow.pour.value.set(R[i], R[i + 1], R[i + 2], r); this.glow.pourK.value = k; }
  feel(e: Emotion, amt = 1, time = 0.35) { this.face?.set(e, amt, time); }
  /** settle hair and cloth after a teleport or a cut */
  settle() { this.hair?.reset(); for (const c of this.cloths) c.reset(); this.ld.set(0, 0, 0); this.feet.reset(); }
  addCloth(c: Cloth, mat: THREE.Material, ink?: number, bias = 0) { const m = new THREE.Mesh(c.geo, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; movers(m); this.cloths.push(c); this.clothMeshes.push(m); if (ink) for (const flip of [false, true]) { const k = new THREE.Mesh(c.geo, new OutlineMaterial({ glow: this.glow, width: ink, color: '#1a1208', bias, flip })); k.frustumCulled = false; k.name = 'cloth_ink'; m.add(k); } return m; }
  show(on: boolean) { this.root.visible = on; for (const m of this.clothMeshes) m.visible = on; }
  addTo(s: THREE.Object3D) { s.add(this.root); for (const m of this.clothMeshes) s.add(m); return this; }
  remove() { this.root.removeFromParent(); for (const m of this.clothMeshes) m.removeFromParent(); }

  update(dt: number, by?: Ride) {
    if (this.under && by !== this.under) return; if (this.freeze) dt = 0; this.time += dt; const P = this.anim.update(dt), fk = this.fk, q = P.q, t = this.time; const rotBone = (i: number, r: THREE.Quaternion) => { q0.fromArray(q as any, i * 4); r.multiply(q0).toArray(q as any, i * 4); }; // local, applied in the parent's frame
    // nobody stands like a statue: weight drifts from foot to foot (the feet stay put), the chest fills, the head is never quite still
    const H = this.body.hipH, top = this.anim.top, ease = top ? (top.done ? 1 : 0.35) : 1 - clamp(this.loco.speed / (0.6 * H)); this.lifeK = damp(this.lifeK, ease * this.alive, 4, dt); const al = this.alert, k = this.lifeK, n = (f: number, o: number) => noise1(t * f + this.seed + o); this.bt += dt * (1.55 + 1.5 * al);
    const br = (Math.sin(this.bt) + 0.25 * Math.sin(this.bt * 2 + 0.6)) * (0.011 + 0.010 * k + 0.006 * al) * this.breath, turn3 = (i: number, x: number, y: number, z: number) => { q1.setFromEuler(E0.set(x, y, z, 'YXZ')); rotBone(i, q1); };
    if (k > 0.01) {
      const sx = clamp(0.75 * Math.sin(t * 0.62 + this.seed) + 0.7 * n(0.27, 3), -1, 1) * k, tw = n(0.21, 17) * k, bob = al * k * Math.sin(this.bt * 2 * 0.98); P.p.x += sx * 0.018 * H; P.p.z += n(0.31, 9) * 0.009 * H * k; P.p.y -= (0.004 * Math.abs(sx) + 0.007 * (al * k + bob)) * H;
      turn3(0, al * k * 0.012 * Math.sin(this.bt), tw * 0.03, -sx * 0.022); turn3(B.spine, 0, -tw * 0.022, sx * 0.026); turn3(B.upperChest, n(0.37, 23) * 0.010 * k, n(0.29, 31) * 0.016 * k, sx * 0.010); turn3(B.head, n(0.43, 41) * 0.022 * k, n(0.35, 47) * 0.034 * k, n(0.3, 53) * 0.016 * k);
      for (const s of ['L', 'R'] as Side[]) { const g = s === 'L' ? 1 : -1; turn3(B['upperArm' + s], n(0.41, 61 + g) * 0.022 * k, 0, (n(0.33, 67 + g) * 0.014 - Math.sin(this.bt - 0.5) * 0.012 * g) * k); turn3(B['lowerArm' + s], n(0.47, 71 + g) * 0.016 * k, n(0.39, 73 + g) * 0.03 * k, 0); turn3(B['hand' + s], n(0.6, 79 + g) * 0.03 * k, 0, n(0.52, 83 + g) * 0.035 * k); }
    }
    q1.setFromAxisAngle(V0.set(1, 0, 0), -br); rotBone(B.chest, q1); q1.setFromAxisAngle(V0.set(1, 0, 0), br * 0.8); rotBone(B.neck, q1); for (const s of ['L', 'R'] as Side[]) { q1.setFromAxisAngle(V0.set(0, 0, 1), (s === 'L' ? 1 : -1) * (br * 0.9 + 0.004)); rotBone(B['shoulder' + s], q1); }
    const tl = Math.hypot(this.tilt.x, this.tilt.y);
    if (tl > 0.003 || this.crouch > 0.001) { // tip everything about the ground between the feet; the soles stay as they were
      fk.run(P); for (const s of ['L', 'R'] as Side[]) { fk.pos('foot' + s, FP[s]); fk.rot('foot' + s, FR[s]); } if (tl > 0.003) q1.setFromAxisAngle(V0.set(this.tilt.y / tl, 0, -this.tilt.x / tl), tl); else q1.identity(); P.p.applyQuaternion(q1); q3.copy(q1); rotBone(0, q1); q1.copy(q3); P.p.y -= this.crouch; fk.run(P); let need = 0; const L = (this.body.legU.L + this.body.legL.L) * 0.994;
      for (const s of ['L', 'R'] as Side[]) { const y = FP[s].y, air = clamp((y - this.body.ankle) / (0.25 * this.body.hipH)); FP[s].applyQuaternion(q1).y = y; q2.identity().slerp(q1, 0.35 + 0.65 * air); FR[s].premultiply(q2); fk.pos('upperLeg' + s, V1); const f = Math.hypot(FP[s].x - V1.x, FP[s].z - V1.z); if (f < L) need = Math.max(need, (V1.y - FP[s].y - Math.sqrt(L * L - f * f)) * clamp(1.15 - air * 2.6)); }
      P.p.y -= Math.min(need, 0.11 * this.body.hipH); fk.run(P); for (const s of ['L', 'R'] as Side[]) { fk.moveLeg(P, s, FP[s], FR[s]); fk.bone(P, B['toes' + s]); }
    }
    if (this.lean.pitch || this.lean.roll || this.lean.twist || this.stoop) { const e = new THREE.Euler(this.lean.pitch + this.stoop, 0, -this.lean.roll, 'YXZ'); q1.setFromEuler(e); rotBone(0, q1); q1.setFromAxisAngle(V0.set(0, 1, 0), this.lean.twist * 0.5); rotBone(B.spine, q1); }
    fk.run(P);
    // eyes, then head, then shoulders turn toward what matters
    const lk = this.look; this.lw = damp(this.lw, lk.at ? lk.w : 0, 5, dt || 0); let gx = 0, gy = 0;
    if (lk.at && this.lw > 0.01) {
      this.root.updateMatrixWorld(); m0.copy(this.root.matrixWorld).invert(); fk.pos('head', V1); V1.y += 0.07 * (this.body.hipH / 1.04); V0.copy(lk.at).applyMatrix4(m0).sub(V1).normalize(); fk.rot('upperChest', q1); V2.copy(V0).applyQuaternion(q2.copy(q1).invert()); // relative to the chest
      const yaw = clamp(Math.atan2(V2.x, V2.z), -1.25, 1.25), pit = clamp(Math.asin(clamp(V2.y, -1, 1)), -0.62, 0.7); V2.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)).applyQuaternion(q1); if (this.ld.lengthSq() < 0.5) this.ld.copy(V2); this.ld.lerp(V2, 1 - Math.exp(-lk.speed * dt)).normalize();
      const turn = (i: number, k: number) => { fk.rot(i, q1); V3.copy(F).applyQuaternion(fk.rot('head', q2)); q0.setFromUnitVectors(V3, this.ld); q2.identity().slerp(q0, k * this.lw); q2.multiply(q1); fk.setWorld(P, i, q2); fk.run(P, i, 6); }; if (lk.chest) turn(B.upperChest, lk.chest); turn(B.neck, 0.45); turn(B.head, 0.92); fk.run(P, B.shoulderL);
      fk.rot('head', q1); V3.copy(V0).applyQuaternion(q1.invert()); gx = (clamp(Math.atan2(V3.x, V3.z), -0.6, 0.6) * 57.3) * this.lw; gy = (-Math.asin(clamp(V3.y, -1, 1)) * 57.3) * this.lw;
    }
    // feet stay where they are put, and fit the ground
    this.root.updateMatrixWorld(); const st = this.anim.stand(dt); if (this.meant >= 0) { st.v = this.meant; this.meant = -1; } this.feet.update(dt, P, fk, this.root.matrixWorld, this.ground, st);
    // hands that hold something
    for (const s of ['L', 'R'] as Side[]) { const h = this.hands[s]; if (!h || h.w < 0.005) continue; V0.copy(h.pos); if (h.rot) q1.copy(h.rot); if (h.world) { m0.copy(this.root.matrixWorld).invert(); V0.applyMatrix4(m0); if (h.rot) q1.premultiply(this.root.getWorldQuaternion(q2).invert()); } fk.pos('hand' + s, V1); fk.rot('hand' + s, q2); const g = s === 'L' ? 1 : -1; V1.lerp(V0, h.w); if (h.rot) q2.slerp(q1, h.w); V2.copy(h.pole ?? V2.set(0.45 * g, -1, -0.6)); fk.rot('upperChest', q0); V2.applyQuaternion(q0); fk.moveArm(P, s, V1, q2, V2, h.w * (h.pole ? 1 : 0.55)); if (h.fingers && h.w > 0.35) setFingers(P, s, fingersOf(h.fingers)); fk.run(P, B['thumb1' + s], B['little3' + s] + 1); }
    const two = this.both; if (two && two.w > 0.005) {
      fk.pos('handR', V0); fk.rot('handR', q0); V3.copy(GRIP.R).applyQuaternion(q0).add(V0); V0.copy(ALONG.R).applyQuaternion(q0); fk.pos('handL', V1); fk.rot('handL', q2); let want = two.at ?? clamp(V2.copy(V1).sub(V3).dot(V0), -0.62, 0.66); if (Math.abs(want) < 0.17) want = want < 0 || (two.s ?? -1) < 0 ? -0.17 : 0.17; two.s = two.s === undefined ? want : damp(two.s, want, 9, dt || 0);
      q1.setFromUnitVectors(V2.copy(ALONG.L).applyQuaternion(q2), V0).multiply(q2); q2.slerp(q1, two.w); V3.addScaledVector(V0, two.s).sub(V2.copy(GRIP.L).applyQuaternion(q1)); V1.lerp(V3, two.w); V2.set(0.45, -1, -0.6); fk.rot('upperChest', q0); V2.applyQuaternion(q0); fk.moveArm(P, 'L', V1, q2, V2, two.w * 0.4); if (two.w > 0.35) setFingers(P, 'L', fingersOf('grip')); fk.run(P, B['thumb1L'], B['little3L'] + 1);
    }
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.fromArray(q as any, i * 4); this.bones[0].position.copy(P.p); if (this.bones[0].parent && (this.bones[0].parent as any).isBone) this.bones[0].position.sub(this.bones[0].parent.position);
    for (const [t, h, k] of this.twist) { const u = h.quaternion, w = wrapPi(2 * Math.atan2(u.x * k.x + u.y * k.y + u.z * k.z, u.w)) * 0.28; t.quaternion.set(k.x * Math.sin(w), k.y * Math.sin(w), k.z * Math.sin(w), Math.cos(w)); }
    this.root.updateMatrixWorld(true);
    if (!this.freeze) { this.hair?.update(dt, t); if (this.cloths.length) { const r = this.root.position, gy = this.under || this.feet.air ? -1e9 : this.ground ? this.ground(r.x, r.z, r.y + 0.8) : r.y, fl = Number.isFinite(gy) ? gy : r.y; for (const c of this.cloths) { c.floor = fl; c.update(dt, t); } } } if (this.face) { this.face.gaze.set(gx, gy); this.face.update(dt, t); this.see(); } this.ride?.update(dt); if (this.root.visible && this.root.parent) for (const s of ['L', 'R'] as Side[]) { this.worldPos('foot' + s, FP[s]); this.worldPos('toes' + s, V0); tread((FP[s].x + V0.x) / 2, V0.y - 0.02, (FP[s].z + V0.z) / 2, FP[s].distanceTo(V0) + 0.13); }
  }
  /** the root is set under the hips, turned to `yaw` (radians, world) and raised by `up` while the body stays exactly as it is; whatever is played next takes over from there */
  swivel(yaw: number, up = 0) { const r = this.root, y0 = r.rotation.y, d = wrapPi(yaw - y0), h = this.anim.rebase(d, up); r.position.y += up; const c = Math.cos(y0), s = Math.sin(y0); r.position.x += h.x * c + h.z * s; r.position.z += h.z * c - h.x * s; r.rotation.y = y0 + d; this.ld.applyAxisAngle(UPV, -d); r.updateMatrixWorld(true); }
  /** a hand held somewhere, written like a pose key: position in character space and 'fingers/palm' */
  hold(s: Side, pos: THREE.Vector3 | null, orient?: string, w = 1) { if (!pos) { delete this.hands[s]; return; } this.hands[s] = { pos, rot: orient ? handRot(orient, s, new THREE.Quaternion()) : undefined, w }; }
}
