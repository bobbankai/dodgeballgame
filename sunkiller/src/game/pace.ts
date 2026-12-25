// Keeping it smooth on whatever it runs on: first fewer sparks, then a slightly softer picture, and only then a simpler one.
// If making the picture cheaper does not help (a 30 Hz screen, a busy processor), it goes back to how it looked best and stops trying.
// A quality the player chose is a ceiling, not a sentence: it is let go of later and more slowly than Auto, but a phone set to Ultra still has to answer to its thumbs.
export const SOFT = [1, 0.88, 0.76, 0.66] as const;
export interface Dials { /** 0 best .. */ tier: number; tiers: number; /** index into SOFT */ soft: number; set(tier: number, soft: number): void }
export class Pacer {
  private d: Dials; ms = 16.7; private wait = 2.5; private was = 0; private stuck = 0; private from: [number, number] | null = null; private ceil = 0; private up = 99;
  constructor(d: Dials) { this.d = d; }
  /** the player chose anew: watch again from the start */ again() { this.wait = 2.5; this.was = this.stuck = this.ceil = 0; this.from = null; this.up = 99; }
  /** 0.4..1: how many particles are worth it now */ get rich() { return Math.min(1, Math.max(0.4, (1000 / this.ms - 26) / 24)); }
  frame(real: number, auto = true) {
    if (real > 0.25) { this.wait = Math.max(this.wait, 1.5); return; } this.ms += (real * 1000 - this.ms) * Math.min(1, real * 3); this.up += real; if ((this.wait -= real) > 0) return; const slow = auto ? 20.5 : 27, drop = auto ? 26 : 42; const d = this.d, i = d.tier * SOFT.length + d.soft;
    if (this.was) { if (this.ms > this.was * 0.94) this.stuck++; else { this.stuck = 0; this.from = null; } this.was = 0; if (this.stuck >= 3 && this.from) { d.set(...this.from); this.from = null; this.stuck = 0; this.wait = 45; return; } }
    if (this.ms > slow) { if (this.up < 9) this.ceil = Math.max(this.ceil, i + 1); let t = d.tier, s = d.soft; if (s < SOFT.length - 1) s++; else if (t < d.tiers - 1 && this.ms > drop) { t++; s = 1; } else { this.wait = 3; return; } this.from ??= [d.tier, d.soft]; this.was = this.ms; d.set(t, s); this.wait = 1.6; }
    else if (this.ms < 17.6 && i > this.ceil && d.soft > 0) { d.set(d.tier, d.soft - 1); this.up = 0; this.wait = 7; } else this.wait = 0.5;
  }
}
