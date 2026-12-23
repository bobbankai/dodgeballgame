// Shared uniforms: everything the shaders agree on (sun, sky, air, wind, weather, time).
import * as THREE from 'three/webgpu';
import { common, commonArray } from './tsl';
const V3 = (x: number, y: number, z: number) => common(new THREE.Vector3(x, y, z));
const C = (h: number) => common(new THREE.Color(h));
export const MAX_LIGHTS = 8;
export const U = {
  time: common(0), realTime: common(0),
  sunDir: V3(.4, .7, .5), sunCol: C(0xffffff), sunPow: common(2.4),
  ambTop: C(0x88aaff), ambBot: C(0x443355), ambPow: common(.8), shadeTint: C(0x5a5fb0), /** the hue of shade alone, at the brightness of white */ shadeN: C(0xffffff), cloudSh: common(0),
  skyTop: C(0x2255aa), skyMid: C(0x88bbee), skyHor: C(0xffddbb), skyGlow: C(0xffcc88), stars: common(0), cloud: common(.5), /** how much heaped cloud stands round the horizon */ heap: common(0), cloudLit: C(0xffffff), cloudDark: C(0x8899bb),
  fogCol: C(0x99aacc), fogSun: C(0xffddaa), fogDen: common(.012), fogBase: common(0), fogFall: common(.12), fogStart: common(4), fogMax: common(1), rays: common(1),
  wind: common(new THREE.Vector4(1, 0, .5, 0)), wet: common(0), snow: common(0), rain: common(0),
  hero: common(new THREE.Vector4(0, 0, 0, .6)), bend: commonArray(Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 0)), 'vec4'),
  /** what the eye is looking at (w: 1 while playing, 0 in a staged shot): things in the way give way */ sight: common(new THREE.Vector4(0, -99, 0, 0)),
  fill: C(0xffffff), fillPow: common(.25), rimCol: C(0xffffff), rimPow: common(1), /** the lamps of a film crew, for people only: where they stand (towards them) and how strong they are; one shapes a face, one draws its edge out of the dark */ key: common(new THREE.Vector4(0, 1, 0, 0)), keyCol: C(0xffffff), back: common(new THREE.Vector4(0, 1, 0, 0)), backCol: C(0xffffff),
  flash: common(0), flashCol: C(0xbfd4ff), flashDir: V3(0, 1, 0),
  lightPos: commonArray(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 1)), 'vec4'),
  lightCol: commonArray(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4'),
  lightN: common(0, 'int'),
  camPos: V3(0, 0, 0), camFwd: V3(0, 0, -1), view: common(new THREE.Matrix4()), viewInv: common(new THREE.Matrix4()), projInfo: common(new THREE.Vector4()), /** turns the depth the chip keeps into one over the distance */ depthK: common(new THREE.Vector2(0, .1)), res: common(new THREE.Vector2(1, 1)), near: common(.1), far: common(600),
  waterY: common(-999), moss: common(0), mossCol: C(0x4f7a35), puddle: common(0), lampK: common(1),
};
export type Mood = {
  sun: [number, number]; sunCol: number; sunPow: number; ambTop: number; ambBot: number; ambPow: number; shade: number;
  skyTop: number; skyMid: number; skyHor: number; glow: number; moss?: number; puddle?: number; lampK?: number; stars?: number; cloud?: number; cloudLit?: number; cloudDark?: number;
  cloudSh?: number; heap?: number; fog: number; fogSun: number; fogDen: number; fogBase?: number; fogFall?: number; fogStart?: number; fogMax?: number; rays?: number;
  fill?: number; fillPow?: number; rim?: number; rimPow?: number; wind?: number; wet?: number; snow?: number; exposure?: number;
  grade?: { sat?: number; con?: number; /** Where contrast pivots: about the median of the picture, 0..1 as displayed. */ mid?: number; lift?: number; gain?: number; tint?: number; vig?: number; bloom?: number; bloomTh?: number; /** local exposure: how far dark places open, bright ones close, and fine contrast is pushed */ shadows?: number; highs?: number; detail?: number };
};
const _c = new THREE.Color();
const moodCols: [keyof Mood, keyof typeof U][] = [['sunCol', 'sunCol'], ['ambTop', 'ambTop'], ['ambBot', 'ambBot'], ['shade', 'shadeTint'], ['skyTop', 'skyTop'], ['skyMid', 'skyMid'], ['skyHor', 'skyHor'], ['glow', 'skyGlow'], ['fog', 'fogCol'], ['fogSun', 'fogSun'], ['cloudLit', 'cloudLit'], ['cloudDark', 'cloudDark'], ['fill', 'fill'], ['rim', 'rimCol']];
const moodNums: [keyof Mood, keyof typeof U, number][] = [['sunPow', 'sunPow', 2], ['ambPow', 'ambPow', .8], ['stars', 'stars', 0], ['cloud', 'cloud', .5], ['fogDen', 'fogDen', .01], ['fogBase', 'fogBase', 0], ['fogFall', 'fogFall', .1], ['fogStart', 'fogStart', 4], ['fogMax', 'fogMax', 1], ['rays', 'rays', 1], ['fillPow', 'fillPow', .25], ['rimPow', 'rimPow', 1], ['wet', 'wet', 0], ['snow', 'snow', 0], ['moss', 'moss', 0], ['puddle', 'puddle', 0], ['lampK', 'lampK', 1], ['cloudSh', 'cloudSh', 0], ['heap', 'heap', 0]];
const DEF: any = { cloudLit: 0xffffff, cloudDark: 0x8899bb, fill: 0xffffff, rim: 0xffffff };
/** Move the world toward a mood; k = 1 sets it at once. */
export function applyMood(m: Mood, k = 1) {
  for (const [a, b] of moodCols) (U[b] as any).value.lerp(_c.set((m[a] ?? DEF[a]) as number), k);
  for (const [a, b, d] of moodNums) { const u = U[b] as any; u.value += (((m[a] as number) ?? d) - u.value) * k; }
  const s = (U.shadeTint as any).value as THREE.Color, l = Math.max(.02, s.r * .3 + s.g * .59 + s.b * .11); (U.shadeN as any).value.setRGB(Math.min(2.2, s.r / l), Math.min(2.2, s.g / l), Math.min(2.2, s.b / l));
  const az = m.sun[0] * Math.PI / 180, el = m.sun[1] * Math.PI / 180;
  const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  (U.sunDir as any).value.lerp(d, k).normalize();
  (U.wind as any).value.z += ((m.wind ?? .5) - (U.wind as any).value.z) * k;
}

export type PLight = { pos: THREE.Vector3; col: THREE.Color; pow: number; rad: number; flicker?: number; life?: number; age?: number; prio?: number; on?: boolean; seed?: number; baked?: number };
/** Any number of lamps may exist; the few that matter most to the view are lit each frame. */
export class LightPool {
  list: PLight[] = []; max = MAX_LIGHTS; private top: PLight[] = []; private score = new Float64Array(MAX_LIGHTS + 2);
  add(pos: THREE.Vector3, col: number, pow = 4, rad = 8, o: Partial<PLight> = {}) { const l: PLight = { pos: pos.clone(), col: new THREE.Color(col), pow, rad, on: true, seed: Math.random() * 99, ...o }; this.list.push(l); return l; }
  remove(l: PLight) { const i = this.list.indexOf(l); if (i >= 0) this.list.splice(i, 1); }
  clear() { this.list.length = 0; this.top.length = 0; }
  update(dt: number, cam: THREE.Vector3, focus: THREE.Vector3, t: number) {
    for (let i = this.list.length - 1; i >= 0; i--) { const l = this.list[i]; if (l.life) { l.age = (l.age || 0) + dt; if (l.age > l.life) this.remove(l); } }
    const S = this.score, L = this.top, most = this.max + 1; let m = 0; // the brightest few, and one more: what the next one would give is taken off, so none pops in
    for (const l of this.list) { if (l.on === false) continue; const s = (l.prio || 1) * l.pow * l.rad / (12 + l.pos.distanceToSquared(focus) + .25 * l.pos.distanceToSquared(cam)); let q = m; while (q > 0 && S[q - 1] < s) q--; if (q >= most) continue; if (m < most) m++; for (let i = m - 1; i > q; i--) { S[i] = S[i - 1]; L[i] = L[i - 1]; } S[q] = s; L[q] = l; }
    L.length = m; const n = Math.min(this.max, m), P = (U.lightPos as any).array, K = (U.lightCol as any).array, cut = m > n ? S[n] : 0;
    for (let i = 0; i < n; i++) {
      const l = L[i], s = S[i]; let p = l.pow * (l.baked ? .55 * (U.lampK as any).value + .45 : 1) * Math.min(1, (s - cut) / (s * .35 + 1e-6));
      if (l.flicker) p *= 1 - l.flicker * (.5 + .5 * Math.sin(t * 11 + l.seed) * Math.sin(t * 7.3 + l.seed * 2.1) + .25 * Math.sin(t * 23 + l.seed));
      if (l.life) { const k = 1 - l.age / l.life; p *= k * k; }
      P[i].set(l.pos.x, l.pos.y, l.pos.z, l.rad); K[i].set(l.col.r * p, l.col.g * p, l.col.b * p, l.baked || 0);
    }
    (U.lightN as any).value = n;
  }
}
export const lights = new LightPool();
