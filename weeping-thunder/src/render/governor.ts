// Keeps the picture smooth without spoiling it for nothing. How often frames come does not say why: a phone saving its
// battery, or a page inside another page, is given thirty a second however little there is to draw, and a blurrier
// picture would not buy one more. So every step down is a trial. It stays only if frames really came faster.
import type { Pipeline } from './pipeline';
type Step = { scale: number; mirror: number; far: number; air: number; grass: number };
/** From the sharpest (a machine with room to spare) to the lightest. What the eye misses least goes first. */
const LADDER: Step[] = [
  { scale: 1.36, mirror: 0, far: 1, air: 0, grass: 1 },
  { scale: 1.18, mirror: 0, far: 1, air: 0, grass: 1 },
  { scale: 1, mirror: 0, far: 1, air: 0, grass: 1 },
  { scale: .94, mirror: 1, far: 2, air: 1, grass: 1 },
  { scale: .87, mirror: 1, far: 2, air: 1, grass: .85 },
  { scale: .80, mirror: 2, far: 3, air: 1, grass: .7 },
  { scale: .73, mirror: 2, far: 4, air: 2, grass: .55 },
  { scale: .66, mirror: 3, far: 4, air: 2, grass: .45 },
];
export const FULL = 2, LAST = LADDER.length - 1;
const LOOK = .9, GOAL = 1 / 60, KEY = 'weeping-pace-2';
export const pace = (): { q: string; at: number; /** Climbs that were not seen to end well. */ n?: number } | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
export class Governor {
  at = FULL; on = true; /** Seconds per frame lately. */ mean = GOAL; /** Seconds of our own work per frame. */ work = 0;
  /** The rate something outside the game holds us to, once that has been found out. */
  cap = 0;
  private t = 0; private n = 0; private sum = 0; private busy = 0; private rest = 2.5; private trial: { from: number; was: number; steps: number } | null = null; private calm = 0; private wait = 7; private climbed = 0; private capFor = 0; private again = 60; private leaner = 0;
  /** `careful`: a phone. It gets warm, so it waits longer before it asks for more; and its system closes a page that takes too much
   *  memory (a step up is 60 MB), so it climbs one step only, and never again once two climbs running were the last thing the page did. */
  constructor(private p: Pipeline, private use: (s: Step) => void, public q: string, careful = false) { const o = pace(); this.tries = o?.n || 0; if (careful) { this.wait = 14; this.back = 3; this.top = this.tries > 1 ? FULL : 1; } if (o && o.q === q) this.at = o.at > FULL ? Math.min(o.at - 1, LAST) : o.at < FULL ? o.at + 1 : FULL; this.set(this.at); }
  private back = 2.2; private good = 0; private easy = false; private tries = 0;
  get step() { return LADDER[this.at]; }
  private set(i: number) { this.at = Math.max(0, Math.min(LAST, i)); this.use(LADDER[this.at]); if (this.at > FULL) this.easy = false; this.keep(); }
  private keep() { try { localStorage.setItem(KEY, JSON.stringify({ ...(this.easy ? { q: 'medium', at: FULL + 2 } : { q: this.q, at: this.at }), n: this.tries })); } catch { /* private window */ } }
  /** Look away for a while: something is loading. */
  pause(s = 2) { this.rest = Math.max(this.rest, s); if (this.trial) { this.set(this.trial.from); this.trial = null; } this.clear(); }
  private clear() { this.t = this.n = this.sum = this.busy = 0; }
  /** Once a frame: seconds since the last one, and how many of them were our own work. */
  tick(d: number, own: number) {
    if (!this.on || d > .25) { this.clear(); return; } if (this.rest > 0) { this.rest -= d; return; }
    this.t += d; if (d < .12) { this.sum += d; this.busy += own; this.n++; } if (this.t < LOOK || this.n < 12) return;
    const I = this.mean = this.sum / this.n; this.work = this.busy / this.n; this.clear(); this.judge(I);
  }
  private judge(I: number) {
    if (this.capFor > 0) { this.capFor -= LOOK; if (this.capFor <= 0) this.cap = 0; } if (this.cap && I < this.cap * .88) this.cap = 0;
    const goal = Math.max(GOAL, this.cap), slow = I > goal * 1.17, T = this.trial;
    if (T) {
      if (I <= GOAL * 1.1) { this.trial = null; this.calm = 0; return; } // that was it
      if (I < T.was * (1 - .05 * T.steps)) { this.trial = slow && this.at < LAST ? this.down(this.at, I, 1) : null; return; } // better: keep it, and go on if need be
      if (T.steps < 3 && this.at < LAST) { this.trial = this.down(T.from, T.was, T.steps + 1); return; } // the screen's beat can hide a small gain
      this.set(T.from); this.trial = null; this.cap = Math.min(I, T.was); this.capFor = this.again; this.again = Math.min(600, this.again * 2); this.calm = 0; return; // no use: something else sets the pace, so have the picture back
    }
    if (slow) {
      this.calm = this.good = 0; if (this.climbed > 0) { this.climbed = 0; this.proved(); this.wait = Math.min(240, this.wait * this.back); this.set(this.at + 1); return; } // one step too far
      if (this.work > I * .8) { if (this.leaner < 2) { this.leaner++; this.thrift(this.leaner); } return; } // our own sums take the time: fewer pixels would not help
      if (this.at < LAST) { if (this.at < FULL) this.wait = Math.min(240, this.wait * 1.6); this.trial = this.down(this.at, I, 1); } return;
    }
    // One slow evening must not leave a phone with the plain picture for good: if this one runs easily, it starts a tier higher next time.
    if (this.q === 'low' && !this.easy && this.at <= FULL && !this.cap && (this.good += LOOK) > 40) { this.easy = true; this.keep(); }
    if (this.climbed > 0 && (this.climbed -= LOOK) <= 0) this.proved(); this.calm += LOOK; if (this.calm > this.wait && this.at > this.top && !this.cap) { this.calm = 0; this.climbed = 5; if (this.at <= FULL) this.tries++; this.set(this.at - 1); }
  }
  /** The page is still here after a climb. */
  private proved() { if (this.top < FULL && this.tries) { this.tries = 0; this.keep(); } }
  /** How high it may climb. */
  top = 0; thrift: (n: number) => void = () => {};
  private down(from: number, was: number, steps: number) { this.set(this.at + 1); return { from, was, steps }; }
  toString() { return `${(1 / this.mean).toFixed(0)} fps, own ${(this.work * 1000).toFixed(1)} ms, step ${this.at - FULL}, ${this.p.W}x${this.p.H} to ${this.p.OW}x${this.p.OH}${this.cap ? ', held at ' + (1 / this.cap).toFixed(0) : ''}`; }
}
