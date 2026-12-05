// Every sound in the game is synthesised here with WebAudio: drums, bass, pads, plucks,
// the two singers' formant voices, and the interface blips. No samples are loaded.

import { options } from '../save';

export const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** formant centres (Hz) for the singers' vowels: a, o, e, i, u */
const VOWELS: [number, number, number][] = [
  [800, 1150, 2900],
  [450, 800, 2830],
  [530, 1840, 2480],
  [300, 2250, 3000],
  [340, 720, 2500],
];

export type Singer = 'wick' | 'rook';

/** A playback bus: everything a song schedules goes through it, so a restart just disconnects it. */
export class Bus {
  readonly dry: GainNode;
  readonly wet: GainNode;
  readonly oppVox: GainNode;
  readonly playerVox: GainNode;
  constructor(readonly synth: Synth) {
    const c = synth.ctx;
    this.dry = c.createGain();
    this.wet = c.createGain();
    this.dry.connect(synth.music);
    this.wet.connect(synth.reverb);
    this.oppVox = c.createGain();
    this.playerVox = c.createGain();
    for (const v of [this.oppVox, this.playerVox]) { v.connect(this.dry); }
    this.oppVoxWet = c.createGain(); this.oppVoxWet.gain.value = 0.35;
    this.playerVoxWet = c.createGain(); this.playerVoxWet.gain.value = 0.3;
    this.oppVox.connect(this.oppVoxWet); this.oppVoxWet.connect(this.wet);
    this.playerVox.connect(this.playerVoxWet); this.playerVoxWet.connect(this.wet);
  }
  private readonly oppVoxWet: GainNode;
  private readonly playerVoxWet: GainNode;
  close(): void {
    const t = this.synth.ctx.currentTime;
    this.dry.gain.setTargetAtTime(0, t, 0.02);
    this.wet.gain.setTargetAtTime(0, t, 0.02);
    setTimeout(() => { this.dry.disconnect(); this.wet.disconnect(); }, 200);
  }
}

export class Synth {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly music: GainNode;
  readonly sfx: GainNode;
  readonly reverb: ConvolverNode;
  private readonly noise: AudioBuffer;

  constructor() {
    const AC: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(comp); comp.connect(c.destination);
    this.music = c.createGain();
    this.sfx = c.createGain();
    this.music.connect(this.master);
    this.sfx.connect(this.master);
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.impulse(2.4, 2.6);
    const rv = c.createGain(); rv.gain.value = 0.55;
    this.reverb.connect(rv); rv.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
  }

  applyVolumes(): void {
    this.music.gain.value = options.musicVolume;
    this.sfx.gain.value = options.sfxVolume;
  }

  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch { /* needs a gesture */ } }
  }

  private impulse(seconds: number, decay: number): AudioBuffer {
    const c = this.ctx;
    const n = Math.floor(c.sampleRate * seconds);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 200 ? i / 200 : 1);
    }
    return b;
  }

  private env(t: number, peak: number, attack: number, decay: number, sustain = 0, hold = 0, release = 0.05): GainNode {
    const g = this.ctx.createGain();
    const p = g.gain;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(peak, t + attack);
    if (hold > 0) {
      p.setTargetAtTime(peak * sustain, t + attack, decay / 3);
      p.setValueAtTime(peak * Math.max(sustain, 0.0001), t + attack + hold);
      p.linearRampToValueAtTime(0, t + attack + hold + release);
    } else {
      p.exponentialRampToValueAtTime(0.0008, t + attack + decay);
      p.linearRampToValueAtTime(0, t + attack + decay + 0.01);
    }
    return g;
  }

  private noiseSrc(t: number, dur: number): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.start(t, Math.random() * 1.5, dur + 0.05);
    return s;
  }

  private filter(type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode {
    const b = this.ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.Q.value = q;
    return b;
  }

  // ---------------------------------------------------------------- drums
  kick(out: AudioNode, t: number, vel = 1): void {
    const c = this.ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(165, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    const g = this.env(t, 1.0 * vel, 0.002, 0.42);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + 0.5);
    const n = this.noiseSrc(t, 0.015);
    const hp = this.filter('highpass', 2500);
    const ng = this.env(t, 0.25 * vel, 0.001, 0.015);
    n.connect(hp); hp.connect(ng); ng.connect(out);
  }

  snare(out: AudioNode, wet: AudioNode, t: number, vel = 1): void {
    const c = this.ctx;
    const n = this.noiseSrc(t, 0.25);
    const hp = this.filter('highpass', 1300);
    const bp = this.filter('peaking', 3500, 1); bp.gain.value = 6;
    const g = this.env(t, 0.55 * vel, 0.002, 0.2);
    n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(out);
    const send = c.createGain(); send.gain.value = 0.4; g.connect(send); send.connect(wet);
    const o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.1);
    const og = this.env(t, 0.45 * vel, 0.002, 0.12);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.2);
  }

  hat(out: AudioNode, t: number, open = false, vel = 1): void {
    const n = this.noiseSrc(t, open ? 0.35 : 0.06);
    const hp = this.filter('highpass', 7500);
    const g = this.env(t, (open ? 0.18 : 0.15) * vel, 0.001, open ? 0.3 : 0.045);
    n.connect(hp); hp.connect(g); g.connect(out);
  }

  crash(out: AudioNode, wet: AudioNode, t: number, vel = 1): void {
    const n = this.noiseSrc(t, 1.8);
    const hp = this.filter('highpass', 4200);
    const g = this.env(t, 0.22 * vel, 0.002, 1.6);
    n.connect(hp); hp.connect(g); g.connect(out);
    const s = this.ctx.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(wet);
  }

  // ---------------------------------------------------------------- tonal
  bass(out: AudioNode, t: number, midi: number, dur: number, vel = 1): void {
    const c = this.ctx;
    const f = midiHz(midi);
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f / 2;
    const lp = this.filter('lowpass', 900, 5);
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(260, t + Math.min(0.25, dur));
    const g = this.env(t, 0.32 * vel, 0.004, 0.2, 0.7, Math.max(0.02, dur - 0.05), 0.05);
    const g2 = this.env(t, 0.38 * vel, 0.004, 0.2, 0.8, Math.max(0.02, dur - 0.05), 0.05);
    o1.connect(lp); lp.connect(g); g.connect(out);
    o2.connect(g2); g2.connect(out);
    const end = t + dur + 0.1;
    o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
  }

  pad(out: AudioNode, wet: AudioNode, t: number, midis: number[], dur: number, vel = 1): void {
    const c = this.ctx;
    const lp = this.filter('lowpass', 1500, 0.6);
    const g = c.createGain();
    const a = Math.min(0.35, dur * 0.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07 * vel, t + a);
    g.gain.setValueAtTime(0.07 * vel, t + dur - 0.05);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.35);
    lp.connect(g); g.connect(out);
    const s = c.createGain(); s.gain.value = 0.8; g.connect(s); s.connect(wet);
    for (const m of midis) {
      for (const det of [-9, 9]) {
        const o = c.createOscillator(); o.type = 'sawtooth';
        o.frequency.value = midiHz(m); o.detune.value = det;
        o.connect(lp); o.start(t); o.stop(t + dur + 0.4);
      }
    }
  }

  stab(out: AudioNode, wet: AudioNode, t: number, midis: number[], vel = 1): void {
    const c = this.ctx;
    const lp = this.filter('lowpass', 3000, 2);
    lp.frequency.setValueAtTime(3200, t);
    lp.frequency.exponentialRampToValueAtTime(600, t + 0.18);
    const g = this.env(t, 0.11 * vel, 0.003, 0.22);
    lp.connect(g); g.connect(out);
    const s = c.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(wet);
    for (const m of midis) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midiHz(m);
      o.connect(lp); o.start(t); o.stop(t + 0.3);
    }
  }

  pluck(out: AudioNode, wet: AudioNode, t: number, midi: number, vel = 1): void {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = midiHz(midi);
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = midiHz(midi + 12);
    const g = this.env(t, 0.09 * vel, 0.002, 0.32);
    o.connect(g); o2.connect(g); g.connect(out);
    const s = c.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(wet);
    o.start(t); o2.start(t); o.stop(t + 0.4); o2.stop(t + 0.4);
  }

  /**
   * A sung syllable: a buzzy source through three vowel formants, with a scoop into the
   * note, vibrato on long notes and a consonant tick at the start. Wick is low and hoarse,
   * Rook bright and nasal.
   */
  voice(out: AudioNode, t: number, midi: number, dur: number, who: Singer, vowel: number, vel = 1): void {
    const c = this.ctx;
    const f = midiHz(midi);
    const v = VOWELS[vowel % VOWELS.length];
    const src = c.createGain();
    const oscs: OscillatorNode[] = [];
    const mk = (type: OscillatorType, mul: number, det: number, level: number) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f * mul; o.detune.value = det;
      const g = c.createGain(); g.gain.value = level;
      o.connect(g); g.connect(src); oscs.push(o);
    };
    if (who === 'wick') {
      mk('sawtooth', 1, 0, 0.7); mk('square', 1, 14, 0.35); mk('sine', 0.5, 0, 0.5);
    } else {
      mk('sawtooth', 1, 0, 0.75); mk('square', 1, -7, 0.25); mk('triangle', 2, 0, 0.15);
    }
    // scoop + vibrato on every oscillator's detune
    const lfo = c.createOscillator(); lfo.frequency.value = who === 'wick' ? 5.2 : 6.1;
    const depth = c.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.setValueAtTime(0, t + Math.min(0.18, dur * 0.5));
    depth.gain.linearRampToValueAtTime(dur > 0.3 ? 28 : 6, t + Math.min(0.4, dur));
    lfo.connect(depth);
    for (const o of oscs) {
      depth.connect(o.detune);
      o.detune.setValueAtTime(o.detune.value - 90, t);
      o.detune.linearRampToValueAtTime(o.detune.value, t + 0.05);
    }
    const env = c.createGain();
    const peak = (who === 'wick' ? 0.5 : 0.42) * vel;
    const rel = 0.07;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.018);
    env.gain.setTargetAtTime(peak * 0.78, t + 0.02, 0.08);
    env.gain.setValueAtTime(peak * 0.78, t + Math.max(0.03, dur));
    env.gain.linearRampToValueAtTime(0, t + Math.max(0.03, dur) + rel);
    const shift = who === 'wick' ? 0.92 : 1.12;
    const gains = [1, 0.7, 0.35];
    const qs = [7, 9, 11];
    for (let i = 0; i < 3; i++) {
      const bp = this.filter('bandpass', v[i] * shift, qs[i]);
      const g = c.createGain(); g.gain.value = gains[i] * 2.2;
      src.connect(bp); bp.connect(g); g.connect(env);
    }
    const body = this.filter('lowpass', who === 'wick' ? 500 : 700, 0.7);
    const bg = c.createGain(); bg.gain.value = 0.25;
    src.connect(body); body.connect(bg); bg.connect(env);
    env.connect(out);
    const end = t + dur + rel + 0.05;
    for (const o of oscs) { o.start(t); o.stop(end); }
    lfo.start(t); lfo.stop(end);
    // consonant
    const n = this.noiseSrc(t, 0.03);
    const hp = this.filter('bandpass', who === 'wick' ? 2500 : 4200, 1.5);
    const ng = this.env(t, 0.12 * vel, 0.001, 0.025);
    n.connect(hp); hp.connect(ng); ng.connect(out);
  }

  // ---------------------------------------------------------------- effects
  private blip(t: number, freq: number, dur: number, type: OscillatorType, level: number, out: AudioNode = this.sfx): void {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = this.env(t, level, 0.003, dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }

  miss(): void {
    const c = this.ctx; const t = c.currentTime;
    const o = c.createOscillator(); o.type = 'square';
    const base = 120 + Math.random() * 40;
    o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * 0.55, t + 0.14);
    const lp = this.filter('lowpass', 900);
    const g = this.env(t, 0.22, 0.003, 0.17);
    o.connect(lp); lp.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.25);
    const n = this.noiseSrc(t, 0.08); const nf = this.filter('lowpass', 700); const ng = this.env(t, 0.25, 0.002, 0.08);
    n.connect(nf); nf.connect(ng); ng.connect(this.sfx);
  }

  countdown(t: number, i: number): void {
    const f = i < 3 ? 784 : 1175;
    this.blip(t, f, i < 3 ? 0.18 : 0.45, 'triangle', 0.3);
    this.blip(t, f * 2, i < 3 ? 0.1 : 0.3, 'sine', 0.12);
    if (i === 3) this.blip(t, f * 1.5, 0.4, 'sine', 0.12);
  }

  uiMove(): void { this.blip(this.ctx.currentTime, 880, 0.05, 'triangle', 0.18); }
  /** dialogue babble: a tiny blip in each speaker's range */
  chirp(who: 'wick' | 'rook' | 'moth'): void {
    const base = who === 'wick' ? 196 : who === 'rook' ? 466 : 880;
    const f = base * Math.pow(2, (Math.floor(Math.random() * 5) - 2) / 12);
    this.blip(this.ctx.currentTime, f, 0.06, who === 'wick' ? 'sawtooth' : 'triangle', who === 'wick' ? 0.07 : 0.12);
  }
  uiConfirm(): void {
    const t = this.ctx.currentTime;
    [659, 880, 1319].forEach((f, i) => this.blip(t + i * 0.06, f, 0.18, 'triangle', 0.22));
  }
  uiBack(): void {
    const t = this.ctx.currentTime;
    [523, 392].forEach((f, i) => this.blip(t + i * 0.07, f, 0.12, 'triangle', 0.2));
  }
  gameOver(): void {
    const c = this.ctx; const t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(55, t + 1.1);
    const lp = this.filter('lowpass', 1200); lp.frequency.exponentialRampToValueAtTime(200, t + 1.1);
    const g = this.env(t, 0.3, 0.01, 1.2);
    o.connect(lp); lp.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 1.3);
    const s = c.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(this.reverb);
    this.kick(this.sfx, t + 0.02, 1.2);
  }
  retry(): void {
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.blip(t + i * 0.05, f, 0.5, 'triangle', 0.18));
  }
}
