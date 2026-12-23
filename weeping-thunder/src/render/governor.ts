// Keeps the picture smooth without spoiling it for nothing. Where the chip can be asked, it is asked: how long did you need for that picture? Then the picture is made as large as fits
// into about two thirds of the time there is, long before a frame comes late. That leaves room for a heavier view, and a phone that is never pushed to its limit stays cool and keeps its speed.
// Where it cannot be asked (WebGL), only the coming of frames can be watched, and that does not say why they are late: a phone saving its battery, or a page inside another page, is given
// thirty a second however little there is to draw. So there every step down is a trial. It stays only if frames really came faster.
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
const LOOK = .9, GOAL = 1 / 60, KEY = 'weeping-pace-3';
export const pace = (): { q: string; at: number; /** Climbs that were not seen to end well. */ n?: number; /** how large the picture was */ s?: number } | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
export class Governor {
  at = FULL; on = true; /** Seconds per frame lately. */ mean = GOAL; /** Seconds of our own work per frame. */ work = 0; /** Seconds the chip works on a picture; nought where it cannot be asked. */ chip = 0;
  /** The rate something outside the game holds us to, once that has been found out. */
  cap = 0;
  private t = 0; private n = 0; private sum = 0; private busy = 0; private rest = 2.5; private trial: { from: number; was: number; steps: number } | null = null; private calm = 0; private wait = 7; private climbed = 0; private capFor = 0; private again = 60; private leaner = 0;
  /** The size asked for, as a share of the tier's own; the share of its width a picture may fall to before anything else goes, and may grow to. */ size = 1; private least = .8; private most = 1; private due = 0; private want = 0; private G: number[] = []; private held = 0;
  /** `careful`: a phone. It gets warm, so it waits longer before it asks for more; and its system closes a page that takes too much
   *  memory (a step up is 60 MB), so it climbs one step only, and never again once two climbs running were the last thing the page did. */
  constructor(private p: Pipeline, private use: (s: Step) => void, public q: string, private careful = false) {
    const o = pace(); this.tries = o?.n || 0; if (careful) { this.wait = 14; this.back = 3; this.top = this.tries > 1 ? FULL : 1; } const fine = q === 'ultra' && careful; // Ultra on a phone starts at two million dots, already finer than the eye, and goes up to every dot the screen has
    this.size = fine ? .725 : 1; this.least = fine ? .574 : q === 'low' ? .85 : .74; this.most = fine ? this.tries > 1 ? .8 : 1 : careful ? 1.18 : 1.36;
    if (o && o.q === q) { this.at = o.at > FULL ? Math.min(o.at - 1, LAST) : o.at < FULL ? o.at + 1 : FULL; if (o.s) this.size = Math.max(this.least, Math.min(this.most, o.s)); } this.set(this.at);
  }
  private back = 2.2; private good = 0; private easy = false; private tries = 0;
  get step() { return LADDER[this.at]; }
  /** What is to be used now: as long as the chip answers, only the size changes; the steps below take things away. */
  private lay() { const s = LADDER[this.at]; this.use(this.chip ? { ...s, scale: this.size } : this.q === 'ultra' && this.careful ? { ...s, scale: s.scale * .725 } : s); }
  private set(i: number) { this.at = Math.max(0, Math.min(LAST, i)); this.lay(); if (this.at > FULL) this.easy = false; this.keep(); }
  private keep() { try { localStorage.setItem(KEY, JSON.stringify({ ...(this.easy ? { q: 'medium', at: FULL + 2 } : { q: this.q, at: this.at, ...(this.chip ? { s: +this.size.toFixed(3) } : {}) }), n: this.tries })); } catch { /* private window */ } }
  /** Look away for a while: something is loading. */
  pause(s = 2) { this.rest = Math.max(this.rest, s); if (this.trial) { this.set(this.trial.from); this.trial = null; } this.clear(); }
  private clear() { this.t = this.n = this.sum = this.busy = 0; this.G.length = 0; }
  /** How long the chip worked on one picture. */
  took(s: number) { if (!this.on || this.rest > 0 || s > .2) return; if (this.G.length > 240) this.G.length = 0; this.G.push(s); }
  /** The view jumps: nobody sees the picture change its size now. */
  cut() { if (this.want) this.resize(this.want); }
  private resize(v: number) { this.want = 0; this.due = 0; this.size = v; this.lay(); this.keep(); this.rest = Math.max(this.rest, .5); this.clear(); }
  /** Once a frame: seconds since the last one, and how many of them were our own work. */
  tick(d: number, own: number) {
    if (!this.on || d > .25) { this.clear(); return; } if (this.rest > 0) { this.rest -= d; return; } if (this.want && (this.due -= d) <= 0) { this.resize(this.want); return; }
    this.t += d; if (d < .12) { this.sum += d; this.busy += own; this.n++; } if (this.t < LOOK || this.n < 12) return;
    const I = this.mean = this.sum / this.n, G = this.G.length >= this.n * .6 ? this.G.sort((a, b) => a - b)[Math.floor(this.G.length * .75)] : 0; this.work = this.busy / this.n; const first = !this.chip && G > 0; if (G) this.chip = this.chip ? this.chip + (G - this.chip) * .6 : G; this.clear(); if (first) { this.trial = null; this.lay(); } if (this.chip && G) this.weigh(I, G); else if (!this.chip) this.judge(I);
  }
  /** The chip has said how long it takes. */
  private weigh(I: number, g: number) {
    if (this.cap && I < this.cap * .88) this.cap = 0; const goal = Math.max(GOAL, this.cap), load = g / goal, late = I > goal * 1.17;
    if (late && load < .7 && this.work < goal * .6) { if ((this.held += LOOK) > 3.5) { this.cap = I; this.held = 0; } return; } // neither the chip nor the game is in a hurry: something else sets the pace
    this.held = 0; if (late && this.work > goal * .8 && load < .8) { if (this.leaner < 2) { this.leaner++; this.thrift(this.leaner); } return; } // our own sums take the time: fewer dots would not help
    if (load > .8) {
      this.calm = 0; if (this.climbed > 0) { this.climbed = 0; this.proved(); this.wait = Math.min(240, this.wait * this.back); } const to = Math.max(this.least, this.size * Math.max(.8, Math.sqrt(.68 / load)));
      if (to < this.size * .985) { if (load > .95) this.resize(to); else if (!this.want || to < this.want) { this.want = to; this.due = this.due > 0 ? this.due : 4; } } else if (load > .92 && this.at < LAST) this.set(Math.max(FULL, this.at) + 1); return;
    }
    if (this.want && this.want < this.size && load < .76) this.want = 0; if (this.climbed > 0 && (this.climbed -= LOOK) <= 0) this.proved(); if (late || load > .5) { this.calm = 0; return; } // a cool phone keeps its speed: more dots only where there is plenty of room
    if ((this.calm += LOOK) < this.wait) return; this.calm = 0; if (this.at > FULL) { this.climbed = 5; this.set(this.at - 1); return; }
    const to = Math.min(this.most, this.size * Math.min(1.12, Math.sqrt(.58 / load))); if (to > this.size * 1.03 && !this.want) { this.want = to; this.due = 12; this.climbed = 18; this.tries++; }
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
  private proved() { if (this.tries && this.top < FULL) { this.tries = 0; this.keep(); } }
  /** How high it may climb. */
  top = 0; thrift: (n: number) => void = () => {};
  private down(from: number, was: number, steps: number) { this.set(this.at + 1); return { from, was, steps }; }
  toString() { const ms = (v: number) => (v * 1000).toFixed(1) + ' ms'; return `${(1 / this.mean).toFixed(0)} pictures a second${this.cap ? ' (held there from outside)' : ''}, each ${this.p.W} x ${this.p.H} on ${this.p.OW} x ${this.p.OH}; ${this.chip ? `graphics ${ms(this.chip)}, ` : ''}game ${ms(this.work)} of ${(1000 * Math.max(GOAL, this.cap)).toFixed(1)}${this.at > FULL ? `, ${this.at - FULL} down` : ''}`; }
}
/** Asks the chip after every picture how long it worked on it. Its answers say when it was done; it began when the picture was sent, or when it was done with the one before. */
export function stopwatch(r: any, say: (s: number) => void) {
  const Q = r.backend?.isWebGPUBackend ? r.backend.device.queue : null; let free = 0, sent = 0, out = 0; if (!Q?.onSubmittedWorkDone) return { begin() {}, end() {} };
  return { begin() { sent = performance.now(); }, end() { if (out > 4) return; out++; const s = sent; Q.onSubmittedWorkDone().then(() => { out--; const n = performance.now(), t = n - Math.max(s, free); free = n; say(t / 1000); }, () => { out--; }); } };
}
