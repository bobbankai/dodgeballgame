// The night market: a boardwalk stage between striped stalls, strings of paper lanterns
// overhead, rooftops and a big moon behind. Wick sings on the left, Rook on the right, Moth
// bobs on the speaker in the middle. The camera leans toward whoever is singing and bumps
// on every bar.

import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Material } from '@babylonjs/core/Materials/material';
import '@babylonjs/core/Layers/effectLayerSceneComponent';
import '@babylonjs/core/Meshes/instancedMesh';
import { glowing, hex, outlineBox, painted, toon } from './toon';
import { Character, Moth, buildRook, buildWick } from './characters';
import { rng } from '../music/compose';

export const WICK_X = -2.75;
export const ROOK_X = 2.65;

export class World {
  readonly scene: Scene;
  readonly camera: FreeCamera;
  readonly rook: Character;
  readonly wick: Character;
  readonly moth: Moth;
  private glow: GlowLayer | null = null;
  private readonly glowMats = new Set<Material>();
  private readonly wickLantern: StandardMaterial;
  private readonly wickLight: PointLight;
  private readonly wickPupils: StandardMaterial;
  private readonly stringMats: StandardMaterial[] = [];
  private readonly lanterns: { m: Mesh | InstancedMesh; phase: number; base: number }[] = [];
  private readonly flies: { m: InstancedMesh; p: Vector3; v: Vector3; ph: number }[] = [];
  private focus = 0;
  private readonly pupilBase = hex('#ffe066');
  private focusTarget = 0;
  private zoom = 0;
  private beatGlow = 0;
  /** extra camera pull for title/game-over shots: 0 = gameplay framing */
  private shotName: 'play' | 'title' | 'gameover' = 'title';
  private shotBlend = 1;
  private readonly look = new Vector3(0, 1.45, 0);
  private canal: Texture | null = null;

  get shot(): 'play' | 'title' | 'gameover' { return this.shotName; }
  /** change the camera shot; it eases over for a second, then locks on */
  set shot(s: 'play' | 'title' | 'gameover') {
    if (s !== this.shotName) { this.shotName = s; this.shotBlend = 0; }
  }

  constructor(engine: AbstractEngine, lowQuality: boolean) {
    const scene = new Scene(engine);
    this.scene = scene;
    scene.clearColor = new Color4(0.027, 0.016, 0.1, 1);
    scene.ambientColor = new Color3(0.2, 0.15, 0.3);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.018;
    scene.fogColor = hex('#2a1a4a');
    scene.skipPointerMovePicking = true;

    const cam = new FreeCamera('cam', new Vector3(0, 2.0, -9.2), scene);
    cam.setTarget(new Vector3(0, 1.45, 0));
    cam.minZ = 0.1; cam.maxZ = 200;
    cam.fov = 0.78;
    cam.inputs.clear();
    this.camera = cam;

    const hemi = new HemisphericLight('sky', new Vector3(0, 1, -0.4), scene);
    hemi.intensity = 0.62; hemi.diffuse = hex('#b9a6ff'); hemi.groundColor = hex('#5a2c42'); hemi.specular = Color3.Black();
    const key = new DirectionalLight('key', new Vector3(0.35, -0.75, 0.55), scene);
    key.intensity = 0.85; key.diffuse = hex('#ffd6a6'); key.specular = Color3.Black();
    const warm = new PointLight('market', new Vector3(0, 3.6, 0.5), scene);
    warm.diffuse = hex('#ff9f5a'); warm.specular = Color3.Black(); warm.intensity = 0.55; warm.range = 12;

    this.buildSky();
    this.buildGround();
    this.buildStalls();
    this.buildStrings();
    this.buildFlies(lowQuality ? 10 : 26);

    this.moth = new Moth(scene, 2.3);
    this.rook = buildRook(scene, ROOK_X);
    const w = buildWick(scene, WICK_X);
    this.wick = w.char;
    this.wickLantern = w.lantern;
    this.wickLight = w.light;
    this.wickPupils = w.pupils;
    this.markGlow(w.pupils, scene.getMaterialByName('rook:lens') as Material, scene.getMaterialByName('rook:white') as Material, scene.getMaterialByName('moth:shine') as Material);

    for (const m of scene.materials) m.freeze?.();
    this.wickLantern.unfreeze(); this.wickPupils.unfreeze();
    for (const m of this.stringMats) m.unfreeze();
    for (const m of this.rook.rig.mats) m.unfreeze();
    for (const m of this.wick.rig.mats) m.unfreeze();
    scene.getMaterialByName('canal')?.unfreeze();
    this.setQuality(lowQuality);
  }

  setQuality(low: boolean): void {
    if (low && this.glow) { this.glow.dispose(); this.glow = null; }
    if (!low && !this.glow) {
      const g = new GlowLayer('glow', this.scene, { mainTextureRatio: 0.4, blurKernelSize: 40 });
      g.intensity = 0.85;
      g.customEmissiveColorSelector = (_mesh, _sub, mat, result) => {
        if (mat === this.wickLantern) {
          result.set(0.45, 0.4, 0.35, 1); // multiplied by the paper texture
        } else if (mat && this.glowMats.has(mat)) {
          const e = (mat as StandardMaterial).emissiveColor;
          result.set(e.r, e.g, e.b, 1);
        } else result.set(0, 0, 0, 0);
      };
      this.glow = g;
    }
  }

  private markGlow(...mats: Material[]): void { for (const m of mats) if (m) this.glowMats.add(m); }

  private buildSky(): void {
    const s = this.scene;
    // the painted band is the lower 512 px; above it the night carries on up for tall (portrait) views
    const tex = painted(s, 'sky', 1024, 1280, (g, w, full) => {
      const top = full - 512, h = 512;
      g.fillStyle = '#07041a'; g.fillRect(0, 0, w, full);
      const up = g.createLinearGradient(0, 0, 0, top);
      up.addColorStop(0, '#07041a'); up.addColorStop(1, '#0d0820');
      g.fillStyle = up; g.fillRect(0, 0, w, top);
      g.translate(0, top);
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#0d0820'); grd.addColorStop(0.45, '#2a1650'); grd.addColorStop(0.8, '#6b2f6a'); grd.addColorStop(1, '#c4547a');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      const r = rng(77);
      for (let i = 0; i < 760; i++) {
        const x = r() * w, y = -top + r() * (top + h * 0.6), a = 0.3 + r() * 0.7, sz = r() < 0.08 ? 2.2 : 1.1;
        g.fillStyle = `rgba(255,246,220,${a})`; g.beginPath(); g.arc(x, y, sz, 0, Math.PI * 2); g.fill();
      }
      // moon with a soft halo
      const mx = w * 0.7, my = h * 0.22;
      const halo = g.createRadialGradient(mx, my, 20, mx, my, 160);
      halo.addColorStop(0, 'rgba(255,236,200,0.55)'); halo.addColorStop(1, 'rgba(255,236,200,0)');
      g.fillStyle = halo; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff1d2'; g.beginPath(); g.arc(mx, my, 46, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(220,200,170,0.5)';
      for (const [dx, dy, rr] of [[-14, -8, 9], [12, 10, 7], [6, -18, 5]]) { g.beginPath(); g.arc(mx + dx, my + dy, rr, 0, Math.PI * 2); g.fill(); }
      // distant hills
      g.fillStyle = '#3a1d4f';
      g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, h * 0.74 - Math.sin(x * 0.006) * 40 - Math.sin(x * 0.017 + 1) * 18);
      g.lineTo(w, h); g.fill();
    }, false);
    const m = new StandardMaterial('skymat', s);
    m.emissiveTexture = tex; m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black();
    m.disableLighting = true; m.fogEnabled = false;
    const p = CreatePlane('sky', { width: 150, height: 187.5 }, s);
    p.position.set(0, -19.5 + 187.5 / 2, 60); p.material = m;

    // a far rooftop skyline with lit windows
    const city = painted(s, 'city', 1024, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const r = rng(9);
      let x = 0;
      while (x < w) {
        const bw = 40 + r() * 70, bh = 60 + r() * 140;
        g.fillStyle = '#1e1033';
        g.fillRect(x, h - bh, bw, bh);
        // pitched roof with upturned eaves
        g.beginPath(); g.moveTo(x - 8, h - bh); g.quadraticCurveTo(x + bw / 2, h - bh - 34, x + bw + 8, h - bh); g.fill();
        g.fillStyle = 'rgba(255,190,100,0.85)';
        for (let wy = h - bh + 14; wy < h - 10; wy += 22) for (let wx = x + 8; wx < x + bw - 12; wx += 18) if (r() < 0.35) g.fillRect(wx, wy, 8, 10);
        x += bw + 4 + r() * 20;
      }
    });
    city.hasAlpha = true;
    const cm = new StandardMaterial('citymat', s);
    cm.diffuseTexture = city; cm.useAlphaFromDiffuseTexture = true; cm.emissiveColor = new Color3(1, 1, 1);
    cm.disableLighting = true; cm.specularColor = Color3.Black();
    const cp = CreatePlane('city', { width: 90, height: 22 }, s);
    cp.position.set(0, 7, 30); cp.material = cm;
  }

  private buildGround(): void {
    const s = this.scene;
    const tex = painted(s, 'planks', 512, 512, (g, w, h) => {
      const r = rng(31);
      const rows = 8;
      for (let i = 0; i < rows; i++) {
        const y = (i / rows) * h;
        const tone = 0.8 + r() * 0.3;
        g.fillStyle = `rgb(${Math.round(120 * tone)},${Math.round(72 * tone)},${Math.round(52 * tone)})`;
        g.fillRect(0, y, w, h / rows);
        g.strokeStyle = 'rgba(60,30,20,0.35)'; g.lineWidth = 2;
        for (let k = 0; k < 5; k++) {
          g.beginPath(); const yy = y + 6 + r() * (h / rows - 12);
          g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + (r() - 0.5) * 8, w * 0.6, yy + (r() - 0.5) * 8, w, yy); g.stroke();
        }
        g.fillStyle = '#2b1612'; g.fillRect(0, y, w, 4);
        const seam = r() * w;
        g.fillRect(seam, y, 4, h / rows);
        g.fillStyle = '#1a0d0a';
        g.beginPath(); g.arc(seam - 10, y + 14, 3, 0, Math.PI * 2); g.arc(seam + 14, y + 14, 3, 0, Math.PI * 2); g.fill();
      }
    });
    tex.uScale = 6; tex.vScale = 5;
    tex.wrapU = Texture.WRAP_ADDRESSMODE; tex.wrapV = Texture.WRAP_ADDRESSMODE;
    const m = toon(s, '#ffffff', 0.18, 'ground');
    m.diffuseTexture = tex;
    // long enough toward the camera to fill the bottom of tall portrait views
    const ground = CreateGround('ground', { width: 44, height: 36 }, s);
    ground.position.z = -2;
    ground.material = m;
    // a darker street beyond the boardwalk
    const street = CreateGround('street', { width: 120, height: 60 }, s);
    street.position.set(0, -0.02, 40);
    street.material = toon(s, '#2b1d3a', 0.2, 'street');
    // the boardwalk's front edge
    const edge = CreateBox('edge', { width: 44, height: 0.25, depth: 0.3 }, s);
    edge.position.set(0, -0.1, -20); edge.material = toon(s, '#5a321f', 0.25, 'edge');
    // dark canal water below the front of the boardwalk (seen in tall portrait views)
    const water = painted(s, 'canal', 512, 256, (g, w, h) => {
      g.fillStyle = '#120a26'; g.fillRect(0, 0, w, h);
      const r = rng(9);
      // broken streaks of lantern light on the ripples
      const cols = ['255,154,60', '255,207,90', '255,111,168', '255,90,78'];
      for (let i = 0; i < 150; i++) {
        const x = r() * w, y = r() * h, len = 8 + r() * 34, c = cols[i % 4];
        g.fillStyle = `rgba(${c},${0.12 + r() * 0.3})`;
        g.fillRect(x, y, len, 1.5 + r() * 2);
      }
    });
    water.uScale = 3; water.vScale = 2;
    water.wrapU = Texture.WRAP_ADDRESSMODE; water.wrapV = Texture.WRAP_ADDRESSMODE;
    const wm = new StandardMaterial('canal', s);
    wm.diffuseColor = Color3.Black(); wm.specularColor = Color3.Black();
    wm.emissiveTexture = water; wm.disableLighting = true;
    const canal = CreateGround('canal', { width: 120, height: 40 }, s);
    canal.position.set(0, -0.6, -40);
    canal.material = wm;
    this.canal = water;
  }

  private buildStalls(): void {
    const s = this.scene;
    const wood = toon(s, '#7a4a2e', 0.3, 'stall:wood');
    const woodLight = toon(s, '#a8693e', 0.3, 'stall:top');
    const post = toon(s, '#4a2c1c', 0.3, 'stall:post');
    const palettes = [['#e2425a', '#fff1d6'], ['#27b3a6', '#fff1d6'], ['#f0a23a', '#5b2a6e'], ['#7a5cff', '#fff1d6']];
    const goodsColors = ['#ff7a3c', '#ffd23f', '#e2425a', '#9be564', '#c48cff'];
    const r = rng(5);
    const spots: [number, number][] = [[-10.5, 6.2], [-6.0, 5.2], [6.0, 5.2], [10.5, 6.2]];
    spots.forEach(([x, z], i) => {
      const root = new TransformNode('stall', s);
      root.position.set(x, 0, z);
      root.rotation.y = x < 0 ? 0.18 : -0.18;
      const counter = CreateBox('counter', { width: 3.2, height: 1.05, depth: 1.2 }, s);
      counter.parent = root; counter.position.y = 0.525; counter.material = wood; outlineBox(counter, 3.2, 1.05, 1.2);
      const top = CreateBox('countertop', { width: 3.4, height: 0.1, depth: 1.35 }, s);
      top.parent = root; top.position.y = 1.1; top.material = woodLight;
      for (const px of [-1.55, 1.55]) for (const pz of [-0.55, 0.55]) {
        const p = CreateCylinder('post', { height: 2.9, diameter: 0.12, tessellation: 10 }, s);
        p.parent = root; p.position.set(px, 1.45, pz); p.material = post;
      }
      const [c1, c2] = palettes[i];
      const stripes = painted(s, `awning${i}`, 512, 256, (g, w, h) => {
        for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? c2 : c1; g.fillRect((k / 8) * w, 0, w / 8, h); }
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, h * 0.82, w, h * 0.18);
      });
      const am = toon(s, '#ffffff', 0.35, `awning${i}`);
      am.diffuseTexture = stripes;
      const awning = CreateBox('awning', { width: 3.7, height: 0.08, depth: 1.8 }, s);
      awning.parent = root; awning.position.set(0, 2.95, -0.25); awning.rotation.x = -0.32; awning.material = am;
      outlineBox(awning, 3.7, 0.08, 1.8, 0.02);
      // scalloped valance along the front
      for (let k = 0; k < 9; k++) {
        const sc = CreateSphere('scallop', { diameter: 0.42, segments: 8, slice: 0.5 }, s);
        sc.parent = root; sc.position.set(-1.65 + k * 0.41, 2.68, -1.08); sc.rotation.x = Math.PI; sc.scaling.z = 0.25;
        sc.material = toon(s, k % 2 ? c2 : c1, 0.35);
      }
      // goods on the counter
      for (let k = 0; k < 9; k++) {
        const kind = r();
        const gx = -1.35 + k * 0.34, gz = -0.25 + (r() - 0.5) * 0.3;
        if (kind < 0.55) {
          const b = CreateSphere('fruit', { diameter: 0.22, segments: 8 }, s);
          b.parent = root; b.position.set(gx, 1.26, gz); b.material = toon(s, goodsColors[Math.floor(r() * goodsColors.length)], 0.35);
        } else {
          const j = CreateCylinder('jar', { height: 0.3, diameter: 0.18, tessellation: 12 }, s);
          j.parent = root; j.position.set(gx, 1.3, gz);
          const jm = glowing(s, goodsColors[Math.floor(r() * goodsColors.length)], 0.55);
          j.material = jm; this.markGlow(jm);
        }
      }
      // a hanging sign with a painted emblem
      const sign = painted(s, `sign${i}`, 256, 128, (g, w, h) => {
        g.fillStyle = '#3a2216'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#e0a943'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
        g.fillStyle = c1;
        const cx = w / 2, cy = h / 2;
        g.beginPath();
        if (i === 0) { g.ellipse(cx, cy, 46, 22, 0, 0, Math.PI * 2); g.moveTo(cx + 40, cy); g.lineTo(cx + 70, cy - 22); g.lineTo(cx + 70, cy + 22); }
        else if (i === 1) { g.arc(cx, cy, 34, 0.6, Math.PI * 2 - 0.6); g.lineTo(cx, cy); }
        else if (i === 2) { for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2; const rr = k % 2 ? 16 : 38; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } }
        else { g.arc(cx, cy, 34, 0, Math.PI * 2); g.fill(); g.fillStyle = '#3a2216'; g.beginPath(); g.arc(cx + 14, cy - 8, 30, 0, Math.PI * 2); }
        g.fill();
      });
      const sm = toon(s, '#ffffff', 0.45, `sign${i}`);
      sm.diffuseTexture = sign;
      const sp = CreatePlane('sign', { width: 1.2, height: 0.6 }, s);
      sp.parent = root; sp.position.set(0, 2.25, -1.25); sp.material = sm;
    });
    // rooftops just behind the stalls
    const roofMat = toon(s, '#2f1b47', 0.3, 'roof');
    const wallMat = toon(s, '#3d2559', 0.3, 'wall');
    const winMat = glowing(s, '#ffbf66', 0.8, 'window');
    this.markGlow(winMat);
    for (const [x, z, w, h] of [[-15, 12, 6, 4.5], [-8, 13, 5, 6], [8, 13, 5, 5.5], [15, 12, 6, 4.2], [0, 17, 7, 7]] as const) {
      const b = CreateBox('house', { width: w, height: h, depth: 4 }, s);
      b.position.set(x, h / 2, z); b.material = wallMat;
      // a diamond-section beam half sunk into the walls makes a pitched roof
      const rn = new TransformNode('roofnode', s);
      rn.position.set(x, h, z); rn.scaling.y = 0.55;
      const roof = CreateBox('roof', { width: w + 0.8, height: 3.1, depth: 3.1 }, s);
      roof.parent = rn; roof.rotation.x = Math.PI / 4;
      roof.material = roofMat;
      for (let k = 0; k < Math.floor(w / 1.6); k++) {
        const win = CreatePlane('win', { width: 0.6, height: 0.8 }, s);
        win.position.set(x - w / 2 + 1 + k * 1.6, h * 0.62, z - 2.02); win.material = winMat;
      }
    }
  }

  private buildStrings(): void {
    const s = this.scene;
    const cordMat = toon(s, '#1b1026', 0.1, 'cord');
    const colors = ['#ff5a4e', '#ff9a3c', '#ffcf5a', '#ff6fa8'];
    const bases: Mesh[] = colors.map((c, i) => {
      const paper = glowing(s, c, 1.0, `lantern${i}`);
      this.stringMats.push(paper);
      this.markGlow(paper);
      const m = CreateLathe(`lantern${i}`, {
        shape: [[0, -0.22], [0.12, -0.22], [0.2, -0.1], [0.22, 0], [0.2, 0.1], [0.12, 0.22], [0, 0.22]].map(([r, y]) => new Vector3(r, y, 0)),
        tessellation: 14,
      }, s);
      m.material = paper;
      m.isVisible = false;
      return m;
    });
    const capBase = CreateCylinder('lanterncap', { height: 0.06, diameter: 0.26, tessellation: 10 }, s);
    capBase.material = cordMat; capBase.isVisible = false;
    const r = rng(12);
    const strings: [number, number, number, number][] = [
      // x0, x1, z, height
      [-13, 13, 0.8, 4.8], [-13, 13, 3.4, 5.4], [-12, 2, -2.0, 4.6], [-2, 12, -2.4, 4.7],
    ];
    strings.forEach(([x0, x1, z, y], si) => {
      const pts: Vector3[] = [];
      const sag = 0.9;
      for (let k = 0; k <= 24; k++) {
        const u = k / 24;
        pts.push(new Vector3(x0 + (x1 - x0) * u, y - sag * 4 * u * (1 - u), z));
      }
      const cord = CreateTube('cord', { path: pts, radius: 0.015, tessellation: 5 }, s);
      cord.material = cordMat;
      const n = Math.floor((x1 - x0) / 1.25);
      for (let k = 1; k < n; k++) {
        const u = k / n;
        const p = new Vector3(x0 + (x1 - x0) * u, y - sag * 4 * u * (1 - u) - 0.32, z);
        const inst = bases[(k + si) % bases.length].createInstance(`l${si}-${k}`);
        inst.position.copyFrom(p);
        const sc = 0.85 + r() * 0.4;
        inst.scaling.setAll(sc);
        const c1 = capBase.createInstance('cap'); c1.parent = inst; c1.position.y = 0.22;
        const c2 = capBase.createInstance('cap'); c2.parent = inst; c2.position.y = -0.22;
        this.lanterns.push({ m: inst, phase: r() * Math.PI * 2, base: p.y });
      }
    });
  }

  private buildFlies(n: number): void {
    const s = this.scene;
    const m = glowing(s, '#ffe08a', 1.4, 'fly');
    this.markGlow(m);
    const base = CreateSphere('fly', { diameter: 0.06, segments: 4 }, s);
    base.material = m; base.isVisible = false;
    const r = rng(41);
    for (let i = 0; i < n; i++) {
      const inst = base.createInstance(`fly${i}`);
      const p = new Vector3((r() - 0.5) * 18, 0.5 + r() * 4, -2 + r() * 8);
      inst.position.copyFrom(p);
      this.flies.push({ m: inst, p, v: new Vector3((r() - 0.5) * 0.4, (r() - 0.5) * 0.2, (r() - 0.5) * 0.3), ph: r() * 6 });
    }
  }

  /** who the camera leans toward: -1 Wick, 0 both, 1 Rook */
  setFocus(f: number): void { this.focusTarget = f; }

  /** zoom kick on the bar */
  bump(amount = 1): void { this.zoom = Math.max(this.zoom, 0.035 * amount); this.beatGlow = 1; }

  beatPulse(): void { this.beatGlow = Math.max(this.beatGlow, 0.5); }

  update(dt: number, now: number, beatPhase: number, beat: number): void {
    const portrait = this.scene.getEngine().getRenderWidth() < this.scene.getEngine().getRenderHeight();
    const cam = this.camera;
    cam.fovMode = portrait ? Camera.FOVMODE_HORIZONTAL_FIXED : Camera.FOVMODE_VERTICAL_FIXED;
    this.focus += (this.focusTarget - this.focus) * (1 - Math.exp(-dt * 2.6));
    this.zoom *= Math.exp(-dt * 5);
    const fx = this.focus * 1.25;
    const baseFov = portrait ? 1.25 : 0.78;
    let px = fx, py = 1.65, pz = -6.9, tx = fx, ty = 1.28;
    if (this.shot === 'title') {
      px = Math.sin(now * 0.12) * 1.2; py = 2.3; pz = -10.5; tx = 0; ty = 1.7;
    } else if (this.shot === 'gameover') {
      px = ROOK_X - 0.6; py = 1.4; pz = -4.6; tx = ROOK_X; ty = 1.0;
    }
    this.shotBlend = Math.min(1, this.shotBlend + dt * 0.9);
    const a = this.shotBlend >= 1 ? 1 : 1 - Math.exp(-dt * 3.5);
    cam.position.set(cam.position.x + (px - cam.position.x) * a, cam.position.y + (py - cam.position.y) * a, cam.position.z + (pz - cam.position.z) * a);
    this.look.set(this.look.x + (tx - this.look.x) * a, this.look.y + (ty - this.look.y) * a, 0);
    cam.setTarget(this.look);
    cam.fov = baseFov * (1 - this.zoom);

    this.beatGlow = Math.max(0, this.beatGlow - dt * 3);
    const pulse = 0.9 + 0.35 * this.beatGlow;
    if (this.glow) this.glow.intensity = 0.75 + 0.35 * this.beatGlow;
    this.stringMats.forEach((m, i) => {
      const base = hex(['#ff5a4e', '#ff9a3c', '#ffcf5a', '#ff6fa8'][i]);
      m.emissiveColor.copyFrom(base.scale(pulse));
    });
    for (const l of this.lanterns) {
      l.m.rotation.z = Math.sin(now * 1.3 + l.phase) * 0.08;
      l.m.position.y = l.base + Math.sin(now * 2 + l.phase) * 0.02;
    }
    if (this.canal) this.canal.uOffset = Math.sin(now * 0.4) * 0.02 + now * 0.004;
    for (const f of this.flies) {
      f.ph += dt;
      f.p.addInPlace(f.v.scale(dt));
      f.p.y += Math.sin(f.ph * 2.1) * dt * 0.15;
      if (Math.abs(f.p.x) > 10) f.v.x *= -1;
      if (f.p.y < 0.4 || f.p.y > 5) f.v.y *= -1;
      if (f.p.z < -3 || f.p.z > 7) f.v.z *= -1;
      f.m.position.copyFrom(f.p);
      const tw = 0.6 + 0.4 * Math.sin(f.ph * 5);
      f.m.scaling.setAll(tw);
    }
    // Wick's lantern flickers, and burns brighter while he sings
    const flick = 0.92 + 0.08 * Math.sin(now * 23) * Math.sin(now * 7.3);
    const sing = this.wick.singing ? 1.15 : 1;
    if (this.wickLantern.emissiveTexture) this.wickLantern.emissiveTexture.level = 0.95 * flick * sing;
    this.wickLight.intensity = 0.8 * flick * sing;
    this.wickPupils.emissiveColor.copyFrom(this.pupilBase.scale(1.2 * sing));

    this.wick.update(dt, now, beatPhase);
    this.rook.update(dt, now, beatPhase);
    this.moth.update(now, beatPhase, beat);
  }
}
