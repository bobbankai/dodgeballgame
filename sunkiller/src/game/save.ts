// Progress that survives leaving: closing the tab, the phone killing the app, a crash, a flat battery, another device.
//  - on this device: at every checkpoint, every few seconds of play, and the instant the page is hidden or closed
//  - a second copy on this device, in case the first is ever damaged
//  - when the page is hosted on claude.ai: in the player's own private storage there, so it follows them to other devices
import type { Run, SaveData, Settings } from './types';
import { upTo } from '../story/places';

const KEY = 'sunkiller.save', BAK = KEY + '.bak', EVERY = 3, CLOUD_EVERY = 45;
export const SETTINGS: Settings = { quality: 'auto', lighter: false, master: 1, music: 0.8, voice: 1, sfx: 0.9, subs: true, shake: 1, sens: 1, invert: false, rumble: true, blur: true, difficulty: 'normal' };
export const blank = (settings: Settings = { ...SETTINGS }): SaveData => ({ v: 1, chapter: 0, point: '', lights: 0, beads: '', seen: [], far: [], endings: [], settings, run: null, stamp: 0, time: 0 });

const num = (x: any, d: number, lo = -1e6, hi = 1e6) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d), str = (x: any, d = '') => (typeof x === 'string' ? x.slice(0, 64) : d), list = (x: any): string[] => (Array.isArray(x) ? [...new Set(x.filter((e) => typeof e === 'string').map((e) => e.slice(0, 64)))].slice(0, 400) : []);
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];
/** anything read back is checked field by field: a damaged or older save may lose a detail but never stops the game */
export function clean(x: any): SaveData | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null; const s: any = { ...SETTINGS }, o = x.settings ?? {};
  for (const k in SETTINGS) { const d = (SETTINGS as any)[k]; if (typeof d === 'number') s[k] = num(o[k], d, 0, 3); else if (typeof d === 'boolean') { if (typeof o[k] === 'boolean') s[k] = o[k]; } else if (typeof o[k] === 'string') s[k] = o[k]; }
  if (!['auto', 'ultra', 'high', 'medium', 'low'].includes(s.quality)) s.quality = 'auto'; s.lighter = s.lighter === true; if (s.difficulty !== 'story') s.difficulty = 'normal';
  const r = x.run, at = r?.at, run: Run | null = Array.isArray(at) && at.length === 4 && at.every((e: any) => Number.isFinite(e)) ? { at: at as Run['at'], hp: num(r.hp, 1, 0.05, 1e4), light: num(r.light, 0, 0, 3), lamps: list(r.lamps), done: list(r.done) } : null;
  const ch = Math.round(num(x.chapter, 0, 0, 20)), pt = str(x.point);
  return { v: 1, chapter: ch, point: pt, lights: Math.round(num(x.lights, 0, 0, 3)), beads: str(x.beads), seen: list(x.seen), far: pt ? union(list(x.far), upTo(ch, pt)) : list(x.far), endings: list(x.endings), settings: s, run, stamp: num(x.stamp, 0, 0, 1e15), time: num(x.time, 0, 0, 1e9) };
}

export class Saves {
  data: SaveData; /** the game says where he is right now; null when there is nothing worth keeping (a cutscene, the title) */ live?: () => Run | null;
  /** a later save from another device arrived while the title was up */ onNewer?: () => void; /** false while playing: what is on screen wins */ idle = true;
  /** settles once the account has answered, or after a few seconds without an answer */ ready: Promise<void>; private settle!: () => void;
  private local = true; private had = false; private doc: any = null; private heard = false; private busy = false; private again = false; private due = 0; private slow = 1; private t = 0; private sent = '';
  constructor() {
    let a: SaveData | null = null; try { a = this.read(KEY) ?? this.read(BAK); localStorage.setItem(KEY + '.try', '1'); localStorage.removeItem(KEY + '.try'); } catch { this.local = false; } this.had = !!a; this.data = a ?? blank(); this.ready = new Promise((r) => { this.settle = r; });
    // leaving: phones only promise the first of these, desktops all of them
    const go = () => this.leave(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') go(); }); for (const e of ['pagehide', 'beforeunload']) addEventListener(e, go); document.addEventListener('freeze', go);
    setTimeout(this.settle, 5000); void this.account();
  }
  /** something to continue */ get has() { return this.data.point !== ''; }
  /** where progress is being kept, for the menu to be honest about it */ get where(): 'both' | 'device' | 'account' | 'none' { const c = !!this.doc && this.heard; return this.local ? (c ? 'both' : 'device') : c ? 'account' : 'none'; }
  private read(k: string) { const s = localStorage.getItem(k); if (!s) return null; try { return clean(JSON.parse(s)); } catch { return null; } }
  private write() { if (!this.local) return; try { const old = localStorage.getItem(KEY), s = JSON.stringify(this.data); if (old === s) return; if (old && clean(JSON.parse(old))) localStorage.setItem(BAK, old); localStorage.setItem(KEY, s); } catch { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { this.local = false; } } }
  /** a checkpoint, a setting, an ending: anything worth keeping. Written at once */
  mark(p: Partial<SaveData>) { Object.assign(this.data, p); if (p.point) this.data.far = union(this.data.far, upTo(this.data.chapter, p.point)); if (p.point !== undefined && p.run === undefined) this.data.run = null; this.data.stamp = Date.now(); this.write(); this.push(1.5); }
  seen(id: string) { if (!this.data.seen.includes(id)) this.mark({ seen: [...this.data.seen, id] }); }
  ending(id: string) { this.mark({ endings: union(this.data.endings, [id]) }); }
  /** a new game keeps the settings, the cutscenes seen and the endings found */
  fresh() { const { settings, seen, far, endings } = this.data; this.data = { ...blank(settings), seen, far, endings, stamp: Date.now() }; this.write(); this.push(1.5); }
  private capture() { const r = this.live?.(); if (!r) return false; const o = this.data.run, same = !!o && Math.hypot(o.at[0] - r.at[0], o.at[1] - r.at[1], o.at[2] - r.at[2]) < 0.05 && o.hp === r.hp && o.light === r.light && o.lamps.length === r.lamps.length && o.done.length === r.done.length; if (same) return false; this.data.run = { ...r, at: r.at.map((e) => Math.round(e * 100) / 100) as Run['at'] }; this.data.stamp = Date.now(); return true; }
  /** every frame of play, in real seconds */
  tick(dt: number) { this.data.time += dt; this.t += dt; if (this.t < EVERY) return; this.t = 0; if (this.capture()) { this.write(); this.push(CLOUD_EVERY); } }
  /** the page may never run again after this */
  leave() { this.capture(); this.write(); if (this.due) this.push(0); }

  // ── the player's own storage on the host ──
  private async account() {
    try {
      const use = (window as any).claude?.use; if (!use) { this.settle(); return; } const [db, user] = await Promise.all([use('db'), use('user')]), id = await user?.id?.(); if (!db || !id) { this.settle(); return; }
      this.doc = db.doc(`data/users/${id}/save`); this.doc.onSnapshot((s: any) => { if (s.metadata?.fromCache || s.metadata?.hasPendingWrites) return; const first = !this.heard; this.heard = true; if (s.exists) this.meet(clean(s.data())); else if (this.data.stamp) this.push(0); if (first) this.settle(); }, () => { this.doc = null; this.settle(); });
    } catch { this.doc = null; this.settle(); }
  }
  /** two saves meet: the later one goes on; scenes seen and endings found are never lost */
  private meet(o: SaveData | null) {
    if (!o) return; const d = this.data, seen = union(d.seen, o.seen), far = union(d.far, o.far), endings = union(d.endings, o.endings), more = seen.length > o.seen.length || far.length > o.far.length || endings.length > o.endings.length;
    if (o.stamp > d.stamp && this.idle) { this.data = { ...o, seen, far, endings, settings: this.had ? d.settings : { ...o.settings, quality: d.settings.quality, lighter: d.settings.lighter } /* how good a picture this device can draw is its own business */ }; this.had = true; this.write(); this.onNewer?.(); if (more) this.push(1.5); }
    else { d.seen = seen; d.far = far; d.endings = endings; if (d.stamp > o.stamp || more) this.push(1.5); }
  }
  /** one write at a time, the newest state, and never before the account has told us what it already holds */
  private push(inS: number) {
    if (!this.doc) return; const at = performance.now() + inS * 1000 * this.slow; if (!this.due || at < this.due) { this.due = at; if (inS > 0) setTimeout(() => { if (this.due && performance.now() >= this.due - 20) void this.send(); }, inS * 1000 * this.slow); else void this.send(); }
  }
  private async send() {
    if (!this.doc || !this.heard) return; if (this.busy) { this.again = true; return; } const s = JSON.stringify(this.data); if (s === this.sent) { this.due = 0; return; } this.busy = true; this.due = 0;
    try { await this.doc.set(JSON.parse(s)); this.sent = s; this.slow = 1; } catch (e: any) { const c = e?.code; if (c === 'unavailable' || c === 'resource_exhausted') { this.slow = Math.min(8, this.slow * 2); this.busy = false; this.push(4 + Math.random() * 4); } else this.doc = null; }
    this.busy = false; if (this.again) { this.again = false; void this.send(); }
  }
}
