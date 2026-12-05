// The chart a difficulty plays: the singers' notes thinned out for Easy and Normal, with
// double notes on accents in Hard. Arrows follow the melody: each step up the scale moves
// one lane to the right, so runs become rolls and repeated notes become jacks.

import type { SongData } from './compose';

export interface ChartNote {
  t: number;
  lane: number;
  /** sustain length in seconds (0 = a tap) */
  len: number;
  who: 0 | 1;
  hit: boolean;
  missed: boolean;
  /** sustain state */
  holding: boolean;
  held: number;
  dropped: boolean;
  done: boolean;
}

export function buildChart(song: SongData, diff: number): ChartNote[] {
  const out: ChartNote[] = [];
  const minGap = [0.3, 0.11, 0][diff];
  const lastT = [-9, -9];
  const lastLen = [0, 0];
  for (const n of song.notes) {
    const onGrid = diff === 2 || (diff === 1 ? n.stepInBar % 2 === 0 : n.stepInBar % 4 === 0 || n.steps >= 4);
    if (!onGrid) continue;
    if (n.t - lastT[n.who] < Math.max(minGap, lastLen[n.who] > 0 ? lastLen[n.who] + 0.06 : 0)) continue;
    const lane = ((n.idx % 4) + 4) % 4;
    const holdSteps = diff === 0 ? 4 : 3;
    const len = n.steps >= holdSteps ? (n.steps - 0.85) * song.step : 0;
    out.push(mk(n.t, lane, len, n.who));
    lastT[n.who] = n.t;
    lastLen[n.who] = len;
    if (diff === 2 && song.def.chords && n.accent && n.level >= 2) {
      out.push(mk(n.t, (lane + 2) % 4, 0, n.who));
    }
  }
  out.sort((a, b) => a.t - b.t || a.lane - b.lane);
  return out;
}

function mk(t: number, lane: number, len: number, who: 0 | 1): ChartNote {
  return { t, lane, len, who, hit: false, missed: false, holding: false, held: 0, dropped: false, done: false };
}

export function chartStats(chart: ChartNote[]): { player: number; peakNps: number } {
  const p = chart.filter((n) => n.who === 1);
  let peak = 0;
  for (let i = 0, j = 0; i < p.length; i++) {
    while (p[i].t - p[j].t > 1) j++;
    peak = Math.max(peak, i - j + 1);
  }
  return { player: p.length, peakNps: peak };
}
