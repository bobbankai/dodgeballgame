// Turns a song plan into music: bars with chords and energy, and the melody each singer sings.
// The melody is written in 16th-note rhythm patterns ('X' accented note, 'x' note, '-' held,
// '.' rest), its pitches a seeded walk over the chord tones. Rook answers each of Wick's
// phrases with the same rhythm, moved up the scale, so the two halves rhyme.

import type { SectionKind, SongDef } from './songs';

export interface VNote {
  t: number;
  /** length in seconds of the sung note */
  len: number;
  steps: number;
  /** 16th index inside its bar */
  stepInBar: number;
  midi: number;
  /** scale index, which also picks the arrow */
  idx: number;
  who: 0 | 1;
  accent: boolean;
  vowel: number;
  level: number;
}

export interface BarInfo {
  t: number;
  kind: SectionKind;
  energy: number;
  chord: number;
  firstOfSection: boolean;
  lastOfSection: boolean;
  section: number;
}

export interface SectionInfo { kind: SectionKind; t0: number; t1: number; level: number }

export interface SongData {
  def: SongDef;
  beat: number;
  step: number;
  bar: number;
  bars: BarInfo[];
  notes: VNote[];
  sections: SectionInfo[];
  duration: number;
}

const RHYTHMS: string[][] = [
  ['X---x---x---x---', 'X-------x---x---', 'X---..x-x-------', 'X-x-x---x---x---', 'x---X---x-x-x---'],
  ['X-x-x-x-x---x-x-', 'X.x.x...x.x.x---', 'x-x-X-x-x.x.x-x-', 'X..x..x.x-x-x---', 'X-x.x-x.X-x-x---'],
  ['X.xxx.x.X.x.xx.x', 'x.x.xxx.X.xxx.x.', 'Xxx.x.x.Xxx.x---', 'x.xxx.xxx.x.X---', 'X.x.xxxxX.x.x.x.'],
  ['XxxxXxx.XxxxX---', 'xxxxxxxxX.x.xxxx', 'Xx.xXx.xXxxxxxxx', 'XxxxxxxxXxxx.xxx', 'X.xxXxxxX.xxXxxx'],
];
const CADENCE = ['X---x---X-------', 'X-x-x-x-X-------', 'X.xxX.xxX-------', 'XxxxXxxxX-------'];

for (const set of [...RHYTHMS, CADENCE]) for (const r of set) if (r.length !== 16) throw new Error(`rhythm ${r}`);

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const IDX_MIN = 0;
export const IDX_MAX = 10;

export function idxToMidi(def: SongDef, idx: number, octaveShift = 0): number {
  const n = def.scale.length;
  const oct = Math.floor(idx / n);
  const deg = ((idx % n) + n) % n;
  return def.root + oct * 12 + def.scale[deg] + octaveShift * 12;
}

/** chord tones of a scale-degree triad, as scale indices inside [IDX_MIN, IDX_MAX] */
function chordTones(deg: number): number[] {
  const out: number[] = [];
  for (let i = IDX_MIN; i <= IDX_MAX; i++) {
    const d = ((i - deg) % 7 + 7) % 7;
    if (d === 0 || d === 2 || d === 4) out.push(i);
  }
  return out;
}

function nearest(list: number[], v: number): number {
  let best = list[0];
  for (const x of list) if (Math.abs(x - v) < Math.abs(best - v)) best = x;
  return best;
}

interface PhraseNote { bar: number; step: number; steps: number; accent: boolean; idx: number }

/** Rhythm and pitches for one phrase of `bars` bars at an intensity level. */
function writePhrase(r: () => number, level: number, bars: number, chords: number[], start: number): PhraseNote[] {
  const pick = <T>(a: T[]): T => a[Math.floor(r() * a.length)];
  const set = RHYTHMS[level];
  const a = pick(set);
  let b = pick(set);
  if (b === a) b = set[(set.indexOf(a) + 1) % set.length];
  const shape = bars >= 4 ? [a, b, a, CADENCE[level]] : bars === 2 ? [a, CADENCE[level]] : [CADENCE[level]];
  while (shape.length < bars) shape.unshift(a);

  const notes: PhraseNote[] = [];
  let cur = start;
  const memory = new Map<string, number[]>();
  for (let bar = 0; bar < bars; bar++) {
    const pat = shape[bar];
    const tones = chordTones(chords[bar]);
    const remembered = memory.get(pat);
    const offsets: number[] = [];
    let first = -1;
    for (let s = 0; s < 16; s++) {
      const ch = pat[s];
      if (ch !== 'x' && ch !== 'X') continue;
      let steps = 1;
      while (s + steps < 16 && pat[s + steps] === '-') steps++;
      const accent = ch === 'X';
      const k = offsets.length;
      if (remembered && k < remembered.length) {
        if (k === 0) { cur = nearest(tones, cur); first = cur; } else cur = first + remembered[k];
      } else if (k === 0 || accent) {
        cur = nearest(tones, cur + Math.round((r() - 0.5) * 4));
        if (k === 0) first = cur;
      } else {
        const moves = [-1, -1, 1, 1, 2, -2, 0, 3, -3, 1, -1];
        cur += pick(moves);
      }
      if (cur < IDX_MIN) cur = IDX_MIN + (IDX_MIN - cur);
      if (cur > IDX_MAX) cur = IDX_MAX - (cur - IDX_MAX);
      offsets.push(cur - (first < 0 ? cur : first));
      notes.push({ bar, step: s, steps, accent, idx: cur });
    }
    if (!remembered) memory.set(pat, offsets);
  }
  // land the phrase on the chord's root
  const last = notes[notes.length - 1];
  if (last) {
    const deg = chords[bars - 1];
    const roots: number[] = [];
    for (let i = IDX_MIN; i <= IDX_MAX; i++) if (((i - deg) % 7 + 7) % 7 === 0) roots.push(i);
    last.idx = nearest(roots, last.idx);
  }
  return notes;
}

export function compose(def: SongDef): SongData {
  const beat = 60 / def.bpm;
  const step = beat / 4;
  const barDur = beat * 4;
  const r = rng(def.seed);
  const bars: BarInfo[] = [];
  const notes: VNote[] = [];
  const sections: SectionInfo[] = [];
  let barIndex = 0;
  let lastOpp: { notes: PhraseNote[]; bars: number; level: number } | null = null;
  let walk = 4;

  def.plan.forEach(([kind, n, level], si) => {
    const chords: number[] = [];
    const t0 = barIndex * barDur;
    for (let i = 0; i < n; i++) {
      const chord = def.progression[(barIndex + i) % def.progression.length];
      chords.push(chord);
      bars.push({
        t: (barIndex + i) * barDur, kind, energy: level, chord,
        firstOfSection: i === 0, lastOfSection: i === n - 1, section: si,
      });
    }
    sections.push({ kind, t0, t1: t0 + n * barDur, level });

    const emit = (phrase: PhraseNote[], who: 0 | 1, shift: number) => {
      for (const p of phrase) {
        const idx = Math.max(IDX_MIN, Math.min(IDX_MAX + 2, p.idx + shift));
        const t = (barIndex + p.bar) * barDur + p.step * step;
        notes.push({
          t, len: p.steps * step, steps: p.steps, stepInBar: p.step,
          midi: idxToMidi(def, idx, who === 0 ? -1 : 0),
          idx, who, accent: p.accent, vowel: (idx + p.step) % 5, level,
        });
      }
    };

    if (kind === 'opp') {
      const phrase = writePhrase(r, level, n, chords, walk);
      walk = phrase.length ? phrase[phrase.length - 1].idx : walk;
      emit(phrase, 0, 0);
      lastOpp = { notes: phrase, bars: n, level };
    } else if (kind === 'player') {
      const prev = lastOpp as { notes: PhraseNote[]; bars: number; level: number } | null;
      if (prev && prev.bars === n && prev.level === level) {
        // answer: same rhythm, moved up the scale (or down, if that would leave the range)
        const hi = Math.max(...prev.notes.map((p) => p.idx));
        const shift = hi + 2 <= IDX_MAX ? 2 : hi + 1 <= IDX_MAX ? 1 : -1;
        emit(prev.notes, 1, shift);
      } else {
        emit(writePhrase(r, level, n, chords, walk), 1, 0);
      }
      lastOpp = null;
    } else if (kind === 'both') {
      const phrase = writePhrase(r, level, n, chords, walk);
      emit(phrase, 0, 0);
      emit(phrase, 1, 2);
    }
    barIndex += n;
  });

  notes.sort((a, b) => a.t - b.t || a.who - b.who);
  return { def, beat, step, bar: barDur, bars, notes, sections, duration: barIndex * barDur };
}
