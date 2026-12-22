// A person on stage: body, face, hands, cloth and whatever they carry.
import * as THREE from 'three/webgpu'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import * as SK from 'three/addons/utils/SkeletonUtils.js';
import { grab } from '../core/net';
import { charMaterial, inkMaterial, charUniforms, CharUniforms } from '../render/toon'; import { SunShadow } from '../render/shadow'; import { Springs } from '../anim/springs'; import { Weight } from '../anim/body'; import { Animator, BONES, HIP, masks, loadClips } from '../anim/animator'; import { propsInit, katana, scabbard, umbrella, fan, lanternStaff, club } from './props'; import { U } from '../render/env'; import { ANISO } from '../render/noise';
const GL = new GLTFLoader(); type Kit = { scene: THREE.Group; ex: any; mats: Map<any, any[]> }; const kits = new Map<string, Promise<Kit>>(); let sun: SunShadow;
export function figuresInit(s: SunShadow) { sun = s; propsInit(s); }
export async function loadKit(name: string) {
  await loadClips(); masks(); let k = kits.get(name); if (!k) { k = (async () => {
    const f = await GL.parseAsync(await grab(`chars/${name}.glb`), './chars/'), mats = new Map<any, any[]>(); const add: [THREE.Object3D, THREE.SkinnedMesh][] = [];
    f.scene.traverse((m: any) => { if (!m.isSkinnedMesh) return; const src = m.material; for (const t of [src.map, src.emissiveMap]) t.flipY = false; src.map.anisotropy = ANISO(6); src.emissiveMap.colorSpace = THREE.NoColorSpace; if (src.normalMap) { src.normalMap.colorSpace = THREE.NoColorSpace; src.normalMap.anisotropy = ANISO(4); } m.material = charMaterial(src.map, src.emissiveMap, src.normalMap || null, sun, m.name.startsWith('face')); m.layers.enable(1); m.frustumCulled = false; const g = m.geometry, ig = new THREE.BufferGeometry(); ig.index = g.index; for (const a in g.attributes) ig.setAttribute(a, g.attributes[a]); ig.setAttribute('normal', g.getAttribute('_onrm')); ig.morphAttributes = { ...g.morphAttributes, normal: undefined } as any; delete (ig.morphAttributes as any).normal; ig.morphTargetsRelative = g.morphTargetsRelative; const ink = new THREE.SkinnedMesh(ig, inkMaterial(src.map)); ink.bind(m.skeleton, m.bindMatrix); ink.name = 'ink_' + m.name; ink.morphTargetInfluences = m.morphTargetInfluences; ink.morphTargetDictionary = m.morphTargetDictionary; ink.frustumCulled = false; add.push([m.parent, ink]); });
    for (const [p, i] of add) p.add(i); return { scene: f.scene as THREE.Group, ex: (f.scene as any).userData, mats };
  })(); kits.set(name, k); k.catch(() => kits.delete(name)); } return k;
}
const FACES: Record<string, Record<string, number>> = {
  neutral: {}, calm: { BRW_Sorrow: .18, MTH_Up: .1 }, sad: { BRW_Sorrow: 1, EYE_Sorrow: .55, MTH_Sorrow: .75 }, soft: { BRW_Sorrow: .45, MTH_Fun: .45, EYE_Joy: .12 }, smile: { BRW_Fun: .5, MTH_Fun: .8, EYE_Joy: .3 }, joy: { BRW_Joy: 1, EYE_Joy: 1, MTH_Joy: .9 }, cry: { BRW_Sorrow: 1, EYE_Close: .72, MTH_Sorrow: .8, MTH_E: .25 }, tearsmile: { BRW_Sorrow: 1, EYE_Joy: .8, MTH_Fun: .8 }, angry: { BRW_Angry: 1, EYE_Angry: .6, MTH_Angry: .5 }, shout: { BRW_Angry: 1, EYE_Angry: .5, MTH_A: .85 }, scream: { BRW_Sorrow: .9, EYE_Close: .8, MTH_A: 1 }, pain: { BRW_Angry: .7, BRW_Sorrow: .3, EYE_Close: .62, MTH_E: .6 }, shock: { BRW_Surprised: 1, EYE_Surprised: .8, MTH_O: .35 }, resolve: { BRW_Angry: .55, MTH_Down: .15 }, closed: { EYE_Close: 1, BRW_Sorrow: .15 }, sleep: { EYE_Close: 1 }, smirk: { BRW_Angry: .4, MTH_Fun: .6 },
};
const FING = ['Index', 'Middle', 'Ring', 'Little'], qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const OFF_FEET = /^(sit|lie|kneel|fall|die|rise|carried|hug|jump|roll|dive$|a\d|air|float|down_k|knock|getup|hurt|cower|weep|ground|crouch|s_float|s_kneel|h_die|h_launch)/;
const SKID = /^(k_stop|k_pivot|dash|air_dash|s_glide)/;
export class Figure {
  private wasClip = '?';
  weight: Weight; root: THREE.Group; anim = new Animator(); springs: Springs; cu: CharUniforms = charUniforms(); bones: THREE.Bone[]; R = new THREE.Group(); L = new THREE.Group(); parts: THREE.Mesh[] = []; name: string; ex: any; size = 1; height: number;
  look: THREE.Vector3 | null = null; lookW = 0; jolt = new THREE.Vector3(); private jv = new THREE.Vector3(); mouth = 0; vowel = 0; visible = true; held: Record<string, THREE.Object3D> = {}; springOn = true; windK = 1;
  private hipRest: THREE.Vector3; private k: number; private fing: [THREE.Bone, number, number][] = []; private faceMesh: any; private fw: Record<string, number> = {}; private face = FACES.neutral; faceName = 'neutral'; private blink = Math.random() * 3; private eyes: THREE.Object3D[] = []; private lq = new THREE.Quaternion(); private far = 0; private ey = 0; private ep = 0; private gy = 0; private gp = 0; private dart = 0; private tw = 0; private tp = 0;
  constructor(kit: Kit, name: string) {
    this.name = name; this.root = SK.clone(kit.scene) as THREE.Group; this.ex = kit.ex; const B = (n: string) => this.root.getObjectByName(n) as THREE.Bone; this.bones = BONES.map(B); this.hipRest = this.bones[0].position.clone(); this.k = this.hipRest.y / HIP; this.weight = new Weight(this.bones, this.root); this.height = kit.ex.height || 1.7;
    this.root.traverse((m: any) => { if (m.isSkinnedMesh) { m.userData.cu = this.cu; this.parts.push(m); if (m.name.startsWith('face')) this.faceMesh = m; } }); const ink = this.parts.find(m => m.name.startsWith('ink_face')); if (ink && this.faceMesh) (ink as any).morphTargetInfluences = this.faceMesh.morphTargetInfluences;
    if (kit.ex.lining) this.cu.lining.value.setHex(kit.ex.lining); if (kit.ex.glow) this.cu.emis.value.setHex(kit.ex.glow);
    ['left', 'right'].forEach((s, i) => { FING.forEach((f, n) => ['Proximal', 'Intermediate', 'Distal'].forEach((p, j) => { const b = B(s + f + p); if (b) this.fing.push([b, i, (i ? 1 : -1) * [1.25, 1.55, 1.0][j] * (1 - n * .03)]); })); });
    this.springs = new Springs(this.root, kit.ex.springs || []); const sc = this.k, cap = (a: string, b: string, r: number) => { const x = B(a), y = B(b); if (x && y) this.springs.caps.push({ a: x, b: y, r: r * sc }); }; const big = kit.ex.husk && this.height > 2.4 ? 1.8 : 1; cap('hips', 'spine', .115 * big); cap('spine', 'upperChest', .125 * big); for (const s of ['left', 'right']) { cap(s + 'UpperLeg', s + 'LowerLeg', .092 * big); cap(s + 'LowerLeg', s + 'Foot', .07 * big); }
    this.springs.rideOn(this.bones[0], [this.bones[14], this.bones[18]]); this.eyes = [B('leftEye'), B('rightEye')].filter(Boolean); this.bones[13].add(this.R); this.bones[9].add(this.L); const h = this.height / 1.75; void h; this.R.position.set(-.075 * sc, -.022 * sc, .012 * sc); this.R.rotation.z = Math.PI; this.L.position.set(.075 * sc, -.022 * sc, .012 * sc);
  }
  /** Put a thing in a hand ('R','L') or on a bone. */
  hold(slot: string, o: THREE.Object3D | null, bone?: string) { const old = this.held[slot]; if (old) old.removeFromParent(); if (o) { this.held[slot] = o; (slot === 'R' ? this.R : slot === 'L' ? this.L : this.root.getObjectByName(bone!)!).add(o); } else delete this.held[slot]; return this; }
  setFace(n: string) { if (FACES[n]) { this.face = FACES[n]; this.faceName = n; } }
  hit(dir: THREE.Vector3, k = 1) { va.copy(dir).applyQuaternion(qa.copy(this.root.quaternion).invert()); this.jv.x += va.z * 9 * k; this.jv.z -= va.x * 9 * k; this.jv.y += (Math.random() - .5) * 6 * k; }
  bone(n: string) { return this.root.getObjectByName(n)!; } at(n: string, o = new THREE.Vector3()) { return this.bone(n).getWorldPosition(o); }
  update(dt: number, time: number, camD = 5) {
    const o = this.anim.update(dt), q = o.q; for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]); this.bones[0].position.set(this.hipRest.x + o.p[0] * this.k, this.hipRest.y + o.p[1] * this.k, this.hipRest.z + o.p[2] * this.k);
    for (const [b, i, c] of this.fing) b.quaternion.setFromAxisAngle(AZ, c * o.c[i]);
    // a struck body rings like a spring
    const J = this.jolt, V = this.jv; for (const a of ['x', 'y', 'z'] as const) { V[a] += (-J[a] * 260 - V[a] * 17) * dt; J[a] += V[a] * dt; J[a] = Math.max(-.6, Math.min(.6, J[a])); } if (J.lengthSq() > 1e-6) for (const i of [1, 2, 3]) this.bones[i].quaternion.multiply(qa.setFromEuler(new THREE.Euler(J.x * .33, J.y * .33, J.z * .33)));
    const cn = this.anim.name; if (cn !== this.wasClip) { this.wasClip = cn; this.weight.plant = OFF_FEET.test(cn) ? 0 : 1; this.weight.skid = SKID.test(cn); } this.weight.update(dt); this.root.updateMatrixWorld();
    const want = this.look && this.lookW > 0 ? 1 : 0; const hd = this.bones[5]; let ly = 0, lp = 0; if (want) { hd.getWorldPosition(va); vb.copy(this.look!).sub(va); this.bones[3].getWorldQuaternion(qa); vb.applyQuaternion(qa.invert()).normalize(); const yaw = Math.max(-1.15, Math.min(1.15, Math.atan2(vb.x, vb.z))), pit = Math.max(-.6, Math.min(.6, -Math.asin(Math.max(-1, Math.min(1, vb.y))))); const back = vb.z < -.35 ? .3 : 1; ly = yaw * back; lp = pit; qb.setFromAxisAngle(AY, yaw * back).multiply(qc.setFromAxisAngle(AX, pit)); } else qb.identity(); this.lq.slerp(qb, 1 - Math.exp(-dt * 7)); if (this.lookW > 0) { qa.identity().slerp(this.lq, .45); this.bones[4].quaternion.slerp(qa, this.lookW); qa.identity().slerp(this.lq, .55); this.bones[5].quaternion.slerp(qa, this.lookW); }
    if (this.eyes.length) this.gaze(dt, ly * this.lookW, lp * this.lookW, !!want);
    this.faceUp(dt); this.far++; if (this.springOn && this.visible && (camD < 22 || this.far % 2 === 0)) { this.root.updateMatrixWorld(); const w = (U.wind as any).value; this.springs.wind.set(w.x * w.z * 3.2 * this.windK, 0, w.y * w.z * 3.2 * this.windK); this.springs.vel.set(this.weight.vx, 0, this.weight.vz); const P = this.root.position, G = this.weight.ground; this.springs.floor = G ? G(P.x, P.z, P.y) : P.y; this.springs.update(camD < 22 ? dt : dt * 2, time); }
    for (const k in this.held) { const o = this.held[k], h = o.userData.hang as number | undefined; if (h === undefined || !o.parent) continue; o.parent.updateWorldMatrix(true, false); o.parent.getWorldQuaternion(qa).invert(); qb.setFromEuler(new THREE.Euler(Math.sin(time * 2.3) * .07, this.root.rotation.y, Math.sin(time * 1.7 + 1) * .09)); o.quaternion.copy(qa).multiply(qb); va.set(0, h * (o.scale.y || 1), 0).applyQuaternion(qb).applyQuaternion(qa); o.position.copy(va); }
  }
  /** Eyes arrive before the head does, never rest on one point for long, and blink through a big change of aim. */
  private gaze(dt: number, yaw: number, pit: number, on: boolean) {
    const k = this.lookW, hy = 2 * Math.atan2(this.lq.y, this.lq.w) * k, hp = 2 * Math.atan2(this.lq.x, this.lq.w) * k; if (Math.abs(yaw - this.tw) + Math.abs(pit - this.tp) > .55 && this.blink > .2) this.blink = .16; this.tw = yaw; this.tp = pit; this.dart -= dt;
    if (this.dart < 0) { this.dart = .35 + Math.random() * (on ? 1.3 : 2.2); const a = on ? .045 : .11; this.gy = (Math.random() * 2 - 1) * a; this.gp = (Math.random() * 2 - 1) * a * .45; }
    const c = (x: number, m: number) => Math.max(-m, Math.min(m, x)), e = 1 - Math.exp(-dt * 26); this.ey += (c(yaw - hy + yaw * .10 + this.gy, .21) - this.ey) * e; this.ep += (c(pit - hp + pit * .10 + this.gp, .12) - this.ep) * e; qa.setFromAxisAngle(AY, this.ey).multiply(qb.setFromAxisAngle(AX, this.ep)); for (const b of this.eyes) b.quaternion.copy(qa);
  }
  private faceUp(dt: number) {
    const m = this.faceMesh; if (!m) return; const D = m.morphTargetDictionary, I = m.morphTargetInfluences, W = this.fw; this.blink -= dt; if (this.blink < 0) this.blink = Math.random() < .16 ? .30 : 1.6 + Math.random() * 3.6; const bl = this.blink < .16 ? Math.sin(this.blink / .16 * Math.PI) : 0; const k = 1 - Math.exp(-dt * 11);
    for (const n in D) { let t = this.face[n] || 0; if (n === 'EYE_Close') t = Math.max(t, bl * (1 - (this.face.EYE_Joy || 0))); if (this.mouth > .02 && n.startsWith('MTH')) t = t * (1 - this.mouth * .6) + ('MTH_' + 'AIUEO'[this.vowel] === n ? this.mouth * .85 : 0); const fast = n === 'EYE_Close' && bl > 0 ? 1 : n.startsWith('MTH_') && this.mouth > .02 ? 1 - Math.exp(-dt * 24) : k; W[n] = (W[n] || 0) + (t - (W[n] || 0)) * fast; I[D[n]] = W[n]; }
  }
  snap() { this.springs.reset(); this.weight.reset(); }
  show(v: boolean) { this.visible = v; this.root.visible = v; }
}
export async function figure(name: string) { return new Figure(await loadKit(name), name); }
/** Standard arms for each of the cast. */
export function equip(f: Figure) {
  const cu = f.cu, k = f.height / 1.75; const both = (o: THREE.Object3D) => { o.scale.setScalar(k > 1.3 ? 1 : 1); return o; };
  switch (f.name) {
    case 'kaito': case 'itsuki': case 'itsuki_dark': case 'kagari': case 'kokurai': { const st = { kaito: [0x20304e, 0xc22a30, 0x141826], itsuki: [0x2a2d3a, 0xd0a040, 0xe4e6ea], itsuki_dark: [0x6a1026, 0xd02040, 0x120c16], kagari: [0x6a1a18, 0xe8b850, 0x3a1014], kokurai: [0x10131f, 0x9fe8ff, 0x07080e] }[f.name]!; const s = katana({ wrap: st[0], cu, L: f.name === 'kokurai' ? .92 : .76 }), h = new THREE.Group(), sc = scabbard({ col: st[2], cord: st[1], cu, L: f.name === 'kokurai' ? .95 : .79 }); h.add(sc); h.position.set(.165 * k, .045 * k, .03 * k); h.quaternion.setFromUnitVectors(AZ, new THREE.Vector3(.16, -.30, -1).normalize()); h.rotateZ(Math.PI / 2); f.hold('R', s); f.hold('saya', h, 'hips'); break; }
    case 'shigure': f.hold('R', both(umbrella({ cu, col: 0x2c3c7c, col2: 0xdfe6ff }))); break;
    case 'tsubaki': f.hold('R', fan({ cu })); { const l = fan({ cu }); l.rotation.y = 0; f.hold('L', l); } break;
    case 'mio': f.hold('R', lanternStaff(cu)); break;
    case 'yoroi': f.hold('R', katana({ L: 1.12, w: .021, grip: .32, wrap: 0x5a1c18, cu })); break;
    case 'kage': f.hold('R', katana({ L: .34, grip: .13, wrap: 0x3a2050, cu })); f.hold('L', katana({ L: .34, grip: .13, wrap: 0x3a2050, cu })); break;
    case 'oni': { const c = club(cu); c.scale.setScalar(1.75); f.hold('R', c); break; }
  } return f;
}
export function sheathed(f: Figure, on: boolean) { const s = f.held.R, h = f.held.saya; if (!s || !h || s.userData.open) return; if (on) { h.add(s); s.position.set(0, 0, -.058); s.rotation.set(0, 0, 0); } else { f.R.add(s); s.position.set(0, 0, 0); s.rotation.set(0, 0, 0); } f.held.R = s; }
