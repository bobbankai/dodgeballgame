// The opening: a film shot in the game's own world (tools/opening) and cut to its own song. It lies on top of the game like a sheet of paper, and nothing ever
// waits for it: where it cannot come in time, or will not play, the story simply goes on.
import type { Game, Song } from '../game/game'; import { grab } from '../core/net';
export const reel = () => innerWidth < innerHeight ? 'film/opening_up.mp4' : 'film/opening.mp4';
export class Film {
  private v = document.createElement('video'); private url = ''; private of = ''; private got: Promise<boolean> | null = null; on = false;
  constructor(private g: Game) { const v = this.v; v.id = 'film'; v.muted = v.defaultMuted = v.playsInline = true; for (const a of ['muted', 'playsinline', 'disablepictureinpicture', 'disableremoteplayback', 'aria-hidden']) v.setAttribute(a, a === 'aria-hidden' ? 'true' : ''); v.preload = 'auto'; }
  /** To be called in the tap that begins it all: a phone that saves its battery lets a film run by itself only if it was once asked to by a finger. */
  touch() { try { if (!this.on) this.v.load(); } catch { /* then it may refuse later, and is left out */ } }
  /** Fetch it, for the way this screen is held just now. */
  ready() { const n = reel(); if (this.of !== n || !this.got) { this.of = n; this.got = grab(n, true).then(b => { if (this.of !== n) return false; URL.revokeObjectURL(this.url); this.url = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); return true; }, () => { if (this.of === n) this.got = null; return false; }); } return this.got; }
  /** Shows it from the first picture to the last, or until `over()`. It is given `patience` seconds to arrive. Says whether it was seen. */
  async show(over: () => boolean, patience = 5): Promise<boolean> {
    const g = this.g, v = this.v, ep = g.epoch, gone = () => over() || ep !== g.epoch; if (this.on) return false; let has: boolean | null = null, song: Song | null = null as Song | null; void this.ready().then(k => { has = k; }); void g.audio.reel?.('opening').then(s => { song = s; });
    g.loads++; /* the sign that something is on its way */ try { await g.until(() => has !== null || gone(), patience); } finally { g.loads--; } if (!this.url || gone()) return false; /* (turned at the last moment, and only the other one is here? Then that one) */ this.on = true; let far = -1, still = 0, seen = false, end = false; const g0 = g.asleep;
    const step = (_: number, r: number) => {
      const t = v.currentTime; if (document.hidden) { still = 0; return; } if (v.ended || v.error || seen && v.duration - t < .03) { end = true; return; } if (v.paused && still > .3) void v.play().catch(() => 0);
      if (t > far + .001) { far = t; still = 0; if (t > .01) { if (!seen) { seen = true; v.classList.add('on'); } song?.to(t); } } else if ((still += r) > .35) { song?.hush(); if (still > (seen ? 5 : 3.5)) end = true; /* it hangs: enough */ }
    };
    try { v.src = this.url; v.classList.remove('on'); document.body.insertBefore(v, document.querySelector('#ui')); g.ticks.push(step); void v.play().catch(() => 0); g.asleep = true; await g.until(() => end || gone(), 90); return seen; }
    finally { g.untick(step); g.asleep = g0; this.on = false; song?.hush(.25); v.classList.remove('on'); const u = this.url; this.url = ''; this.got = null; setTimeout(() => { if (this.on) return; v.pause(); v.remove(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }, 260); }
  }
}
