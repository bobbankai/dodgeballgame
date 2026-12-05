// The note field, drawn by Babylon in a second scene over the stage with an orthographic
// camera whose units are CSS pixels (origin at the screen centre, y up). Wick's lanes on the
// left, Rook's on the right; in portrait or middlescroll, Rook's lanes alone, across the width.

import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { buildHudTextures, type HudTextures } from './textures';
import type { ChartNote } from '../music/chart';
import { options } from '../save';

/** arrow rotation per lane (textures point up) */
const ROT = [Math.PI / 2, Math.PI, 0, -Math.PI / 2];

export type Rating = 'blazing' | 'bright' | 'flicker' | 'snuffed';

interface Popup { m: Mesh; vx: number; vy: number; life: number; max: number; base: number }

export interface Layout {
  W: number; H: number; size: number; gap: number; strumY: number; dir: number;
  oppX: number; plyX: number; showOpp: boolean; middle: boolean;
}

export class Hud {
  readonly scene: Scene;
  private readonly cam: FreeCamera;
  private readonly tex: HudTextures;
  private readonly base: Mesh;
  layout!: Layout;
  private receptors: Mesh[][] = [[], []];
  private press = [false, false, false, false];
  private confirmT: number[][] = [[0, 0, 0, 0], [0, 0, 0, 0]];
  private confirmHold: boolean[][] = [[false, false, false, false], [false, false, false, false]];
  private heads: Mesh[] = [];
  private trails: Mesh[] = [];
  private tails: Mesh[] = [];
  private splashes: { m: Mesh; t: number }[] = [];
  private popups: Popup[] = [];
  private free: Mesh[] = [];
  private countSprite: Mesh;
  private countT = 9;
  private zoom = 0;
  private first = 0;
  chart: ChartNote[] = [];
  speed = 2;
  visible = false;

  constructor(engine: AbstractEngine) {
    const scene = new Scene(engine);
    scene.autoClear = false;
    scene.autoClearDepthAndStencil = true;
    scene.clearColor = new Color4(0, 0, 0, 0);
    scene.skipPointerMovePicking = true;
    this.scene = scene;
    const cam = new FreeCamera('hudcam', new Vector3(0, 0, -10), scene);
    cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
    cam.setTarget(Vector3.Zero());
    cam.inputs.clear();
    cam.minZ = 0.1; cam.maxZ = 100;
    this.cam = cam;
    this.tex = buildHudTextures(scene);
    this.base = CreatePlane('sprite', { size: 1 }, scene);
    this.base.isVisible = false;
    this.base.alwaysSelectAsActiveMesh = true;
    for (let side = 0; side < 2; side++) {
      for (let l = 0; l < 4; l++) {
        const m = this.sprite(this.tex.receptor, 0);
        m.rotation.z = ROT[l];
        this.receptors[side].push(m);
      }
    }
    this.countSprite = this.sprite(this.tex.count[0], 3);
    this.countSprite.isVisible = false;
    this.resize();
  }

  private sprite(mat: StandardMaterial, group: number): Mesh {
    const m = this.base.clone('s', null, true) as Mesh;
    m.material = mat;
    m.isVisible = true;
    m.renderingGroupId = group;
    m.alwaysSelectAsActiveMesh = true;
    m.isPickable = false;
    return m;
  }

  private take(list: Mesh[], i: number, group: number): Mesh {
    while (list.length <= i) {
      const m = this.sprite(this.tex.note[0], group);
      list.push(m);
    }
    return list[i];
  }

  /** compile every sprite material once so the first notes don't stall */
  warm(): Promise<void> {
    const mats = [...this.tex.note, ...this.tex.pressed, ...this.tex.confirm, ...this.tex.trail, ...this.tex.tail, ...this.tex.splash,
      ...Object.values(this.tex.rating), ...this.tex.digits, ...this.tex.count];
    const tmp = mats.map((mat) => { const m = this.sprite(mat, 0); m.position.set(0, -1e5, 0); return m; });
    return this.scene.whenReadyAsync().then(() => { this.scene.render(); tmp.forEach((m) => m.dispose()); });
  }

  resize(): void {
    const engine = this.scene.getEngine();
    const canvas = engine.getRenderingCanvas() as HTMLCanvasElement;
    const W = canvas.clientWidth || 800, H = canvas.clientHeight || 600;
    const portrait = W < H * 1.1;
    const middle = portrait || options.middlescroll;
    const size = middle ? Math.min(W / 4.5, H * 0.13, 150) : Math.min(H * 0.145, W / 9.5, 140);
    // in portrait the lanes sit over the four touch columns (each a quarter of the width)
    const gap = portrait ? Math.max(size * 1.04, Math.min(W / 4, size * 1.3)) : size * (middle ? 1.04 : 1.02);
    const dir = options.downscroll ? -1 : 1;
    const strumY = dir * (H / 2 - size * 0.85);
    this.layout = {
      W, H, size, gap, strumY, dir,
      oppX: -W / 4, plyX: middle ? 0 : W / 4,
      showOpp: !middle, middle,
    };
    for (let side = 0; side < 2; side++) {
      const cx = side === 0 ? this.layout.oppX : this.layout.plyX;
      this.receptors[side].forEach((m, l) => {
        m.position.set(cx + (l - 1.5) * gap, strumY, 0);
        m.isVisible = this.visible && (side === 1 || this.layout.showOpp);
      });
    }
  }

  /** player pressed or released a lane */
  setPressed(lane: number, on: boolean): void { this.press[lane] = on; }

  /** a lane was hit: flash its receptor; held = keep lit for a sustain */
  confirm(side: number, lane: number, held = false): void {
    this.confirmT[side][lane] = 0.16;
    this.confirmHold[side][lane] = held;
  }

  release(side: number, lane: number): void { this.confirmHold[side][lane] = false; }

  splash(lane: number): void {
    let s = this.splashes.find((x) => x.t <= 0);
    if (!s) { s = { m: this.sprite(this.tex.splash[0], 3), t: 0 }; this.splashes.push(s); }
    s.m.material = this.tex.splash[lane];
    s.t = 0.32;
    const r = this.receptors[1][lane];
    s.m.position.copyFrom(r.position);
    s.m.isVisible = true;
  }

  private pop(mat: StandardMaterial, x: number, y: number, w: number, h: number, vy: number, vx = 0, life = 0.75): void {
    const m = this.free.pop() ?? this.sprite(mat, 3);
    m.material = mat;
    m.position.set(x, y, 0);
    m.scaling.set(w, h, 1);
    m.isVisible = true;
    m.visibility = 1;
    this.popups.push({ m, vx, vy, life, max: life, base: w });
  }

  rating(kind: Rating, combo: number): void {
    const L = this.layout;
    const s = L.size;
    const x = L.middle ? 0 : L.plyX - L.gap * 3.4;
    const y = L.middle ? -L.dir * L.H * 0.06 : -L.dir * s * 0.1;
    // only the newest judgement stays readable: older ones fade out fast
    for (const p of this.popups) p.life = Math.min(p.life, 0.1);
    this.pop(this.tex.rating[kind], x, y, s * 1.7, s * 0.53, s * (1.4 + Math.random() * 0.5), (Math.random() - 0.5) * 20, 0.6);
    if (combo >= 5 && kind !== 'snuffed') {
      const digits = String(combo);
      const dw = s * 0.34;
      for (let i = 0; i < digits.length; i++) {
        const dx = x - ((digits.length - 1) / 2) * dw * 0.92 + i * dw * 0.92;
        this.pop(this.tex.digits[Number(digits[i])], dx, y - s * 0.5, dw, dw * 1.33, s * (1.1 + Math.random() * 0.8), (Math.random() - 0.5) * 30, 0.7);
      }
    }
  }

  countdown(i: number): void {
    this.countSprite.material = this.tex.count[i];
    this.countT = 0;
  }

  bump(amount = 1): void { this.zoom = Math.max(this.zoom, 0.03 * amount); }

  show(v: boolean): void {
    this.visible = v;
    this.resize();
    if (!v) {
      for (const list of [this.heads, this.trails, this.tails]) for (const m of list) m.isVisible = false;
      for (const p of this.popups) { p.m.isVisible = false; this.free.push(p.m); }
      this.popups = [];
      for (const s of this.splashes) { s.t = 0; s.m.isVisible = false; }
      this.countSprite.isVisible = false;
    }
  }

  reset(chart: ChartNote[], speed: number): void {
    this.chart = chart;
    this.speed = speed;
    this.first = 0;
    this.press = [false, false, false, false];
    this.confirmT = [[0, 0, 0, 0], [0, 0, 0, 0]];
    this.confirmHold = [[false, false, false, false], [false, false, false, false]];
  }

  update(dt: number, pos: number): void {
    const L = this.layout;
    // camera, with the bar bump
    this.zoom *= Math.exp(-dt * 6);
    const z = 1 / (1 + this.zoom);
    this.cam.orthoLeft = (-L.W / 2) * z; this.cam.orthoRight = (L.W / 2) * z;
    this.cam.orthoTop = (L.H / 2) * z; this.cam.orthoBottom = (-L.H / 2) * z;
    if (!this.visible) return;

    const s = L.size;
    // receptors
    for (let side = 0; side < 2; side++) {
      for (let l = 0; l < 4; l++) {
        const m = this.receptors[side][l];
        if (side === 0 && !L.showOpp) { m.isVisible = false; continue; }
        m.isVisible = true;
        const c = this.confirmT[side][l] = Math.max(0, this.confirmT[side][l] - dt);
        const lit = c > 0 || this.confirmHold[side][l];
        if (lit) {
          m.material = this.tex.confirm[l];
          const k = this.confirmHold[side][l] ? 1.05 + Math.sin(pos * 40) * 0.02 : 1 + c * 0.6;
          m.scaling.set(s * k, s * k, 1);
        } else if (side === 1 && this.press[l]) {
          m.material = this.tex.pressed[l];
          m.scaling.set(s * 0.88, s * 0.88, 1);
        } else {
          m.material = this.tex.receptor;
          m.scaling.set(s, s, 1);
        }
      }
    }

    // notes
    const pps = this.speed * s * 4.2;
    const ahead = (L.H + s) / pps;
    const chart = this.chart;
    while (this.first < chart.length && chart[this.first].t + chart[this.first].len < pos - 0.6) this.first++;
    let nh = 0, nt = 0, ne = 0;
    for (let i = this.first; i < chart.length; i++) {
      const n = chart[i];
      if (n.t > pos + ahead) break;
      if (n.who === 0 && !L.showOpp) continue;
      const cx = (n.who === 0 ? L.oppX : L.plyX) + (n.lane - 1.5) * L.gap;
      const yAt = (t: number) => L.strumY - L.dir * (t - pos) * pps;
      const dim = n.missed || n.dropped ? 0.35 : 1;
      if (n.len > 0) {
        const endT = n.t + n.len;
        if (endT >= pos - 0.05 && !(n.done && !n.dropped)) {
          const startT = (n.hit && !n.dropped) ? Math.max(pos, n.t) : n.t;
          if (endT > startT) {
            const y0 = yAt(startT), y1 = yAt(endT);
            const tw = s * 0.42;
            const capH = tw;
            const bodyLen = Math.abs(y1 - y0) - capH * 0.5;
            if (bodyLen > 0) {
              const tm = this.take(this.trails, nt++, 1);
              tm.material = this.tex.trail[n.lane];
              tm.position.set(cx, (y0 + (y1 + L.dir * capH * 0.5)) / 2, 0);
              tm.scaling.set(tw, bodyLen, 1);
              tm.rotation.z = 0;
              tm.visibility = dim * 0.9;
              tm.isVisible = true;
            }
            const em = this.take(this.tails, ne++, 1);
            em.material = this.tex.tail[n.lane];
            em.position.set(cx, y1 + L.dir * capH * 0.5 * (bodyLen > 0 ? 0 : 0), 0);
            em.scaling.set(tw, capH, 1);
            em.rotation.z = L.dir > 0 ? 0 : Math.PI;
            em.visibility = dim * 0.9;
            em.isVisible = true;
          }
        }
      }
      if (!n.hit) {
        const y = yAt(n.t);
        if (y * L.dir < -L.H) continue;
        const hm = this.take(this.heads, nh++, 2);
        hm.material = this.tex.note[n.lane];
        hm.position.set(cx, y, 0);
        hm.rotation.z = ROT[n.lane];
        hm.scaling.set(s, s, 1);
        hm.visibility = dim;
        hm.isVisible = true;
      }
    }
    for (let i = nh; i < this.heads.length; i++) this.heads[i].isVisible = false;
    for (let i = nt; i < this.trails.length; i++) this.trails[i].isVisible = false;
    for (let i = ne; i < this.tails.length; i++) this.tails[i].isVisible = false;

    // splashes
    for (const sp of this.splashes) {
      if (sp.t <= 0) { sp.m.isVisible = false; continue; }
      sp.t -= dt;
      const k = 1 - sp.t / 0.32;
      sp.m.scaling.set(s * (1 + k * 0.7), s * (1 + k * 0.7), 1);
      sp.m.visibility = Math.max(0, 1 - k);
      sp.m.rotation.z = k * 0.6;
    }
    // popups
    const g = s * 14;
    this.popups = this.popups.filter((p) => {
      p.life -= dt;
      if (p.life <= 0) { p.m.isVisible = false; this.free.push(p.m); return false; }
      p.m.position.x += p.vx * dt;
      p.m.position.y += p.vy * dt;
      p.vy -= g * dt;
      const age = p.max - p.life;
      p.m.visibility = Math.min(1, p.life / 0.25);
      const sc = age < 0.06 ? 1.15 - age * 2.5 : 1;
      p.m.scaling.x = p.base * sc;
      return true;
    });
    // count-in
    this.countT += dt;
    if (this.countT < 0.6) {
      const k = this.countT / 0.6;
      this.countSprite.isVisible = true;
      const w = s * 3.2 * (1.15 - 0.15 * Math.min(1, k * 4));
      this.countSprite.scaling.set(w, w / 2, 1);
      this.countSprite.position.set(L.middle ? 0 : 0, 0, 0);
      this.countSprite.visibility = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    } else this.countSprite.isVisible = false;
  }
}
