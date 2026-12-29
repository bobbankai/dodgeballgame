// What the parts of the game promise each other. Nothing here has behaviour except the Foe base class.
import * as THREE from 'three/webgpu';
import type { Stage, Mood } from '../render/stage';
import type { Fx } from '../vfx/fx';
import type { Actor } from '../chars/actor';
import type { Blade } from '../chars/blade';
import type { Title } from '../cine/title';
import type { Cut, Voice } from '../cine/cut';

// ── the player's hands ──
export type Action = 'attack' | 'heavy' | 'dodge' | 'lock' | 'interact' | 'light1' | 'light2' | 'light3' | 'pause' | 'skip' | 'confirm' | 'back';
export interface IInput {
  /** camera-relative, length 0..1: x right, y forward */ move: THREE.Vector2;
  /** how far to turn the camera this frame, radians: x left/right, y up/down */ look: THREE.Vector2;
  mode: 'kb' | 'pad' | 'touch'; /** anything at all was touched since the frame before */ stirred: boolean;
  /** false while a cutscene or menu owns the screen: move, look and the fighting actions read as nothing (pause, skip, confirm and back still work) */ enabled: boolean;
  down(a: Action): boolean; pressed(a: Action): boolean; released(a: Action): boolean; /** seconds */ heldFor(a: Action): number;
  /** what to print on a prompt: 'E', 'Ⓐ', 'Tap' */ label(a: Action): string;
  /** once per frame, before anything reads it */ update(dt: number): void;
  rumble(strong: number, weak: number, ms: number): void;
}

// ── what is written on the glass ──
export interface Choice { id: string; title: string; text: string; locked?: string }
export interface IHud { /** show or hide what only a fighter needs */ arm(on: boolean): void;
  /** everything (health, Lights, prompts), faded */ show(on: boolean): void;
  hp(k: number): void; /** radiance 0..3 and how many Lights he knows (0..3) */ light(pips: number, known: number): void;
  /** null hides it */ boss(b: { name: string; under: string; hp: number; /** can be hurt right now */ open?: boolean } | null): void;
  sub(who: string | null, text?: string, dur?: number): void; /** 'move' shows how to walk */ prompt(text: string | null, action?: Action | 'move'): void; objective(text: string | null): void;
  /** full-screen chapter card */ chapter(over: string, name: string): Promise<void>; toast(text: string): void; hurt(k: number): void; /** hold to skip, shown over cutscenes */ skip(k: number | null): void; /** offer it, for a moment */ hint(): void;
  lock(at: { x: number; y: number } | null): void; choose(title: string, options: Choice[]): Promise<string>; gameOver(): Promise<'retry' | 'quit'>; beads(have: string): void;
}
export interface IMenu { title(): Promise<{ go: 'new' | 'continue' | 'cinema' | 'place'; id?: string; ch?: number }>; pause(): Promise<'resume' | 'restart' | 'title'>; cinema(unlocked: string[]): Promise<string | null>; credits(): Promise<void>; loading(k: number | null, text?: string): void }
export interface Settings { /** how sharp */ quality: 'auto' | 'ultra' | 'high' | 'medium' | 'low'; /** a simpler picture, without mist, mirrors, soft shade and streaks. Off unless the player wants it */ lighter: boolean; master: number; music: number; voice: number; sfx: number; subs: boolean; shake: number; sens: number; invert: boolean; rumble: boolean; blur: boolean; difficulty: 'story' | 'normal' }
/** exactly where he was: written every few seconds and the moment the page is left */
export interface Run { /** x, y, z, yaw in degrees */ at: [number, number, number, number]; hp: number; /** radiance */ light: number; /** lamps burning */ lamps: string[]; /** fights won, doors opened, lines already heard: anything that must not happen twice */ done: string[] }
/** `point` is the checkpoint (a story beat); '' = nothing played yet. `stamp` is when it last changed, `time` seconds played */
export interface SaveData { v: 1; chapter: number; point: string; lights: number; beads: string; seen: string[]; /** the places he has been to, 'chapter.point' */ far: string[]; endings: string[]; settings: Settings; run: Run | null; stamp: number; time: number }

// ── sound ──
export interface SfxOpts { v?: number; rate?: number; /** where it is; omitted = everywhere */ pos?: THREE.Vector3 | (() => THREE.Vector3); loop?: boolean; dur?: number; delay?: number; id?: string }
export interface IAudio extends Voice {
  /** call from a click */ unlock(): Promise<void>; /** plays a line, moves the lips of `who`, shows the subtitle; returns its length in seconds */ say(id: string, who?: Actor): number;
  sfx(name: string, o?: SfxOpts): void; stopSfx(id: string, fade?: number): void; music(name: string | null, o?: { fade?: number; v?: number; at?: number }): void; ambience(name: string | null, fade?: number): void; duck(k: number, t: number): void;
  /** the Hush: 0 the world, 1 nothing but his own breath and blood */ hush(k: number, t?: number): void; step(surface: Surface, speed: number, at: THREE.Vector3): void; stop(): void;
  /** every frame: where the ears are */ update(dt: number, cam: THREE.Camera): void; set(s: Settings): void; paused(on: boolean): void;
}

// ── places ──
export type Surface = 'stone' | 'ash' | 'wood' | 'grass' | 'water' | 'metal';
/** yaw in degrees, 0 faces +z, 90 faces +x */ export interface Spot { p: THREE.Vector3; yaw: number }
/** something to walk around, seen from above: a circle (r) or a turned box (hx, hz, yaw in degrees). y0..y1 limits the heights at which it is there */
export interface Solid { x: number; z: number; r?: number; hx?: number; hz?: number; yaw?: number; y0?: number; y1?: number; on?: boolean }
export interface Lamp { id: string; p: THREE.Vector3; /** where the flame is */ flame: THREE.Vector3; lit: boolean; /** how far its safety reaches */ radius: number; light(on: boolean, quiet?: boolean): void; update?(dt: number): void }
export interface World {
  name: string; group: THREE.Group; /** the usual light of the place, and any others by name */ mood: Mood; moods: Record<string, Mood>; spots: Record<string, Spot>; solids: Solid[]; lamps: Lamp[];
  /** height of the floor under (x, z). `y` picks the right storey where floors overlap. -Infinity where there is nothing to stand on */ ground(x: number, z: number, y?: number): number; surface(x: number, z: number): Surface; /** how high still water stands here, if there is any */ water?: number; /** does a foot come down in a puddle here? */ puddle?(x: number, z: number): boolean; /** where a foot comes down, if that is not quite the floor he walks on (stairs) */ step?(x: number, z: number, y?: number): number;
  update(dt: number): void; /** the camera should not go below / inside this: returns how far along from->to it may travel (0..1) */ clear?(from: THREE.Vector3, to: THREE.Vector3): number; dispose(): void; ambience?: string; /** the edge of the place: moves a point back inside */ limit?(p: { x: number; z: number }): void;
}

// ── those who are in them ──
export type HitKind = 'light' | 'heavy' | 'lance' | 'daybreak' | 'sunfall' | 'noon' | 'fall';
export interface Hit { dmg: number; from: THREE.Vector3; kind: HitKind; /** metres of shove */ knock?: number }
export interface IPlayer {
  actor: Actor; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; hp: number; max: number; /** radiance 0..3 */ light: number; alive: boolean; /** cannot be touched right now */ ghost: boolean; /** scripts take the controls */ locked: boolean; target: Foe | null;
  /** an attack reaches him. 'perfect' = dodged at the last moment */ hurt(dmg: number, from: THREE.Vector3, o?: { knock?: number; heavy?: boolean }): 'hit' | 'dodged' | 'perfect' | 'dead'; heal(k: number): void; give(light: number): void; tp(p: THREE.Vector3, yawDeg?: number): void;
}
export interface IGame {
  stage: Stage; fx: Fx; audio: IAudio; input: IInput; hud: IHud; title: Title; lior: Actor; blade: Blade; player: IPlayer; world: World; foes: Foe[]; cut: Cut | null; time: number; data: SaveData;
  add<T extends Foe>(f: T): T; /** slow the world to k for `dur` real seconds */ slow(k: number, dur: number, out?: number): void; /** knock the camera: 0.2 a step nearby, 1 a blow, 3 a building */ shake(k: number, at?: THREE.Vector3): void; /** freeze both sides for a blink on impact */ stopFrames(t: number): void; /** a lamp has just been lit by hand */ onLamp?: (l: Lamp) => void;
}
export abstract class Foe {
  name = 'foe'; pos = new THREE.Vector3(); /** degrees of freedom the rest of the game needs to know about */ radius = 0.6; height = 1.6; hp = 10; max = 10; alive = true; targetable = true; boss = false; /** counts as defeated; the game drops it from the list once `gone` */ gone = false; yaw = 0; /** what he bumps into, seen from above: circles along its back, [metres ahead of the middle, radius] */ get trunk(): [number, number][] { return this.trunk_ ?? [[0, this.radius * 0.85]]; } set trunk(t) { this.trunk_ = t; } private trunk_?: [number, number][];
  constructor(public g: IGame) {}
  /** where lock-on looks and blades aim */ aim(out: THREE.Vector3) { return out.copy(this.pos).setY(this.pos.y + this.height * 0.6); }
  /** what the camera should keep in the picture, when that is not where blades aim */ view?(out: THREE.Vector3): THREE.Vector3; /** the head of something huge: the camera leans back until it is in the picture */ crown?(out: THREE.Vector3): THREE.Vector3;
  /** which part a sphere touches, or null */ touch(p: THREE.Vector3, r: number): string | null { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, R = r + this.radius; return dx * dx + dz * dz < R * R && p.y + r > this.pos.y && p.y - r < this.pos.y + this.height ? 'body' : null; }
  /** returns false if it did nothing (armoured, in the dark) */ abstract hurt(h: Hit, part?: string): boolean;
  abstract update(dt: number): void; /** take it off the stage at once */ abstract remove(): void;
}
