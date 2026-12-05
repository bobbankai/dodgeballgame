// The game's flow: title, menus, story week and freeplay, playing a song, pausing, game over,
// results. Owns the engine's frame loop: the stage renders first, the note field over it.

import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { World } from './world/stage';
import { Hud } from './hud/hud';
import { Synth } from './audio/synth';
import { Sequencer } from './audio/sequencer';
import { Conductor } from './audio/conductor';
import { compose } from './music/compose';
import { GAMEOVER_SONG, MENU_SONG, SONGS, STORY, type SongDef } from './music/songs';
import { Play, type PlayResult } from './game/play';
import { LaneInput } from './game/input';
import { UI } from './ui/ui';
import { options, recordBest, recordWeek } from './save';
import { fitResolution, type Backend } from './engine';

interface StoryRun { diff: number; index: number; results: PlayResult[] }

export class App {
  readonly world: World;
  readonly hud: Hud;
  readonly synth: Synth;
  readonly seq: Sequencer;
  readonly conductor: Conductor;
  readonly ui: UI;
  readonly input: LaneInput;
  play: Play | null = null;
  paused = false;
  private story: StoryRun | null = null;
  private lastMenuBeat = -1;
  private music: 'menu' | 'gameover' | 'song' | 'none' = 'none';
  botDefault = false;
  private playStarted = 0;

  constructor(readonly engine: AbstractEngine, readonly backend: Backend) {
    this.synth = new Synth();
    this.seq = new Sequencer(this.synth);
    this.conductor = new Conductor(this.seq);
    this.world = new World(engine, options.quality === 'low');
    this.hud = new Hud(engine);
    this.ui = new UI(this);
    this.input = new LaneInput((lane, down, stamp) => {
      if (!this.play || this.paused) return;
      if (down) this.play.laneDown(lane, stamp); else this.play.laneUp(lane);
    }, this.ui.hitbox);

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.play && !this.paused) this.pause(); });
    window.addEventListener('keydown', (e) => {
      if (!this.play || this.play.dead || this.play.finished || e.repeat) return;
      // the key that started the song (from a menu) must not also pause it
      if (performance.now() - this.playStarted < 300) return;
      if (!this.paused && (e.code === 'Escape' || e.code === 'Enter' || e.code === 'KeyP' || e.code === 'Backspace')) {
        e.preventDefault();
        this.pause();
      }
    });
    this.resize();
  }

  resize(): void {
    fitResolution(this.engine, options.quality === 'low');
    this.hud.resize();
  }

  async warm(): Promise<void> {
    await this.world.scene.whenReadyAsync();
    await this.hud.warm();
  }

  run(): void {
    let last = performance.now();
    this.engine.runRenderLoop(() => {
      const t = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
      last = t;
      this.frame(dt);
      this.world.scene.render();
      this.hud.scene.render();
    });
  }

  private frame(dt: number): void {
    if (this.play && !this.paused) this.play.update(dt);
    const now = this.conductor.now();
    const song = this.seq.song;
    const beatLen = song ? song.beat : 0.6;
    const beatF = now / beatLen;
    const beat = Math.floor(beatF);
    const phase = beatF - beat;
    if (!this.play && song && beat !== this.lastMenuBeat) {
      this.lastMenuBeat = beat;
      if (options.flashing) { this.world.beatPulse(); if (beat % 4 === 0) this.world.bump(0.4); }
      this.ui.iconBump();
    }
    this.world.update(dt, now, now < 0 && !this.play ? 0 : phase, beat);
    this.hud.update(dt, now);
  }

  // ---------------------------------------------------------------- music

  menuMusic(kind: 'menu' | 'gameover' = 'menu'): void {
    if (this.music === kind && this.seq.playing) return;
    this.music = kind;
    const def = kind === 'menu' ? MENU_SONG : GAMEOVER_SONG;
    this.seq.play(compose(def), this.synth.ctx.currentTime + 0.1, { loop: true, vocals: false });
    this.conductor.reset();
  }

  // ---------------------------------------------------------------- songs

  startStory(diff: number): void {
    this.story = { diff, index: 0, results: [] };
    void this.storySong(true);
  }

  private async storySong(withDialogue: boolean): Promise<void> {
    const run = this.story;
    if (!run) return;
    const def = SONGS[run.index];
    if (withDialogue) {
      this.world.shot = 'play';
      this.world.setFocus(0);
      this.menuMusic('menu');
      await this.ui.dialogue(STORY[def.id] ?? []);
    }
    this.startSong(def, run.diff);
  }

  startSong(def: SongDef, diff: number): void {
    this.ui.closeScreens();
    this.play = new Play(this, def, diff, this.botDefault);
    this.playStarted = performance.now();
    this.paused = false;
    this.music = 'song';
    this.ui.showHud(true, this.play);
    this.input.enabled = true;
    this.input.releaseAll();
    this.play.start();
  }

  startFreeplay(def: SongDef, diff: number): void {
    this.story = null;
    this.startSong(def, diff);
  }

  pause(): void {
    if (!this.play || this.paused) return;
    this.paused = true;
    this.input.enabled = false;
    this.input.releaseAll();
    void this.synth.ctx.suspend();
    this.ui.pauseMenu(this.play);
  }

  resume(): void {
    if (!this.play) return;
    this.paused = false;
    void this.synth.ctx.resume();
    this.input.enabled = true;
    this.ui.closeScreens();
  }

  async restart(): Promise<void> {
    const p = this.play;
    if (!p) return;
    this.seq.stop();
    await this.synth.ctx.resume();
    this.startSong(p.def, p.diff);
  }

  quitToMenu(): void {
    this.endPlay();
    void this.synth.ctx.resume();
    this.story = null;
    this.world.shot = 'title';
    this.menuMusic('menu');
    this.ui.mainMenu();
  }

  private endPlay(): void {
    this.seq.stop();
    this.play = null;
    this.paused = false;
    this.input.enabled = false;
    this.input.releaseAll();
    this.hud.show(false);
    this.ui.showHud(false, null);
  }

  onDeath(play: Play): void {
    const def = play.def, diff = play.diff;
    this.endPlay();
    this.synth.gameOver();
    this.world.shot = 'gameover';
    this.world.rook.miss(0, this.conductor.now());
    this.music = 'none';
    setTimeout(() => { if (!this.play) this.menuMusic('gameover'); }, 1400);
    void this.ui.gameOver().then((choice) => {
      if (choice === 'retry') {
        this.synth.retry();
        if (this.story) void this.storySong(false);
        else this.startSong(def, diff);
      } else this.quitToMenu();
    });
  }

  onSongEnd(r: PlayResult): void {
    const bot = this.play?.bot ?? false;
    this.endPlay();
    if (!bot) recordBest(r.song.id, r.diff, { score: r.score, accuracy: r.accuracy, fc: r.fc });
    const run = this.story;
    if (run) {
      run.results.push(r);
      run.index++;
      if (run.index < SONGS.length) { void this.storySong(true); return; }
      void (async () => {
        this.menuMusic('menu');
        await this.ui.dialogue(STORY.ending);
        const total = run.results.reduce((a, x) => a + x.score, 0);
        if (!bot) recordWeek(run.diff, total);
        await this.ui.results(run.results, true);
        this.story = null;
        this.world.shot = 'title';
        this.ui.mainMenu();
      })();
      return;
    }
    void (async () => {
      this.menuMusic('menu');
      await this.ui.results([r], false);
      this.world.shot = 'title';
      this.ui.freeplay();
    })();
  }
}
