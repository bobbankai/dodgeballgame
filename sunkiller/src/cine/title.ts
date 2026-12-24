// Names that are written across the picture: abilities, chapters, giants. Drawn on a canvas, wiped on like a brush
// stroke, glowing with the scene.
import * as THREE from 'three/webgpu';
import type { Stage } from '../render/stage';
import { G } from '../render/globals';
import { noise } from '../render/noise';
import { Fn, abs, cameraProjectionMatrix, float, mix, positionGeometry, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4, type N } from '../render/tsl';
import { Rng, clamp } from '../core/math';

export interface TitleOpts { over?: string; main: string; under?: string; size?: number; align?: 'left' | 'center' | 'right'; stroke?: boolean; spacing?: number; font?: string }
let fonts: Promise<unknown> | null = null;
export const loadFonts = () => (fonts ??= Promise.all([['Cinzel', 'cinzel-latin-900-normal', '900', 'normal'], ['Cinzel', 'cinzel-latin-700-normal', '700', 'normal'], ['Cinzel', 'cinzel-latin-500-normal', '500', 'normal'], ['Cormorant', 'cormorant-garamond-latin-600-normal', '600', 'normal'], ['Cormorant', 'cormorant-garamond-latin-500-normal', '500', 'normal'], ['Cormorant', 'cormorant-garamond-latin-500-italic', '500', 'italic']].map(async ([f, file, w, st]) => { const x = new FontFace(f, `url(${import.meta.env.BASE_URL}fonts/${file}.woff2)`, { weight: w, style: st }); await x.load(); (document.fonts as any).add(x); })).catch((e) => console.warn('fonts', e)));

export class Title {
  mesh: THREE.Mesh; private tex: THREE.CanvasTexture; private c = document.createElement('canvas'); on = uniform(0) as N; off = uniform(0) as N; col = uniform(new THREE.Color('#ffcf7a')) as N; glow = uniform(1) as N; ink = uniform(0) as N; private box = uniform(new THREE.Vector4(0, 0, 1, 1)) as N;
  constructor(private stage: Stage) {
    this.c.width = 2048; this.c.height = 768; this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.NoColorSpace; this.tex.generateMipmaps = true; this.tex.minFilter = THREE.LinearMipmapLinearFilter; const m = new THREE.NodeMaterial(); m.name = 'title'; m.lights = false; (m as any).fog = false; m.transparent = true; m.depthTest = false; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = true;
    m.vertexNode = vec4(this.box.x.add(positionGeometry.x.mul(this.box.z)), this.box.y.add(positionGeometry.y.mul(this.box.w)), 0.0001, 1); // straight onto the screen
    m.fragmentNode = Fn(() => { const q = uv(), s = texture(this.tex, q), n = noise(vec2(q.x.mul(1.1), q.y.mul(0.42))).r.mul(0.55).add(noise(q.mul(vec2(3, 1.2))).b.mul(0.45)), w = q.x.mul(0.62).add(n.mul(0.38)), show = smoothstep(w, w.add(0.045), this.on.mul(1.06)), hide = smoothstep(w, w.add(0.09), this.off.mul(1.1)).oneMinus(), hot = smoothstep(0.16, 0, abs(w.sub(this.on.mul(1.06)))).mul(step(this.on, 0.995)), burn = smoothstep(0.13, 0, abs(w.sub(this.off.mul(1.1)))).mul(step(0.001, this.off)), a = s.a.mul(show).mul(hide), txt = s.r, c = mix(vec3(0.004, 0.004, 0.006), this.col.mul(1.5).add(vec3(1, 0.95, 0.85).mul(hot.mul(3).add(burn.mul(2)))).mul(this.glow), txt); return vec4(c.mul(a), a.mul(mix(float(1), float(0.92), txt))); })(); void cameraProjectionMatrix; void G;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.visible = false; stage.scene.add(this.mesh);
  }
  set(o: TitleOpts, x = 0, y = 0, w = 1.4) {
    const c = this.c, g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height); const al = o.align ?? 'center', X = al === 'center' ? c.width / 2 : al === 'left' ? 90 : c.width - 90; g.textAlign = al as CanvasTextAlign; g.textBaseline = 'alphabetic'; const size = o.size ?? 250;
    if (o.stroke !== false) { const r = new Rng(o.main.length * 7 + 3); g.save(); g.translate(c.width / 2, 420); g.rotate(-0.035); for (let i = 0; i < 190; i++) { const yy = r.range(-1, 1), L = (0.86 - 0.35 * Math.abs(yy) + r.range(-0.12, 0.12)) * c.width * 0.5, x0 = -L * r.range(0.82, 1), x1 = L * r.range(0.8, 1); g.globalAlpha = r.range(0.3, 0.8); g.lineWidth = r.range(1, 9); g.strokeStyle = '#000'; g.beginPath(); g.moveTo(x0, yy * 118 + r.range(-4, 4)); g.bezierCurveTo(x0 * 0.4, yy * 126, x1 * 0.4, yy * 112, x1, yy * 118 + r.range(-10, 10)); g.stroke(); } g.restore(); g.globalAlpha = 1; }
    const wide = (s: string, y: number, font: string, sp: number, a = 1) => { g.font = font; (g as any).letterSpacing = sp + 'px'; let k = 1; const mw = g.measureText(s).width; if (mw > c.width - 180) k = (c.width - 180) / mw; g.save(); g.translate(X + (al === 'center' ? sp / 2 : 0), y); g.scale(k, k); g.globalAlpha = a; g.shadowColor = '#000'; g.shadowBlur = 26; g.fillStyle = '#000'; g.fillText(s, 0, 0); g.shadowBlur = 0; g.fillStyle = '#ff0000'; g.fillText(s, 0, 0); g.restore(); };
    wide(o.main, 505, `900 ${size}px Cinzel, serif`, o.spacing ?? 14); if (o.over) wide(o.over, 505 - size * 0.88, `700 ${Math.round(size * 0.235)}px Cinzel, serif`, 26); if (o.under) wide(o.under, 505 + size * 0.42, `600 ${Math.round(size * 0.27)}px Cormorant, serif`, 6, 0.95);
    this.tex.needsUpdate = true; const asp = this.stage.cam.aspect, h = (w * (c.height / c.width)) * asp; this.box.value.set(x, y, w / 2, h / 2); this.mesh.visible = true; this.on.value = 0; this.off.value = 0; this.glow.value = 1; return this;
  }
  show(on: number, off = 0) { this.on.value = clamp(on); this.off.value = clamp(off); this.mesh.visible = on > 0 && off < 1; }
  hide() { this.mesh.visible = false; this.on.value = this.off.value = 0; }
}
