# The Boy Who Killed the Sun

A stylised dark-fantasy action-adventure in three.js with WebGPU (WebGL2 as the fallback). It is a game of its own: the two other games in this
repository (`../src` and `../emberfall`) are not part of it and are never touched from here. Story, cast and chapters: `docs/DESIGN.md`. How the
code is put together: `docs/ARCHITECTURE.md`. Who made what: `docs/CREDITS.md` (the same list is in `src/ui/credits.ts`; change both).

## Rules from the person this game is made for

1. **Everything is compared with AAA games before it counts as done**, not only the light and shaders: animation, cutscenes, fights, effects,
   people and faces, creatures, places, materials, sound and music, menus, controls. Put our picture, film or number next to theirs, look for what
   theirs does better, and fix that. What does not hold up is reworked or thrown out. Nobody writes "AAA" on something that has not been compared.
2. **Quality before quantity.** Smooth and human, never stiff or choppy. Take the time it needs; code length is no limit.
3. **Phones get the full look.** Speed comes from smarter work, not from taking things away. A lighter picture exists only as a switch in the
   settings, and it is off until the player turns it on.
4. **The drawn lines stay alive.** New light, mist or glow must never drown them; people carry strong lines, scenery calm thin ones, and lines are
   not all equally thick.
5. **Research first** when something new is built, and say honestly what was measured, what was only looked at, and what could not be tested.
   Never invent frame rates, test results or an AAA rating.
6. Protect what works: controls, saves, animations and effects that already passed.

## How things are compared (tools/bot)

| What | With what | Tool |
|---|---|---|
| Films of cutscenes, fights and play | the same measurements on professional 3D action films | `check.mjs`, `gate.py`, `gauge.py` |
| Pictures: light, shadow, air, materials, detail, colour | screenshots of AAA, middle and cheap games | the picture judge, `picture.py`, `rich.py` |
| The same moment before and after a change | our own earlier pictures | `base.mjs` with `base.json` |
| Flicker while the camera moves | below 1% of the picture | `shimmer.py` |
| Scenery in front of a cutscene's camera | must be free | `clear.mjs` |
| Places from fixed spots, with and without lines | must be better with lines | `views.mjs` |
| Effects from several sides, ten marks each | the same effects in AAA fights | `tools/fx/judge.mjs`, `board.py` |

A number never decides alone: every result is also looked at, next to the best example there is. The reserved moments in `base.json` (`held`) are
never used for tuning; they show at the end whether a change carries over to places nobody tuned it for.

## Run

- `npm install`, `npm run dev` (http://localhost:5199), `npx tsc --noEmit -p .`, `npx vite build` (into `dist/`).
- Address options: `?at=<chapter>.<point>` starts there, `?q=low|medium|high|ultra`, `?gl` forces WebGL2, `?views` adds the development views of
  the light, `?test` is the mode for scripts (`__game`, `__step`, `__photo`, `__film`; nothing moves by itself).
