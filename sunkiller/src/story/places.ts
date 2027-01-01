// Where one can begin again: every chapter that exists, and the places in it, for the list on the title screen.
export interface Spot { /** the chapter's own name for it */ id: string; name: string; line: string; /** how many Lights he knows by then */ lights: number }
export interface Leaf { ch: number; over: string; name: string; at: Spot[] }
export const PLACES: Leaf[] = [
  { ch: 0, over: 'Prologue', name: 'Lastlight', at: [
    { id: 'climb', name: 'The Sunstair', line: '“Are we there yet?”', lights: 0 }, { id: 'bench', name: 'Four beads', line: 'Halfway, and a bench', lights: 0 },
    { id: 'gate', name: 'The First Lantern', line: 'Somebody is still up here', lights: 0 }, { id: 'sun', name: 'The sun', line: 'Close enough to touch', lights: 0 }] },
  { ch: 1, over: 'One', name: 'The Dark Above', at: [
    { id: 'wake', name: 'The field', line: 'Seven years later', lights: 0 }, { id: 'village', name: 'The drowned village', line: 'Something is in the houses', lights: 0 },
    { id: 'road', name: 'The pilgrims’ road', line: 'Four lamps to the ring of stones', lights: 0 }, { id: 'arena', name: 'The Mourner', line: 'A stag the size of a church', lights: 0 }, { id: 'climb', name: 'The ridge', line: 'Up, after the lanterns', lights: 1 }] },
];
export const mark = (ch: number, id: string) => `${ch}.${id}`;
/** everything up to and including a place */
export function upTo(ch: number, id: string): string[] { const out: string[] = []; for (const l of PLACES) { if (l.ch > ch) break; const n = l.ch < ch ? l.at.length - 1 : l.at.findIndex((s) => s.id === id); for (let i = 0; i <= n; i++) out.push(mark(l.ch, l.at[i].id)); } return out; }
