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
