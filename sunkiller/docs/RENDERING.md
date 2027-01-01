# How the game is lit and drawn

What everything is made of, where the shared rules live, how a new level or a new creature gets all of it without a line of its own, and how a
change is checked. Why it is built this way, and what the big games do: `SHADERS_PLAN.md`.

## The rules

1. **One renderer, one surface.** Everything solid is a `CelMaterial` (`src/render/cel.ts`). There is no special case by level, file name, place
   or camera angle. What differs is said by the material (`kind`, `smooth`, `gloss`, `foliage`, …) or by the mood of the place.
2. **People carry strong lines, scenery calm thin ones.** Light, mist and glow are laid under the ink, never over it (`inkHold`, `clear`).
3. **His light is the only gold.** Places have their own colours; metal on others is iron or old bronze.
4. **At most 16 pictures per surface** (that is all a phone's browser gives), no arrays inside shader functions, no work for things nobody sees.
5. **The full look everywhere.** Settings change how sharp it is, not what is there. A simpler look is a switch the player turns on.

## One picture, step by step (`Stage.render` → `Post.render`)

| Step | What happens | Where |
|---|---|---|
| 1 | Camera, level of detail, the eight point lights that matter most, footprints | `stage.ts`, `world/lod.ts`, `globals.ts` `LightRig` |
| 2 | Shadow maps: `near` (every picture), `stand` (the standing world near by, kept until something changes), `walk` (movers further off, every second picture), `far` (the whole level, kept) | `shade.ts` |
| 3 | The scene, in light that has no upper limit; the fourth channel says what each point belongs to (person, plain thing, building, ground, sky) | `cel.ts`, `kit.ts`, `terrain.ts` |
| 4 | Half size: soft darkness where things touch, short shadows of small things, the shadow of the strongest lamp | `nook.ts` |
| 5 | The mirror picture on water | `water.ts`, `post.ts` |
| 6 | The pen: outlines of scenery with pressure, from depth, lean and belonging | `ink.ts` |
| 7 | A third or a quarter of the size: mist, lit by the sun through the shadow maps, by the open sky and by lamps | `air.ts` |
| 8 | Bent air, glow, lamps in the air, sun streaks, depth of field, motion streaks | `post.ts`, `motion.ts` |
| 9 | Everything together: mist, finest detail, glow, exposure, contrast in stops, split tones, the tone curve, once from light to screen, then vignette, grain, fades | `post.ts` `composite` |

The menus and the display are HTML on top: exposure and glow never touch them. On WebGL2 the same shaders run through three.js's own fallback; there
is no second renderer.

## Light on a surface

* **Key light**: one direction for the whole place (`keyAt`, or the sun itself where it is a thing in the world: `stage.sunAt`). Two tones with a
  narrow edge for people, a wider one that also follows the angle for the world. A thin warm band lies along the edge of the shade (`term`).
* **Light from all around**: sky above, ground below, a brighter side towards the sun and what comes back from the other side (`around`). A map of the
  place (`daylight.ts`), made once while loading, knows how much open sky each cubic metre and a half sees and in which direction, and what colour
  sunlit things near by hand on. Under a roof it is dark, next to a sunlit wall it is warm.
* **Smoothness**: every surface has one number from raw to mirror (`smooth`, a table by picture name for the kit, a value per kind of ground). It decides
  how sharply sky, bright things and the sun lie in it. Wet ground is smoother and darker. Far away fine relief counts as roughness, so nothing glitters.
* **Point lights**: the eight that matter most, plus the lamplight map (`pools.ts`) for lamps that stand still. The strongest throws shadows
  (`LightRig` picks it, fades one out before the next comes in; `core` = what is nearer to the lamp than this throws none).
* **People**: skin with light under it, hair with bands along the strands, cloth with a soft bloom at the edge, metal in bands. They get a softer
  version of every darkness, so that a face is never lost.

## A new level

A level is a `Place` (`src/world/kit.ts`). It inherits everything by being built out of `Batch`, `Terrain`, `Litter`, `Herd` and `CelMaterial`:

```ts
const p = new Place(stage, fx);
p.moods = { day: { ...MOOD0, sky: { ...SKY0, hor: '#3a4468' }, key: '#c4e2e8', keyI: 1.5, up: '#757a9c', down: '#4e3e45' } };
const b = new Batch(p, { skin: { detail: 0.3 } }); b.add('pillar', { x: 4, z: 10 }); b.build();
new Terrain({ x0: -40, z0: -40, x1: 40, z1: 40, step: 1.3, height, color }).build(p.group);
```

That is all: `Batch` and `Terrain` put themselves on the right layers for the shadow maps, `flow.ts` makes the map of open sky while the veil is
still closed (`Game.warm`), and a mood that says nothing about mist, bounce or contrast gets the game's defaults (`stage.ts` `AIR`, `BEAMS`).

| Thing in the scene | How it is marked |
|---|---|
| Stands and never moves | `still(o)` (done by `Batch`, `Terrain`, `Herd`) |
| Stands but bends in the wind | `swaying(o)` |
| Moves | nothing to do; `movers(o)` as well if it should leave motion streaks |
| Moves now and then (gates, stones) | `dozes(o)`: it is counted as standing while it rests |

A person made with `person(who)` or an `Actor` is lit, drawn, shadowed and simplified far away by itself, also when it appears in the middle of play.

## Moods, and who may change the light

`stage.setMood(mood, seconds)` blends the whole light of a place, also half-way between two moods. Order of say: the mood of the place → what an ability or a
fight lays over it → a cutscene's shot (`key`, `side`, `keyMul`, `ambMul`, `fillMul`, `rimMul`). A `Cut` puts everything back in `clean`, whether it
ended, was skipped or was cut off by loading. `G.fogMix`, `keyOverride`, `rimOverride` and `silhouette` are set back in `Game.clear()`.

## Looking inside

Add `&views` to the address, then `__game.stage.view(name)`: `base normals direct indirect shadow occlusion lamps haze gloss emission kinds touch sky bounce`,
`null` for the finished picture.

## Checking a change

| Question | Command |
|---|---|
| Many versions of the light in real moments, seconds each | `node tools/bot/bench.mjs --only p1-village,p0-stair --views`, then `curl 'localhost:5210/shoot?only=p1-village&out=/tmp/a' --data-binary "mood({ amb: 0.5 })"` |
| The same moment before and after, all backends | `node tools/bot/base.mjs <folder> [--only …] [--gl] [--q low]` |
| Does it stand next to AAA pictures? | `python tools/bot/judge/judge.py <pictures>` and then the eye |
| Does it flicker? | a film with `tools/rec.mjs`, then `tools/bot/shimmer.py` |
| Buildings with and without lines | `node tools/bot/views.mjs above` |
| Draw calls and triangles | the `.json` next to each picture of `base.mjs` |

The moments called `held` in `tools/bot/base.json` (the city, the lantern scene) are never used for tuning. They are looked at in the end, to see
whether a change carries over to places nobody tuned it for.
