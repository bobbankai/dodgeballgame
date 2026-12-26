// The cutting room. A cut is written as a list of things that happen at times; it can be played, skipped, or stepped to
// any moment and photographed. Camera places are written relative to an anchor (x = its left, y = up, z = forward).
import * as THREE from 'three/webgpu';
import type { Stage } from '../render/stage';
import { look, resetLook, type LookKey } from '../render/post';
import { G, silhouette } from '../render/globals';
import type { Fx } from '../vfx/fx';
import type { Actor } from '../chars/actor';
import type { Emotion } from '../anim/face';
import type { Clip } from '../anim/clip';
import type { Move } from '../anim/pose';
import type { PlayOpts } from '../anim/animator';
import { clamp, damp, ease, lerp, noise1, rad, type EaseName } from '../core/math';

export type P3 = [number, number, number] | THREE.Vector3 | (() => THREE.Vector3);
export interface Shot {
  /** camera path and what it looks at: one place, or several to glide through */ p: P3 | P3[]; l: P3 | P3[]; fov?: number | number[]; roll?: number | number[]; e?: EaseName; /** follow this object (position only) instead of the anchor */ on?: THREE.Object3D; /** ...and its yaw, or its whole rotation (close-ups on a bowed head) */ turn?: boolean | 'full'; lag?: number;
  /** handheld, 0..1 */ hand?: number; focus?: 'look' | number | (() => THREE.Vector3); ap?: number; range?: number; shake?: number; near?: number; /** shadow box around the action */ sh?: number; sc?: P3; /** blend in from the last shot instead of cutting */ blend?: number;
  /** let thin things between the lens and what it looks at dissolve (on unless false) */ peek?: boolean;
  key?: [number, number]; rim?: [number, number]; keyMul?: number; rimMul?: number; ambMul?: number; fillMul?: number;
}
interface Ev { t: number; f: () => void }
interface Tw { a: number; b: number; f: (u: number, k: number) => void; e?: EaseName; s: 0 | 1 | 2 }
export interface Voice { say(id: string, who?: Actor): number; sfx(name: string, o?: any): void; music(name: string | null, o?: any): void; duck?(k: number, t: number): void; stop?(): void }
const v = () => new THREE.Vector3(), V0 = v(), V1 = v(), V2 = v(), V3 = v(), m0 = new THREE.Matrix4(), isV = (x: any): x is P3 => typeof x === 'function' || x instanceof THREE.Vector3 || typeof x[0] === 'number';

export class Cut {
  t = 0; dur = 0; done = false; actors = new Set<Actor>(); anchor = new THREE.Object3D(); rate = 1; realDt = 0; private evs: Ev[] = []; private tws: Tw[] = []; private shots: { t: number; s: Shot; d: number }[] = []; private cur = -1; private sorted = false; private shakeT = 0; private kicks: { t: number; a: number; d: number; f: number }[] = []; private from: { p: THREE.Vector3; q: THREE.Quaternion; f: number } | null = null; private lagP = v(); onEnd?: () => void; skippable = true; end?: () => void; name = ''; clean: (() => void)[] = []; world?: (dt: number) => void; focusP = v(); /** the real ground, so that no lens goes under it */ floor?: (x: number, z: number, y: number) => number;
  constructor(public stage: Stage, public fx: Fx, public snd: Voice | null = null) {}
  /** where the scene is set: position and yaw in degrees */ place(p: THREE.Vector3, yaw = 0) { this.anchor.position.copy(p); this.anchor.rotation.set(0, rad(yaw), 0); this.anchor.updateMatrixWorld(true); return this; }
  /** a point in the scene's own space */ w(x: number, y: number, z: number, out = v()) { return out.set(x, y, z).applyMatrix4(this.anchor.matrixWorld); }
  /** so far to the left, up and ahead, in metres */ o(x: number, y: number, z: number) { return v().set(x, y, z).applyQuaternion(this.anchor.quaternion); }
  /** a direction in the scene's own space */ d(x: number, y: number, z: number) { return v().set(x, y, z).transformDirection(this.anchor.matrixWorld); }
  put(a: Actor, x: number, y: number, z: number, yaw = 0) { this.w(x, y, z, a.root.position); a.root.rotation.set(0, this.anchor.rotation.y + rad(yaw), 0); this.actors.add(a); a.root.updateMatrixWorld(true); return a; }

  at(t: number, f: () => void) { this.evs.push({ t, f }); this.dur = Math.max(this.dur, t); return this; }
  tween(a: number, b: number, f: (u: number, k: number) => void, e: EaseName = 'io') { this.tws.push({ a, b, f, e, s: 0 }); this.dur = Math.max(this.dur, b); return this; }
  /** slide one of the lens / grade knobs */ look(a: number, b: number, k: LookKey, to: number, e: EaseName = 'io', from?: number) { let f = 0; return this.at(a, () => { f = from ?? (look[k].value as number); }).tween(a, b, (u) => { look[k].value = lerp(f, to, u); }, e); }
  set(t: number, k: LookKey, x: number | string) { return this.at(t, () => { if (typeof x === 'string') look[k].value.set(x); else look[k].value = x; }); }
  shot(t: number, s: Shot, d?: number) { this.shots.push({ t, s, d: d ?? -1 }); this.dur = Math.max(this.dur, t + (d ?? 0)); this.sorted = false; return this; }
  play(t: number, a: Actor, c: Move | Clip | string, o?: PlayOpts) { this.actors.add(a); return this.at(t, () => { a.play(c, o); }); }
  feel(t: number, a: Actor, e: Emotion, amt = 1, time = 0.35) { this.actors.add(a); return this.at(t, () => a.feel(e, amt, time)); }
  gaze(t: number, a: Actor, p: P3 | null, w = 1, chest = 0.18, speed = 7) { return this.at(t, () => { a.look.at = p === null ? null : typeof p === 'function' ? p() : p instanceof THREE.Vector3 ? p : this.w(...p); a.look.w = w; a.look.chest = chest; a.look.speed = speed; }); }
  /** move someone: from where they are to a place in the scene */ go(a: number, b: number, who: Actor, to: [number, number, number], yaw?: number, e: EaseName = 'linear') { const f = v(), g = v(); let y0 = 0, y1 = 0; return this.at(a, () => { f.copy(who.root.position); this.w(...to, g); y0 = who.root.rotation.y; y1 = yaw === undefined ? y0 : this.anchor.rotation.y + rad(yaw); while (y1 - y0 > Math.PI) y1 -= 2 * Math.PI; while (y1 - y0 < -Math.PI) y1 += 2 * Math.PI; }).tween(a, b, (u) => { who.root.position.lerpVectors(f, g, u); who.root.rotation.y = lerp(y0, y1, Math.min(1, u * 1.6)); }, e); }
  line(t: number, id: string, who?: Actor) { return this.at(t, () => { this.snd?.say(id, who); }); }
  sfx(t: number, n: string, o?: any) { return this.at(t, () => this.snd?.sfx(n, o)); }
  music(t: number, n: string | null, o?: any) { return this.at(t, () => this.snd?.music(n, o)); }
  /** slow or stop the world (not the clock) between a and b */ slow(a: number, b: number, k: number, out = 0) { return this.at(a, () => { this.rate = k; }).at(b, () => { if (!out) this.rate = 1; }).tween(b, b + Math.max(out, 0.0001), (u) => { this.rate = out ? lerp(k, 1, u) : 1; }, 'io'); }
  /** the same, at once: for things that happen when they happen */ jolt(a: number, d = 0.5, f = 18) { this.kicks.push({ t: this.t, a, d, f }); }
  /** a knock to the camera */ kick(t: number, a: number, d = 0.5, f = 18) { return this.at(t, () => { this.kicks.push({ t: this.t, a, d, f }); }); }
  /** printed frames: 1 = light is paper, 2 = inverted. `n` is how long, in seconds */ impact(t: number, seq: [mode: number, len: number, ink?: string, paper?: string][]) { let x = t; for (const [m, n, i, p] of seq) { this.at(x, () => { look.impact.value = m; if (i) look.ink.value.set(i); if (p) look.paper.value.set(p); }); x += n; } return this.at(x, () => { look.impact.value = 0; }); }

  private sort() { if (this.sorted) return; this.sorted = true; this.evs.sort((a, b) => a.t - b.t); this.shots.sort((a, b) => a.t - b.t); this.shots.forEach((s, i) => { if (s.d < 0) s.d = (this.shots[i + 1]?.t ?? this.dur) - s.t; }); }
  private ei = 0;
  begin() { this.sort(); this.t = 0; this.ei = 0; this.cur = -1; this.done = false; this.rate = 1; this.kicks = []; this.shakeT = 0; for (const w of this.tws) w.s = 0; return this; }
  /** advance by real time dt; returns the world's dt */
  update(dt: number) {
    if (this.done) return dt; this.sort(); this.t += dt; const t = this.t; while (this.ei < this.evs.length && this.evs[this.ei].t <= t) { /* whatever should have come to rest before this happens does so first */ const e = this.evs[this.ei++]; for (const w of this.tws) if (w.s !== 2 && w.b <= e.t) { w.f(ease(w.e, 1), 1); w.s = 2; } e.f(); } for (const w of this.tws) { if (w.s === 2 || t < w.a) continue; const u = clamp((t - w.a) / Math.max(1e-6, w.b - w.a)); w.f(ease(w.e, u), u); w.s = u >= 1 ? 2 : 1; }
    const wd = (this.realDt = dt) * this.rate; for (const a of this.actors) a.update(wd); this.world?.(wd); this.fx.update(wd); this.camera(dt); if (t >= this.dur) this.finish(); return wd;
  }
  finish() { if (this.done) return; this.done = true; const s = this.stage; s.keyOverride = s.rimOverride = null; s.keyMul = s.rimMul = s.ambMul = s.fillMul = 1; s.rimTint.w = 0; for (const f of this.clean) f(); this.end?.(); this.onEnd?.(); }
  /** jump to the end: let everything that sets state happen, quietly */
  skip() { if (this.done) return; this.snd?.stop?.(); const snd = this.snd; this.snd = null; while (this.ei < this.evs.length) this.evs[this.ei++].f(); for (const w of this.tws) if (w.s !== 2) { w.f(1, 1); w.s = 2; } this.snd = snd; this.fx.clear(); resetLook(['impact', 'lines', 'cutOff', 'cutGlow', 'radial', 'zoom', 'flash', 'fade', 'aperture', 'letterbox', 'wobble', 'ca', 'mono']); silhouette(0); this.t = this.dur; this.finish(); }
  private pt(x: P3, s: Shot, out: THREE.Vector3) { if (typeof x === 'function') return out.copy(x()); if (x instanceof THREE.Vector3) return out.copy(x); out.set(x[0], x[1], x[2]); if (s.on) { s.on.updateWorldMatrix(true, false); V3.setFromMatrixPosition(s.on.matrixWorld); if (s.turn === 'full') { m0.extractRotation(s.on.matrixWorld); out.applyMatrix4(m0); } else if (s.turn) { m0.extractRotation(s.on.matrixWorld); V2.set(0, 0, 1).applyMatrix4(m0); const y = Math.atan2(V2.x, V2.z); out.applyAxisAngle(V2.set(0, 1, 0), y); } else out.applyQuaternion(this.anchor.quaternion); return out.add(V3); } return out.applyMatrix4(this.anchor.matrixWorld); }
  private path(x: P3 | P3[], s: Shot, u: number, out: THREE.Vector3) { if (isV(x)) return this.pt(x, s, out); const n = x.length; if (n === 1) return this.pt(x[0], s, out); if (n === 2) return this.pt(x[0], s, out).lerp(this.pt(x[1], s, V1), u); const f = u * (n - 1), i = Math.min(Math.floor(f), n - 2), k = f - i, g = (j: number, o: THREE.Vector3) => this.pt(x[clamp(j, 0, n - 1)], s, o), a = g(i - 1, v()), b = g(i, v()), c = g(i + 1, v()), d = g(i + 2, v()), k2 = k * k, k3 = k2 * k; return out.set(0, 0, 0).addScaledVector(a, -0.5 * k3 + k2 - 0.5 * k).addScaledVector(b, 1.5 * k3 - 2.5 * k2 + 1).addScaledVector(c, -1.5 * k3 + 2 * k2 + 0.5 * k).addScaledVector(d, 0.5 * k3 - 0.5 * k2); }
  private num(x: number | number[] | undefined, u: number, d: number) { if (x === undefined) return d; if (typeof x === 'number') return x; const f = u * (x.length - 1), i = Math.min(Math.floor(f), x.length - 2); return lerp(x[i], x[i + 1], f - i); }
  camera(dt: number) {
    const S = this.shots; if (!S.length) return; let i = this.cur; while (i + 1 < S.length && S[i + 1].t <= this.t) i++; if (i < 0) i = 0; const { t, s, d } = S[i], cam = this.stage.cam, st = this.stage; const fresh = i !== this.cur; if (fresh) { this.from = s.blend ? { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov } : null; this.cur = i; st.keyOverride = s.key ?? null; st.rimOverride = s.rim ?? null; st.keyMul = s.keyMul ?? 1; st.rimMul = s.rimMul ?? 1; st.ambMul = s.ambMul ?? 1; st.fillMul = s.fillMul ?? 1; if (s.sh) st.shadowRange = s.sh; }
    const lt = this.t - t, u = ease(s.e ?? 'linear', clamp(lt / Math.max(0.001, d))), p = this.path(s.p, s, u, V0).clone(), l = this.path(s.l, s, u, v()); let fov = this.num(s.fov, u, 35); const roll = this.num(s.roll, u, 0);
    if (s.lag && s.on) { if (fresh) this.lagP.copy(p); this.lagP.lerp(p, 1 - Math.exp(-dt / s.lag)); p.copy(this.lagP); }
    if (this.floor) { const y = this.floor(p.x, p.z, p.y + 1.5); if (Number.isFinite(y) && y > -50 && p.y < y + 0.13) p.y = y + 0.13; }
    this.focusP.copy(l); const dist = p.distanceTo(l), T = this.shakeT; this.shakeT += dt; const h = (s.hand ?? 0.12) * 0.016 * Math.min(dist, 9); p.x += noise1(T * 0.75, 1) * h; p.y += noise1(T * 0.9, 2) * h * 0.8; p.z += noise1(T * 0.7, 3) * h; l.x += noise1(T * 0.62, 4) * h * 0.7; l.y += noise1(T * 0.8, 5) * h * 0.6;
    let kx = 0, ky = 0, kr = 0; for (const k of this.kicks) { const q = this.t - k.t; if (q > k.d) continue; const a = k.a * Math.pow(1 - q / k.d, 2); kx += noise1(q * k.f, 11) * a; ky += noise1(q * k.f, 12) * a; kr += noise1(q * k.f * 0.7, 13) * a; } this.kicks = this.kicks.filter((k) => this.t - k.t < k.d); if (s.shake) { kx += noise1(T * 14, 21) * s.shake; ky += noise1(T * 15, 22) * s.shake; }
    cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(l); cam.rotateZ(rad(roll) + kr * 0.05); cam.rotateY(kx * 0.045); cam.rotateX(ky * 0.045);
    if (this.from && s.blend && lt < s.blend) { const k = ease('io', lt / s.blend); cam.position.lerpVectors(this.from.p, cam.position, k); cam.quaternion.slerpQuaternions(this.from.q, cam.quaternion.clone(), k); fov = lerp(this.from.f, fov, k); }
    const near = s.near ?? 0.05; if (cam.fov !== fov || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(true);
    look.aperture.value = s.ap ?? 0; if (s.ap) { const f = s.focus ?? 'look'; let z = 0; if (typeof f === 'number') z = f; else { V1.copy(f === 'look' ? l : f()); z = V1.sub(cam.position).dot(V2.set(0, 0, -1).applyQuaternion(cam.quaternion)); } look.focus.value = fresh ? z : damp(look.focus.value, z, 9, dt); look.focusRange.value = s.range ?? Math.max(0.12, z * 0.09); }
    V1.copy(l).sub(cam.position); { const q = V1.length(), m = Math.min(q, 7); V1.multiplyScalar(m / Math.max(q, 1e-3)).add(cam.position); G.peek.value.set(V1.x, V1.y, V1.z, s.peek === false ? 0 : 1); G.clearing.value = 0; }
    st.focus.copy(s.sc ? this.pt(s.sc, s, V1) : l); void rad;
  }
}
/** play with nothing else running: used by the capture tools */
export function stepTo(c: Cut, stage: Stage, t: number, fps = 60) { while (c.t < t - 1e-6 && !c.done) { const d = Math.min(1 / fps, t - c.t); const wd = c.update(d); stage.tick(wd); } }
