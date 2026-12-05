// Song position for visuals and judging. The audio clock moves in coarse steps, so this
// interpolates it with performance.now(), compensates for output latency (we judge against
// what the player hears) and the player's offset, and never runs backwards.

import type { Sequencer } from './sequencer';
import { options } from '../save';

export class Conductor {
  private last = -Infinity;

  constructor(private readonly seq: Sequencer) {}

  reset(): void { this.last = -Infinity; }

  private clock(): number {
    const ctx = this.seq.synth.ctx;
    if (ctx.state === 'running' && typeof ctx.getOutputTimestamp === 'function') {
      const ts = ctx.getOutputTimestamp();
      if (ts.contextTime && ts.performanceTime) {
        const t = ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
        // guard against browsers that report a stale stamp
        if (Math.abs(t - ctx.currentTime) < 0.25) return t;
      }
    }
    const lat = (ctx as AudioContext & { outputLatency?: number }).outputLatency || ctx.baseLatency || 0;
    return ctx.currentTime - lat;
  }

  /** current song time in seconds */
  now(): number {
    let t = this.clock() - this.seq.start - options.offset / 1000;
    if (t < this.last && this.last - t < 0.08) t = this.last;
    this.last = t;
    return t;
  }

  /** song time at which an input event (by its DOM timeStamp) happened: on a slow phone the
   *  event can wait a frame or more before it is handled, and the player is judged by the touch */
  at(eventStamp: number): number {
    const age = (performance.now() - eventStamp) / 1000;
    return this.now() - (age > 0 && age < 0.3 ? age : 0);
  }
}
