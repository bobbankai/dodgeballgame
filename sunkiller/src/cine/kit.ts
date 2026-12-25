// Small tools for staging scenes: opening one in a real place, walking people about with their feet on the ground, hands on things.
import * as THREE from 'three/webgpu';
import { Cut, type P3 } from './cut';
import type { Game } from '../game/game';
import type { Actor } from '../chars/actor';
import type { Clip } from '../anim/clip';
import { clamp, ease, lerp, rad, wrapPi, type EaseName } from '../core/math';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** a scene set at p, looking along yaw (degrees). x = left, z = ahead */
export function open(g: Game, name: string, p: THREE.Vector3, yaw = 0) { const c = new Cut(g.stage, g.fx, g.audio); c.name = name; const y = g.world?.ground(p.x, p.z, p.y + 2); c.place(p.clone().setY(y !== undefined && Number.isFinite(y) && y > -50 ? y : p.y), yaw); c.floor = (x, z, h) => g.world?.ground(x, z, h) ?? NaN; return c; }
/** put someone on the floor of the real place */
export function stand(c: Cut, g: Game, a: Actor, x: number, z: number, yaw = 0, dy = 0) { c.put(a, x, 0, z, yaw); const p = a.root.position, y = g.world?.ground(p.x, p.z, p.y + 2.5); if (y !== undefined && Number.isFinite(y) && y > -50) p.y = y + dy; a.root.updateMatrixWorld(true); return a; }
/** walk from where they are to a place, easing off the mark and up to it; the feet follow the real speed. yaw = which way to end */
export function stroll(c: Cut, g: Game, t0: number, t1: number, who: Actor, to: [number, number], o: { yaw?: number; ramp?: number; back?: boolean; turn?: number } = {}) {
  const f = V(), h = V(), T = t1 - t0, r = Math.min(o.ramp ?? 0.55, T / 2.2); let D = 0, dir = 0, y0 = 0, last = 0; c.actors.add(who);
  c.at(t0, () => { f.copy(who.root.position); c.w(to[0], 0, to[1], h); D = Math.hypot(h.x - f.x, h.z - f.z); dir = Math.atan2(h.x - f.x, h.z - f.z) + (o.back ? Math.PI : 0); y0 = who.root.rotation.y; last = 0; });
  c.tween(t0, t1, (_, k) => { const s = k * T, v = D / Math.max(0.05, T - r), d = s < r ? (v * s * s) / (2 * r) : s > T - r ? D - (v * (T - s) * (T - s)) / (2 * r) : v * (s - r / 2), sp = v * Math.min(1, s / r, (T - s) / r), u = D > 0 ? d / D : 1, p = who.root.position; p.x = lerp(f.x, h.x, u); p.z = lerp(f.z, h.z, u); const y = g.world?.ground(p.x, p.z, p.y + 1); if (y !== undefined && Number.isFinite(y) && y > -50) p.y += (y - p.y) * 0.35; who.loco.speed = k >= 1 ? 0 : sp; who.loco.dir = o.back ? Math.PI : 0; const tk = ease('io', clamp(s / (o.turn ?? 0.45))); let a = y0 + wrapPi(dir - y0) * tk; if (o.yaw !== undefined) { const e = ease('io', clamp((s - (T - 0.7)) / 0.7)); a += wrapPi(c.anchor.rotation.y + rad(o.yaw) - a) * e; } who.root.rotation.y = a; last = k; void last; }, 'linear'); return c;
}
/** turn on the spot */
export function turn(c: Cut, t0: number, t1: number, who: Actor, yaw: number, e: EaseName = 'io') { let y0 = 0, d = 0; c.actors.add(who); return c.at(t0, () => { y0 = who.root.rotation.y; d = wrapPi(c.anchor.rotation.y + rad(yaw) - y0); }).tween(t0, t1, (u) => { who.root.rotation.y = y0 + d * u; }, e); }
/** a hand goes to a place in the world, stays, and comes back */
export function reach(c: Cut, t0: number, t1: number, who: Actor, side: 'L' | 'R', at: () => THREE.Vector3, o: { in?: number; out?: number; rot?: THREE.Quaternion } = {}) { const a = o.in ?? 0.7, b = o.out ?? 0.7, h = { pos: V(), rot: o.rot, w: 0, world: true }; c.at(t0, () => { h.pos.copy(at()); who.hands[side] = h as any; }).tween(t0, t1, () => { h.pos.copy(at()); }, 'linear').tween(t0, t0 + a, (u) => { h.w = u; }, 'io').tween(t1 - b, t1, (u) => { h.w = 1 - u; }, 'io').at(t1 + 0.01, () => { if (who.hands[side] === (h as any)) delete who.hands[side]; }); c.clean.push(() => { if (who.hands[side] === (h as any)) delete who.hands[side]; }); return c; }
/** everybody stops acting and stands as themselves again */
export function calm(...L: Actor[]) { for (const a of L) { a.look.at = null; a.loco.speed = 0; a.loco.dir = 0; a.lean.pitch = a.lean.roll = a.lean.twist = 0; a.tilt.set(0, 0); a.crouch = 0; a.hands = {}; if (a.hair) a.hair.lift = 0; for (const x of a.cloths) x.push.set(0, 0, 0); if (a.face) a.face.auto = true; } }
/** wind on one person: hair, scarf, coat */
export const blow = (a: Actor, d: THREE.Vector3, k: number, hair = Math.min(1, k * 0.06)) => { if (a.hair) a.hair.lift = hair; for (const x of a.cloths) x.push.copy(d).multiplyScalar(k); };
/** the middle of a face, and a place just in front of it, for lights */
export const faceOf = (a: Actor) => a.worldPos('head', V(), V(0, 0.075, 0.08));
/** breath in cold air */
export function mist(c: Cut, t: number, a: Actor, k = 1) { return c.at(t, () => { const f = a.bone('head'), d = V(0, -0.12, 1).transformDirection(f.matrixWorld); c.fx.emit(12, 0.6, () => ({ n: 1, p: a.worldPos('head', V(), V(0, 0.02, 0.10)), dir: d, cone: 0.18, speed: [0.18 * k, 0.4 * k], life: [0.7, 1.2], size: [0.018, 0.03], grow: 4.5, spr: 'smoke', add: 0.1, alpha: 0.15, bright: 1.1, color: '#cfd8ea', drag: 1.2 })); }); }
/** a move written facing ahead from its own hips, set down inside another clip's space: turned (degrees) and moved (metres) */
export function spun(c: Clip, deg: number, x = 0, z = 0, H = 1.043): Clip { const q = c.q.slice(), p = c.p.slice(), r = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rad(deg)), a = new THREE.Quaternion(), v = V(), nb = q.length / 4 / c.n; for (let f = 0; f < c.n; f++) { a.fromArray(q, f * nb * 4).premultiply(r).toArray(q, f * nb * 4); v.fromArray(p, f * 3).applyQuaternion(r); p[f * 3] = v.x + x / H; p[f * 3 + 2] = v.z + z / H; } return { ...c, name: c.name + '~', q, p }; }
export type { P3 };
