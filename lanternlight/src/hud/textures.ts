// Every HUD sprite is painted on a canvas at start-up: arrows, receptors, sustain trails,
// sparks, rating words, combo digits and the count-in.

import type { Scene } from '@babylonjs/core/scene';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { painted } from '../world/toon';

/** lane colours: left, down, up, right */
export const LANE_COLORS = ['#ff5d8f', '#36c9ff', '#8be04e', '#ffb020'];
const LANE_DARK = ['#8a1f46', '#145a8c', '#3a7a1c', '#8a5200'];
const INK = '#1b1026';

export const DISPLAY_FONT = '"Lilita One", "Arial Black", sans-serif';

/** Up-pointing arrow in a [-1, 1] box (canvas y down). */
function arrowPath(g: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const pts: [number, number][] = [[0, -0.8], [0.8, 0.02], [0.36, 0.02], [0.36, 0.74], [-0.36, 0.74], [-0.36, 0.02], [-0.8, 0.02]];
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * s, cy + y * s) : g.moveTo(cx + x * s, cy + y * s)));
  g.closePath();
}

function drawArrow(g: CanvasRenderingContext2D, w: number, h: number, fill: string, dark: string, opts: { glow?: boolean; hollow?: boolean; alpha?: number } = {}): void {
  g.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2 + 4, s = w * 0.36;
  g.lineJoin = 'round';
  g.globalAlpha = opts.alpha ?? 1;
  if (opts.glow) {
    g.save();
    g.shadowColor = fill; g.shadowBlur = w * 0.12;
    arrowPath(g, cx, cy, s); g.fillStyle = fill; g.fill();
    g.restore();
  }
  arrowPath(g, cx, cy, s);
  g.lineWidth = w * 0.09; g.strokeStyle = INK; g.stroke();
  if (!opts.hollow) {
    const grd = g.createLinearGradient(0, cy - s, 0, cy + s);
    grd.addColorStop(0, opts.glow ? '#ffffff' : fill);
    grd.addColorStop(opts.glow ? 0.35 : 0.55, fill);
    grd.addColorStop(1, dark);
    arrowPath(g, cx, cy, s); g.fillStyle = grd; g.fill();
    // paper-lantern ribs
    g.save(); arrowPath(g, cx, cy, s); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = w * 0.02;
    for (const yy of [-0.25, 0.25]) { g.beginPath(); g.moveTo(cx - s, cy + yy * s); g.lineTo(cx + s, cy + yy * s); g.stroke(); }
    g.restore();
    // highlight
    g.beginPath();
    g.moveTo(cx - 0.55 * s, cy - 0.1 * s); g.lineTo(cx, cy - 0.62 * s);
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = w * 0.04; g.lineCap = 'round'; g.stroke();
  } else {
    arrowPath(g, cx, cy, s); g.fillStyle = fill; g.fill();
  }
  g.globalAlpha = 1;
}

export interface HudTextures {
  note: StandardMaterial[];
  receptor: StandardMaterial;
  pressed: StandardMaterial[];
  confirm: StandardMaterial[];
  trail: StandardMaterial[];
  tail: StandardMaterial[];
  splash: StandardMaterial[];
  rating: Record<'blazing' | 'bright' | 'flicker' | 'snuffed', StandardMaterial>;
  digits: StandardMaterial[];
  count: StandardMaterial[];
}

export function spriteMat(scene: Scene, tex: DynamicTexture, name: string): StandardMaterial {
  tex.hasAlpha = true;
  const m = new StandardMaterial(name, scene);
  m.diffuseTexture = tex;
  m.useAlphaFromDiffuseTexture = true;
  m.disableLighting = true;
  m.emissiveColor = new Color3(1, 1, 1);
  m.specularColor = Color3.Black();
  m.backFaceCulling = false;
  m.fogEnabled = false;
  return m;
}

function textSprite(scene: Scene, name: string, w: number, h: number, text: string, fill: string, size: number, tilt = 0): StandardMaterial {
  const tex = painted(scene, name, w, h, (g) => {
    g.clearRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(tilt);
    g.font = `${size}px ${DISPLAY_FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = size * 0.22; g.strokeStyle = INK; g.strokeText(text, 0, 4);
    const grd = g.createLinearGradient(0, -size / 2, 0, size / 2);
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.45, fill); grd.addColorStop(1, fill);
    g.fillStyle = grd; g.fillText(text, 0, 4);
    g.restore();
  });
  return spriteMat(scene, tex, name);
}

export function buildHudTextures(scene: Scene): HudTextures {
  const S = 256;
  const note = LANE_COLORS.map((c, i) => spriteMat(scene, painted(scene, `note${i}`, S, S, (g, w, h) => drawArrow(g, w, h, c, LANE_DARK[i])), `note${i}`));
  const receptor = spriteMat(scene, painted(scene, 'receptor', S, S, (g, w, h) => drawArrow(g, w, h, '#7d74a8', '#3d3560', { hollow: true, alpha: 0.9 })), 'receptor');
  const pressed = LANE_COLORS.map((_c, i) => spriteMat(scene, painted(scene, `pressed${i}`, S, S, (g, w, h) => drawArrow(g, w, h, LANE_DARK[i], LANE_DARK[i], { hollow: true })), `pressed${i}`));
  const confirm = LANE_COLORS.map((c, i) => spriteMat(scene, painted(scene, `confirm${i}`, S, S, (g, w, h) => drawArrow(g, w, h, c, c, { glow: true })), `confirm${i}`));
  const trail = LANE_COLORS.map((c, i) => spriteMat(scene, painted(scene, `trail${i}`, 64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = INK; g.fillRect(w * 0.12, 0, w * 0.76, h);
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, LANE_DARK[i]); grd.addColorStop(0.4, c); grd.addColorStop(0.6, c); grd.addColorStop(1, LANE_DARK[i]);
    g.fillStyle = grd; g.fillRect(w * 0.22, 0, w * 0.56, h);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(w * 0.36, 0, w * 0.08, h);
  }, false), `trail${i}`));
  const tail = LANE_COLORS.map((c, i) => spriteMat(scene, painted(scene, `tail${i}`, 64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // top half is the trail, bottom is the rounded end (flipped for downscroll)
    g.fillStyle = INK; g.beginPath(); g.moveTo(w * 0.12, 0); g.lineTo(w * 0.88, 0); g.lineTo(w * 0.88, h * 0.5); g.arc(w / 2, h * 0.5, w * 0.38, 0, Math.PI); g.closePath(); g.fill();
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, LANE_DARK[i]); grd.addColorStop(0.5, c); grd.addColorStop(1, LANE_DARK[i]);
    g.fillStyle = grd; g.beginPath(); g.moveTo(w * 0.22, 0); g.lineTo(w * 0.78, 0); g.lineTo(w * 0.78, h * 0.5); g.arc(w / 2, h * 0.5, w * 0.28, 0, Math.PI); g.closePath(); g.fill();
  }, false), `tail${i}`));
  const splash = LANE_COLORS.map((c, i) => spriteMat(scene, painted(scene, `splash${i}`, S, S, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    g.save(); g.shadowColor = c; g.shadowBlur = 24;
    g.strokeStyle = c; g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, w * 0.3, 0, Math.PI * 2); g.stroke();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.2;
      const r0 = w * 0.18, r1 = w * (k % 2 ? 0.4 : 0.47);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      g.lineWidth = k % 2 ? 6 : 10; g.lineCap = 'round'; g.strokeStyle = k % 2 ? '#ffffff' : c; g.stroke();
    }
    g.restore();
  }), `splash${i}`));
  const rating = {
    blazing: textSprite(scene, 'r-blazing', 512, 160, 'BLAZING!', '#ffcf3a', 96, -0.06),
    bright: textSprite(scene, 'r-bright', 512, 160, 'BRIGHT', '#7fe3ff', 92, -0.05),
    flicker: textSprite(scene, 'r-flicker', 512, 160, 'FLICKER', '#c9a3ff', 88, -0.04),
    snuffed: textSprite(scene, 'r-snuffed', 512, 160, 'SNUFFED', '#ff5d6c', 88, 0.05),
  };
  const digits = Array.from({ length: 10 }, (_, d) => textSprite(scene, `d${d}`, 96, 128, String(d), '#fff1d6', 104));
  const count = ['3', '2', '1', 'GO!'].map((t, i) => textSprite(scene, `count${i}`, 512, 256, t, i === 3 ? '#ffcf3a' : '#fff1d6', i === 3 ? 170 : 200));
  return { note, receptor, pressed, confirm, trail, tail, splash, rating, digits, count };
}
