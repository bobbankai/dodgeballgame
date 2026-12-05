// The three songs of the Night Market week, all original. Each song is a plan of sections:
// the rival (Wick) sings a phrase, the player (Rook) answers it, and the music is composed
// from that plan by compose.ts with a fixed seed, so it is the same every time.

export type SectionKind = 'intro' | 'opp' | 'player' | 'both' | 'outro';
/** [who sings, bars, intensity 0-3] */
export type PlanStep = [SectionKind, number, number];

export interface SongDef {
  id: string;
  name: string;
  bpm: number;
  /** MIDI note of the key's tonic (Rook's register; Wick sings an octave below) */
  root: number;
  scale: number[];
  /** chord per bar, as scale degrees, looped */
  progression: number[];
  seed: number;
  /** scroll speed per difficulty */
  speed: [number, number, number];
  /** health Wick drains per note he sings, per difficulty */
  drain: [number, number, number];
  /** double notes on accents in hard mode */
  chords: boolean;
  plan: PlanStep[];
  blurb: string;
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];

export const SONGS: SongDef[] = [
  {
    id: 'paper-lanterns',
    name: 'Paper Lanterns',
    bpm: 118,
    root: 57,
    scale: MINOR,
    progression: [0, 5, 2, 6],
    seed: 1207,
    speed: [1.6, 2.0, 2.4],
    drain: [0, 0, 0],
    chords: false,
    blurb: 'An easy sway under the lantern strings.',
    plan: [
      ['intro', 4, 0],
      ['opp', 4, 0], ['player', 4, 0],
      ['opp', 4, 1], ['player', 4, 1],
      ['opp', 4, 0], ['player', 4, 0],
      ['opp', 4, 1], ['player', 4, 1],
      ['opp', 2, 1], ['player', 2, 1], ['opp', 2, 2], ['player', 2, 2],
      ['outro', 2, 0],
    ],
  },
  {
    id: 'moth-to-flame',
    name: 'Moth to Flame',
    bpm: 146,
    root: 62,
    scale: MINOR,
    progression: [0, 3, 5, 4],
    seed: 5521,
    speed: [1.9, 2.4, 2.9],
    drain: [0, 0.004, 0.008],
    chords: false,
    blurb: 'Wick stops being polite.',
    plan: [
      ['intro', 4, 1],
      ['opp', 4, 1], ['player', 4, 1],
      ['opp', 4, 2], ['player', 4, 2],
      ['opp', 4, 1], ['player', 4, 1],
      ['opp', 4, 2], ['player', 4, 2],
      ['opp', 2, 2], ['player', 2, 2], ['opp', 2, 2], ['player', 2, 2],
      ['opp', 4, 2], ['player', 4, 2],
      ['both', 4, 2],
      ['outro', 2, 1],
    ],
  },
  {
    id: 'wildfire',
    name: 'Wildfire',
    bpm: 184,
    root: 64,
    scale: MINOR,
    progression: [0, 5, 6, 4],
    seed: 9013,
    speed: [2.2, 2.8, 3.3],
    drain: [0.004, 0.008, 0.014],
    chords: true,
    blurb: 'Every lantern on the street burns for this one.',
    plan: [
      ['intro', 4, 2],
      ['opp', 4, 2], ['player', 4, 2],
      ['opp', 4, 3], ['player', 4, 3],
      ['opp', 4, 2], ['player', 4, 2],
      ['opp', 4, 3], ['player', 4, 3],
      ['opp', 4, 3], ['player', 4, 3],
      ['opp', 2, 3], ['player', 2, 3], ['opp', 2, 3], ['player', 2, 3], ['opp', 2, 3], ['player', 2, 3],
      ['both', 4, 3], ['both', 4, 3],
      ['outro', 2, 2],
    ],
  },
];

/** The title-screen loop and the game-over loop use the same composer with no singing. */
export const MENU_SONG: SongDef = {
  id: 'menu', name: 'Night Market', bpm: 102, root: 57, scale: MINOR, progression: [0, 5, 2, 6], seed: 3,
  speed: [1, 1, 1], drain: [0, 0, 0], chords: false, blurb: '', plan: [['intro', 4, 0], ['intro', 4, 1]],
};
export const GAMEOVER_SONG: SongDef = {
  id: 'gameover', name: 'Snuffed', bpm: 72, root: 52, scale: MINOR, progression: [0, 5, 3, 4], seed: 4,
  speed: [1, 1, 1], drain: [0, 0, 0], chords: false, blurb: '', plan: [['outro', 4, 0]],
};

export const DIFFICULTIES = ['Easy', 'Normal', 'Hard'] as const;

export interface Dialogue { who: 'wick' | 'rook' | 'moth'; text: string }

/** Story-mode lines before each song, and after the last. */
export const STORY: Record<string, Dialogue[]> = {
  'paper-lanterns': [
    { who: 'wick', text: 'A latecomer. The market closes when the last lantern goes out, little one.' },
    { who: 'rook', text: "I'm not here to shop. I'm here for the stage." },
    { who: 'wick', text: 'Nobody sings on my street without trading verses with me first.' },
    { who: 'moth', text: '(Moth flutters onto the speaker, very excited.)' },
    { who: 'rook', text: "Then let's trade." },
  ],
  'moth-to-flame': [
    { who: 'wick', text: 'Hm. You kept the beat. Most lose it by the second chorus.' },
    { who: 'rook', text: "Most aren't me." },
    { who: 'wick', text: 'Then keep up while I stop being polite.' },
  ],
  wildfire: [
    { who: 'wick', text: 'Enough warming up. Every lantern on this street burns for this song.' },
    { who: 'wick', text: 'Miss a beat and you are snuffed out.' },
    { who: 'rook', text: 'Light it up.' },
  ],
  ending: [
    { who: 'wick', text: '...The flame likes you.' },
    { who: 'wick', text: 'Come back tomorrow night, singer. The stage is yours.' },
    { who: 'moth', text: '(Moth does a little victory loop around the lanterns.)' },
  ],
};
