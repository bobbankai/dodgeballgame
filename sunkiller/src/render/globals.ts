// Everything the shaders share. Scenes describe a mood by writing these; cutscenes tween them.
import * as THREE from 'three/webgpu';
import { uniform, uniformArray, type N } from './tsl';

const C = (h: string) => uniform(new THREE.Color(h));
export const MAX_LIGHTS = 8, MAX_BLOBS = 6;

/** the light of many small lamps, seen from above (pools.ts): how much, from which side, from how high */
export const POOL_W = 256, POOL_H = 384, poolTex = new THREE.DataTexture(new Uint16Array(POOL_W * POOL_H * 4), POOL_W, POOL_H, THREE.RGBAFormat, THREE.HalfFloatType); poolTex.minFilter = poolTex.magFilter = THREE.LinearFilter; poolTex.needsUpdate = true;

/** the camera everybody can ask about (set by the stage) */ export const lens: { p: THREE.Vector3 | null } = { p: null };
export const G = {
  time: uniform(0) as N,
  // key light (the only one with shadows); colour is linear and may exceed 1
  sunDir: uniform(new THREE.Vector3(0.3, 0.8, 0.45).normalize()) as N, key: C('#ffffff') as N,
  // ambient from above / below, and the extra lift characters get so they read in the dark
  up: C('#33415a') as N, down: C('#12141c') as N, charFill: uniform(0.12) as N,
  /** the world's own colours vary in large soft patches, as a painter would lay them: two tints (only their hue counts) and how much of it */ localA: C('#ffffff') as N, localB: C('#ffffff') as N, localK: uniform(0) as N,
  /** the colour light takes on the world where it turns into shade */ term: C('#000000') as N,
  // backlight that draws the edge of characters
  rimDir: uniform(new THREE.Vector3(-0.4, 0.35, -0.85).normalize()) as N, rim: C('#9fc4ff') as N,
  // fog: colour comes from the sky at the horizon; x density, y start, z height falloff, w base height
  fog: uniform(new THREE.Vector4(0.012, 6, 0.0, 0)) as N, fogTint: C('#ffffff') as N, fogMix: uniform(1) as N,
  /** a bank of cloud things stand in: its top, how deep it is before it hides everything, how much of it there is */ mist: uniform(new THREE.Vector4(-900, 1, 0, 0)) as N, mistCol: C('#ffffff') as N,
  /** thin things between the camera and this point (xyz, w = on) step aside */ peek: uniform(new THREE.Vector4(0, -999, 0, 0)) as N, /** 1 while he is being played: creatures between him and the lens step aside too */ clearing: uniform(0) as N,
  // point lights: xyz radius / rgb softness
  lp: uniformArray(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -999, 0, 1)), 'vec4') as N,
  lc: uniformArray(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4') as N,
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
  outline: uniform(1) as N, pixel: uniform(1 / 720) as N, /** one line unit (ink.ts), as a part of the picture's height */ line: uniform(1 / 585) as N, /** where the light comes from on the picture (right, up), shorter the more it comes from ahead or behind: the pen presses harder on the other side */ pen: uniform(new THREE.Vector2(0.4, 0.7)) as N,
  // black-and-white silhouette mode used by the title beats: 0 normal, 1 everything black but the light's edge
  sil: uniform(0) as N, silCol: C('#ffcf6a') as N,
  // the same for everything that is not a person: how blank, and what colour the paper is
  silW: uniform(0) as N, silBg: C('#000000') as N,
};

export class PointLight {
  pos = new THREE.Vector3(); color = new THREE.Color(1, 1, 1); intensity = 1; radius = 6; flicker = 0; seed = Math.random() * 100; glow = 1; on = true; priority = 0; owner?: THREE.Object3D; offset = new THREE.Vector3();
}
/** picks the lights that matter most to the camera and writes them to the shaders */
export class LightRig {
  all: PointLight[] = []; active: PointLight[] = [];
  add(o: Partial<PointLight> = {}) { const l = Object.assign(new PointLight(), o); this.all.push(l); return l; }
  remove(l: PointLight) { const i = this.all.indexOf(l); if (i >= 0) this.all.splice(i, 1); }
  clear() { this.all.length = 0; }
  update(cam: THREE.Vector3, focus: THREE.Vector3, t: number) {
    const sc = (l: PointLight) => l.priority * 1000 + (l.intensity * l.radius * l.radius) / (4 + Math.min(l.pos.distanceToSquared(focus), l.pos.distanceToSquared(cam) * 0.6));
    for (const l of this.all) if (l.owner) l.owner.localToWorld(l.pos.copy(l.offset));
    this.active = this.all.filter((l) => l.on && l.intensity > 0.001).sort((a, b) => sc(b) - sc(a)).slice(0, MAX_LIGHTS);
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = this.active[i], p = G.lp.array[i], c = G.lc.array[i]; if (!l) { p.set(0, -999, 0, 1); c.set(0, 0, 0, 0); continue; }
      const f = l.flicker ? 1 - l.flicker * (0.5 + 0.5 * Math.sin(t * 11.3 + l.seed) * Math.sin(t * 7.1 + l.seed * 2.3)) : 1, k = l.intensity * f; p.set(l.pos.x, l.pos.y, l.pos.z, l.radius); c.set(l.color.r * k, l.color.g * k, l.color.b * k, l.glow);
    }
  }
}

/** silhouettes: `who` blacks out people (their lit edge stays), `world` turns the rest into plain paper */
export function silhouette(who: number, world = who, paper = '#000000', edge = '#ffcf6a') { G.sil.value = who; G.silW.value = world; G.silBg.value.set(paper).multiplyScalar(paper === '#000000' ? 1 : 3); G.silCol.value.set(edge); }
