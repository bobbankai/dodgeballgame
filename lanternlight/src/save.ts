// Options and best scores, kept in localStorage (which may be missing or throw: everything falls back to defaults).

export type KeySet = 'wasd' | 'dfjk';
export type Quality = 'high' | 'low';

export interface Options {
  downscroll: boolean;
  middlescroll: boolean;
  ghostTapping: boolean;
  /** 0 = use the song's own speed */
  scrollSpeed: number;
  /** milliseconds, positive = notes later */
  offset: number;
  keys: KeySet;
  musicVolume: number;
  sfxVolume: number;
  showHitbox: boolean;
  quality: Quality;
  flashing: boolean;
}

export const DEFAULTS: Options = {
  downscroll: false,
  middlescroll: false,
  ghostTapping: true,
  scrollSpeed: 0,
  offset: 0,
  keys: 'wasd',
  musicVolume: 0.8,
  sfxVolume: 0.7,
  showHitbox: true,
  quality: 'high',
  flashing: true,
};

export interface Best { score: number; accuracy: number; fc: boolean }

const KEY = 'lanternlight.v1';

interface SaveData { options: Options; best: Record<string, Best>; weekBest: Record<string, number> }

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<SaveData>;
      return { options: { ...DEFAULTS, ...(d.options ?? {}) }, best: d.best ?? {}, weekBest: d.weekBest ?? {} };
    }
  } catch { /* private mode or blocked storage */ }
  return { options: { ...DEFAULTS }, best: {}, weekBest: {} };
}

const data = load();

function persist(): void {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
}

export const options: Options = data.options;
export function saveOptions(): void { persist(); }

export function bestFor(song: string, diff: number): Best | undefined { return data.best[`${song}:${diff}`]; }
export function recordBest(song: string, diff: number, b: Best): boolean {
  const k = `${song}:${diff}`;
  const old = data.best[k];
  if (!old || b.score > old.score) { data.best[k] = b; persist(); return true; }
  return false;
}
export function weekBest(diff: number): number { return data.weekBest[String(diff)] ?? 0; }
export function recordWeek(diff: number, score: number): void {
  if (score > weekBest(diff)) { data.weekBest[String(diff)] = score; persist(); }
}
export function resetScores(): void { data.best = {}; data.weekBest = {}; persist(); }
