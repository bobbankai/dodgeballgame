# Lanternlight

An original four-lane rhythm duel at a night market, in Babylon.js (WebGPU, with a WebGL 2
fallback). Rook sings against Wick, a living paper lantern, across a three-song week; every
song, beat and voice is synthesised live with WebAudio from seeded compositions.

## Run

- `npm run lanternlight`, then open http://localhost:5175
- `npm run lanternlight:build` writes a static build to `dist-lanternlight/` (relative paths,
  works from any folder or host)
- `?webgl` forces the WebGL 2 renderer; `?bot` starts with botplay on;
  `?song=wildfire&diff=2` goes straight into a song after the title

## Controls

- Keyboard: arrow keys plus WASD (or DFJK in Options); Enter, Esc or P pauses
- Touch: the whole screen is four columns, one per lane (multi-touch, slide between columns);
  the round button top right pauses. Portrait phones play with the lanes centred across the
  width; landscape shows both sides.

## Songs

| Song | BPM | Notes |
| --- | --- | --- |
| Paper Lanterns | 118 | a gentle warm-up |
| Moth to Flame | 146 | syncopation, Wick drains a little health when he sings |
| Wildfire | 184 | 16th streams, jacks and chords on Hard, heavy drain |

Wildfire on Hard is the hardest chart (about 16 notes a second at its peak).
