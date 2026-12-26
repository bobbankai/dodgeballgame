# How the game is put together

`src/game/types.ts` holds the contracts (IGame, World, Foe, IPlayer, IHud, IMenu, IInput, IAudio). Code against those.
Import three from `three/webgpu`, shader functions from `src/render/tsl.ts`.

| Folder | What | 
|---|---|
| `src/core` | maths, seeded random, noise, loading |
| `src/render` | the stage (renderer, camera, key light, moods), cel shader, sky, post chain |
| `src/anim` | skeleton maths, clip library, pose language, animator, faces, hair and cloth |
| `src/chars` | actors, Lior's outfit, the light blade, giants, lanterns |
| `src/cine` | the cutting room (`cut.ts`) and every cutscene and ability |
| `src/vfx` | particles, smoke, beams, rings, trails |
| `src/world` | the kit (stone, houses, props, plants), and one file per place |
| `src/foes` | everything that attacks, including the giants' minds |
| `src/game` | the loop, player, camera, fight rules, chapters' flow, saves |
| `src/ui` | HUD, menus, touch controls, input |
| `src/audio` | the mix: voices, score, effects, ambience |
| `tools` | Blender, character, voice and sound builders; `dev/*.html` are benches |

## Conventions
- Metres, seconds, +y up. Yaw 0 faces +z, 90 faces +x (`rotation.y = rad(yaw)`). A place runs from low z to high z.
- One frame: input -> player -> foes -> world -> fx -> camera -> `stage.tick(dt)` -> `stage.render()`. During a cutscene the
  `Cut` drives actors, fx and camera, and the world keeps updating.
- Everything lit goes through `CelMaterial`. Anything additive uses custom blending `One, One` for colour and writes its
  coverage to alpha (scene alpha marks the sky). At most 8 vertex buffers per draw. No constructor argument named `max`/`min`
  in files importing TSL.
- Warm light is precious (see DESIGN.md, colour script). In the dark places only lamps, Lior and the giants' wounds are gold.
- Budgets at `high`: 160 draw calls, 600k triangles, 8 point lights. `QUALITY[q].fx` scales particle and plant counts.
- No allocation in per-frame code where it can be avoided. No hitch: build materials and pools at load, warm them once.

## Motion standard
The bar for every movement in the game, human or not:
1. **Continuous.** No bone jumps: speed and acceleration stay continuous through clips, loops and transitions
   (`tools/motion.mjs` measures it).
2. **Never frozen.** Any hold longer than 0.4 s keeps breathing, shifting weight, drifting hands.
3. **Planted.** A foot or hoof that carries weight does not slide (under 3 cm).
4. **Overlap.** Hips lead, then chest, head, arms, hands, cloth. Nothing starts or stops all at once.
5. **Anticipation, action, overshoot, settle.** The bigger the hit, the longer the stillness before it. Arcs, not lines.
6. **Weight.** Big things are slow to start and slow to stop, and the ground answers.


### Blending: never set `premultipliedAlpha`
Three multiplies a node material's colour by its alpha when that flag is on, even with custom blend factors, so an additive effect that writes alpha 0 comes out black. Effects here write colour that is already weighted and choose their own factors (`CustomBlending`, One / One or One / OneMinusSrcAlpha); leave the flag off.

## People and their bodies

- **Hand-made moves** (`src/anim/pose.ts`) are baked once per body. After every arm, `wrist()` stops a hand from folding further than a real wrist (it stiffens from 72° and ends at 88°), so an in-between can never break a hand. `node tools/sim.mjs <dir> clips moves` followed by the joint checker must come out empty before a move is used.
- **Cloth lies on the ground.** `Actor.update` gives each cloth the height of the ground under the person; near it the wind fades to a tenth and the cloth drags.
- **Crowds** (`src/chars/crowd.ts`). `reel(actor, file, takes)` records what one person does (skin, hair, cape, lance) into a texture; `new Crowd(reel, n)` draws any number of copies in one call plus their ink line, lamp glow and the light on the ground. Bodies are the light versions in `public/chars/low.bin`; run `node tools/chars/low.mjs` whenever a person's `.glb` changes. Recording the soldiers takes about half a second and happens while the chapter loads.

## The world

- **Lighter scenery with distance** (`src/world/lod.ts`). Every kit piece has two lighter versions in `public/world/lod.bin`; run `node tools/world/lod.mjs` whenever a `.glb` in `public/world` changes. Pieces made in code have none and are always drawn in full.
- **Still water mirrors the world** by marching through the picture's own depth at half resolution (`post.ts`, pass `wet`; off on `low`). Things that touch water call `fx.ripple` / `fx.splash`; `World.water` says where its surface is.
- **Giants and the camera** (`src/game/camera.ts`, `giant()`): when a living boss taller than 6 m is near, the view widens, drops and tilts so that Lior and the whole giant stay in the picture, and gives way to the player's own hand on the camera.

## The cutting room: rules learned the hard way

- **Order inside a frame** (`Cut.update`): every tween that ends at or before an event's time is finished first, then the event runs. So a section may reset a value that the section before was still easing.
- **Cutting the world in half** (Daybreak): `look.cutA / cutY / cutGap / cutGlow` split the picture along a line and pull the halves apart, with a sunrise in the gap. `G.slice` + `G.sliceAt` + `G.sliceK` draw the same line burning across every surface it passes through.
- **Flashes are a shutter, not a sheet of paper.** `look.flash` opens the exposure of what is on screen and only turns to plain colour at the very top, so a bright moment never reads as grey fog.
- **Fire is `fx.blaze`** (simulated clouds with their own sheet, so dust can never crowd it out). `fx.boom` draws cel-shaded balls that look like rocks once they cool: do not use it for fire.
- **Particles wait for the next picture.** `Particles.flush()` keeps what the graphics card has not fetched yet. Any new pooled buffer that is written in steps without drawing (films, tests, slow motion) must do the same.

## Films with sound

`tools/rec.mjs` films the running game frame by frame. `tools/sound.mjs <url> <clip.mp4> <same json>` plays the same moment again without pictures, runs the game's own mixer in an offline audio context, joins the two, and writes a log of every sound, spoken line, camera shake and effect with its time. The sound has its own random numbers, so what is heard never changes what happens.
