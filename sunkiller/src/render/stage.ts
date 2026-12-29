// The renderer, the camera, the one shadow-casting key light, and the mood of the place.
import { pickLod } from '../world/lod';
import * as THREE from 'three/webgpu';
import { G, LightRig, VIEWS, lens, treads, view, type ViewName } from './globals';
import { A as SKY, B as SKYB, SKY0, burn, dirOf, makeSky, mixSky, writeSky, type SkyDef } from './sky';
import { Post, look, resetLook } from './post';
import { STILL, SWAYS, SunShade } from './shade';
import { holds } from './daylight';
import { lerp, wrapPi } from '../core/math';

export interface Mood {
  sky: SkyDef;
  /** key light: colour, strength, [azimuth, elevation] it comes from (defaults to the sky's sun) */ key: string; keyI: number; keyAt?: [number, number];
  up: string; down: string; amb: number; fill: number;
  rim: string; rimI: number; rimAt: [number, number];
  /** density, start distance, height falloff, base height */ fog: [number, number, number, number]; fogTint?: string;
  /** light from around: colour and strength (times `amb`) on the bright side of the sky, then of what comes back from the opposite side. By itself: the glow of the sky, and the ambient colour */ around?: [string, number, string, number];
  /** two tints the world's colours vary between in large patches, and how much, 0..1 */ local?: [string, string, number]; /** the colour light takes where it turns into shade */ term?: string;
  /** mist on the ground: how thick (per metre), up to which height it lies full, over how many metres it thins out above, how much of it gathers in banks 0..1 */ air?: [number, number, number, number]; /** how strongly the sun lights the air, and which part of the mist's own light is the sun's too, 0..1: gone where it does not get to */ beams?: [number, number];
  wind?: [number, number, number];
  exposure?: number; bloom?: number; god?: number; sat?: number; contrast?: number; shadowTint?: string; highTint?: string; split?: number; vignette?: number; /** light and dark next to each other drawn further apart */ clarity?: number; /** how much light the clouds take where they pass before the sun, 0..1 */ clouds?: number; /** how strongly sunlit things light their neighbours (1.4) */ bounce?: number; gain?: [number, number, number]; lift?: [number, number, number]; vol?: number;
}
const WHITE: [string, string, number] = ['#ffffff', '#ffffff', 0], AROUND = (m: Mood): [string, number, string, number] => m.around ?? [m.sky.glow, 0.45 * m.sky.glowAmt, m.up, 0.3];
/** what the air is like where nobody says anything about it */ const AIR: [number, number, number, number] = [0.005, 0.3, 1.8, 0.85], BEAMS: [number, number] = [0.035, 0.5];
export const MOOD0: Mood = { sky: SKY0, key: '#a9c2ee', keyI: 0.9, keyAt: [160, 40], up: '#2c3b57', down: '#0d1019', amb: 1, fill: 0.35, rim: '#a8c8ff', rimI: 0.7, rimAt: [170, 25], fog: [0.012, 8, 0.02, 0] };

/** ultra .. low: the same picture with everything in it, only sharper or softer and read with more or fewer looks. `lite` leaves things out, and only the player can choose it */
export type Quality = 'ultra' | 'high' | 'medium' | 'low' | 'lite';
export const QUALITY: Record<Quality, { scale: number; msaa: number; /** sun shadows: points across the near, the standing, the walking and the far map, and how their edges are read (see shade.ts) */ shade: [number, number, number, number, number]; /** where things touch (nook.ts): slices, steps to each side, steps of the short shadows; 0 = none of it */ nook: [number, number, number]; /** the walk through the air (air.ts): steps, and how much smaller than the picture it is */ air: [number, number]; px: number; fx: number }> = {
  ultra: { scale: 1.5, msaa: 4, shade: [3072, 4096, 2048, 4096, 2], nook: [3, 5, 16], air: [20, 3], px: 3200 * 1800, fx: 1 }, high: { scale: 1.25, msaa: 4, shade: [2048, 3072, 1024, 4096, 2], nook: [3, 4, 12], air: [16, 3], px: 2200 * 1240, fx: 1 }, medium: { scale: 1, msaa: 4, shade: [2048, 2048, 1024, 2048, 1], nook: [2, 3, 8], air: [14, 4], px: 1500 * 844, fx: 0.7 }, low: { scale: 0.8, msaa: 4, shade: [1536, 2048, 1024, 2048, 1], nook: [2, 2, 6], air: [11, 4], px: 1060 * 600, fx: 0.6 }, lite: { scale: 0.8, msaa: 0, shade: [1024, 2048, 0, 2048, 0], nook: [0, 0, 0], air: [0, 4], px: 1060 * 600, fx: 0.45 },
};
const c1 = new THREE.Color(), c2 = new THREE.Color(), d1 = new THREE.Vector3(), d2 = new THREE.Vector3();

export class Stage {
  r!: THREE.WebGPURenderer; post!: Post; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.08, 1400); lights = new LightRig(); sky!: THREE.Mesh; sun = new THREE.DirectionalLight(0xffffff, 1);
  focus = new THREE.Vector3(); shade!: SunShade; /** metres round `focus` whose shadows are drawn in full detail */ shadowRange = 14; /** how far that circle is moved to where the lens looks, 0..1 */ shadowAhead = 0; time = 0; mood: Mood = MOOD0; private from: Mood | null = null; private mt = 0; private md = 0; gl = false; q: Quality = 'high'; w = 1280; h = 720; private grabT?: THREE.RenderTarget;
  /** a shot may light its subject from wherever looks best */ keyOverride: [number, number] | null = null; rimOverride: [number, number] | null = null; keyMul = 1; rimMul = 1; ambMul = 1; fillMul = 1;

  /** the graphics card let go of us */ onLost?: () => void; /** when the sun is a thing in the world and not a picture in the sky: light comes from there */ sunAt: THREE.Vector3 | null = null; /** a sun as large as a house gives light with all of itself: where its middle hides behind an edge, its upper half still shines over it. How far above its middle its light comes from, m */ sunUp = 0; private top = new THREE.Vector3(); /** the place its light comes from */ get lightAt() { return this.sunAt ? this.top.copy(this.sunAt).setY(this.sunAt.y + this.sunUp) : null; }
  async init(host: HTMLElement, o: { quality?: Quality; gl?: boolean } = {}) {
    this.q = o.quality ?? 'high'; const Q = QUALITY[this.q];
    this.r = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', forceWebGL: !!o.gl, alpha: false } as any);
    this.r.toneMapping = THREE.NoToneMapping; this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; await this.r.init(); this.gl = !(this.r.backend as any).isWebGPUBackend; const dev = (this.r.backend as any).device; if (!this.gl && dev?.lost) void dev.lost.then(() => this.onLost?.());
    lens.p = this.cam.position; host.append(this.r.domElement); this.r.domElement.className = 'gl'; this.post = new Post(Q.msaa); this.sky = makeSky(); this.scene.add(this.sky);
    this.sun.castShadow = true; this.cam.layers.enable(STILL); this.cam.layers.enable(SWAYS); /* a camera that only looks at the standing world (daylight.ts) needs the sun as well */ this.sun.layers.enable(STILL); this.sun.layers.enable(SWAYS); this.shade = new SunShade(this.sun, this); (this.sun.shadow as any).shadowNode = this.shade; this.scene.add(this.sun, this.sun.target); writeSky(SKYB, SKY0); this.setMood(MOOD0); this.setQuality(this.q);
  }
  resize(w = innerWidth, h = innerHeight) {
    const Q = QUALITY[this.q]; let k = Math.min(devicePixelRatio || 1, Q.scale); const px = w * h * k * k; if (px > Q.px) k *= Math.sqrt(Q.px / px); k *= this.res; this.w = Math.max(16, Math.round(w * k)); this.h = Math.max(16, Math.round(h * k));
    this.r.setPixelRatio(1); this.r.setSize(this.w, this.h, false); this.post.setSize(this.w, this.h); this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix();
  }
  /** the picture's sharpness on top of the quality chosen, 1 or a little less */ res = 1;
  setQuality(q: Quality) { this.q = q; const Q = QUALITY[q]; this.post.useWarp = this.post.useWet = this.post.useBlur = q !== 'lite'; this.post.taps.value = q === 'low' ? 5 : q === 'medium' ? 7 : q === 'high' ? 9 : 11; this.post.wetSteps.value = q === 'low' ? 14 : q === 'medium' ? 18 : 26; this.shade.quality(...Q.shade); this.post.nooks.quality(...Q.nook); this.post.air.quality(...Q.air); this.post.shade = this.shade; this.resize(); }

  setMood(m: Mood, dur = 0) { if (dur <= 0) { this.mood = m; this.from = null; this.mix(m, m, 1); } else { this.from = this.snapshot(); this.mood = m; this.mt = 0; this.md = dur; } }
  /** the light of this moment (blended while it changes) */ cur: Mood = MOOD0;
  private snapshot(): Mood { return this.from ? this.blend(this.from, this.mood, this.ease(this.mt / this.md)) : this.mood; }
  private ease(t: number) { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }
  private hex(a: string, b: string, t: number) { return t >= 1 ? b : '#' + c1.set(a).lerp(c2.set(b), t).getHexString(); }
  private blend(a: Mood, b: Mood, t: number): Mood {
    if (t >= 1) return b; const o: any = { ...b }, n = (k: string) => { if ((a as any)[k] !== undefined && (b as any)[k] !== undefined) o[k] = lerp((a as any)[k], (b as any)[k], t); };
    for (const k of ['key', 'up', 'down', 'rim'] as const) o[k] = this.hex(a[k], b[k], t); for (const k of ['keyI', 'amb', 'fill', 'rimI', 'exposure', 'bloom', 'god', 'sat', 'contrast', 'split', 'vignette', 'vol', 'clarity']) n(k); if (a.clouds || b.clouds) o.clouds = lerp(a.clouds ?? 0, b.clouds ?? 0, t); if (a.bounce !== undefined || b.bounce !== undefined) o.bounce = lerp(a.bounce ?? 1.4, b.bounce ?? 1.4, t);
    const each = (x: number[], y: number[]) => y.map((v, i) => lerp(x[i], v, t)); if (a.air || b.air) o.air = each(a.air ?? AIR, b.air ?? AIR); if (a.beams || b.beams) o.beams = each(a.beams ?? BEAMS, b.beams ?? BEAMS);
    if (a.local || b.local) { const A = a.local ?? WHITE, B = b.local ?? WHITE; o.local = [this.hex(A[0], B[0], t), this.hex(A[1], B[1], t), lerp(A[2], B[2], t)]; } if (a.around || b.around) { const A = AROUND(a), B = AROUND(b); o.around = [this.hex(A[0], B[0], t), lerp(A[1], B[1], t), this.hex(A[2], B[2], t), lerp(A[3], B[3], t)]; } if (a.term || b.term) o.term = this.hex(a.term ?? '#000000', b.term ?? '#000000', t);
    o.fog = b.fog.map((x, i) => lerp(a.fog[i], x, t)); const ang = (p: [number, number], q: [number, number]) => [p[0] + (wrapPi(((q[0] - p[0]) * Math.PI) / 180) * 180) / Math.PI * t, lerp(p[1], q[1], t)]; o.keyAt = ang(a.keyAt ?? a.sky.sun, b.keyAt ?? b.sky.sun); o.rimAt = ang(a.rimAt, b.rimAt);
    const sk: any = { ...b.sky }; for (const k of ['zen', 'hor', 'gnd', 'glow', 'sunCol', 'lit', 'shade'] as const) sk[k] = this.hex(a.sky[k], b.sky[k], t); for (const k of ['glowAmt', 'glowPow', 'sunI', 'sunR', 'corona', 'dead', 'stars', 'cov', 'speed'] as const) sk[k] = lerp(a.sky[k], b.sky[k], t); sk.sun = ang(a.sky.sun, b.sky.sun); o.sky = sk; return o;
  }
  private mix(a: Mood, b: Mood, t: number) {
    const m = (this.cur = this.blend(a, b, t)); mixSky(m.sky, m.sky, 1);
    const D = { exposure: 1, bloom: 0.55, god: 0.6, sat: 1.06, contrast: 1.04, split: 0.14, vignette: 0.34, vol: 1, clarity: 0.1 } as const; for (const k of Object.keys(D) as (keyof typeof D)[]) look[k].value = m[k] ?? D[k];
    look.shadowTint.value.set(m.shadowTint ?? '#7f8fb8'); look.highTint.value.set(m.highTint ?? '#fff2dc'); look.gain.value.set(...(m.gain ?? [1, 1, 1])); look.lift.value.set(...(m.lift ?? [0, 0, 0])); G.wind.value.set(...(m.wind ?? [0.6, 0.4, 0.2])); G.fog.value.set(...m.fog); G.fogTint.value.set(m.fogTint ?? '#ffffff'); G.air.value.set(...(m.air ?? AIR)); [G.airSun.value, G.airDark.value] = m.beams ?? BEAMS;
    const L = m.local ?? WHITE, even = (to: THREE.Color, h: string) => { to.set(h); to.multiplyScalar(1 / Math.max(0.05, to.r * 0.2126 + to.g * 0.7152 + to.b * 0.0722)); }; even(G.localA.value, L[0]); even(G.localB.value, L[1]); G.localK.value = L[2]; G.term.value.set(m.term ?? '#000000');
  }
  /** a colour (linear rgb) and how much of it replaces the mood's backlight: a fire, a door opening */ rimTint = new THREE.Vector4(1, 0.55, 0.18, 0);
  /** colours that shots may scale are written every frame */
  private apply() {
    const m = this.cur; G.key.value.set(m.key).multiplyScalar(m.keyI * this.keyMul); G.up.value.set(m.up).multiplyScalar(m.amb * this.ambMul); G.down.value.set(m.down).multiplyScalar(m.amb * this.ambMul); const A = AROUND(m), am = m.amb * this.ambMul; G.aroundCol.value.set(A[0]).multiplyScalar(A[1] * am); G.backCol.value.set(A[2]).multiplyScalar(A[3] * am); G.charFill.value = m.fill * this.fillMul; G.rim.value.set(m.rim); if (this.rimTint.w > 0) G.rim.value.lerp(c1.setRGB(this.rimTint.x, this.rimTint.y, this.rimTint.z), Math.min(1, this.rimTint.w)); G.rim.value.multiplyScalar(m.rimI * this.rimMul);
    const k = this.keyOverride ?? m.keyAt ?? m.sky.sun, r = this.rimOverride ?? m.rimAt; dirOf(k[0], Math.max(k[1], 4), G.sunDir.value); dirOf(r[0], r[1], G.rimDir.value); dirOf(m.sky.sun[0], 14, G.aroundDir.value); if (this.sunAt) G.sunNear.value.set(this.sunAt.x, this.sunAt.y, this.sunAt.z, 26); else G.sunNear.value.w = 0; if (this.sunAt) { const d = d1.copy(this.lightAt!).sub(this.focus), h = Math.hypot(d.x, d.z) || 1; d.y = Math.max(d.y, h * 0.07); d.normalize(); if (!this.keyOverride) G.sunDir.value.copy(d); if (!this.rimOverride) G.rimDir.value.copy(d); SKY.dir.value.copy(this.sunAt).sub(this.cam.position).normalize(); }
  }
  /** move time and lighting forward without drawing (so any moment can be reached and captured exactly) */
  tick(dt: number) {
    this.time += dt; G.time.value = this.time; if (this.from) { this.mt += dt; const t = this.mt / this.md; if (t >= 1) { this.from = null; this.mix(this.mood, this.mood, 1); } else this.mix(this.from, this.mood, this.ease(t)); } this.apply();
  }
  fitSun() { const d = G.sunDir.value, s = this.sun; G.bounce.value = (this.cur.bounce ?? 1.4) * holds(d); s.target.position.copy(this.focus); s.position.copy(this.focus).addScaledVector(d, 80); s.updateMatrixWorld(); s.target.updateMatrixWorld(); const m = this.cur; this.shade.fit(d, this.focus, this.shadowRange, this.cam, this.shadowAhead, this.keyOverride ? null : this.lightAt, this.time, m.clouds ?? 0, !this.shadowAhead); }
  /** tests draw to a texture: a software driver cannot show a canvas */ offscreen = false;
  render(out: THREE.RenderTarget | null = null) { if (!out && this.offscreen) out = this.grabT ??= new THREE.RenderTarget(this.w, this.h, { type: THREE.UnsignedByteType, depthBuffer: false }); this.cam.updateMatrixWorld(); this.fitSun(); pickLod(this.cam, this.q === 'ultra' ? 1.6 : this.q === 'high' ? 1.2 : this.q === 'medium' ? 0.9 : 0.65); this.lights.update(this.cam.getWorldPosition(d2), this.focus, this.time); treads(this.focus, d2); if ((view.value as number) > 0) { this.r.setRenderTarget(this.viewT); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); } else this.post.render(this.r, this.scene, this.cam, out); }
  private viewT: THREE.RenderTarget | null = null;
  /** show one part of the lighting instead of the finished picture (addresses with `views` in them only): base, normals, direct, indirect, shadow, occlusion, lamps, haze, gloss, emission, kinds */
  view(name: ViewName | null) { view.value = Math.max(0, VIEWS.indexOf(name ?? 'final')); if (view.value) { this.viewT ??= new THREE.RenderTarget(this.w, this.h, { type: THREE.UnsignedByteType, depthBuffer: true }); this.viewT.setSize(this.w, this.h); } }
  /** one finished frame copied to a 2D canvas (software rendering cannot screenshot a WebGPU canvas) */
  async grabCanvas() {
    const { w, h } = this; if (!this.grabT) { this.grabT = new THREE.RenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false }); } this.grabT.setSize(w, h); this.render(this.grabT); const from = (view.value as number) > 0 ? this.viewT! : this.grabT;
    const px: any = await this.r.readRenderTargetPixelsAsync(from, 0, 0, w, h), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, im = g.createImageData(w, h), st = px.length / h; for (let y = 0; y < h; y++) im.data.set(px.subarray(y * st, y * st + w * 4), (this.gl ? h - 1 - y : y) * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0); return c;
  }
  async grab() { return (await this.grabCanvas()).toDataURL('image/png'); }
}
export { SKY, SKYB, burn, look, resetLook, writeSky };
