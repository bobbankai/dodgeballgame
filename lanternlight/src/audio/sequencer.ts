// Plays a composed song in real time: the arrangement is precomputed into a sorted list of
// timed events, and a lookahead scheduler hands them to WebAudio a little ahead of the clock.
// Pausing suspends the AudioContext, which stops the clock with everything still queued.

import { Bus, Synth } from './synth';
import { idxToMidi, type SongData } from '../music/compose';

interface Ev { t: number; fn: (bus: Bus, at: number) => void }

const KICK = ['x.......x.......', 'x.......x.x.....', 'x.....x.x.....x.', 'x..x..x.x.x...x.'];
const SNARE = ['................', '....x.......x...', '....x.......x..x', '....x.......x...'];
const HAT = ['..x...x...x...x.', 'x.x.x.x.x.x.x.x.', 'xxxxxxxxxxxxxxxx', 'xxoxxxoxxxoxxxox'];
const BASS = ['x---------------', 'x.x.x.x.x.x.x.x.', 'x.xx.xx.x.xx.xx.', 'x.xxx.xxx.xxx.xx'];

export interface SongPlayback { loop: boolean; vocals: boolean }

export class Sequencer {
  private events: Ev[] = [];
  private cursor = 0;
  private bus: Bus | null = null;
  /** ctx time at which the song's t = 0 happens */
  start = 0;
  private loopLen = 0;
  private loopN = 0;
  song: SongData | null = null;
  private timer = 0;

  constructor(readonly synth: Synth) {}

  get playing(): boolean { return this.song !== null; }
  get voices(): Bus | null { return this.bus; }

  /** Start a song so that its t = 0 lands at ctx time `at`. */
  play(song: SongData, at: number, opts: SongPlayback, extra: Ev[] = []): void {
    this.stop();
    this.song = song;
    this.bus = new Bus(this.synth);
    this.events = arrange(song, opts.vocals).concat(extra).sort((a, b) => a.t - b.t);
    this.cursor = 0;
    this.start = at;
    this.loopLen = opts.loop ? song.duration : 0;
    this.loopN = 0;
    this.pump();
    this.timer = window.setInterval(() => this.pump(), 30);
  }

  stop(): void {
    if (this.bus) this.bus.close();
    this.bus = null;
    this.song = null;
    this.events = [];
    window.clearInterval(this.timer);
  }

  /** seconds into the song according to the audio clock (raw; see Conductor for smoothing) */
  time(): number { return this.synth.ctx.currentTime - this.start; }

  pump(): void {
    const bus = this.bus;
    if (!bus || !this.song) return;
    const ctx = this.synth.ctx;
    if (ctx.state !== 'running') return;
    const horizon = ctx.currentTime + 0.3;
    for (;;) {
      if (this.cursor >= this.events.length) {
        if (!this.loopLen) return;
        this.cursor = 0;
        this.loopN++;
      }
      const e = this.events[this.cursor];
      const at = this.start + e.t + this.loopN * this.loopLen;
      if (at > horizon) return;
      this.cursor++;
      if (at < ctx.currentTime - 0.05) continue; // fell behind (a long frame): drop rather than burst
      e.fn(bus, Math.max(at, ctx.currentTime));
    }
  }
}

function triad(song: SongData, deg: number, octave: number): number[] {
  const d = song.def;
  return [0, 2, 4].map((k) => idxToMidi(d, deg + k, octave));
}

/** The band: drums, bass, chords and arpeggio from each bar's energy and chord, plus the vocals. */
function arrange(song: SongData, vocals: boolean): Ev[] {
  const ev: Ev[] = [];
  const s = song.step;
  for (const bar of song.bars) {
    const e = Math.max(0, Math.min(3, bar.energy));
    const t0 = bar.t;
    const outro = bar.kind === 'outro';
    const intro = bar.kind === 'intro';
    const chordLow = triad(song, bar.chord, -1);
    const chordMid = triad(song, bar.chord, 0);
    const bassMidi = idxToMidi(song.def, bar.chord, -2);
    // drums
    if (!outro || bar.firstOfSection) {
      const ke = intro ? Math.max(0, e - 1) : e;
      for (let i = 0; i < 16; i++) {
        const t = t0 + i * s;
        if (KICK[ke][i] === 'x') ev.push({ t, fn: (b, at) => b.synth.kick(b.dry, at, i % 4 === 0 ? 1 : 0.85) });
        if (!intro || e >= 2) {
          if (SNARE[ke][i] === 'x') ev.push({ t, fn: (b, at) => b.synth.snare(b.dry, b.wet, at, 1) });
        }
        const h = HAT[ke][i];
        if (h !== '.') ev.push({ t, fn: (b, at) => b.synth.hat(b.dry, at, h === 'o', i % 4 === 0 ? 1 : i % 2 === 0 ? 0.75 : 0.5) });
      }
      if (bar.lastOfSection && e >= 2 && !intro) {
        for (let i = 12; i < 16; i++) {
          const t = t0 + i * s;
          ev.push({ t, fn: (b, at) => b.synth.snare(b.dry, b.wet, at, 0.5 + (i - 12) * 0.15) });
        }
      }
      if (bar.firstOfSection && e >= 1) ev.push({ t: t0, fn: (b, at) => b.synth.crash(b.dry, b.wet, at, e >= 2 ? 1 : 0.6) });
    }
    // bass
    if (!outro) {
      const pat = BASS[intro ? Math.max(0, e - 1) : e];
      for (let i = 0; i < 16; i++) {
        if (pat[i] !== 'x') continue;
        let len = 1;
        while (i + len < 16 && pat[i + len] === '-') len++;
        const oct = e >= 1 && i % 4 === 2 ? 12 : 0;
        ev.push({ t: t0 + i * s, fn: (b, at) => b.synth.bass(b.dry, at, bassMidi + oct, len * s * 0.9) });
      }
    }
    // chords
    ev.push({ t: t0, fn: (b, at) => b.synth.pad(b.dry, b.wet, at, chordLow, song.bar * (outro && bar.lastOfSection ? 2 : 1), e >= 2 ? 0.6 : 1) });
    if (e >= 2 && !outro) {
      for (const i of [2, 6, 10, 14]) ev.push({ t: t0 + i * s, fn: (b, at) => b.synth.stab(b.dry, b.wet, at, chordMid) });
    }
    // arpeggio
    if (e >= 1 && !outro) {
      const notes = [...chordMid, chordMid[0] + 12, chordMid[2], chordMid[1]];
      const every = e >= 3 ? 1 : 2;
      for (let i = 0; i < 16; i += every) {
        const m = notes[(i / every) % notes.length] + 12;
        ev.push({ t: t0 + i * s, fn: (b, at) => b.synth.pluck(b.dry, b.wet, at, m, intro ? 0.8 : 0.55) });
      }
    }
  }
  if (vocals) {
    for (const n of song.notes) {
      const who = n.who === 0 ? 'wick' : 'rook';
      ev.push({ t: n.t, fn: (b, at) => b.synth.voice(n.who === 0 ? b.oppVox : b.playerVox, at, n.midi, n.len * 0.92, who, n.vowel) });
    }
  }
  return ev;
}
