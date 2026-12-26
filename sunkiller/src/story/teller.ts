// The storyteller: the handful of words chapters are written in. Everything runs on the game's own clock, so when a chapter
// is torn down its script never wakes again.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Action, Foe } from '../game/types';
import type { Actor } from '../chars/actor';
import type { Cut } from '../cine/cut';
import { LINES, type LineId } from './script';
import type { Place } from '../world/kit';
import { Glim } from '../chars/glim';

export type Way = string | THREE.Vector3 | (() => THREE.Vector3 | null);
export interface Chapter { id: number; over: string; name: string; points: string[]; /** where each beat begins, when there is no better record */ starts?: Record<string, string>; load(g: Game): Promise<void>; run(t: Teller, at: string): Promise<void> }
export class Teller {
  glim: Glim; private talkT = 0; private queue: Promise<void> = Promise.resolve(); /** the piece that plays when nothing is trying to kill him */ calm: string | null = null; fights = 0; /** who speaks which part here, when it is not grown Lior */ cast: Record<string, Actor> = {};
  constructor(public g: Game, public ch: Chapter, private at: string) { this.glim = g.glim = new Glim(g); }
  get p() { return this.g.player; } get W() { return this.g.world as Place; }
  /** has the story not yet passed this beat? */ before(point: string) { return this.ch.points.indexOf(this.at) <= this.ch.points.indexOf(point); }
  /** a new beat: written down at once, with him standing where he stands */ point(k: string) { this.at = k; this.g.check(this.ch.id, k); }
  dist(x: number, z: number) { return Math.hypot(this.p.pos.x - x, this.p.pos.z - z); }
  nearSpot(s: string, r: number) { const q = this.W.spots[s].p; return this.dist(q.x, q.z) < r; }
  near(s: string, r: number) { return this.g.until(() => !this.g.cut && this.nearSpot(s, r)); }
  /** until he has come this far along the road */ past(z: number) { return this.g.until(() => !this.g.cut && this.p.pos.z > z); }
  /** the first time something is true, once per save, without holding anything up */
  when(id: string, test: () => boolean, then: () => unknown) { const g = this.g; if (g.done.has(id)) return; const f = () => { if (g.cut || !this.p.alive || !test()) return; const i = g.on.indexOf(f); if (i >= 0) g.on.splice(i, 1); if (g.once(id)) void then(); }; g.on.push(f); }
  /** lines wait their turn, so nobody talks over themselves */
  talk(...ids: (LineId | number)[]) { const g = this.g; this.queue = this.queue.then(async () => { for (const id of ids) { if (typeof id === 'number') await g.wait(id); else { await g.until(() => !g.cut); const who = (LINES as any)[id][0] as string; await g.say(id, id[0] === 'm' ? undefined : this.cast[who] ?? g.lior); } } }); return this.queue; }
  /** show which button does it, until it has been done */
  async tip(text: string, a: Action | 'move', done: () => boolean, max = 16) { const g = this.g; let t = 0; await g.until(() => !g.cut); g.hud.prompt(text, a); const f = (dt: number) => { t += dt; }; g.on.push(f); await g.until(() => done() || t > max); const i = g.on.indexOf(f); if (i >= 0) g.on.splice(i, 1); if (!this.p.near) g.hud.prompt(null); }
  /** a scene, once per save */
  async scene(id: string, make: () => Cut | Promise<Cut>, o: { blend?: number; yaw?: number; keepHud?: boolean; first?: boolean } = {}) { const g = this.g; if (g.done.has('s:' + id)) return false; const c = await make(), seen = g.data.seen.includes(id); await g.scene(id, c, { ...o, skippable: seen || !o.first }); g.done.add('s:' + id); this.glim.fresh(); return true; }
  /** waves, with the drums under them */
  async battle(waves: (() => Foe[])[], o: { music?: string | null; gap?: number } = {}) { const g = this.g; this.fights++; if (o.music !== null) g.audio.music(o.music ?? 'combat', { fade: 0.6 }); this.glim.fear = 1; await g.fight(waves, o.gap ?? 0.9); this.fights--; if (!this.fights) { this.glim.fear = 0; if (o.music !== null) g.audio.music(this.calm, { fade: 3.5 }); } }
  /** a thing lying about that wants to be touched */
  thing(id: string, p: THREE.Vector3, text: string, use: () => unknown, r = 1.7) { const g = this.g, t = { p, r, text, when: () => !g.done.has(id), use: () => { if (!g.once(id)) return; const L = this.p.things, i = L.indexOf(t); if (i >= 0) L.splice(i, 1); void use(); } }; this.p.things.push(t); return t; }
  /** walk him somewhere and wait until he is there */
  walk(x: number, z: number, v = 1.45, r = 0.25, yaw?: number) { return new Promise<void>((ok) => { this.p.goal = { p: new THREE.Vector3(x, 0, z), v, r, yaw, done: ok } as any; }); }
  music(name: string | null, fade = 3) { this.calm = name; this.g.audio.music(name, { fade }); }
  /** what he is trying to do, and where that is: a spot, a lamp ('lamp:id'), a place, or something worked out as he goes */
  goal(text: string | null, where?: Way) { this.g.hud.objective(text); this.way(where); }
  way(where?: Way) { const W = this.W; this.g.way = where === undefined ? null : typeof where === 'function' ? where : where instanceof THREE.Vector3 ? () => where : where.startsWith('lamp:') ? () => W.lamps.find((l) => l.id === where.slice(5))?.p ?? null : () => W.spots[where]?.p ?? null; }
  who?: Actor;
}
