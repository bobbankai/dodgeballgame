# How it is built, and the rules that keep it working

For whoever changes it next. The story and look are in `DESIGN.md`. Everything in `public/` is generated: change the
tool, not the file.

## The picture

A frame (`render/pipeline.ts`): sun shadows, mirror (water, puddles), the main pass (lit and fogged colour, plus normal,
kind and 1/depth in `gbuf.ts`), occlusion and lit air at half size, `resolve` (occlusion, worn edges, ink lines, rim
light), effects, bloom, focus, local exposure, `finish` (tone, grade), then `smooth` and a sharp enlargement (`upscale.ts`).

- **Detail must read.** The picture is held to measured targets, in 8-bit luma: darkest twentieth 17 to 36, middle 49 to
  112, brightest twentieth 167 to 228. `tools/check/view.cjs` photographs places and prints these three numbers. When a
  place looks flat, look at its mood in `world/moods.ts` (`grade.mid`, `con`, `detail`, `shadows`, `highs`, and the haze)
  before touching shaders. `punch` in `finish` is a local contrast that leaves skin alone.
- The samples of a pixel are merged after their brightness is squeezed (`resolve`), so one glowing sample cannot make stairs.
- **Surfaces** (`paint.ts`): twenty painted layers in two texture arrays. The order must be the same in `tools/env/textures.py`,
  `tools/env/geo.py` (`LY`) and `paint.ts` (`LAYERS`). three.js shares vertex attributes by *name*, so a packed fourth
  number needs `packed()`, which gives it a name of its own. Without it every wall once wore the plain cloth sheet.
- **Characters** (`toon.ts`): two drawn tones with a coloured edge, painted relief for cloth and hair, an ink shell.
- **Light** (`lit.ts`): one model for everything. Lamps are baked per vertex; the nearest few are live. Flashes pass a knee, so
  a bolt never bleaches snow or cloth.
- **Grass** (`grass.ts`): single blades near the eye, tufts beyond. **Puddles and water** (`mirrored`, `rainRipple`).
- **Things in the way**: `inSight()` dithers whatever stands between the eye and the hero. Giants use `cu.big`; roofs,
  awnings, banners and lanterns (chunk group `over`) use `paintMaterial(true)`.
- Surface shaders end in `sane()`: one NaN pixel otherwise blooms into a coloured blot.

### Quality and speed

`QUALITY` in `pipeline.ts` has four tiers. Phones start on `medium`. `render/governor.ts` then steps the size of the picture,
mirror, far shadow, air and grass up or down. **Every step down is a trial, kept only if frames really came faster**: a
phone in Low Power Mode, or a page inside another page, is held to 30 frames a second whatever is drawn, and reading that as
"too slow" once cut the picture to half its size. Meshes that never move and are far away go on `STILL_LAYER`, so the wide
shadow is redrawn only now and then.

WebGPU is used where it is sound. Safari before 26.4 drops whole WebGPU frames (WebKit 301627), so it gets WebGL 2, which looks
the same (`old()` in `main.ts`). `?gl` and `?gpu` force one; so does the setting "Drawn with".

### Memory (phones close a page that takes too much)

`render/keep.ts`: three.js remembers every mesh it ever drew.
- `forget(o)` when something leaves for good. `geometry.dispose()` alone is not enough.
- `handOver(texture)` drops the decoded pixels once the graphics chip has them.
- `shared(material)` and `keepShaders()` keep shaders alive when their last wearer leaves, so they are not built again.
- Bodies are reused: `figure(name)` borrows one, `fig.free()` gives it back. `SIZES` in `figure.ts` sets how large a
  character's sheets are per tier and how many MB of idle characters are kept.

## Scenes and cancelling

Story code is plain `async` code on game time (`g.wait`, `g.until`, `stage.*`). A player can leave or restart at any instant, so:
- `g.cancel()` ends all waits with `Cancelled` and starts a new *epoch*. **Anything loaded inside a scene goes through
  `g.live(promise, drop)`** (`stage.bring`, `g.spawn`, `g.enter` and duels already do). A script whose scene was left
  while it was loading stops there instead of carrying on in the wrong place.
- Something done every frame of a scene goes through `stage.every(f)` and ends with `g.untick(f)`; `stage.clear()` ends the rest.
- `Flow.tidy()` puts right everything a scene may have left lying about; both leaving and restarting use it.
- A mistake in one script or helper is logged as `slip:` and that one thing starts over. The picture never stops.
- `Flow.watch()` restarts the part if the screen stays dark for 14 s with nothing loading, spoken or pressable.

## Fights

- `game/paths.ts`: foes who cannot walk straight at the hero follow a small map of steps round what is between.
- `Game.hush()`: if nobody left can reach the hero for 20 s, they sink and rise beside him. No fight may hang.
- Whoever stands more than .78 m above the ground falls; nobody hovers. The hero is moved off unwalkable ground after .4 s.
- The camera (`game/camera.ts`) keeps to the open side of a corner (`room`, `clear`, `squeeze`) and stops at roofs: `place.ts`
  turns the `over` chunks into a height map (`inRoof`, `low`).
- A finisher picks an open direction with ground at the same height (`past` in `player.ts`).

## Motion

Clips are poses given by intent and solved with IK (`tools/anim/solve.py`, `clips.py`). At run time `anim/body.ts` adds weight:
lean, trailing hips, feet that stay put and find stairs. Blends are inertial. `anim/springs.ts` moves hair and cloth; it is
independent of frame rate, banks with turns, and each chain has a cone it cannot leave.

## Making things

Python needs numpy, scipy, Pillow, trimesh, embreex, shapely and mapbox_earcut.

| What | Command |
|---|---|
| Surfaces | `python tools/env/textures.py [preview.png] [names]` |
| Foliage | `python tools/env/leaves.py` |
| Clouds | `python tools/env/clouds.py heap` or `deck`, with an optional preview (`tidy` removes crumbs and pinholes) |
| Places | `python tools/env/levels.py l1 [l2 ...]` |
| Clips | `python tools/anim/clips.py` |
| Cast | `python tools/chars/cast.py kaito [...]` or `tools/chars/all.sh` |
| Voices | `node tools/audio/lines.mjs > lines.json`, then `tools/audio/voices.py` |
| Lettering | `python tools/fonts.py` after new kanji or accents |

**Tailoring** (`tools/chars/outfit.py`): a `Tailor` cuts garments from cross-sections of the body under them, so nothing
needs to be fitted by hand. Collars, lapels, plackets and shoulder boards are pieces of their own. Skin that is always
covered is removed, so it cannot poke through. `dye.py` paints cloth as folds first and colour second, and its relief is
what the game's light moves over. Check a new costume close up, from behind and in a deep lunge.

Paint and relief sheets come in `hi` and `lo`. Relief is JPEG at 4:4:4, because WebP halves the colour resolution, which is
where the slope is kept.

## Testing without a graphics card

`?test` hands the clock to scripts. WebGL (`gl=1`) is about four times faster than WebGPU in software: use it for behaviour,
and WebGPU for the last look.

| Tool | What it does |
|---|---|
| `tools/story.cjs <out> <chapter> <beat>` | Plays the story itself and photographs every line. **The beat is a number from 0.** `every=16` adds fight pictures, `god=1`, `stop=2.path`, `again=30` repeats, `probe=file.js` runs a watcher |
| `tools/check/monkey.cjs ch=1 seed=7` | Plays at random, pausing, skipping, leaving and restarting at bad moments; reports errors, hangs, dark screens, leftovers |
| `tools/check/view.cjs out=v/a scenes=street,stage` | Photographs places as a phone shows them, with brightness numbers |
| `tools/check/line.cjs out=v/a ch=3 beat=6 ids=c60` | Photographs chosen story lines |
| `tools/check/ui.cjs out=v/ui` | Measures every on-screen piece at five phone sizes and lists overlaps |
| `tools/check/phone.cjs out=v/ph` | The real page in real time: touch, sound, hiding, turning |
| `tools/check/reach.cjs` | Can every goal be walked to? |

## Releasing

The site is built by `.github/workflows/weeping-thunder-pages.yml`, only when `weeping-thunder/RELEASE` changes. It puts Vowbreaker
at the root and this game in `/weeping-thunder/`, and waits for the owner to approve the `github-pages` environment. Raise
the number in `RELEASE` when a version is finished. Do not work around the approval.
