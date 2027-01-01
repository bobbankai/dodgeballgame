// Small tools for staging scenes: opening one in a real place, walking people about with their feet on the ground, hands on things.
import * as THREE from 'three/webgpu';
import { Cut, type P3 } from './cut';
import type { Game } from '../game/game';
import type { Actor } from '../chars/actor';
import type { Clip } from '../anim/clip';
import { handDir, handRot } from '../anim/pose';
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
export function reach(c: Cut, t0: number, t1: number, who: Actor, side: 'L' | 'R', at: () => THREE.Vector3, o: { in?: number; out?: number; rot?: THREE.Quaternion | (() => THREE.Quaternion); fingers?: string; pole?: THREE.Vector3 } = {}) { const a = o.in ?? 0.7, b = o.out ?? 0.7, r = o.rot, h: any = { pos: V(), rot: typeof r === 'function' ? undefined : r, w: 0, world: true, fingers: o.fingers, pole: o.pole }, go = () => { h.pos.copy(at()); if (typeof r === 'function') h.rot = r(); }; c.at(t0, () => { go(); who.hands[side] = h as any; }).tween(t0, t1, go, 'linear').tween(t0, t0 + a, (u) => { h.w = u; }, 'io').tween(t1 - b, t1, (u) => { h.w = 1 - u; }, 'io').at(t1 + 0.01, () => { if (who.hands[side] === (h as any)) delete who.hands[side]; }); c.clean.push(() => { if (who.hands[side] === (h as any)) delete who.hands[side]; }); return c; }
/** eyes on something that moves (or on something ahead of someone who is walking) */
export function track(c: Cut, t0: number, t1: number, who: Actor, at: () => THREE.Vector3, w = 1, chest = 0.1, speed = 7) { const p = V(); c.actors.add(who); return c.at(t0, () => { p.copy(at()); who.look.at = p; who.look.w = w; who.look.chest = chest; who.look.speed = speed; }).tween(t0, t1, () => { p.copy(at()); }, 'linear').at(t1, () => { if (who.look.at === p) who.look.at = null; }); }
/** 'fingers/palm' in someone's own directions, as a rotation in the world */
export const palm = (who: Actor, o: string, side: 'L' | 'R') => who.root.getWorldQuaternion(new THREE.Quaternion()).multiply(handRot(o, side, new THREE.Quaternion()));
/** a fingertip goes to a place and rests there: the hand is put wherever the finger needs it */
export function touch(c: Cut, t0: number, t1: number, who: Actor, side: 'L' | 'R', at: () => THREE.Vector3, o: { in?: number; out?: number; rot?: () => THREE.Quaternion; tip?: string; len?: number; fingers?: string; pole?: THREE.Vector3 } = {}) {
  const a = o.in ?? 0.5, b = o.out ?? 0.4, k = who.body.hipH / 1.043, tip = V(), hand = V(), off = V(), h: any = { pos: V(), rot: undefined, w: 0, world: true, fingers: o.fingers ?? 'point', pole: o.pole }, mine = () => who.hands[side] === h; c.actors.add(who);
  const HL = who.glb.extras?.HL as number | undefined, len = o.len !== undefined ? o.len * k : HL ? HL * 0.094 : 0.024 * k; // from the last joint to the pad of the finger
  const go = () => { if (o.rot) h.rot = o.rot(); who.worldPos((o.tip ?? 'index3') + side, tip, V((side === 'L' ? 1 : -1) * len, 0, 0)); who.worldPos('hand' + side, hand); off.subVectors(tip, hand); h.pos.copy(at()).sub(off); };
  c.at(t0, () => { who.hands[side] = h; go(); }).tween(t0, t1, go, 'linear').tween(t0, t0 + a, (u) => { h.w = u; }, 'io').tween(t1 - b, t1, (u) => { h.w = 1 - u; }, 'io').at(t1 + 0.01, () => { if (mine()) delete who.hands[side]; }); c.clean.push(() => { if (mine()) delete who.hands[side]; }); return c;
}
/** two people hold hands: palms together, hanging between them as low as both can reach, a little behind when they walk. `k` (0..1) can be driven from outside */
export function clasp(c: Cut, t0: number, t1: number, A: Actor, sa: 'L' | 'R', B: Actor, sb: 'L' | 'R', o: { in?: number; out?: number; at?: () => THREE.Vector3; high?: number } = {}) {
  const S = V(), T = V(), P = V(), last = V(), f = V(), n = V(), ha: any = { pos: V(), rot: new THREE.Quaternion(), w: 0, world: true, fingers: 'cup' }, hb: any = { pos: V(), rot: new THREE.Quaternion(), w: 0, world: true, fingers: 'cup' }, L = (a: Actor, s: 'L' | 'R') => (a.body.armU[s] + a.body.armL[s]) * 0.975, ka = A.body.hipH / 1.043, kb = B.body.hipH / 1.043; let first = true; c.actors.add(A); c.actors.add(B);
  const go = () => { A.worldPos('upperArm' + sa, S); B.worldPos('upperArm' + sb, T); const la = L(A, sa) + 0.05 * ka, lb = L(B, sb) + 0.05 * kb, dx = T.x - S.x, dz = T.z - S.z, D = Math.hypot(dx, dz), u = clamp(la / (la + lb), 0.2, 0.8), a = D * u, b = D - a; P.set(S.x + dx * u, 0, S.z + dz * u); P.y = Math.max(S.y - Math.sqrt(Math.max(0, la * la - a * a)), T.y - Math.sqrt(Math.max(0, lb * lb - b * b))) + (o.high ?? 0); if (o.at) P.copy(o.at()); if (first) { last.copy(P); first = false; } last.lerp(P, 0.35); P.copy(last);
    n.set(dx, 0, dz).normalize(); for (const [h, sh, g, k, s] of [[ha, S, 1, ka, sa], [hb, T, -1, kb, sb]] as [any, THREE.Vector3, number, number, 'L' | 'R'][]) { f.subVectors(P, sh).normalize().addScaledVector(n, g * 0.25).normalize(); const m = V().copy(n).multiplyScalar(g); handDir(f, m, s, h.rot); h.pos.copy(P).addScaledVector(f, -0.062 * k).addScaledVector(m, -0.016 * k); } };
  const drop = () => { if (A.hands[sa] === ha) delete A.hands[sa]; if (B.hands[sb] === hb) delete B.hands[sb]; }, a = o.in ?? 0.35, b = o.out ?? 0.3;
  c.at(t0, () => { first = true; go(); A.hands[sa] = ha; B.hands[sb] = hb; }).tween(t0, t1, go, 'linear').tween(t0, t0 + Math.max(a, 1e-3), (k) => { ha.w = hb.w = k; }, 'io').tween(t1 - b, t1, (k) => { ha.w = hb.w = 1 - k; }, 'io').at(t1 + 0.005, drop); c.clean.push(drop); return c;
}
/** eyes fill (`wet`) and run over: how far a tear has come down the left and the right cheek, 0..1 */
export function weep(c: Cut, t0: number, t1: number, who: Actor, l: number, r = l, wet = 1) { const g = who.glow, T = g.tear.value as THREE.Vector2; let a = 0, b = 0, w = 0; c.actors.add(who); c.clean.push(() => { g.wet.value = 0; T.set(0, 0); }); return c.at(t0, () => { a = T.x; b = T.y; w = g.wet.value as number; }).tween(t0, t1, (u) => { T.set(lerp(a, l, u), lerp(b, r, u)); g.wet.value = lerp(w, wet, u); }, 'io'); }
/** everybody stops acting and stands as themselves again */
export function calm(...L: Actor[]) { for (const a of L) { a.look.at = null; a.loco.speed = 0; a.loco.dir = 0; a.lean.pitch = a.lean.roll = a.lean.twist = 0; a.tilt.set(0, 0); a.crouch = 0; a.hands = {}; if (a.hair) a.hair.lift = 0; for (const x of a.cloths) x.push.set(0, 0, 0); if (a.face) a.face.auto = true; } }
/** wind on one person: hair, scarf, coat */
export const blow = (a: Actor, d: THREE.Vector3, k: number, hair = Math.min(1, k * 0.06)) => { if (a.hair) a.hair.lift = hair; for (const x of a.cloths) x.push.copy(d).multiplyScalar(k); };
/** the middle of a face, and a place just in front of it, for lights */
export const faceOf = (a: Actor) => a.worldPos('head', V(), V(0, 0.075, 0.08));
/** breath in cold air */
export function mist(c: Cut, t: number, a: Actor, k = 1) { return c.at(t, () => { const f = a.bone('head'), d = V(0, -0.12, 1).transformDirection(f.matrixWorld); c.fx.emit(12, 0.6, () => ({ n: 1, p: a.worldPos('head', V(), V(0, 0.02, 0.10)), dir: d, cone: 0.18, speed: [0.18 * k, 0.4 * k], life: [0.6, 1.1], size: [0.012, 0.022], grow: 3.6, spr: 'smoke', add: 0.1, alpha: 0.05, bright: 1.0, color: '#cfd8ea', drag: 1.2 })); }); }
/** a move written facing ahead from its own hips, set down inside another clip's space: turned (degrees) and moved (metres) */
export function spun(c: Clip, deg: number, x = 0, z = 0, H = 1.043): Clip { const q = c.q.slice(), p = c.p.slice(), r = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rad(deg)), a = new THREE.Quaternion(), v = V(), nb = q.length / 4 / c.n; for (let f = 0; f < c.n; f++) { a.fromArray(q, f * nb * 4).premultiply(r).toArray(q, f * nb * 4); v.fromArray(p, f * 3).applyQuaternion(r); p[f * 3] = v.x + x / H; p[f * 3 + 2] = v.z + z / H; } return { ...c, name: c.name + '~', q, p }; }
export type { P3 };
