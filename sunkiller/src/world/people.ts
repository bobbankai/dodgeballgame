// The people of a place. A man, a woman and an old woman from the cast are recorded doing ordinary things, and then there are as many
// of them as the place needs, each in their own colours and at their own moment. Everybody has something to do: a stall to stand behind,
// somebody to talk to, a railing to lean on, or somewhere to walk. When the bell rings they run, or get down and cover their heads.
import * as THREE from 'three/webgpu';
import { Crowd, reel, type Reel, type Take } from '../chars/crowd';
import { person } from '../chars/cast';
import type { Solid } from '../game/types';
import { Rng, clamp, dampAngle, rad } from '../core/math';

export type Who = 'man' | 'woman' | 'oldwoman';
const L = (name: string, clip: string, from: number, dur: number, speed = 1): Take => ({ name, clip, from, dur, loop: true, speed }), whole = (name: string, clip: string): Take => ({ name, clip, loop: true });
const TAKES: Record<Who, Take[]> = {
  man: [L('talk', 'Tell', 1.0, 4.6), L('listen', 'Listen', 1.0, 4.0), whole('walk', 'WalkM'), whole('run', 'RunM'), whole('cower', 'CowerHold'), whole('rail', 'Idle_Rail'), whole('sit', 'Sitting_Idle'), L('wait', 'WaitHips', 0.6, 3.4)],
  woman: [L('talk', 'Tell2', 0.8, 4.4), L('listen', 'Wait', 1.0, 4.0), whole('walk', 'WalkM'), whole('run', 'RunM'), whole('cower', 'CowerHold'), whole('rail', 'Idle_Rail'), whole('sit', 'Sitting_Talking'), L('wait', 'Listen', 3.0, 3.4)],
  oldwoman: [L('talk', 'Tell', 4.6, 4.0), L('listen', 'OldWait', 1.0, 4.4), whole('walk', 'HeavyWalk'), whole('run', 'JogSoft'), whole('cower', 'CowerHold'), whole('sit', 'Sitting_Idle'), L('wait', 'OldWait', 6.0, 4.0)],
};
/** metres a second for somebody a hip height tall, at normal speed */ const PACE: Record<Who, [walk: number, run: number, hips: number]> = { man: [1.33, 4.28, 1.0], woman: [1.33, 4.28, 0.95], oldwoman: [0.52, 2.38, 0.86] };
const COLS: Record<Who, string[]> = { man: ['#ffffff', '#b98a63', '#7f9a8a', '#c9a96b', '#9a6a58', '#8f97a6'], woman: ['#ffffff', '#c98f6a', '#8aa890', '#d3b27a', '#a98aa0', '#b5605a'], oldwoman: ['#ffffff', '#a8a08a', '#8f7f9a', '#b58a6a'] };
let reels: Promise<Record<Who, Reel>> | null = null;
/** they are recorded once, the first time anybody needs them */
export const townsfolk = () => (reels ??= (async () => { const R = {} as Record<Who, Reel>; for (const w of ['man', 'woman', 'oldwoman'] as Who[]) { const a = await person(w, 9); a.feel('neutral', 1, 0); R[w] = await reel(a, w, TAKES[w]); await new Promise((r) => setTimeout(r)); } return R; })());

interface One { c: Crowd; i: number; who: Who; x: number; z: number; y: number; yaw: number; s: number; act: string; path?: [number, number][]; k: number; v: number; solid: Solid; state: 'calm' | 'run' | 'down' | 'gone'; wait: number; away?: [number, number][] }
export class People {
  group = new THREE.Group(); all: One[] = []; private crowds = {} as Record<Who, Crowd>; private used: Record<Who, number> = { man: 0, woman: 0, oldwoman: 0 }; private R = new Rng(77); solids: Solid[] = [];
  constructor(reels: Record<Who, Reel>, private cap: Record<Who, number>, private ground: (x: number, z: number, y?: number) => number, o: { ink?: number; shadow?: boolean } = {}) { for (const w of Object.keys(reels) as Who[]) { this.crowds[w] = new Crowd(reels[w], cap[w], { pool: 0, ...o }); this.group.add(this.crowds[w].group); } this.group.name = 'people'; }
  /** somebody stands here and does this */
  put(who: Who, x: number, z: number, yaw: number, act = 'wait', o: { y?: number; path?: [number, number][]; at?: number } = {}): One | null {
    const i = this.used[who]; if (i >= this.cap[who]) return null; this.used[who]++; const c = this.crowds[who], R = this.R, s = R.range(0.95, 1.06), y = this.ground(x, z, o.y ?? 1e9), p: One = { c, i, who, x, z, y: Number.isFinite(y) ? y : 0, yaw: rad(yaw), s, act, path: o.path, k: 0, v: 0, solid: { x, z, r: 0.27, y0: y - 0.2, y1: y + 1.6 }, state: 'calm', wait: 0 }; c.tint(i, COLS[who][Math.floor(R.next() * COLS[who].length)]);
    c.play(i, act, { fade: 0, at: o.at ?? R.next(), speed: act === 'walk' ? 1 : R.range(0.88, 1.1) }); c.put(i, p.x, p.y, p.z, p.yaw, s); this.all.push(p); this.solids.push(p.solid); return p;
  }
  /** two people who have something to say to each other */ pair(a: Who, b: Who, x: number, z: number, yaw: number, d = 0.95, y?: number) { const c = Math.sin(rad(yaw)) * d * 0.5, s = Math.cos(rad(yaw)) * d * 0.5; this.put(a, x - c, z - s, yaw, 'talk', { y }); this.put(b, x + c, z + s, yaw + 180, 'listen', { y }); }
  /** somebody with somewhere to go, round and round */ stroll(who: Who, path: [number, number][], from = 0) { const n = path.length, k = Math.floor(from * n) % n, t = (from * n) % 1, a = path[k], b = path[(k + 1) % n], x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, p = this.put(who, x, z, (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI, 'walk', { path }); if (p) p.k = (k + 1) % n; return p; }
  /** the bell: whoever is on his feet runs along `ways` and is gone; the others get down */
  alarm(ways: [number, number][][], near?: { x: number; z: number }) { for (const p of this.all) { if (p.state !== 'calm') continue; const run = p.act === 'walk' || (p.act !== 'sit' && p.act !== 'rail' && this.R.next() < 0.6); p.wait = this.R.range(0.1, 0.9) + (near ? Math.min(1.4, Math.hypot(p.x - near.x, p.z - near.z) * 0.05) : 0); if (run && ways.length) { p.state = 'run'; let best = ways[0], d = 1e9; for (const w of ways) { const q = Math.hypot(w[0][0] - p.x, w[0][1] - p.z); if (q < d) { d = q; best = w; } } p.away = best; p.k = 0; } else p.state = 'down'; } }
  calm() { for (const p of this.all) { p.state = 'calm'; } }
  /** nobody in the streets */ clear(on = false) { this.group.visible = on; for (const s of this.solids) s.on = on; }
  /** `lior` is where he stands: they walk round him, or wait until he has passed */
  update(dt: number, lior?: THREE.Vector3) {
    if (!this.group.visible) return;
    for (const p of this.all) {
      if (p.wait > 0) { p.wait -= dt; if (p.wait > 0) continue; if (p.state === 'run') p.c.play(p.i, 'run', { at: this.R.next(), fade: 0.35 }); if (p.state === 'down') p.c.play(p.i, 'cower', { at: this.R.next(), fade: 0.45 }); }
      const way = p.state === 'run' ? p.away : p.state === 'calm' ? p.path : undefined; if (!way) continue; const run = p.state === 'run', [w0, r0, h] = PACE[p.who], full = (run ? r0 : w0) * h * p.s, t = way[p.k]; if (!t) continue;
      const dx = t[0] - p.x, dz = t[1] - p.z, d = Math.hypot(dx, dz); if (d < 0.8) { p.k++; if (p.k >= way.length) { if (run) { p.state = 'gone'; p.c.put(p.i, 0, -900, 0, 0); p.solid.on = false; continue; } p.k = 0; } }
      let want = Math.atan2(dx, dz), v = full; if (lior && !run) { const lx = lior.x - p.x, lz = lior.z - p.z, l = Math.hypot(lx, lz), side = Math.sin(p.yaw) * lz - Math.cos(p.yaw) * lx, ahead = Math.sin(p.yaw) * lx + Math.cos(p.yaw) * lz; if (l < 2.4 && ahead > 0) { want += (side > 0 ? 1 : -1) * 0.9 * (1 - l / 2.6); if (l < 0.9) v = 0; } }
      p.v += clamp(v - p.v, -3 * dt, 3 * dt); p.yaw = dampAngle(p.yaw, want, run ? 5 : 2.6, dt); p.x += Math.sin(p.yaw) * p.v * dt; p.z += Math.cos(p.yaw) * p.v * dt; const y = this.ground(p.x, p.z, p.y + 0.6); if (Number.isFinite(y)) p.y += (y - p.y) * Math.min(1, dt * 9); p.solid.x = p.x; p.solid.z = p.z; p.solid.y0 = p.y - 0.2; p.solid.y1 = p.y + 1.6; p.c.put(p.i, p.x, p.y, p.z, p.yaw, p.s);
    }
    for (const w of Object.keys(this.crowds) as Who[]) this.crowds[w].update(dt);
  }
  dispose() { for (const w of Object.keys(this.crowds) as Who[]) this.crowds[w].dispose(); }
}
