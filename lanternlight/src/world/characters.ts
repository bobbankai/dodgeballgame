// The three characters, built from primitives with ink outlines and animated procedurally:
// Rook (the player, in a yellow raincoat), Wick (the lantern-headed keeper of the night
// market) and Moth (who cheers from the speaker). Each pose is a handful of numbers
// (lean, squash, arm swings) that the rig eases toward every frame.

import { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Material } from '@babylonjs/core/Materials/material';
import { glowing, hex, outline, outlineBox, painted, toon } from './toon';

/** sign that turns "lean toward screen-left" into a rotation about z (camera looks down +z) */
const SCREEN_Z = 1;

interface PoseVals {
  lean: number; shift: number; squash: number; twist: number; bend: number;
  headTilt: number; headNod: number;
  aNegZ: number; aNegX: number; aPosZ: number; aPosX: number;
  mouth: number;
}
const KEYS: (keyof PoseVals)[] = ['lean', 'shift', 'squash', 'twist', 'bend', 'headTilt', 'headNod', 'aNegZ', 'aNegX', 'aPosZ', 'aPosX', 'mouth'];
const ZERO: PoseVals = { lean: 0, shift: 0, squash: 1, twist: 0, bend: 0, headTilt: 0, headNod: 0, aNegZ: 0, aNegX: 0, aPosZ: 0, aPosX: 0, mouth: 0 };
const P = (p: Partial<PoseVals>): PoseVals => ({ ...ZERO, ...p });

export interface Rig {
  root: TransformNode; pose: TransformNode; face: TransformNode;
  torso: TransformNode; head: TransformNode; armNeg: TransformNode; armPos: TransformNode;
  mouth: Mesh; mouthBase: number;
  eyes: Mesh[];
  mats: StandardMaterial[];
}

export class Character {
  private cur: PoseVals = { ...ZERO };
  private singLane = -1;
  private singUntil = -1;
  private missUntil = -1;
  private holdUntil = -1;
  private pop = 0;
  private mouthKick = 0;
  private blinkAt = 2;
  private tint = 0;
  private readonly baseEmissive: Color3[];
  idle: PoseVals;
  hey = -1;

  constructor(readonly rig: Rig, private readonly poses: PoseVals[], idle: PoseVals, private readonly missTint: Color3, private readonly heyPose: PoseVals) {
    this.idle = idle;
    this.baseEmissive = rig.mats.map((m) => m.emissiveColor.clone());
  }

  /** start a sung note: hold the pose for the note, then a moment more */
  sing(lane: number, now: number, hold = 0): void {
    this.singLane = lane;
    this.holdUntil = now + hold;
    this.singUntil = now + hold + 0.3;
    this.missUntil = -1;
    this.pop = 1;
    this.mouthKick = 1;
  }

  miss(lane: number, now: number): void {
    this.singLane = lane;
    this.singUntil = now + 0.35;
    this.missUntil = now + 0.35;
    this.holdUntil = -1;
    this.pop = 0.6;
    this.tint = 1;
  }

  cheer(now: number): void { this.hey = now + 0.6; }

  get singing(): boolean { return this.singLane >= 0; }

  update(dt: number, now: number, beatPhase: number): void {
    const r = this.rig;
    let target: PoseVals;
    let k = 14;
    if (this.singLane >= 0 && now < this.singUntil) {
      target = { ...this.poses[this.singLane] };
      k = 34;
      if (now < this.missUntil) { target.squash *= 0.92; target.headNod += 0.25; target.mouth = 0.4; }
      else target.mouth = now < this.holdUntil ? 0.85 : Math.max(0.15, this.mouthKick);
    } else if (now < this.hey) {
      target = { ...this.heyPose };
      k = 18;
    } else {
      this.singLane = -1;
      target = { ...this.idle };
      const b = Math.pow(1 - beatPhase, 3);
      target.squash -= 0.05 * b;
      target.headNod += 0.08 * b;
    }
    const a = 1 - Math.exp(-dt * k);
    for (const key of KEYS) this.cur[key] += (target[key] - this.cur[key]) * a;
    this.pop = Math.max(0, this.pop - dt * 6);
    this.mouthKick = Math.max(0, this.mouthKick - dt * 5);
    const c = this.cur;
    const pop = 1 + this.pop * 0.05;
    r.pose.rotation.z = SCREEN_Z * c.lean;
    r.pose.position.x = c.shift;
    r.pose.scaling.set(pop / Math.sqrt(c.squash), c.squash * pop, pop / Math.sqrt(c.squash));
    r.torso.rotation.x = c.bend;
    r.torso.rotation.y = c.twist;
    r.head.rotation.z = c.headTilt;
    r.head.rotation.x = c.headNod;
    r.armNeg.rotation.z = c.aNegZ; r.armNeg.rotation.x = c.aNegX;
    r.armPos.rotation.z = c.aPosZ; r.armPos.rotation.x = c.aPosX;
    r.mouth.scaling.y = r.mouthBase * (0.35 + c.mouth * 2.6);
    // blink
    this.blinkAt -= dt;
    const shut = this.blinkAt < 0 && this.blinkAt > -0.11;
    if (this.blinkAt < -0.11) this.blinkAt = 2 + Math.random() * 3.5;
    for (const e of r.eyes) e.scaling.y = (e.metadata as { sy: number }).sy * (shut ? 0.12 : 1);
    // miss tint
    if (this.tint > 0) {
      this.tint = Math.max(0, this.tint - dt * 2.2);
      r.mats.forEach((m, i) => Color3.LerpToRef(this.baseEmissive[i], this.missTint, this.tint * 0.8, m.emissiveColor));
    }
  }
}

// ------------------------------------------------------------------ building helpers

type V = [number, number, number];

function node(scene: Scene, name: string, parent: TransformNode | null, p: V = [0, 0, 0]): TransformNode {
  const n = new TransformNode(name, scene);
  n.parent = parent;
  n.position.set(...p);
  return n;
}

function sph(scene: Scene, name: string, parent: TransformNode, p: V, s: V, mat: Material, ink = 0): Mesh {
  const m = CreateSphere(name, { diameter: 1, segments: 20 }, scene);
  m.parent = parent;
  m.position.set(...p);
  m.scaling.set(...s);
  m.material = mat;
  if (ink) outline(m, ink);
  return m;
}

function cyl(scene: Scene, name: string, parent: TransformNode, p: V, h: number, dTop: number, dBot: number, mat: Material, ink = 0, tess = 24): Mesh {
  const m = CreateCylinder(name, { height: h, diameterTop: dTop, diameterBottom: dBot, tessellation: tess }, scene);
  m.parent = parent;
  m.position.set(...p);
  m.material = mat;
  if (ink) outline(m, ink);
  return m;
}

function cap(scene: Scene, name: string, parent: TransformNode, p: V, h: number, r: number, mat: Material, ink = 0): Mesh {
  const m = CreateCapsule(name, { height: h, radius: r, tessellation: 16, subdivisions: 2 }, scene);
  m.parent = parent;
  m.position.set(...p);
  m.material = mat;
  if (ink) outline(m, ink);
  return m;
}

function lathe(scene: Scene, name: string, parent: TransformNode, profile: [number, number][], mat: Material, ink = 0, tess = 32): Mesh {
  const m = CreateLathe(name, { shape: profile.map(([r, y]) => new Vector3(r, y, 0)), tessellation: tess, sideOrientation: Mesh.DOUBLESIDE }, scene);
  m.parent = parent;
  m.material = mat;
  if (ink) outline(m, ink);
  return m;
}

function eye(scene: Scene, parent: TransformNode, name: string, p: V, s: V, mat: Material): Mesh {
  const e = sph(scene, name, parent, p, s, mat);
  e.metadata = { sy: s[1] };
  return e;
}

// ------------------------------------------------------------------ Rook

export function buildRook(scene: Scene, x: number): Character {
  const coat = toon(scene, '#ffc93c', 0.3, 'rook:coat');
  const coatDark = toon(scene, '#e9a91c', 0.3, 'rook:coatdark');
  const skin = toon(scene, '#f6c7a1', 0.35, 'rook:skin');
  const jeans = toon(scene, '#34407a', 0.3, 'rook:jeans');
  const shoe = toon(scene, '#ef4a5b', 0.3, 'rook:shoe');
  const scarf = toon(scene, '#27c2b4', 0.3, 'rook:scarf');
  const hair = toon(scene, '#233a6e', 0.3, 'rook:hair');
  const white = glowing(scene, '#ffffff', 0.95, 'rook:white');
  const black = toon(scene, '#140c1c', 0.1, 'rook:black');
  const mouthMat = toon(scene, '#6b1830', 0.3, 'rook:mouth');
  const cheek = toon(scene, '#ff8aa0', 0.4, 'rook:cheek');
  const metal = toon(scene, '#525a6e', 0.3, 'rook:metal');
  const lens = glowing(scene, '#7ff3ff', 0.6, 'rook:lens');

  const root = node(scene, 'rook', null, [x, 0, 0]);
  const pose = node(scene, 'rook:pose', root);
  const face = node(scene, 'rook:face', pose);
  face.rotation.y = 0.75;
  const hips = node(scene, 'rook:hips', face, [0, 0.55, 0]);
  for (const sx of [-1, 1]) {
    cap(scene, 'rook:leg', hips, [sx * 0.1, -0.28, 0], 0.52, 0.075, jeans, 0.018);
    sph(scene, 'rook:shoe', hips, [sx * 0.1, -0.52, -0.05], [0.19, 0.12, 0.3], shoe, 0.018);
  }
  const torso = node(scene, 'rook:torso', hips);
  cyl(scene, 'rook:coat', torso, [0, 0.22, 0], 0.56, 0.38, 0.58, coat, 0.022);
  cyl(scene, 'rook:hem', torso, [0, -0.04, 0], 0.06, 0.58, 0.6, coatDark, 0.018);
  for (const [y, r] of [[0.36, 0.21], [0.24, 0.235], [0.12, 0.26]] as const) {
    sph(scene, 'rook:button', torso, [0, y, -r - 0.005], [0.05, 0.05, 0.03], black);
  }
  const sc = CreateTorus('rook:scarf', { diameter: 0.34, thickness: 0.09, tessellation: 24 }, scene);
  sc.parent = torso; sc.position.set(0, 0.5, 0); sc.material = scarf; outline(sc, 0.016);
  const tail = cap(scene, 'rook:scarftail', torso, [0.12, 0.38, 0.13], 0.26, 0.05, scarf, 0.014);
  tail.rotation.z = 0.5;

  const head = node(scene, 'rook:head', torso, [0, 0.62, 0]);
  head.scaling.setAll(1.1);
  sph(scene, 'rook:skull', head, [0, 0.02, 0], [0.58, 0.55, 0.55], skin, 0.022);
  sph(scene, 'rook:hood', head, [0, 0.07, 0.15], [0.68, 0.66, 0.62], coat, 0.022);
  const rim = CreateTorus('rook:rim', { diameter: 0.56, thickness: 0.1, tessellation: 28 }, scene);
  rim.parent = head; rim.position.set(0, 0.06, -0.08); rim.rotation.x = Math.PI / 2 - 0.15; rim.material = coatDark; outline(rim, 0.016);
  for (const [hx, hy, d] of [[-0.11, 0.2, 0.15], [0.0, 0.23, 0.17], [0.11, 0.2, 0.15]] as const) {
    sph(scene, 'rook:hair', head, [hx, hy, -0.2], [d, d * 0.8, d], hair, 0.012);
  }
  const eyes: Mesh[] = [];
  for (const sx of [-1, 1]) {
    eyes.push(eye(scene, head, 'rook:eyewhite', [sx * 0.1, 0.03, -0.245], [0.11, 0.15, 0.06], white));
    eyes.push(eye(scene, head, 'rook:pupil', [sx * 0.095, 0.02, -0.272], [0.065, 0.095, 0.03], black));
    sph(scene, 'rook:shine', head, [sx * 0.095 + 0.018, 0.05, -0.29], [0.026, 0.026, 0.01], white);
    sph(scene, 'rook:cheek', head, [sx * 0.17, -0.07, -0.21], [0.08, 0.05, 0.03], cheek);
    const brow = cap(scene, 'rook:brow', head, [sx * 0.1, 0.15, -0.24], 0.1, 0.018, hair);
    brow.rotation.z = Math.PI / 2 + sx * 0.15;
    // goggles resting on the hood
    const g = CreateTorus('rook:goggle', { diameter: 0.12, thickness: 0.03, tessellation: 18 }, scene);
    g.parent = head; g.position.set(sx * 0.08, 0.33, -0.06); g.rotation.x = -0.5; g.material = metal; outline(g, 0.01);
    const lensMesh = CreateCylinder('rook:lens', { height: 0.01, diameter: 0.1, tessellation: 18 }, scene);
    lensMesh.parent = g; lensMesh.material = lens;
  }
  const strap = CreateTorus('rook:strap', { diameter: 0.6, thickness: 0.025, tessellation: 28 }, scene);
  strap.parent = head; strap.position.set(0, 0.2, 0.08); strap.rotation.x = -0.45; strap.material = metal;
  const mouth = sph(scene, 'rook:mouth', head, [0, -0.12, -0.255], [0.09, 0.03, 0.03], mouthMat);

  const armNeg = node(scene, 'rook:armNeg', torso, [-0.24, 0.45, 0]);
  const armPos = node(scene, 'rook:armPos', torso, [0.24, 0.45, 0]);
  for (const arm of [armNeg, armPos]) {
    cap(scene, 'rook:sleeve', arm, [0, -0.19, 0], 0.42, 0.068, coat, 0.018);
    sph(scene, 'rook:hand', arm, [0, -0.41, 0], [0.13, 0.13, 0.13], skin, 0.016);
  }
  // microphone in the -x hand
  const mic = node(scene, 'rook:mic', armNeg, [0, -0.42, -0.06]);
  mic.rotation.x = -1.2;
  cyl(scene, 'rook:micbody', mic, [0, 0.08, 0], 0.18, 0.05, 0.035, black, 0.012);
  sph(scene, 'rook:michead', mic, [0, 0.2, 0], [0.09, 0.09, 0.09], metal, 0.012);

  const rig: Rig = {
    root, pose, face, torso, head, armNeg, armPos, mouth, mouthBase: 0.03, eyes,
    mats: [coat, coatDark, skin, jeans, scarf, hair, shoe],
  };
  // poses in screen terms: 0 left, 1 down, 2 up, 3 right
  // the mic arm (-x) swings forward with +aNegX; Rook faces screen-left, so forward is left
  const idle = P({ aNegZ: -0.15, aNegX: 1.1, aPosZ: 0.25, aPosX: 0.1 });
  const poses = [
    P({ lean: 0.2, shift: -0.12, aNegZ: -0.2, aNegX: 1.6, aPosZ: 0.5, aPosX: -0.4, headTilt: 0.15, twist: 0.25 }),
    P({ squash: 0.82, bend: 0.35, aNegZ: -0.1, aNegX: 0.7, aPosZ: 0.7, aPosX: 0.3, headNod: 0.25 }),
    P({ squash: 1.1, aNegZ: -0.2, aNegX: 2.8, aPosZ: 1.2, headNod: -0.35 }),
    P({ lean: -0.2, shift: 0.12, aNegZ: -0.1, aNegX: 1.1, aPosZ: 1.5, aPosX: 0.2, headTilt: -0.15, twist: -0.3 }),
  ];
  const hey = P({ squash: 1.08, aNegZ: -0.3, aNegX: 2.9, aPosZ: 2.4, headNod: -0.3, mouth: 0.8 });
  return new Character(rig, poses, idle, hex('#6a5cff'), hey);
}

// ------------------------------------------------------------------ Wick

export function buildWick(scene: Scene, x: number): { char: Character; lantern: StandardMaterial; light: PointLight; pupils: StandardMaterial } {
  const robe = toon(scene, '#46286a', 0.3, 'wick:robe');
  const robeDark = toon(scene, '#2c1846', 0.3, 'wick:robedark');
  const gold = toon(scene, '#e0a943', 0.35, 'wick:gold');
  const sash = toon(scene, '#c8324f', 0.3, 'wick:sash');
  const wood = toon(scene, '#4a2c1c', 0.3, 'wick:wood');
  const hand = toon(scene, '#e6defc', 0.4, 'wick:hand');
  const inkFace = toon(scene, '#2a0f18', 0.05, 'wick:inkface');
  const pupils = glowing(scene, '#ffe066', 1.25, 'wick:pupils');

  // red paper lit from inside, gold rings round it. The lathe's u runs up the lantern, so
  // canvas x is height and vertical strokes become rings.
  const paper = painted(scene, 'wick:paper', 256, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#9e1f24'); grd.addColorStop(0.35, '#ff6a3d'); grd.addColorStop(0.5, '#ffa060'); grd.addColorStop(0.65, '#ff6a3d'); grd.addColorStop(1, '#9e1f24');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,20,20,0.45)';
    for (let i = 1; i < 10; i++) g.fillRect((i / 10) * w - 2, 0, 4, h);
    g.fillStyle = '#f2b94a';
    g.fillRect(w * 0.06, 0, 10, h); g.fillRect(w * 0.94 - 10, 0, 10, h);
  });
  const lantern = new StandardMaterial('wick:lantern', scene);
  lantern.diffuseColor = Color3.Black(); lantern.specularColor = Color3.Black();
  // Babylon adds the emissive texture to emissiveColor, so the colour stays black and the
  // texture's level sets the brightness
  lantern.emissiveTexture = paper; lantern.emissiveColor = Color3.Black();
  lantern.disableLighting = true; lantern.backFaceCulling = false;

  const root = node(scene, 'wick', null, [x, 0, 0]);
  const pose = node(scene, 'wick:pose', root);
  const face = node(scene, 'wick:face', pose);
  face.rotation.y = -0.75;
  const torso = node(scene, 'wick:torso', face);
  lathe(scene, 'wick:robe', torso, [[0, 0.0], [0.56, 0.0], [0.55, 0.12], [0.45, 0.55], [0.34, 1.0], [0.31, 1.3], [0.26, 1.5], [0.0, 1.58]], robe, 0.025);
  const hem = CreateTorus('wick:hem', { diameter: 1.1, thickness: 0.07, tessellation: 36 }, scene);
  hem.parent = torso; hem.position.y = 0.06; hem.material = gold; outline(hem, 0.015);
  const belt = CreateTorus('wick:sash', { diameter: 0.74, thickness: 0.08, tessellation: 32 }, scene);
  belt.parent = torso; belt.position.y = 0.88; belt.material = sash; outline(belt, 0.015);
  const knot = cap(scene, 'wick:knot', torso, [0.18, 0.72, -0.3], 0.34, 0.05, sash, 0.012);
  knot.rotation.z = 0.25;
  cyl(scene, 'wick:collar', torso, [0, 1.58, 0], 0.2, 0.52, 0.36, robeDark, 0.02);

  const head = node(scene, 'wick:head', torso, [0, 1.62, 0]);
  head.scaling.setAll(1.15);
  cyl(scene, 'wick:neck', head, [0, 0.06, 0], 0.14, 0.08, 0.08, robeDark);
  lathe(scene, 'wick:lanternbody', head, [[0.0, 0.12], [0.18, 0.12], [0.28, 0.2], [0.32, 0.34], [0.33, 0.49], [0.32, 0.64], [0.28, 0.78], [0.18, 0.86], [0.0, 0.86]], lantern);
  cyl(scene, 'wick:capbot', head, [0, 0.12, 0], 0.07, 0.38, 0.34, wood, 0.016);
  cyl(scene, 'wick:captop', head, [0, 0.86, 0], 0.07, 0.34, 0.38, wood, 0.016);
  cyl(scene, 'wick:tassel', head, [0, 0.0, 0], 0.18, 0.05, 0.09, sash, 0.012);
  // a brass handle on top, as a hanging lantern has
  const handle = CreateTorus('wick:handle', { diameter: 0.26, thickness: 0.035, tessellation: 24 }, scene);
  handle.parent = head; handle.position.y = 1.0; handle.rotation.x = Math.PI / 2; handle.rotation.y = Math.PI / 2; handle.material = gold; outline(handle, 0.01);
  // light shining out through cut eyes and mouth, under heavy ink brows
  const eyes: Mesh[] = [];
  for (const sx of [-1, 1]) {
    const e = eye(scene, head, 'wick:eye', [sx * 0.12, 0.56, -0.315], [0.13, 0.07, 0.04], pupils);
    e.rotation.z = sx * 0.3; e.rotation.y = sx * 0.32;
    eyes.push(e);
    const brow = cap(scene, 'wick:brow', head, [sx * 0.12, 0.65, -0.31], 0.15, 0.02, inkFace);
    brow.rotation.z = Math.PI / 2 + sx * 0.35; brow.rotation.y = sx * 0.32;
  }
  const mouth = sph(scene, 'wick:mouth', head, [0, 0.4, -0.318], [0.12, 0.03, 0.04], pupils);
  const light = new PointLight('wick:light', new Vector3(0, 0.49, 0), scene);
  light.parent = head;
  light.diffuse = hex('#ff9a48'); light.specular = Color3.Black();
  light.intensity = 0.9; light.range = 7;

  const armNeg = node(scene, 'wick:armNeg', torso, [-0.3, 1.4, 0]);
  const armPos = node(scene, 'wick:armPos', torso, [0.3, 1.4, 0]);
  for (const arm of [armNeg, armPos]) {
    cyl(scene, 'wick:sleeve', arm, [0, -0.36, 0], 0.76, 0.13, 0.28, robe, 0.02);
    sph(scene, 'wick:hand', arm, [0, -0.82, 0], [0.11, 0.2, 0.1], hand, 0.014);
  }
  // the lamplighter's pole, with a little lantern on its hook
  const pole = node(scene, 'wick:pole', armPos, [0, -0.82, -0.02]);
  pole.rotation.x = 0.2;
  cyl(scene, 'wick:stick', pole, [0, 0.55, 0], 2.1, 0.05, 0.06, wood, 0.012);
  const hook = CreateTorus('wick:hook', { diameter: 0.2, thickness: 0.03, tessellation: 16 }, scene);
  hook.parent = pole; hook.position.set(0.06, 1.62, 0); hook.rotation.x = Math.PI / 2; hook.material = gold;
  const mini = lathe(scene, 'wick:mini', pole, [[0, -0.12], [0.07, -0.12], [0.11, -0.04], [0.11, 0.04], [0.07, 0.12], [0, 0.12]], lantern);
  mini.position.set(0.14, 1.38, 0);

  const rig: Rig = { root, pose, face, torso, head, armNeg, armPos, mouth, mouthBase: 0.04, eyes, mats: [robe, robeDark, hand] };
  const idle = P({ aNegZ: -0.15, aNegX: 0.1, aPosZ: 0.15, aPosX: -0.3 });
  const poses = [
    P({ lean: 0.16, shift: -0.15, aNegZ: -1.3, aNegX: -0.2, aPosX: -0.3, headTilt: 0.2, twist: 0.3 }),
    P({ squash: 0.85, bend: 0.25, aNegZ: -0.6, aNegX: -0.4, aPosZ: 0.5, aPosX: -0.5, headNod: 0.3 }),
    P({ squash: 1.08, aNegZ: -2.4, aPosZ: 0.6, aPosX: -0.9, headNod: -0.3 }),
    P({ lean: -0.16, shift: 0.15, aNegZ: -0.2, aPosZ: 1.2, aPosX: -0.6, headTilt: -0.2, twist: -0.3 }),
  ];
  const hey = P({ squash: 1.05, aNegZ: -1.0, aPosZ: 0.8, headNod: -0.2 });
  const char = new Character(rig, poses, idle, hex('#20304a'), hey);
  return { char, lantern, light, pupils };
}

// ------------------------------------------------------------------ Moth, on the speaker

export class Moth {
  private wings: TransformNode[] = [];
  private body: TransformNode;
  private cones: Mesh[] = [];
  private hop = -1;
  constructor(scene: Scene, z: number) {
    const boxMat = toon(scene, '#2a2236', 0.3, 'spk:box');
    const coneMat = toon(scene, '#4b4560', 0.3, 'spk:cone');
    const trim = toon(scene, '#e0a943', 0.35, 'wick:gold');
    const fluff = toon(scene, '#f4ecdc', 0.45, 'moth:fluff');
    const fluff2 = toon(scene, '#ffffff', 0.5, 'moth:fluff2');
    const feather = toon(scene, '#c9a46a', 0.35, 'moth:feather');
    const eyeMat = toon(scene, '#120a1c', 0.1, 'moth:eye');
    const shine = glowing(scene, '#ffffff', 1, 'moth:shine');

    const spk = node(scene, 'speaker', null, [0, 0, z]);
    const box = CreateBox('spk:box', { width: 1.9, height: 1.25, depth: 0.95 }, scene);
    box.parent = spk; box.position.y = 0.625; box.material = boxMat; outlineBox(box, 1.9, 1.25, 0.95, 0.025);
    for (const sx of [-1, 1]) {
      const ring = CreateTorus('spk:ring', { diameter: 0.66, thickness: 0.06, tessellation: 28 }, scene);
      ring.parent = spk; ring.position.set(sx * 0.46, 0.62, -0.48); ring.rotation.x = Math.PI / 2; ring.material = trim;
      const cone = CreateCylinder('spk:cone', { height: 0.08, diameterTop: 0.2, diameterBottom: 0.6, tessellation: 28 }, scene);
      cone.parent = spk; cone.position.set(sx * 0.46, 0.62, -0.47); cone.rotation.x = Math.PI / 2; cone.material = coneMat;
      this.cones.push(cone);
    }
    const top = CreateBox('spk:top', { width: 1.1, height: 0.5, depth: 0.7 }, scene);
    top.parent = spk; top.position.y = 1.5; top.material = boxMat; outlineBox(top, 1.1, 0.5, 0.7, 0.025);
    const tw = CreateCylinder('spk:tweeter', { height: 0.06, diameterTop: 0.08, diameterBottom: 0.26, tessellation: 20 }, scene);
    tw.parent = spk; tw.position.set(0, 1.5, -0.36); tw.rotation.x = Math.PI / 2; tw.material = coneMat;

    const body = node(scene, 'moth', spk, [0, 1.75, 0.05]);
    this.body = body;
    sph(scene, 'moth:body', body, [0, 0.25, 0], [0.5, 0.56, 0.46], fluff, 0.02);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      sph(scene, 'moth:collar', body, [Math.sin(a) * 0.19, 0.5, -Math.cos(a) * 0.17], [0.2, 0.16, 0.2], fluff2, 0.012);
    }
    const head = node(scene, 'moth:head', body, [0, 0.66, -0.02]);
    sph(scene, 'moth:head', head, [0, 0, 0], [0.4, 0.36, 0.36], fluff, 0.018);
    for (const sx of [-1, 1]) {
      sph(scene, 'moth:eye', head, [sx * 0.11, 0.02, -0.14], [0.16, 0.18, 0.12], eyeMat, 0.01);
      sph(scene, 'moth:shine', head, [sx * 0.11 + 0.03, 0.06, -0.2], [0.04, 0.04, 0.02], shine);
      const path = [new Vector3(sx * 0.06, 0.15, -0.05), new Vector3(sx * 0.14, 0.32, -0.08), new Vector3(sx * 0.26, 0.42, -0.02)];
      const ant = CreateTube('moth:antenna', { path, radius: 0.012, tessellation: 8 }, scene);
      ant.parent = head; ant.material = feather;
      const plume = sph(scene, 'moth:plume', head, [sx * 0.27, 0.43, -0.02], [0.08, 0.16, 0.03], feather);
      plume.rotation.z = sx * -0.8;
      cap(scene, 'moth:leg', body, [sx * 0.13, 0.02, -0.18], 0.2, 0.025, feather);
    }
    const wingTex = painted(scene, 'moth:wing', 256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const grd = g.createRadialGradient(w * 0.1, h * 0.5, 10, w * 0.4, h * 0.5, w * 0.6);
      grd.addColorStop(0, '#fff2df'); grd.addColorStop(0.55, '#d7b6ff'); grd.addColorStop(1, '#8f6ad8');
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(w * 0.04, h * 0.5);
      g.bezierCurveTo(w * 0.3, h * 0.0, w * 0.95, h * 0.02, w * 0.96, h * 0.35);
      g.bezierCurveTo(w * 0.98, h * 0.6, w * 0.6, h * 0.95, w * 0.3, h * 0.9);
      g.bezierCurveTo(w * 0.15, h * 0.85, w * 0.05, h * 0.65, w * 0.04, h * 0.5);
      g.fill();
      g.lineWidth = 7; g.strokeStyle = '#2a1840'; g.stroke();
      g.fillStyle = '#ffb35c'; g.beginPath(); g.arc(w * 0.62, h * 0.42, w * 0.11, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2a1840'; g.beginPath(); g.arc(w * 0.62, h * 0.42, w * 0.05, 0, Math.PI * 2); g.fill();
    });
    wingTex.hasAlpha = true;
    const wingMat = new StandardMaterial('moth:wingmat', scene);
    wingMat.diffuseTexture = wingTex; wingMat.useAlphaFromDiffuseTexture = true;
    wingMat.emissiveColor = new Color3(0.35, 0.3, 0.4); wingMat.specularColor = Color3.Black();
    wingMat.backFaceCulling = false;
    for (const sx of [-1, 1]) {
      const pivot = node(scene, 'moth:wingpivot', body, [sx * 0.08, 0.38, 0.16]);
      const wing = CreatePlane('moth:wing', { size: 0.85 }, scene);
      wing.parent = pivot; wing.material = wingMat;
      wing.position.set(sx * 0.38, 0.05, 0);
      wing.scaling.x = sx;
      this.wings.push(pivot);
    }
  }

  cheer(now: number): void { this.hop = now; }

  update(now: number, beatPhase: number, beat: number): void {
    const b = Math.pow(1 - beatPhase, 2);
    const hopT = now - this.hop;
    const hop = hopT >= 0 && hopT < 0.5 ? Math.sin((hopT / 0.5) * Math.PI) * 0.25 : 0;
    this.body.position.y = 1.75 + hop;
    this.body.scaling.y = 1 - 0.07 * b;
    this.body.rotation.z = (beat % 2 === 0 ? 1 : -1) * 0.06 * b;
    this.wings.forEach((w, i) => { w.rotation.y = (i === 0 ? 1 : -1) * (0.35 + 0.55 * b + hop * 2); });
    for (const c of this.cones) c.scaling.y = 1 + 0.9 * b;
  }
}
