// Everything the shaders share. Scenes describe a mood by writing these; cutscenes tween them.
import * as THREE from 'three/webgpu';
import { uniform, uniformArray, type N } from './tsl';

const C = (h: string) => uniform(new THREE.Color(h));
export const MAX_LIGHTS = 8, MAX_BLOBS = 6;

/** the light of many small lamps, seen from above (pools.ts): how much, from which side, from how high */
export const POOL_W = 256, POOL_H = 384, poolTex = new THREE.DataTexture(new Uint16Array(POOL_W * POOL_H * 4), POOL_W, POOL_H, THREE.RGBAFormat, THREE.HalfFloatType); poolTex.minFilter = poolTex.magFilter = THREE.LinearFilter; poolTex.needsUpdate = true;

/** development views (only when the address says `views`): what of the picture to show. They cost nothing otherwise, the shaders are built without them */
export const VIEWS = ['final', 'base', 'normals', 'direct', 'indirect', 'shadow', 'occlusion', 'lamps', 'haze', 'gloss', 'emission', 'kinds', 'touch', 'sky', 'bounce'] as const; export type ViewName = (typeof VIEWS)[number]; export const DEV = typeof location !== 'undefined' && /[?&]views\b/.test(location.search); export const view = uniform(0, 'int') as N;
/** the camera everybody can ask about (set by the stage) */ export const lens: { p: THREE.Vector3 | null } = { p: null };
export const G = {
  time: uniform(0) as N,
  // key light (the only one with shadows); colour is linear and may exceed 1
  sunDir: uniform(new THREE.Vector3(0.3, 0.8, 0.45).normalize()) as N, key: C('#ffffff') as N,
  // ambient from above / below, and the extra lift characters get so they read in the dark
  up: C('#33415a') as N, down: C('#12141c') as N, charFill: uniform(0.12) as N,
  /** the light that comes from around instead of from above: the bright side of the sky, its colour, and what comes back from the opposite side. It gives walls a shape in the shade */ aroundDir: uniform(new THREE.Vector3(0, 0.25, 0.97)) as N, aroundCol: C('#000000') as N, backCol: C('#000000') as N,
  /** the world's own colours vary in large soft patches, as a painter would lay them: two tints (only their hue counts) and how much of it */ localA: C('#ffffff') as N, localB: C('#ffffff') as N, localK: uniform(0) as N,
  /** the colour light takes on the world where it turns into shade */ term: C('#000000') as N,
  // backlight that draws the edge of characters
  rimDir: uniform(new THREE.Vector3(-0.4, 0.35, -0.85).normalize()) as N, rim: C('#9fc4ff') as N,
  /** how strongly sunlit things light what is near them (daylight.ts) */ bounce: uniform(0) as N, /** 1 while a place is being looked at with the eyes of the sun: surfaces answer with their own colour, and how far away they are */ survey: uniform(0) as N,
  // fog: colour comes from the sky at the horizon; x density, y start, z height falloff, w base height
  fog: uniform(new THREE.Vector4(0.012, 6, 0.0, 0)) as N, fogTint: C('#ffffff') as N, fogMix: uniform(1) as N,
  /** a sun that hangs near by lights the mist round itself and hardly any far off: where it is, and how near one has to be to get its light in full (metres; 0: the sun is as far as suns are) */ sunNear: uniform(new THREE.Vector4(0, 0, 0, 0)) as N,
  /** mist that lies on the ground (air.ts): how thick (per metre), up to which height it lies full, over how many metres it thins out above, how much of it gathers in banks 0..1 */ air: uniform(new THREE.Vector4(0, 0.5, 2, 0.8)) as N, /** how strongly the sun lights the air, and which part of the plain mist's own light is the sun's too, 0..1: gone where it does not get to */ airSun: uniform(0) as N, airDark: uniform(0) as N,
  /** a bank of cloud things stand in: its top, how deep it is before it hides everything, how much of it there is */ mist: uniform(new THREE.Vector4(-900, 1, 0, 0)) as N, mistCol: C('#ffffff') as N,
  /** thin things between the camera and this point (xyz, w = on) step aside */ peek: uniform(new THREE.Vector4(0, -999, 0, 0)) as N, /** 1 while he is being played: creatures between him and the lens step aside too */ clearing: uniform(0) as N,
  // point lights: xyz radius / rgb softness
  lp: uniformArray(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -999, 0, 1)), 'vec4') as N,
  lc: uniformArray(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4') as N,
  /** the one lamp whose light is kept off by what stands in its way (nook.ts): where, how far it reaches; which of the lights above it is (-1 none), and how far its shadows have come in, 0..1 */ cast: uniform(new THREE.Vector4(0, -999, 0, 0)) as N, castI: uniform(-1) as N, castK: uniform(0) as N, /** nothing nearer to it than this throws a shadow (metres) */ castIn: uniform(0.35) as N,
  /** where that light lies (x, z, 1 / width, 1 / depth), how strong, its colour, and above which height every lamp is out */ pool: uniform(new THREE.Vector4(0, 0, 1, 1)) as N, poolK: uniform(0) as N, poolCol: C('#ffa24a') as N, poolTop: uniform(500) as N,
  // soft contact shadows under feet: xyz radius
  blobs: uniformArray(Array.from({ length: MAX_BLOBS }, () => new THREE.Vector4(0, -999, 0, 0.01)), 'vec4') as N,
  // wind: xz direction * strength, y = gustiness
  wind: uniform(new THREE.Vector3(0.6, 0.4, 0.2)) as N,
  /** blasts running over the ground: centre x z, how far the front has got, how hard. Plants, ash and flames answer to them */
  blast: uniformArray(Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, -99, 0)), 'vec4') as N,
  /** still water in this place: its height, how much of a mirror it is seen from above, how rough */ sea: uniform(new THREE.Vector3(-1e4, 0.3, 1)) as N,
  /** rings running over still water: where they began (x z), when, how strong */
  rings: uniformArray(Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, -99, 0)), 'vec4') as N,
  // the ring in which colour and daylight have come back (The Last Noon, Daybreak): centre, radius
  day: uniform(new THREE.Vector4(0, 0, 0, 0)) as N, dayCol: C('#ffe9b0') as N,
  /** a cut through the world itself: the plane (normal, offset), then the middle of the place it goes through (x, z), how far it reaches, and how thick the burning line is (m); cutK is how bright */ slice: uniform(new THREE.Vector4(0, 1, 0, 0)) as N, sliceAt: uniform(new THREE.Vector4(0, 0, 1, 0.05)) as N, sliceK: uniform(0) as N, /** what light has drawn below that plane goes out, 0..1: the plane is a horizon */ sliceLow: uniform(0) as N,
  outline: uniform(1) as N, /** which lines are drawn round people (KIND in ink.ts) */ folkInk: uniform(4.2) as N, pixel: uniform(1 / 720) as N, /** one line unit (ink.ts), as a part of the picture's height */ line: uniform(1 / 585) as N, /** where the light comes from on the picture (right, up), shorter the more it comes from ahead or behind: the pen presses harder on the other side */ pen: uniform(new THREE.Vector2(0.4, 0.7)) as N,
  // black-and-white silhouette mode used by the title beats: 0 normal, 1 everything black but the light's edge
  sil: uniform(0) as N, silCol: C('#ffcf6a') as N,
  // the same for everything that is not a person: how blank, and what colour the paper is
  silW: uniform(0) as N, silBg: C('#000000') as N,
};

/** every foot and hoof says each frame where it is and how wide. The ones that matter most get a soft shade under them, and plants give way to them */
const STEPS = Array.from({ length: 96 }, () => ({ p: new THREE.Vector4(), k: 0 })); let steps = 0;
export function tread(x: number, y: number, z: number, r: number) { if (steps < STEPS.length) STEPS[steps++].p.set(x, y, z, r); }
/** once a picture. Nobody has moved (the game is paused): everything stays as it was */
export function treads(focus: THREE.Vector3, cam: THREE.Vector3) { if (!steps) return; const L = STEPS.slice(0, steps); for (const s of L) { const { x, y, z, w } = s.p; s.k = (w + 0.12) / (1 + Math.hypot(x - focus.x, y - focus.y, z - focus.z) * 0.5 + Math.hypot(x - cam.x, y - cam.y, z - cam.z) * 0.12); } L.sort((a, b) => b.k - a.k); for (let i = 0; i < MAX_BLOBS; i++) if (L[i]) G.blobs.array[i].copy(L[i].p); else G.blobs.array[i].set(0, -999, 0, 0.01); steps = 0; }

export class PointLight {
  pos = new THREE.Vector3(); color = new THREE.Color(1, 1, 1); intensity = 1; radius = 6; flicker = 0; seed = Math.random() * 100; glow = 1; on = true; priority = 0; /** what is nearer to it than this throws no shadow: its lantern, the hand that holds it (metres) */ core = 0.35; owner?: THREE.Object3D; offset = new THREE.Vector3();
}
/** picks the lights that matter most to the camera and writes them to the shaders */
export class LightRig {
  all: PointLight[] = []; active: PointLight[] = []; /** the lamp that throws shadows */ private caster: PointLight | null = null; private k = 0; private t = -1; private lens = new THREE.Vector3();
  add(o: Partial<PointLight> = {}) { const l = Object.assign(new PointLight(), o); this.all.push(l); return l; }
  remove(l: PointLight) { const i = this.all.indexOf(l); if (i >= 0) this.all.splice(i, 1); }
  clear() { this.all.length = 0; steps = 0; for (const b of G.blobs.array) b.set(0, -999, 0, 0.01); }
  update(cam: THREE.Vector3, focus: THREE.Vector3, t: number) {
    const sc = (l: PointLight) => l.priority * 1000 + (l.intensity * l.radius * l.radius) / (4 + Math.min(l.pos.distanceToSquared(focus), l.pos.distanceToSquared(cam) * 0.6));
    for (const l of this.all) if (l.owner) l.owner.localToWorld(l.pos.copy(l.offset));
    this.active = this.all.filter((l) => l.on && l.intensity > 0.001).sort((a, b) => sc(b) - sc(a)).slice(0, MAX_LIGHTS);
    { // the shadows of one lamp fade before those of another come in; after a cut they are there at once
      const dt = Math.max(0, Math.min(0.1, t - this.t)), jump = this.t < 0 || t < this.t || this.lens.distanceToSquared(cam) > 9; this.t = t; this.lens.copy(cam); const much = (l: PointLight) => (l.intensity * l.radius * l.radius) / (3 + l.pos.distanceToSquared(focus)); let best: PointLight | null = null, b = 0.25; for (const l of this.active) { const m = much(l); if (m > b) { b = m; best = l; } }
      if (jump) { this.caster = best; this.k = best ? 1 : 0; } else if (!this.caster || !this.active.includes(this.caster)) { this.caster = best; this.k = 0; } else if (best !== this.caster && b > 1.5 * much(this.caster)) { this.k = Math.max(0, this.k - dt * 6); if (this.k === 0) this.caster = best; } else this.k = Math.min(1, this.k + dt * 4);
      const c = this.caster; G.castI.value = c ? this.active.indexOf(c) : -1; G.castK.value = c ? this.k : 0; G.castIn.value = c?.core ?? 0.35; if (c) G.cast.value.set(c.pos.x, c.pos.y, c.pos.z, c.radius); else G.cast.value.set(0, -999, 0, 0);
    }
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = this.active[i], p = G.lp.array[i], c = G.lc.array[i]; if (!l) { p.set(0, -999, 0, 1); c.set(0, 0, 0, 0); continue; }
      const f = l.flicker ? 1 - l.flicker * (0.5 + 0.5 * Math.sin(t * 11.3 + l.seed) * Math.sin(t * 7.1 + l.seed * 2.3)) : 1, k = l.intensity * f; p.set(l.pos.x, l.pos.y, l.pos.z, l.radius); c.set(l.color.r * k, l.color.g * k, l.color.b * k, l.glow);
    }
  }
}

/** silhouettes: `who` blacks out people (their lit edge stays), `world` turns the rest into plain paper */
export function silhouette(who: number, world = who, paper = '#000000', edge = '#ffcf6a') { G.sil.value = who; G.silW.value = world; G.silBg.value.set(paper).multiplyScalar(paper === '#000000' ? 1 : 3); G.silCol.value.set(edge); }
