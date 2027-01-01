# The light and shader system: what we add, why, and in which order

Written after reading how AAA games and three.js itself light their worlds (sources at the end). Every step below is kept only if the picture
judge and a side-by-side look next to AAA and Unreal pictures both say it got better.

## What the comparison shows

| | AAA pictures | Ours before this work |
|---|---|---|
| Light in the shade | takes the colour of what stands around it; a sunlit path warms the wall beside it | one tone per place, darker where the sky is hidden |
| Air | mist is brightest towards the light, dark behind trees and walls, thicker in hollows; shapes stand in front of it as silhouettes | an even veil that makes everything middle grey |
| Values | dark framed foreground, lit middle, pale far layers | too many middle tones |
| Lamps and fires | throw shadows, light the ground, the wall and the air | light without any shadow |
| Ground at a flat angle | wet earth, flagstones and marble mirror the sky softly | matt |
| Materials | stone, wood, metal, cloth, leaves each answer light in their own way, near and far | close up good, from 5 m on mostly the same |
| Tone | bright and dark parts are balanced region by region | one curve for the whole picture |

## What big games do, in one line each

- **Ghost of Tsushima**: stores how much sky every place sees, and how a white sky would bounce there in colour; multiplies both with today's sky
  and sun. Strengthens the main direction by 25% so shapes do not go flat. Lit mist in a 128 × 64 × 64 grid. Contrast balanced region by region.
- **Genshin Impact (consoles)**: light beams are a pass of their own at half size, walked through the shadow maps, because beams out of the mist
  grid looked soft and dirty. Three kinds of soft darkness, each for its own size of thing. Lamps: kept shadows of still things, live ones of movers.
- **id Tech 8 (Doom, Indiana Jones)**: replaced baked light maps by light volumes; everything reads the same few numbers. Speed before all else.
- **Unreal**: Lumen first looks at the picture itself, then at a coarse copy of the world. Mist grid: one cell per 8 pixels, about 1 ms on a PS4.
  Local exposure: highlights and shadows to 0.6–1 of their contrast, detail kept at 1.
- **Assassin's Creed 4** started the mist grid: one octave of moving noise times a falloff with height is the whole density; the look comes from
  the light in it. Without light from the sky inside the mist the picture only gets darker.
- **Gran Turismo 7**: tone curve that keeps the hue of bright colours (open code, MIT).
- **Memorable looks** (Borderlands, Firewatch, Team Fortress 2) come from one or two strong rules applied everywhere. Ours: *drawn lines*, and
  *his light is the only gold*. Everything below has to serve these two.

## What three.js 0.187 brings, and whether we use it

| Ready-made | What it is | Use it? |
|---|---|---|
| `LightProbeGrid`, voxel baker (r188) | probes in a box, nine numbers per colour, baked from cube pictures or from a coarse copy of the world | The idea of the voxel baker yes. The class no: seven texture reads per pixel, and only for three's own lit materials |
| `VXGI` | the world as boxes on the graphics card, cones traced for every pixel | No: compute shaders only (no WebGL2), far too dear for a phone |
| `LightMapper` | light painted into a second set of texture coordinates | No: our world is built when it loads and has no such coordinates |
| `SSGI` | bounced light from what is on the picture | Only the near part, inside the pass that already measures soft darkness (step 7) |
| `Godrays` | walks through a light's shadow map | The idea yes, our own pass: four shadow maps, sky and lamps in one walk |
| `ClusteredLights` | many lamps, sorted into cells | No: compute only; we never have more than eight strong lights in view |
| `SSR`, `RecurrentDenoise`, `TemporalReproject` | mirrors with noise taken out over time | Not as they are: our mirror pass for water grows instead (step 4) |
| `TRAA`, `TAAU` | smoothing over time | No: it softens the drawn lines, and 4× MSAA has to be off |
| `CSM`, `SunLight` | shadow cascades | We have our own four maps, tuned to our places |

Lesson for speed (measured by others on Apple chips): lists inside WGSL functions can cost five times as much as the same sums in named
variables. So: no `array` in our shaders where single values will do.

## The steps

### 1. Bounced light in colour (`src/render/daylight.ts`)
When a place is ready, small pictures of it are taken with its real materials: from the sun (everything in it is sunlit by definition), from above
and from the sides. They tell the colour of every coarse box the open-sky map already knows, and how much sun lands there. The rays that look for
the sky now also bring back what the first box they meet gives off. Kept per place: how much bounced sun arrives, in colour, and from where; how
much bounced sky. At run time: × today's sunlight, so moods, dusk and the breaking sun need no new work. Main direction 25% stronger.
*Cost:* two more reads of a small 3D texture per pixel; work at loading in a worker. *Automatic* for every new place.

### 2. Lit mist and real beams (`src/render/air.ts`, instead of `shaft`)
One walk per pixel at half size from the lens to what is seen there, 12–20 steps, finer near the lens, start offset by noise. In every step: how
thick the mist is (falls off with height, one octave of drifting noise, banks), sun through the shadow maps, sky and bounced light from step 1,
his own light and lamps. Light and thickness solved exactly inside each step, so there are no bands. Brighter towards the light. Put on the
picture along the edges of things; ink lines and people keep their strength.

### 3. Shadows from his own light and from lamps (`src/render/lampshade.ts`)
The strongest moving light gets four small views (the sides; the floor right under it needs none) in one map, drawn from what stands within its
reach. Lamps that never move get theirs once and keep it. Both work in the mist too: his light throws beams between columns.

### 4. Materials that answer light (`src/render/cel.ts`, `stone.ts`, `ground.ts`)
Soft mirror of sky and surroundings at flat angles, hidden where the open-sky map says so; wet hollows; wood, stone, metal, plaster, cloth, moss,
leaves each with their own answer; light through leaves and grass; highlights that calm down with distance instead of sparkling. The mirror pass of
the water also serves wet and polished floors.

### 5. Tone (`src/render/post.ts`)
Region by region balance out of the small pictures the glow already makes; our curve against AgX, ACES and Gran Turismo 7 at the same middle grey;
night a little bluer and clearer instead of only darker; exposure that a flash cannot push down.

### 6. Speed without losing the look
Count texture reads per pixel and take out the double ones; skip near detail where nobody can see it; share half-size work between passes; no
empty work off screen. Full look on every device; "Lighter graphics" is a switch that is off. A benchmark page measures real devices.

### 7. Near bounce
Colour picked up in the soft-darkness pass, so fires and his light also colour what stands right beside them. Last, and only if it survives motion.

## Not touched
Timing and colours of warnings, controls, menus, saves, the ink system, the reserved moments (`held` in `tools/bot/base.json`).

## Sources
Ghost of Tsushima, "Real-Time Samurai Cinema" (SIGGRAPH 2021) and "Samurai Shading" (2020) · Genshin Impact on consoles (Unity Dojo 2021) · id Tech
8 Global Illumination (SIGGRAPH 2025) · Volumetric Fog in Assassin's Creed 4 (SIGGRAPH 2014) · Frostbite sky, atmosphere and clouds (SIGGRAPH 2016)
· Unreal Engine documentation: Volumetric Fog, Lumen, Local Exposure · Gran Turismo 7 tone mapping (SIGGRAPH 2025) · "Ground fog without the wall"
and "Stylized shader looks" (csarko.sh) · three.js r187/r188 sources and release notes, forum thread on volumetric light in WebGPU.
