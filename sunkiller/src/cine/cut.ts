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
import { clamp, damp, ease, lerp, noise1, rad, rumble, thud, type EaseName } from '../core/math';

export type P3 = [number, number, number] | THREE.Vector3 | (() => THREE.Vector3);
export interface Shot {
  /** camera path and what it looks at: one place, or several to glide through */ p: P3 | P3[]; l: P3 | P3[]; fov?: number | number[]; roll?: number | number[]; e?: EaseName; /** follow this object (position only) instead of the anchor */ on?: THREE.Object3D; /** ...and its yaw, or its whole rotation (close-ups on a bowed head) */ turn?: boolean | 'full'; lag?: number;
  /** handheld, 0..1 */ hand?: number; focus?: 'look' | number | (() => THREE.Vector3); ap?: number; range?: number; shake?: number; near?: number; /** nothing is drawn beyond this, m: only sky */ far?: number; /** shadow box around the action */ sh?: number; sc?: P3; /** blend in from the last shot instead of cutting */ blend?: number;
  /** let thin things between the lens and what it looks at dissolve (on unless false) */ peek?: boolean;
  key?: [number, number]; rim?: [number, number]; keyMul?: number; rimMul?: number; ambMul?: number; fillMul?: number;
  /** a person holds this camera: the aim chases what it looks at, a little late, and runs past it. How quick he is, in turns a second: 1.5 heavy, 3 alert */ op?: number; /** how firmly: 1 never overshoots, 0.45 plainly does */ firm?: number; /** the feet that carry it, the same way (turns a second), for shots that ride along */ feet?: number;
  /** whip pans: into this shot from so many degrees to the left and up, over so many seconds; and out of it */ in?: [number, number, number]; out?: [number, number, number];
}
/** chases a moving point the way a body does: late off the mark, quick in the middle, past it at the end */
class Chase {
  y = new THREE.Vector3(); private yd = new THREE.Vector3(); private x0 = new THREE.Vector3(); private n = 0;
  set(x: THREE.Vector3) { this.y.copy(x); this.x0.copy(x); this.yd.set(0, 0, 0); this.n = 0; }
  step(x: THREE.Vector3, dt: number, f: number, z: number, r = 0.3) {
    if (dt < 1e-6) return this.y; if (this.n++ === 0) { /* he was already moving with it when the shot began */ this.yd.copy(x).sub(this.x0).divideScalar(dt).clampLength(0, 40); this.y.copy(x); this.x0.copy(x); return this.y; }
    const w = 2 * Math.PI * f, k1 = z / (Math.PI * f), k2 = 1 / (w * w), k3 = (r * z) / w, N = Math.max(1, Math.ceil(dt * 120)), h = dt / N; for (const c of ['x', 'y', 'z'] as const) { const v = (x[c] - this.x0[c]) / dt; let y = this.y[c], q = this.yd[c]; for (let i = 1; i <= N; i++) { const t = this.x0[c] + ((x[c] - this.x0[c]) * i) / N; y += h * q; q += (h * (t + k3 * v - y - k1 * q)) / Math.max(k2, h * h * 0.5 + h * k1 * 0.5); } this.y[c] = y; this.yd[c] = q; } this.x0.copy(x); return this.y;
  }
}
/** a hand that is never quite still: slow drift, a quicker correction on top, and a tremor */
const hold = (t: number, s: number) => noise1(t * 0.55, s) + 0.5 * noise1(t * 1.35, s + 40) + 0.2 * noise1(t * 3.4, s + 80);
interface Ev { t: number; f: () => void }
interface Tw { a: number; b: number; f: (u: number, k: number) => void; e?: EaseName; s: 0 | 1 | 2 }
export interface Voice { say(id: string, who?: Actor): number; sfx(name: string, o?: any): void; music(name: string | null, o?: any): void; duck?(k: number, t: number): void; stop?(): void }
const UP = new THREE.Vector3(0, 1, 0), q0 = new THREE.Quaternion(), v = () => new THREE.Vector3(), V0 = v(), V1 = v(), V2 = v(), V3 = v(), m0 = new THREE.Matrix4(), isV = (x: any): x is P3 => typeof x === 'function' || x instanceof THREE.Vector3 || typeof x[0] === 'number';

export class Cut {
  /** the scene's own time, s */ t = 0; /** real seconds since it began */ rt = 0; dur = 0; done = false; actors = new Set<Actor>(); anchor = new THREE.Object3D(); rate = 1; realDt = 0; /** how much of the scene passed in this picture, s */ sd = 0; private evs: Ev[] = []; private tws: Tw[] = []; private shots: { t: number; s: Shot; d: number }[] = []; private cur = -1; private sorted = false; private shakeT = 0; private kicks: { t: number; a: number; d: number; f: number; n: number }[] = []; private kn = 0; private from: { p: THREE.Vector3; q: THREE.Quaternion; f: number } | null = null; private lagP = v(); private far0 = 0; onEnd?: () => void; skippable = true; end?: () => void; name = ''; clean: (() => void)[] = []; /** run before anybody's body is worked out: whoever decides where people are */ drives: ((dt: number) => void)[] = []; /** before those: how fast somebody's clip runs in this picture */ first: ((dt: number) => void)[] = []; world?: (dt: number) => void; focusP = v(); /** the real ground, so that no lens goes under it */ floor?: (x: number, z: number, y: number) => number;
  constructor(public stage: Stage, public fx: Fx, public snd: Voice | null = null) { this.far0 = stage.cam.far;}
  /** where the scene is set: position and yaw in degrees */ place(p: THREE.Vector3, yaw = 0) { this.anchor.position.copy(p); this.anchor.rotation.set(0, rad(yaw), 0); this.anchor.updateMatrixWorld(true); return this; }
  /** a point in the scene's own space */ w(x: number, y: number, z: number, out = v()) { return out.set(x, y, z).applyMatrix4(this.anchor.matrixWorld); }
  /** so far to the left, up and ahead, in metres */ o(x: number, y: number, z: number) { return v().set(x, y, z).applyQuaternion(this.anchor.quaternion); }
  /** a direction in the scene's own space */ d(x: number, y: number, z: number) { return v().set(x, y, z).transformDirection(this.anchor.matrixWorld); }
  put(a: Actor, x: number, y: number, z: number, yaw = 0) { this.w(x, y, z, a.root.position); a.root.rotation.set(0, this.anchor.rotation.y + rad(yaw), 0); this.actors.add(a); a.root.updateMatrixWorld(true); return a; }

  /** everything written after this happens so much later: a passage can be written in its own time */ shift = 0; later(t: number) { this.shift = t; return this; }
  at(t: number, f: () => void) { t += this.shift; this.evs.push({ t, f }); this.dur = Math.max(this.dur, t); return this; }
  tween(a: number, b: number, f: (u: number, k: number) => void, e: EaseName = 'io') { a += this.shift; b += this.shift; this.tws.push({ a, b, f, e, s: 0 }); this.dur = Math.max(this.dur, b); return this; }
  /** slide one of the lens / grade knobs */ look(a: number, b: number, k: LookKey, to: number, e: EaseName = 'io', from?: number) { let f = 0; return this.at(a, () => { f = from ?? (look[k].value as number); }).tween(a, b, (u) => { look[k].value = lerp(f, to, u); }, e); }
  set(t: number, k: LookKey, x: number | string) { return this.at(t, () => { if (typeof x === 'string') look[k].value.set(x); else look[k].value = x; }); }
  shot(t: number, s: Shot, d?: number) { t += this.shift; this.shots.push({ t, s, d: d ?? -1 }); this.dur = Math.max(this.dur, t + (d ?? 0)); this.sorted = false; return this; }
  play(t: number, a: Actor, c: Move | Clip | string, o?: PlayOpts) { this.actors.add(a); return this.at(t, () => { a.play(c, o); }); }
  feel(t: number, a: Actor, e: Emotion, amt = 1, time = 0.35) { this.actors.add(a); return this.at(t, () => a.feel(e, amt, time)); }
  gaze(t: number, a: Actor, p: P3 | null, w = 1, chest = 0.18, speed = 7) { return this.at(t, () => { a.look.at = p === null ? null : typeof p === 'function' ? p() : p instanceof THREE.Vector3 ? p : this.w(...p); a.look.w = w; a.look.chest = chest; a.look.speed = speed; }); }
  /** move someone: from where they are to a place in the scene */ go(a: number, b: number, who: Actor, to: [number, number, number], yaw?: number, e: EaseName = 'linear') { const f = v(), g = v(); let y0 = 0, y1 = 0; return this.at(a, () => { f.copy(who.root.position); this.w(...to, g); y0 = who.root.rotation.y; y1 = yaw === undefined ? y0 : this.anchor.rotation.y + rad(yaw); while (y1 - y0 > Math.PI) y1 -= 2 * Math.PI; while (y1 - y0 < -Math.PI) y1 += 2 * Math.PI; }).tween(a, b, (u) => { who.root.position.lerpVectors(f, g, u); who.root.rotation.y = lerp(y0, y1, Math.min(1, u * 1.6)); }, e); }
  line(t: number, id: string, who?: Actor) { return this.at(t, () => { this.snd?.say(id, who); }); }
  sfx(t: number, n: string, o?: any) { return this.at(t, () => { /* slowed film sounds lower */ const k = this.held > 0 ? 1 : this.now; this.snd?.sfx(n, k < 0.7 ? { ...o, rate: (o?.rate ?? 1) * lerp(0.72, 1, k / 0.7) } : o); }); }
  music(t: number, n: string | null, o?: any) { return this.at(t, () => this.snd?.music(n, o)); }
  /** while time hangs, the whole place goes under water; it comes up again just as the blow lands */ under(t0: number, t1: number, k = 0.75) { const h = (v: number, d: number) => (this.snd as any)?.hush?.(v, d); this.clean.push(() => h(0, 0.3)); return this.at(t0, () => h(k, 0.10)).at(t1 - 0.012, () => h(0, 0.02)); }
  /** how far forward the music stands, 0..1, reached within `d` seconds: a blow is only loud after something quiet */ score(t: number, v: number, d = 0.3) { return this.at(t, () => (this.snd as any)?.level?.(v, d)); }
  /** slow or stop the world (not the clock) between a and b */ slow(a: number, b: number, k: number, out = 0) { return this.at(a, () => { this.rate = k; }).at(b, () => { if (!out) this.rate = 1; }).tween(b, b + Math.max(out, 0.0001), (u) => { this.rate = out ? lerp(k, 1, u) : 1; }, 'io'); }
  /** the speed of the film itself over the scene's own time: [moment, speed] … eased from one to the next. People, effects, cameras and the clock all follow, so a fight is written at full speed and slowed afterwards */ pace(...k: [number, number][]) { this.paces.push(...k.map(([t, v]) => [t + this.shift, v] as [number, number])); this.paces.sort((a, b) => a[0] - b[0]); return this; }
  /** the film holds its breath at a contact: `d` real seconds at `k` of its speed, while the camera goes on shaking */ stop(t: number, d = 0.07, k = 0.02) { t += this.shift; this.stops.push({ t, d, k }); this.stops.sort((a, b) => a.t - b.t); this.dur = Math.max(this.dur, t); return this; }
  /** the lens jumps closer (k = share of its angle) and sinks back */ punch(t: number, k = 0.10, d = 0.45) { return this.at(t, () => { this.punches.push({ t: this.rt, k, d }); }); }
  /** a cut hidden in a whip pan: out of the shot before `t` and into the one after it, both turning the same way (degrees to the left, up) */ whip(t: number, left: number, up = 0, out = 0.13, into = 0.26) { t += this.shift; this.whips.push({ t, left, up, out, into }); return this; }
  private paces: [number, number][] = []; private stops: { t: number; d: number; k: number }[] = []; private si = 0; private held = 0; private heldK = 0; private punches: { t: number; k: number; d: number }[] = []; private whips: { t: number; left: number; up: number; out: number; into: number }[] = []; private aim = new Chase(); private feet = new Chase(); /** the film's speed at this moment */ now = 1;
  private speed(t: number) { const P = this.paces; if (!P.length || t < P[0][0]) return 1; let i = 0; while (i + 1 < P.length && P[i + 1][0] <= t) i++; const a = P[i], b = P[i + 1]; if (!b) return a[1]; let u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]); u = u * u * (3 - 2 * u); return Math.exp(lerp(Math.log(a[1]), Math.log(b[1]), u)); }
  /** how much of the scene passes in so much real time */ private run(dt: number) {
    if (!this.paces.length && !this.stops.length) return dt; let left = dt, sd = 0; while (left > 1e-7) {
      if (this.held > 0) { const q = Math.min(left, this.held); this.held -= q; left -= q; sd += q * this.heldK; this.now = this.heldK; continue; }
      const k = (this.now = this.speed(this.t + sd)), h = Math.min(left, 1 / 120), s = this.stops[this.si]; let q = h * k; if (s && this.t + sd + q >= s.t) { q = Math.max(0, s.t - this.t - sd); left -= Math.min(h, q / k); sd += q + 1e-6; this.held = s.d; this.heldK = s.k; this.si++; continue; } sd += q; left -= h;
    } return sd;
  }
  /** how long it lasts on a clock on the wall */ get length() { let x = 0; for (let t = 0; t < this.dur; t += 1 / 240) x += 1 / 240 / this.speed(t); for (const s of this.stops) x += s.d * (1 - s.k); return x; }
  /** the same, at once: for things that happen when they happen */ jolt(a: number, d = 0.5, f = 18) { /* a camera that is still swinging from a harder blow does not notice a small one: many blows on top of each other would only make it tremble */ const left = (k: { t: number; a: number; d: number }) => k.a * Math.exp((-3.4 * (this.rt - k.t)) / k.d); if (this.kicks.some((k) => left(k) > a * 0.8)) return; this.kicks.push({ t: this.rt, a, d, f, n: this.kn++ }); if (this.kicks.length > 3) this.kicks.shift(); }
  /** a knock to the camera */ kick(t: number, a: number, d = 0.5, f = 18) { return this.at(t, () => this.jolt(a, d, f)); }
  /** printed frames: 1 = light is paper, 2 = inverted. `n` is how long, in seconds */ impact(t: number, seq: [mode: number, len: number, ink?: string, paper?: string][]) { let x = t; for (const [m, n, i, p] of seq) { this.at(x, () => { look.impact.value = m; if (i) look.ink.value.set(i); if (p) look.paper.value.set(p); }); x += n; } return this.at(x, () => { look.impact.value = 0; }); }

  private sort() { if (this.sorted) return; this.sorted = true; this.evs.sort((a, b) => a.t - b.t); this.shots.sort((a, b) => a.t - b.t); this.shots.forEach((s, i) => { if (s.d < 0) s.d = (this.shots[i + 1]?.t ?? this.dur) - s.t; }); }
  private ei = 0;
  begin() { this.sort(); this.t = this.rt = 0; this.si = 0; this.held = 0; this.now = 1; this.punches = []; this.ei = 0; this.cur = -1; this.done = false; this.rate = 1; this.kicks = []; this.kn = 0; this.shakeT = 0; for (const w of this.tws) w.s = 0; return this; }
  /** advance by real time dt; returns the world's dt */
  update(dt: number) {
    if (this.done) return dt; this.sort(); this.rt += dt; const sd = (this.sd = this.run(dt)); this.t += sd; const t = this.t; while (this.ei < this.evs.length && this.evs[this.ei].t <= t) { /* whatever should have come to rest before this happens does so first */ const e = this.evs[this.ei++]; for (const w of this.tws) if (w.s !== 2 && w.b <= e.t) { w.f(ease(w.e, 1), 1); w.s = 2; } e.f(); } for (const w of this.tws) { if (w.s === 2 || t < w.a) continue; const u = clamp((t - w.a) / Math.max(1e-6, w.b - w.a)); w.f(ease(w.e, u), u); w.s = u >= 1 ? 2 : 1; }
    this.realDt = dt; const wd = sd * this.rate; for (const f of this.first) f(wd); for (const f of this.drives) f(wd); for (const a of this.actors) a.update(wd); this.world?.(wd); this.fx.update(wd); this.camera(dt, sd); if (t >= this.dur) this.finish(); return wd;
  }
  finish() { if (this.done) return; this.done = true; const s = this.stage; s.keyOverride = s.rimOverride = null; s.keyMul = s.rimMul = s.ambMul = s.fillMul = 1; s.rimTint.w = 0; if (s.cam.far !== this.far0) { s.cam.far = this.far0; s.cam.updateProjectionMatrix(); } for (const f of this.clean) f(); this.end?.(); this.onEnd?.(); }
  /** jump to the end: let everything that sets state happen, quietly */
  skip() { if (this.done) return; this.snd?.stop?.(); const snd = this.snd; this.snd = null; while (this.ei < this.evs.length) this.evs[this.ei++].f(); for (const w of this.tws) if (w.s !== 2) { w.f(1, 1); w.s = 2; } this.snd = snd; this.fx.clear(); resetLook(['impact', 'lines', 'cutOff', 'cutGlow', 'radial', 'zoom', 'flash', 'fade', 'aperture', 'letterbox', 'wobble', 'ca', 'mono']); silhouette(0); this.t = this.dur; this.finish(); }
  private pt(x: P3, s: Shot, out: THREE.Vector3) { if (typeof x === 'function') return out.copy(x()); if (x instanceof THREE.Vector3) return out.copy(x); out.set(x[0], x[1], x[2]); if (s.on) { s.on.updateWorldMatrix(true, false); V3.setFromMatrixPosition(s.on.matrixWorld); if (s.turn === 'full') { m0.extractRotation(s.on.matrixWorld); out.applyMatrix4(m0); } else if (s.turn) { m0.extractRotation(s.on.matrixWorld); V2.set(0, 0, 1).applyMatrix4(m0); const y = Math.atan2(V2.x, V2.z); out.applyAxisAngle(V2.set(0, 1, 0), y); } else out.applyQuaternion(this.anchor.quaternion); return out.add(V3); } return out.applyMatrix4(this.anchor.matrixWorld); }
  private path(x: P3 | P3[], s: Shot, u: number, out: THREE.Vector3) { if (isV(x)) return this.pt(x, s, out); const n = x.length; if (n === 1) return this.pt(x[0], s, out); if (n === 2) return this.pt(x[0], s, out).lerp(this.pt(x[1], s, V1), u); const f = u * (n - 1), i = Math.min(Math.floor(f), n - 2), k = f - i, g = (j: number, o: THREE.Vector3) => this.pt(x[clamp(j, 0, n - 1)], s, o), a = g(i - 1, v()), b = g(i, v()), c = g(i + 1, v()), d = g(i + 2, v()), k2 = k * k, k3 = k2 * k; return out.set(0, 0, 0).addScaledVector(a, -0.5 * k3 + k2 - 0.5 * k).addScaledVector(b, 1.5 * k3 - 2.5 * k2 + 1).addScaledVector(c, -1.5 * k3 + 2 * k2 + 0.5 * k).addScaledVector(d, 0.5 * k3 - 0.5 * k2); }
  private num(x: number | number[] | undefined, u: number, d: number) { if (x === undefined) return d; if (typeof x === 'number') return x; const f = u * (x.length - 1), i = Math.min(Math.floor(f), x.length - 2); return lerp(x[i], x[i + 1], f - i); }
  private prev = new THREE.PerspectiveCamera();
  camera(dt: number, sd = dt) {
    const S = this.shots; if (!S.length) return; let i = this.cur; while (i + 1 < S.length && S[i + 1].t <= this.t) i++; if (i < 0) i = 0; const { t, s, d } = S[i], cam = this.stage.cam, st = this.stage; const fresh = i !== this.cur; if (fresh) { this.from = s.blend ? { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov } : null; this.cur = i; st.keyOverride = s.key ?? null; st.rimOverride = s.rim ?? null; st.keyMul = s.keyMul ?? 1; st.rimMul = s.rimMul ?? 1; st.ambMul = s.ambMul ?? 1; st.fillMul = s.fillMul ?? 1; if (s.sh) st.shadowRange = s.sh; }
    const lt = this.t - t, u = ease(s.e ?? 'linear', clamp(lt / Math.max(0.001, d))), p = this.path(s.p, s, u, V0).clone(), l = this.path(s.l, s, u, v()); let fov = this.num(s.fov, u, 35); const roll = this.num(s.roll, u, 0); if (fresh) { this.aim.set(l); this.feet.set(p); }
    if (s.feet) p.copy(this.feet.step(p, sd, s.feet, 0.8, 0.1)); else if (s.lag && s.on) { if (fresh) this.lagP.copy(p); this.lagP.lerp(p, 1 - Math.exp(-sd / s.lag)); p.copy(this.lagP); } if (s.op) l.copy(this.aim.step(l, sd, s.op, s.firm ?? 0.6, 0.3));
    if (this.floor) { const y = this.floor(p.x, p.z, p.y + 1.5); if (Number.isFinite(y) && y > -50 && p.y < y + 0.13) p.y = y + 0.13; }
    this.focusP.copy(l); const dist = p.distanceTo(l), T = this.shakeT; this.shakeT += dt; const h = (s.hand ?? 0.12) * 0.016 * Math.min(dist, 9); p.x += noise1(T * 0.75, 1) * h; p.y += noise1(T * 0.9, 2) * h * 0.8; p.z += noise1(T * 0.7, 3) * h; l.x += noise1(T * 0.62, 4) * h * 0.7; l.y += noise1(T * 0.8, 5) * h * 0.6;
    /* the same blow must not look stronger through a long lens */ const lens = clamp(fov / 48, 0.3, 1.1); let kx = 0, ky = 0, kr = 0; for (const k of this.kicks) { const z = thud(this.rt - k.t, k.d, /* the harder, the heavier, the slower */ k.f - Math.min(5, k.a * 1.4), k.n); kx += z[0] * k.a * 0.62 * lens; ky += z[1] * k.a * 0.62 * lens; kr += z[2] * k.a * 0.5 * lens; } this.kicks = this.kicks.filter((k) => this.rt - k.t < k.d); if (s.shake) { kx += rumble(T, 21) * s.shake * lens; ky += rumble(T, 22) * s.shake * 1.2 * lens; }
    // the hand itself turns a little, all the time; a long lens is held more quietly
    const wob = rad((s.hand ?? 0.12) * 0.75 * Math.pow(fov / 40, 0.6)); kx += (hold(T, 31) * wob) / 0.045; ky += (hold(T, 32) * wob * 0.8) / 0.045; kr += (hold(T, 33) * wob * 0.7) / 0.05;
    let pan = 0, tilt = 0; const swing = (x: number, deg: [number, number, number], into: boolean) => { const k = into ? (1 - x) * (1 - x) * (1 - 2.2 * x) : x * x * x; pan += deg[0] * k; tilt += deg[1] * k; }; if (s.in && lt < s.in[2]) swing(lt / s.in[2], s.in, true); if (s.out && d - lt < s.out[2]) swing(1 - (d - lt) / s.out[2], s.out, false);
    for (const w of this.whips) { if (Math.abs(w.t - t) < 0.02 && lt < w.into) swing(lt / w.into, [-w.left, -w.up, 0], true); if (Math.abs(w.t - (t + d)) < 0.02 && d - lt < w.out) swing(1 - (d - lt) / w.out, [w.left, w.up, 0], false); }
    if (this.punches.length) { let k = 0; for (const x of this.punches) { const q = this.rt - x.t; if (q < x.d) k += x.k * (q < 0.04 ? q / 0.04 : Math.pow(1 - (q - 0.04) / (x.d - 0.04), 2)); } fov *= 1 - k; this.punches = this.punches.filter((x) => this.rt - x.t < x.d); }
    const set = (c: THREE.PerspectiveCamera, at: THREE.Vector3, to: THREE.Vector3, pan: number, tilt: number) => { c.position.copy(at); c.up.set(0, 1, 0); c.lookAt(to); if (pan) c.quaternion.premultiply(q0.setFromAxisAngle(UP, rad(pan))); if (tilt) c.rotateX(rad(tilt)); c.rotateZ(rad(roll) + kr * 0.05); c.rotateY(kx * 0.045); c.rotateX(ky * 0.045); }; set(cam, p, l, pan, tilt);
    if (this.from && s.blend && lt < s.blend) { const k = ease('io', lt / s.blend); cam.position.lerpVectors(this.from.p, cam.position, k); cam.quaternion.slerpQuaternions(this.from.q, cam.quaternion.clone(), k); fov = lerp(this.from.f, fov, k); }
    const near = s.near ?? 0.05, far = s.far ?? this.far0; if (cam.fov !== fov || cam.near !== near || cam.far !== far) { cam.fov = fov; cam.near = near; cam.far = far; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(true);
    if (fresh && !s.blend) { /* a new shot is already moving when we first see it */ const c = this.prev, b = Math.max(1 / 240, sd), lt0 = lt - b, u1 = ease(s.e ?? 'linear', clamp((lt + b) / Math.max(0.001, d))), dp = this.path(s.p, s, u1, v()).sub(this.path(s.p, s, u, v())), dl = this.path(s.l, s, u1, v()).sub(this.path(s.l, s, u, v())); let pan0 = pan, tilt0 = tilt; const slope = (x: number) => (1 - x) * (1 - x) * (1 - 2.2 * x); for (const w of [...(s.in ? [{ left: -s.in[0], up: -s.in[1], into: s.in[2] }] : []), ...this.whips.filter((w) => Math.abs(w.t - t) < 0.02)]) { const g = slope(lt0 / w.into) - slope(clamp(lt / w.into)); pan0 -= w.left * g; tilt0 -= w.up * g; } c.aspect = cam.aspect; c.fov = fov; c.near = cam.near; c.far = cam.far; c.far = cam.far; c.updateProjectionMatrix(); set(c, p.clone().sub(dp), l.clone().sub(dl), pan0, tilt0); c.updateMatrixWorld(true); st.post.cutTo(c); }
    look.aperture.value = s.ap ?? 0; if (s.ap) { const f = s.focus ?? 'look'; let z = 0; if (typeof f === 'number') z = f; else { V1.copy(f === 'look' ? l : f()); z = V1.sub(cam.position).dot(V2.set(0, 0, -1).applyQuaternion(cam.quaternion)); } look.focus.value = fresh ? z : damp(look.focus.value, z, 9, dt); look.focusRange.value = s.range ?? Math.max(0.12, z * 0.09); }
    V1.copy(l).sub(cam.position); { const q = V1.length(), m = Math.min(q, 7); V1.multiplyScalar(m / Math.max(q, 1e-3)).add(cam.position); G.peek.value.set(V1.x, V1.y, V1.z, s.peek === false ? 0 : 1); G.clearing.value = 0; }
    st.focus.copy(s.sc ? this.pt(s.sc, s, V1) : l); void rad;
  }
}
/** play with nothing else running: used by the capture tools */
export function stepTo(c: Cut, stage: Stage, t: number, fps = 60) { while (c.t < t - 1e-6 && !c.done) { const d = Math.min(1 / fps, t - c.t); const wd = c.update(d); stage.tick(wd); } }
