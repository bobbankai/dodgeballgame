// How far into the part being played somebody has come, so that leaving loses nothing. A part is a run of steps (a scene,
// a fight, a duel); the save holds how many are behind, how many waves of the fight after them, and where he last stood.
// Coming back, the part is played again from its start: what is behind passes at once, and he is put where he was.
export type Mark = { step: number; wave: number; at: number[] | null };
export class Progress {
  mark: Mark = { step: 0, wave: 0, at: null }; private step = 0; private depth = 0; private live = false; private spot: number[] | null = null;
  constructor(private write: (done: boolean) => void) {}
  /** A part begins, fresh or where it was left. */
  start(from?: Mark | null) { this.mark = { step: 0, wave: 0, at: null, ...from }; this.spot = this.mark.at; this.step = 0; this.depth = 0; this.live = true; }
  stop() { this.live = false; }
  /** The step that comes next was finished before the game was left. */
  get past() { return this.live && this.step < this.mark.step; }
  /** Waves of the coming fight that are already beaten. */
  get beaten() { return this.live && this.step === this.mark.step ? this.mark.wave : 0; }
  /** A step begins. False inside another step, or outside the story: then it does not count. */
  enter() { return this.depth++ === 0 && this.live; }
  leave() { if (this.depth > 0) this.depth--; }
  done() { if (!this.live) return; if (++this.step > this.mark.step) { this.mark = { step: this.step, wave: 0, at: null }; this.spot = null; this.write(true); } }
  waved(n: number) { if (this.live && this.step === this.mark.step && n > this.mark.wave) { this.mark.wave = n; this.write(true); } }
  note(at: number[]) { if (!this.live || this.step !== this.mark.step || this.spot) return; this.mark.at = at; this.write(false); }
  /** Where he stood when the game was left, given once, when the walk he was on is reached again. */
  take() { if (!this.live || this.step !== this.mark.step) return null; const s = this.spot; this.spot = null; return s; }
}
