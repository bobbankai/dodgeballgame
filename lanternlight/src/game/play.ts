// One song being played: timing and judging, health, score and combo, sustains, Wick's
// automatic half, the camera's focus by section, the count-in, death and the song's end.

import type { SongDef } from '../music/songs';
import { compose, type SongData } from '../music/compose';
import { buildChart, type ChartNote } from '../music/chart';
import type { Rating } from '../hud/hud';
import type { App } from '../app';
import { options } from '../save';

export const WINDOWS = { blazing: 0.045, bright: 0.09, flicker: 0.135, miss: 0.166 };
const POINTS: Record<Rating, number> = { blazing: 350, bright: 200, flicker: 50, snuffed: -10 };
const ACC: Record<Rating, number> = { blazing: 1, bright: 0.75, flicker: 0.3, snuffed: 0 };
const HEAL: Record<Rating, number> = { blazing: 0.026, bright: 0.018, flicker: 0.004, snuffed: -0.075 };

export interface PlayResult {
  song: SongDef; diff: number;
  score: number; misses: number; accuracy: number; maxCombo: number;
  counts: Record<Rating, number>;
  fc: boolean; pfc: boolean;
}

export function grade(acc: number): string {
  if (acc >= 99.99) return 'S+';
  if (acc >= 95) return 'S';
  if (acc >= 90) return 'A';
  if (acc >= 80) return 'B';
  if (acc >= 70) return 'C';
  if (acc >= 60) return 'D';
  return 'F';
}

export class Play {
  readonly song: SongData;
  readonly chart: ChartNote[];
  private readonly lanes: ChartNote[][] = [[], [], [], []];
  private readonly laneIdx = [0, 0, 0, 0];
  private readonly opp: ChartNote[] = [];
  private oppIdx = 0;
  private holds: ChartNote[] = [];
  private oppHolds: ChartNote[] = [];
  health = 1;
  score = 0;
  combo = 0;
  maxCombo = 0;
  misses = 0;
  judged = 0;
  accSum = 0;
  counts: Record<Rating, number> = { blazing: 0, bright: 0, flicker: 0, snuffed: 0 };
  bot: boolean;
  finished = false;
  dead = false;
  private lastBeat = -99;
  private section = -1;
  private countIdx = 0;
  private voxMuted = false;
  readonly speed: number;

  constructor(private readonly app: App, readonly def: SongDef, readonly diff: number, bot = false) {
    this.song = compose(def);
    this.chart = buildChart(this.song, diff);
    for (const n of this.chart) {
      if (n.who === 1) this.lanes[n.lane].push(n);
      else this.opp.push(n);
    }
    this.bot = bot;
    this.speed = options.scrollSpeed > 0 ? options.scrollSpeed : def.speed[diff];
  }

  get accuracy(): number { return this.judged ? (this.accSum / this.judged) * 100 : 100; }

  start(): void {
    const app = this.app;
    const ctx = app.synth.ctx;
    const beat = this.song.beat;
    const count = [0, 1, 2, 3].map((i) => ({ t: (i - 4) * beat, fn: (b: { synth: { countdown: (t: number, i: number) => void } }, at: number) => b.synth.countdown(at, i) }));
    app.seq.play(this.song, ctx.currentTime + 0.35 + 4 * beat, { loop: false, vocals: true }, count);
    app.conductor.reset();
    app.hud.reset(this.chart, this.speed);
    app.hud.show(true);
    app.world.shot = 'play';
    app.world.setFocus(0);
  }

  private result(): PlayResult {
    return {
      song: this.def, diff: this.diff, score: Math.round(this.score), misses: this.misses,
      accuracy: this.accuracy, maxCombo: this.maxCombo, counts: { ...this.counts },
      fc: this.misses === 0, pfc: this.misses === 0 && this.counts.bright === 0 && this.counts.flicker === 0,
    };
  }

  // ---------------------------------------------------------------- input

  laneDown(lane: number, stamp: number): void {
    const app = this.app;
    app.hud.setPressed(lane, true);
    if (this.finished || this.dead || this.bot) return;
    const pos = app.conductor.at(stamp);
    const list = this.lanes[lane];
    for (let i = this.laneIdx[lane]; i < list.length; i++) {
      const n = list[i];
      if (n.hit || n.missed) continue;
      if (n.t > pos + WINDOWS.miss) break;
      if (n.t >= pos - WINDOWS.miss) { this.hit(n, pos - n.t, pos); return; }
    }
    if (!options.ghostTapping) {
      this.miss(lane, pos, true);
    } else {
      app.world.rook.sing(lane, pos, 0);
    }
  }

  laneUp(lane: number): void {
    this.app.hud.setPressed(lane, false);
    if (!this.bot) this.app.hud.release(1, lane);
  }

  // ---------------------------------------------------------------- judging

  private hit(n: ChartNote, dt: number, pos: number): void {
    const app = this.app;
    const a = Math.abs(dt);
    const r: Rating = a <= WINDOWS.blazing ? 'blazing' : a <= WINDOWS.bright ? 'bright' : 'flicker';
    n.hit = true;
    this.counts[r]++;
    this.judged++;
    this.accSum += ACC[r];
    this.score += POINTS[r];
    this.health = Math.min(2, this.health + HEAL[r]);
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    app.hud.rating(r, this.combo);
    if (r === 'blazing') app.hud.splash(n.lane);
    app.hud.confirm(1, n.lane, n.len > 0);
    app.world.rook.sing(n.lane, pos, n.len);
    if (n.len > 0) { n.holding = true; this.holds.push(n); }
    if (this.combo > 0 && this.combo % 50 === 0) app.world.moth.cheer(pos);
    this.setVox(true);
    app.ui.setScore(this);
  }

  private miss(lane: number, pos: number, ghost = false, n?: ChartNote): void {
    const app = this.app;
    if (n) { n.missed = true; if (n.len > 0) n.dropped = true; }
    this.counts.snuffed++;
    this.misses++;
    this.judged++;
    this.combo = 0;
    this.score += POINTS.snuffed;
    this.health += ghost ? -0.04 : HEAL.snuffed;
    app.hud.rating('snuffed', 0);
    app.world.rook.miss(lane, pos);
    app.synth.miss();
    this.setVox(false);
    if (navigator.vibrate) { try { navigator.vibrate(25); } catch { /* not allowed */ } }
    app.ui.setScore(this);
  }

  private setVox(on: boolean): void {
    if (this.voxMuted === !on) return;
    this.voxMuted = !on;
    const v = this.app.seq.voices;
    if (v) v.playerVox.gain.setTargetAtTime(on ? 1 : 0, this.app.synth.ctx.currentTime, 0.015);
  }

  // ---------------------------------------------------------------- frame

  update(dt: number): void {
    if (this.finished || this.dead) return;
    const app = this.app;
    const pos = app.conductor.now();
    const song = this.song;

    // count-in sprites (the blips are scheduled with the music)
    while (this.countIdx < 4 && pos >= (this.countIdx - 4) * song.beat) {
      app.hud.countdown(this.countIdx);
      this.countIdx++;
    }

    // beats and bars
    const beat = Math.floor(pos / song.beat);
    if (beat !== this.lastBeat) {
      this.lastBeat = beat;
      if (pos >= 0) {
        app.world.beatPulse();
        app.ui.iconBump();
        if (beat % 4 === 0) { app.world.bump(); app.hud.bump(); }
      }
    }

    // camera follows the singer
    const si = song.sections.findIndex((s) => pos >= s.t0 && pos < s.t1);
    if (si !== this.section && si >= 0) {
      this.section = si;
      const k = song.sections[si].kind;
      app.world.setFocus(k === 'opp' ? -1 : k === 'player' ? 1 : 0);
    }

    // Wick sings his own notes
    while (this.oppIdx < this.opp.length && this.opp[this.oppIdx].t <= pos) {
      const n = this.opp[this.oppIdx++];
      n.hit = true;
      app.world.wick.sing(n.lane, pos, n.len);
      app.hud.confirm(0, n.lane, n.len > 0);
      if (n.len > 0) this.oppHolds.push(n);
      const drain = this.def.drain[this.diff];
      if (drain && this.health > 0.2) this.health = Math.max(0.2, this.health - drain);
    }
    this.oppHolds = this.oppHolds.filter((n) => {
      if (pos >= n.t + n.len) { n.done = true; app.hud.release(0, n.lane); return false; }
      return true;
    });

    // bot: hits every note dead on
    if (this.bot) {
      for (let l = 0; l < 4; l++) {
        const list = this.lanes[l];
        for (let i = this.laneIdx[l]; i < list.length; i++) {
          const n = list[i];
          if (n.hit || n.missed) continue;
          if (n.t > pos) break;
          this.hit(n, 0, pos);
        }
      }
    }

    // notes that went by
    for (let l = 0; l < 4; l++) {
      const list = this.lanes[l];
      let i = this.laneIdx[l];
      while (i < list.length) {
        const n = list[i];
        if (n.hit || n.missed) { i++; continue; }
        if (n.t < pos - WINDOWS.miss) { this.miss(l, pos, false, n); i++; continue; }
        break;
      }
      this.laneIdx[l] = i;
    }

    // sustains
    this.holds = this.holds.filter((n) => {
      const end = n.t + n.len;
      if (pos >= end) {
        n.done = true; n.holding = false;
        app.hud.release(1, n.lane);
        return false;
      }
      const held = this.bot || app.input.held(n.lane);
      if (!held) {
        if (end - pos > 0.14) {
          n.dropped = true; n.holding = false;
          this.combo = 0;
          this.health -= 0.05;
          this.setVox(false);
          app.world.rook.miss(n.lane, pos);
          app.ui.setScore(this);
        } else n.done = true;
        app.hud.release(1, n.lane);
        return false;
      }
      this.health = Math.min(2, this.health + dt * 0.1);
      this.score += dt * 120;
      app.world.rook.sing(n.lane, pos, end - pos);
      return true;
    });
    if (this.bot) for (const n of this.holds) app.hud.setPressed(n.lane, true);

    app.ui.setHealth(this.health);
    app.ui.setTime(pos, song.duration);

    if (this.health <= 0) {
      this.dead = true;
      app.onDeath(this);
      return;
    }
    if (pos > song.duration + 0.8) {
      this.finished = true;
      app.onSongEnd(this.result());
    }
  }
}
