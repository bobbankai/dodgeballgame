// The game: one clock, one place, and either a scene or the player in charge of it. Stories are written against the small
// vocabulary at the bottom (wait, say, cutscene, fight, checkpoint); when a chapter is torn down its script simply never wakes.
import { Pacer, SOFT } from './pace';
import * as THREE from 'three/webgpu';
import { Stage, resetLook, look, type Quality } from '../render/stage';
import { G, silhouette } from '../render/globals';
import { daylight, daytime } from '../render/daylight';
import { everyone } from '../world/lod';
import { Fx } from '../vfx/fx';
import { Title } from '../cine/title';
import { trackTitle, type Ctx } from '../cine/context';
import type { Cut } from '../cine/cut';
import type { Actor } from '../chars/actor';
import { Blade } from '../chars/blade';
import { makeLior } from '../chars/lior';
import { Player } from './player';
import { Rig } from './camera';
import { Saves } from './save';
import { Caster } from './lights';
import type { Glim } from '../chars/glim';
import type { Action, Foe, IAudio, IGame, IHud, IInput, IMenu, Run, SaveData, World } from './types';
import { clamp, lerp } from '../core/math';

export interface Parts { input: IInput; hud: IHud; menu: IMenu; audio: IAudio }
type Wait = { t: number; ok: () => void } | { f: () => boolean; ok: () => void };
export class Game implements IGame {
  stage = new Stage(); fx!: Fx; title!: Title; lior!: Actor; blade!: Blade; hero!: Player; player!: Player; rig!: Rig; world!: World; foes: Foe[] = []; cut: Cut | null = null; time = 0; saves = new Saves(); input!: IInput; hud!: IHud; menu!: IMenu; audio!: IAudio; paused = false; /** nothing moves: menus and loading */ asleep = true; /** the light at his shoulder */ glim: Glim | null = null; /** where the story wants him, if anyone asks */ way: (() => THREE.Vector3 | null) | null = null; caster = new Caster(this); /** extra things that need a tick while playing: companions, puzzles */ on: ((dt: number) => void)[] = []; /** during scenes too */ always: ((dt: number) => void)[] = [];
  onLamp?: IGame['onLamp']; onDeath?: () => void; done = new Set<string>(); private waits: Wait[] = []; private rate = 1; private slows: { k: number; t: number; dur: number; out: number }[] = []; private stopT = 0; private skipK = 0; private dying = 0; epoch = 0; fps = 60; private slowFrames = 0; private lastHp = -1; private lastLight = -1; frames = 0; private ambient = 0;
  get data(): SaveData { return this.saves.data; }
  async init(host: HTMLElement, parts: Parts, o: { quality?: any; gl?: boolean } = {}) {
    Object.assign(this, parts); await this.stage.init(host, { quality: o.quality, gl: o.gl }); this.fx = new Fx(this.stage); await this.fx.load(); this.fx.floor = (x, z, y) => { const h = this.world?.ground(x, z, y + 1); return Number.isFinite(h) && h > -50 ? h : y; }; this.fx.sea = (x, z) => this.world?.water !== undefined && this.world.surface(x, z) === 'water' ? this.world.water : null; this.fx.onBlast.push((p, r, v, k) => this.gust(p, r, v, k)); this.title = new Title(this.stage); return this;
  }
  async cast() { this.lior = await makeLior(); this.lior.addTo(this.stage.scene); this.lior.show(false); this.blade = new Blade(this.lior); this.blade.show(0); this.hero = this.player = new Player(this, this.lior); this.rig = new Rig(this, this.hero); }
  /** put this person in the player's hands */
  play(p: Player) { this.player = p; this.rig.p = p; p.view = this.rig.yaw; this.floor(p.actor); return p; }
  /** feet that find the steps and the stones they stand on */ floor(...L: Actor[]) { for (const a of L) { a.ground = (x, z, y) => { const w = this.world; return w ? (w.step ?? w.ground).call(w, x, z, y) : NaN; }; a.feet.fit = 1; } }
  get ctx(): Ctx { return { stage: this.stage, fx: this.fx, snd: this.audio, lior: this.lior, blade: this.blade, title: this.title, hud: (on) => this.hud.show(on), trackTitle: trackTitle(this.title), ground: (x, z) => this.world.ground(x, z, this.player.pos.y + 1), place: this.world?.group, glim: this.glim }; }

  // ── the frame ──
  frame(real: number) {
    const dt = Math.min(real, 1 / 18); this.frames++; this.time += dt; this.input.update(dt); if (this.asleep) { this.audio.update(dt, this.stage.cam); return false; }
    if (this.input.pressed('pause') && !this.paused && this.alive) this.pause(); if (this.paused) { this.audio.update(dt, this.stage.cam); return false; }
    this.saves.tick(dt); let wd = dt; const c = this.cut, post = this.stage.post; post.since += dt; /* while he steers, the eye follows him: less of it */ post.blur = !this.data.settings.blur ? 0 : c ? 1 : 0.6;
    if (c) {
      this.input.enabled = false; const canSkip = c.skippable; if (canSkip && this.input.stirred) this.hud.hint(); if (canSkip && this.input.down('skip')) { this.skipK = Math.min(1, this.skipK + dt / 0.7); this.hud.skip(this.skipK); if (this.skipK >= 1) { this.skipK = 0; this.hud.skip(null); c.skip(); } } else if (this.skipK > 0) { this.skipK = Math.max(0, this.skipK - dt * 3); if (this.skipK > 0) this.hud.skip(this.skipK); else this.hud.hint(); }
      if (!c.done) wd = c.update(dt); this.world?.update(wd); for (const f of this.always) f(wd); this.stage.tick(wd);
    } else {
      this.input.enabled = !this.player?.locked; let k = this.rate; this.slows = this.slows.filter((s) => (s.t += dt) < s.dur + s.out); for (const s of this.slows) k = Math.min(k, s.t < s.dur ? s.k : lerp(s.k, 1, (s.t - s.dur) / Math.max(1e-3, s.out))); let kf = k; if (this.stopT > 0) { this.stopT -= dt; k = Math.min(k, 0.03); kf = Math.min(kf, 0.42); } wd = dt * k; const wf = dt * kf; /* on a hit the bodies stop dead for a moment; light, sparks and dust only slow down, or nobody would see them */
      if (this.world) { this.player.update(wd); this.caster.update(); for (const f of this.foes) f.update(wd); if (this.foes.some((f) => f.gone)) this.foes = this.foes.filter((f) => { if (f.gone) f.remove(); return !f.gone; }); for (const f of this.on) f(wd); for (const f of this.always) f(wd); this.world.update(wf); this.winds(wf); this.fx.update(wf); this.rig.update(dt); this.stage.tick(wf); this.glass(dt); }
      if (!this.player.alive && this.dying >= 0) { this.dying += dt; look.fade.value = clamp((this.dying - 1.2) / 1.4); if (this.dying > 2.9) { this.dying = -1; this.onDeath?.(); } }
    }
    this.audio.update(dt, this.stage.cam); if (this.waits.length) { const W = this.waits; this.waits = []; const go: (() => void)[] = []; for (const w of W) { if ('t' in w ? (w.t -= wd) <= 0 : w.f()) go.push(w.ok); else this.waits.push(w); } for (const f of go) f(); } return !c?.done; // the last frame of a scene is held: whoever comes next has not posed yet
  }
  private get alive() { return this.player?.alive !== false; }
  /** the Hush closes in at the edges of the picture as he weakens */
  private glass(dt: number) { const p = this.player, k = p.hp / p.max; if (Math.abs(k - this.lastHp) > 0.002) { this.lastHp = k; this.hud.hp(k); } if (Math.abs(p.light - this.lastLight) > 0.004) { this.lastLight = p.light; this.hud.light(p.light, this.data.lights); } const T = p.target; if (T?.alive) { T.aim(tmp); tmp.project(this.stage.cam); this.hud.lock(tmp.z < 1 ? { x: tmp.x * 0.5 + 0.5, y: 0.5 - tmp.y * 0.5 } : null); } else this.hud.lock(null); const low = p.dark > 0 && !p.inLight ? clamp(1 - k) * 0.8 : clamp(0.35 - k) * 1.5; this.ambient += (low - this.ambient) * Math.min(1, dt * 2); look.vignette.value = (this.stage.mood.vignette ?? 0.34) + this.ambient * 0.5; if (p.dark > 0) this.audio.hush(p.inLight ? 0 : clamp(p.dark * 0.35 + this.ambient * 0.5, 0, 0.9), 0.8); }
  render() { this.stage.render(); }

  // ── the vocabulary of IGame ──
  add<T extends Foe>(f: T): T { this.foes.push(f); return f; }
  slow(k: number, dur: number, out = 0.2) { this.slows.push({ k, t: 0, dur, out }); }
  shake(k: number, at?: THREE.Vector3) { this.rig.kick(k, at); }
  stopFrames(t: number) { this.stopT = Math.max(this.stopT, t); }
  /** a blast reaches people: cloaks, scarves and hair answer when the front gets to them, and settle by themselves */
  private gusts: { a: Actor; d: THREE.Vector3; k: number; t: number }[] = [];
  private gust(p: THREE.Vector3, r: number, v: number, k: number) { if (this.cut || !this.player) return; for (const a of [this.player.actor]) { const d = a.root.position.clone().sub(p); d.y = 0; const D = d.length(); if (D > r) continue; if (D < 0.3) d.set(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)); d.normalize().setY(0.45); this.gusts.push({ a, d, k: 30 * k * (1 - (D / r) * 0.8), t: -D / v }); } }
  private winds(dt: number) { if (!this.gusts.length) return; const L = this.gusts, who = new Set(L.map((g) => g.a)); for (const a of who) { for (const c of a.cloths) c.push.set(0, 0, 0); if (a.hair) a.hair.lift = 0; } for (const g of L) { g.t += dt; if (g.t < 0) continue; const f = g.k * Math.min(1, g.t * 30) * Math.exp(-g.t * 7); if (g.t > 0.8) { g.k = 0; continue; } for (const c of g.a.cloths) c.push.addScaledVector(g.d, f); if (g.a.hair) g.a.hair.lift = Math.min(1, g.a.hair.lift + f * 0.03); } this.gusts = L.filter((g) => g.k > 0); }

  // ── the vocabulary of stories ──
  wait(sec: number) { return new Promise<void>((ok) => this.waits.push({ t: sec, ok })); }
  until(f: () => boolean) { return new Promise<void>((ok) => this.waits.push({ f, ok })); }
  /** someone speaks. resolves when they have finished, and a breath more */
  async say(id: string, who?: Actor, gap = 0.25) { const d = this.audio.say(id, who); await this.wait(d + gap); }
  /** hand the picture to a scene, and take it back without a cut */
  async scene(id: string, c: Cut, o: { blend?: number; yaw?: number; keepHud?: boolean; skippable?: boolean } = {}) {
    const p = this.player; this.hud.prompt(null); if (!o.keepHud) this.hud.show(false); this.hud.lock(null); const lk = p.locked; p.locked = true; p.lances.length = 0; c.skippable = o.skippable ?? true; this.cut = c.begin(); G.peek.value.w = 0; this.slows = []; this.stopT = 0; for (const x of this.gusts) for (const q of x.a.cloths) q.push.set(0, 0, 0); this.gusts = []; look.letterbox.value = 1;
    await this.until(() => c.done); this.saves.seen(id); this.cut = null; this.hud.skip(null); this.skipK = 0; silhouette(0); p.locked = lk; p.mover.halt(); look.letterbox.value = 0; look.aperture.value = 0; this.stage.shadowRange = 15; this.rig.take(o.blend ?? 1.1, o.yaw); if (!o.keepHud) this.hud.show(true); this.lastHp = this.lastLight = -1;
  }
  /** kill everything in `make` (waves), then go on */
  async fight(waves: (() => Foe[])[], gap = 0.8) { for (const w of waves) { const L = w(); for (const f of L) this.add(f); await this.until(() => L.every((f) => !f.alive)); await this.wait(gap); /* the last of them has come apart before the next ones rise */ let late = 0; await this.until(() => L.every((f) => f.gone) || ++late > 150); } }
  fade(to: number, sec: number, col = '#000000') { look.fadeCol.value.set(col); const a = look.fade.value as number; let t = 0; const f = (dt: number) => { t += dt; look.fade.value = lerp(a, to, clamp(t / sec)); if (t >= sec) this.always.splice(this.always.indexOf(f), 1); }; this.always.push(f); return this.until(() => t >= sec); }
  /** remember that this happened; false if it already had */
  once(id: string) { if (this.done.has(id)) return false; this.done.add(id); return true; }
  /** where he is right now, for the save */
  run(): Run | null { const p = this.player; if (!this.world || this.cut || !p.alive || p.locked) return null; return { at: [p.pos.x, p.pos.y, p.pos.z, (p.yaw * 180) / Math.PI], hp: p.hp, light: p.light, lamps: this.world.lamps.filter((l) => l.lit).map((l) => l.id), done: [...this.done] }; }
  /** the last place that is safe to get up from: a checkpoint, or a lamp he lit */ safe: Run | null = null;
  private snap(): Run { const p = this.player; return { at: [p.pos.x, p.pos.y, p.pos.z, (p.yaw * 180) / Math.PI], hp: p.max, light: p.light, lamps: this.world.lamps.filter((l) => l.lit).map((l) => l.id), done: [...this.done] }; }
  keep() { this.safe = this.snap(); (this.hud as any).saved?.(); }
  /** a new beat of the story: written down at once */
  check(chapter: number, point: string) { this.safe = this.snap(); this.saves.mark({ chapter, point, run: this.safe }); (this.hud as any).saved?.(); }
  /** everything that will be drawn is drawn once in the dark, so that nothing has to be built in the middle of a fight */
  async warm() { const st = this.stage, un = this.fx.warm(), hide: THREE.Object3D[] = [], was: THREE.Vector3[] = []; for (const o of this.spare) { if (o.parent) continue; was.push(o.position.clone()); o.position.set(this.stage.cam.position.x, this.stage.cam.position.y - 30, this.stage.cam.position.z); st.scene.add(o); hide.push(o); } for (const m of this.lior?.glass ?? []) m.visible = true; st.tick(1 / 60); st.fitSun(); await daylight(st); everyone(true); await st.render(); everyone(false); hide.forEach((o, i) => { o.removeFromParent(); o.position.copy(was[i]); }); (un as any)?.(); this.fx.clear(); }
  /** creatures waiting in the wings */ spare: THREE.Object3D[] = [];
  pause() { if (this.paused || this.asleep || this.saves.idle) return; this.paused = true; this.audio.paused(true); void this.menu.pause().then((r) => { this.paused = false; this.audio.paused(false); if (r !== 'resume') this.onQuit?.(r); }); }
  onQuit?: (r: 'restart' | 'title') => void;
  /** sweep the stage: scripts waiting on this clock never wake again */
  clear() { this.way = null; this.epoch++; this.waits = []; this.on = []; this.always = []; this.slows = []; this.stopT = 0; this.dying = 0; this.cut = null; this.caster.busy = false; this.glim?.remove(); this.glim = null; for (const f of this.foes) f.remove(); this.foes = []; this.fx.clear(); this.title.hide(); silhouette(0); resetLook(); const st = this.stage; st.keyOverride = st.rimOverride = null; st.keyMul = st.rimMul = st.ambMul = st.fillMul = 1; st.rimTint.w = 0; st.shadowRange = 15; this.onLamp = undefined; if (this.hero) { this.hero.things = []; this.hero.reset(); this.hero.dark = 0; this.player = this.hero; this.rig.p = this.hero; this.rig.far = 1; this.rig.lift = 0; this.rig.eye = 1.42; this.rig.hint = null; } this.world?.dispose(); (this as any).world = undefined; daytime(0); this.audio.stop(); this.hud.boss(null); this.hud.objective(null); this.hud.prompt(null); this.hud.lock(null); this.lastHp = this.lastLight = -1; }
  /** notice a machine that cannot keep up */
  private pacer = new Pacer((() => { const Q = ['ultra', 'high', 'medium', 'low'] as const, g = this; return { /* the simpler picture is the player's to choose, never ours */ get tiers() { return g.stage.q === 'lite' ? 1 : 4; }, get tier() { return Math.max(0, Q.indexOf(g.stage.q as any)); }, get soft() { return Math.max(0, SOFT.indexOf(g.stage.res as any)); }, set(t: number, s: number) { g.stage.res = SOFT[s]; g.stage.setQuality(g.stage.q === 'lite' ? 'lite' : Q[t]); } }; })());
  /** the picture the player asked for */ picture(q: Quality) { this.stage.res = 1; this.stage.setQuality(q); this.pacer.again(); }
  pace(real: number) { this.pacer.frame(real, this.data.settings.quality === 'auto'); this.fx.pace = this.pacer.rich; }
}
const tmp = new THREE.Vector3(); export type { Action };
