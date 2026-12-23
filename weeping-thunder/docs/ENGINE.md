# How it is built, and the rules that keep it working

For whoever changes it next. The story and look are in `DESIGN.md`. Everything in `public/` is generated: change the
tool, not the file.

## The picture

A frame (`render/pipeline.ts`): sun shadows, mirror (water, puddles), the main pass (lit and fogged colour, plus normal,
kind and 1/depth in `gbuf.ts`), occlusion and lit air at half size, `resolve` (occlusion, worn edges, ink lines, rim
light), effects, bloom, focus, local exposure, `finish` (tone, grade), then `smooth` and a sharp enlargement (`upscale.ts`).

- **Detail must read.** The picture is held to measured targets, in 8-bit luma: darkest twentieth 20 to 50, middle 60 to
  140, brightest twentieth 130 (rainy night) to 225. Deeper blacks look bolder on a monitor and swallow the wood and roofs on a phone. `tools/check/view.cjs` photographs places and prints these three numbers. When a
  place looks flat, look at its mood in `world/moods.ts` (`grade.mid`, `con`, `detail`, `shadows`, `highs`, and the haze)
  before touching shaders. `punch` in `finish` is a local contrast that leaves skin alone.
- The samples of a pixel are merged after their brightness is squeezed (`resolve`), so one glowing sample cannot make stairs.
- **Surfaces** (`paint.ts`): twenty painted layers in two texture arrays. The order must be the same in `tools/env/textures.py`,
  `tools/env/geo.py` (`LY`) and `paint.ts` (`LAYERS`). three.js shares vertex attributes by *name*, so a packed fourth
  number needs `packed()`, which gives it a name of its own. Without it every wall once wore the plain cloth sheet.
  Paint in shapes a phone can still show: the ground is seen at a slant, so a mark under about 10 texels wide (3 cm) smears
  into hair. Earth is plates, cracks, clods and stones, not fine strokes.
- **Characters** (`toon.ts`): two drawn tones with a coloured edge, painted relief for cloth and hair, an ink shell.
  What a piece is made of is its region (`REG` in `chars/props.ts`): skin, face, eye, line, mouth, hair, cloth, lining, metal,
  leather, glow, and paper lit from inside. Cloth and paper show their *lining* from behind, so a sheet wound the wrong
  way round looks grey. An `ao` attribute on a piece given to `Shape.add` darkens its folds. The ink shell is drawn only where it
  lies behind what it surrounds (`behind`): where cloth folds over, it would come out in front and stain the coat black.
- **Light** (`lit.ts`): one model for everything. Lamps are baked per vertex; the nearest few are live. Flashes pass a knee, so
  a bolt never bleaches snow or cloth.
- **Lightning** (`Bolt` in `fx.ts`): the line is broken by halving, always in proportion to the piece it breaks, and forks grow out of its joints. It thins to a
  point at both ends, is pinched where it turns, and stays between two breadths: near the eye it would be a plank, far away a row of dots. Its lamp sits on it.
- **Occlusion** reads the normal in the g-buffer. `gbuf(vec2(0), ...)` means "faces the eye": right for hair, sparks and
  blades, wrong for anything flat, which then darkens itself by half towards the bottom of the picture. Water gives its true
  upward normal. Foliage takes only part of it (`pipeline.ts`), because blades shade each other everywhere.
- **Water** (`water.ts`): the sun or moon on it is a path of small flecks from fine ripples, never one big spot.
- **Rain** (`weather.ts`): streaks and splashes are measured in pixels, never thinner than one, or they break into dots.
- **Grass** (`grass.ts`): single blades near the eye, tufts beyond. Wind and feet bend a blade but never lengthen it (`off`). It bends under whoever stands in it; `g.beds` lists discs
  where it lies flat because somebody lies there.
- **Mirror** (`mirror.ts`, `mirrored` and `rainRipple` in `paint.ts`): drawn every other frame, so it is looked up with the
  matrix it was drawn with (`mirrorTex.mat`), never by screen position; otherwise reflections swim when the eye turns.
- **Things in the way**: `inSight()` dithers whatever stands between the eye and the hero. Giants use `cu.big`; roofs,
  awnings, banners and lanterns (chunk group `over`) use `paintMaterial(true)`. A foe who steps between the eye and the
  hero falls back to its ink outlines (`cu.way`, set in `lens()`), and he is seen through it.
- Surface shaders end in `sane()`: one NaN pixel otherwise blooms into a coloured blot.

### Quality and speed

`QUALITY` in `pipeline.ts` has four tiers. Phones start on `medium`. `render/governor.ts` then steps the size of the picture,
mirror, far shadow, air and grass up or down: a desktop that runs easily climbs to nearly twice the pixels, a phone by 40 % (each step
costs 60 MB, and phones close a page that takes too much; two climbs that were the last thing a page did end the climbing for good).
After a step that proved too much it asks more rarely. It never goes below .45 million pixels, and a phone once put on `low`
starts on `medium` again after 40 easy seconds. **Every step down is a trial, kept only if frames really came faster**: a
phone in Low Power Mode, or a page inside another page, is held to 30 frames a second whatever is drawn, and reading that as
"too slow" once cut the picture to half its size. Meshes that never move and are far away go on `STILL_LAYER`, so the wide
shadow is redrawn only now and then.

WebGPU is used where it is sound. Safari before 26.4 drops whole WebGPU frames (WebKit 301627), so it gets WebGL 2, which looks
the same (`old()` in `main.ts`). `?gl` and `?gpu` force one; so does the setting "Drawn with".

### On an iPhone

The chips of iPhones up to the 15 cannot smooth or compare pictures of 32-bit numbers. three.js then leaves the sampler out of the
shader, Safari refuses the shader, and everything drawn with it is missing: that once hid every map and most of Kaito, while a
computer showed nothing wrong. So:

- **No picture of `FloatType` that is filtered or compared.** Depth is `UnsignedIntType` (24 bits), everything else `HalfFloatType`.
- **After touching a shader or a picture's format, play a chapter with `phone=1`** (`tools/story.cjs`, `film.cjs`). It takes away what the chip of an
  iPhone 14 Pro lacks (`tools/check/a16.js`, both roads), and `probe=tools/check/shaders.js` looks at the map in every picture and hands over the shaders.
- **Then let Safari's own compiler read them**: `tools/check/webkit.sh`. No shader has been refused since the fix, by the newest one or by Safari 26.4's.
- `sane()` reads from the bits whether a colour is a number: with Apple's fast arithmetic a comparison may be taken for granted.

`render/trust.ts` is the net under all this. It notes every shader the browser refuses, and a moment after each new place it compares the
depth of the drawn picture, at 72 points, with where the map's shapes really are (`Place.meet`). Two looks in a row without
the map, and the page starts again on the other road (WebGPU or WebGL) at the same beat; the note that says so lives in `window.name` and
`localStorage`, belongs to one build, and allows one turn per road, so it never goes round in circles. The last line of the settings says what it
found: ask for a picture of it when somebody reports missing things. The first look happens behind the loading screen (`first()`), where the
frames are drawn one at a time: nothing holds the loop back there, and frames that pile up stall a phone for half a minute.
In `?test`, and with `?gl` or `?gpu`, it only reports. Nothing about it is a guess about models of phones: it looks at the picture.

### What keeps it fast

None of this may change the picture. After any change made for speed run `tools/check/same.cjs`, which plays the old and the new
version side by side with the same dice and compares every dot, then `cost.cjs` (drawing) and `speed.cjs` (processor). Those are twelve
staged moments, not the story: a bench that only one scene brings along once vanished unnoticed. So photograph every spoken line in both
copies as well, and lay them side by side with `twins.cjs`.

- **Values everybody shares** (sun, time, eye, wind) are `common()` (`tsl.ts`): one buffer, written once per picture. `uniform()` is for
  what belongs to one material; everything declared that way is copied for every object it is drawn on.
- **Where everything stands** is worked out once a frame by `settle()` (`lean.ts`), not once for every picture drawn of the
  world. Something moved after that shows a frame late. `still(o)` is for things that never move again (moved all the same, they stay where they
  were, without an error), and `userData.rests` for things that need no working out while hidden.
- **Dear surfaces last** (`BEHIND`): ground, then sky, so that what is hidden is never shaded. The samples of a pixel are never
  written to memory (`BRIEF`), which matters most on phones.
- **Shaders skip what comes to nothing**: puddles where it is dry, stars by day, shadow where no sun can reach. Inside
  such an `If` a picture is looked up through `within()`, `dFdx` and `fwidth` stay outside, and what is used after it needs `.toVar()`.
  The skipped part must already be nothing at the border, or a line shows there. `branching()` makes shadow look-ups legal there.
- **Far scenery is lighter.** `versions()` in `tools/env/geo.py` keeps up to four simpler versions of every piece, each off by no more than
  `FAR` metres; light and colour painted on the corners count as much as shape. `Place.lighten` picks one for each picture (view,
  mirror, both shadow maps) by how much of a dot the difference could be (`MISS`). `same.cjs full=1` shows what it changes.
- **Grass** stands in patches (`plot`): only those in view are drawn, the nearest first.
- **No litter in a frame.** What is thrown away sixty times a second comes back as a stutter. Lists that change each frame are filled in
  place, and only the part in use goes to the graphics chip (`send()` in `fx.ts`).
- **What the great Forms call up is drawn once, unseen, before the first scene** (`Game.ready`), so no shader is built in the middle of a fight.

### Loading (`core/net.ts`)

No download is waited on for ever: a request that brings nothing for 15 s (longer on each retry) is dropped and asked again,
because a phone can leave one hanging with no error. `tools/wrap.mjs` cuts big `.bin`/`.glb` files into pieces of about
1.6 MB (`PARTS`), and lists sizes (`SIZES`) for the loading bar. The waiting screen shows bytes arriving, and after 30 s of
nothing says what it is waiting for. A new first-screen file belongs in the list in `main.ts`.

**No place, no picture.** Between two places there is only sky, so `Game.render` keeps the curtain down until a place stands, whoever lifted
it, and opens from there. What a scene waits for is counted in `g.loads`. When the curtain has been down for a moment with something on its
way, `hud.waiting()` says so with the megabytes counting (in ink on a memory's white, at the foot of a chapter card): a dark screen without a
word looks like the end of the game. The title fetches what the first entry of its menu needs (`Flow.ahead`), and each part the next place.
Try it with `tools/check/slow.cjs`; everything looks fine on a fast line.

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
- A mistake in one script or helper is logged as `slip:` and that one thing starts over. The picture never stops. Whatever
  else runs in a frame goes through `safe()` for the same reason. A blow can end a fight in the middle of a loop over `shots` or
  `foes`, which empties the list: check that the entry is still there.
- A clip carries its stance: a standing clip played on someone who kneels stands them up out of the frame. To change only what
  the arms do, keep the kneeling clip and lay the other over it: `st.play(who, 'kneel_both'); st.over(who, 'hold_bell')`.
- On an upright or narrow screen `cam.narrow()` turns and widens a staged shot until the people it is about are in it, whoever
  speaks first (`cam.star`, set by `st.say`). Close-ups of things are left alone. Frame for a wide screen; check with
  `heads.cjs w=390 h=690`.
- A camera beside a tree or post sees the edge of its shadow as a ruled line across the field: stand off that line.
- `Flow.watch()` restarts the part if the screen stays dark for 14 s with nothing loading, spoken or pressable.

## Fights

- `game/paths.ts`: foes who cannot walk straight at the hero follow a small map of steps round what is between.
- `Game.hush()`: if nobody left can reach the hero for 20 s, they sink and rise beside him. No fight may hang.
- Two clocks: `g.dt` is the hero's, `g.edt` everybody else's (nearly still in a perfect dodge, still in the big technique).
  Attacks, their warnings on the ground (`lane()`, `P.warn`) and trains run on `g.edt`, or a warning lies about its attack.
- Whoever stands more than .78 m above the ground falls. The hero is moved off unwalkable ground after .4 s. An arena's edge can
  run through a fallen stone: `confine()` then keeps everyone a little further in.
- Floaters (`hover`, `floatY`) stay above the ground under them. `place.smooth(x, z, y0)` only knows heights within .8 m of
  `y0`, so they ask it with the ground's own height, never their own. Rings on the ground, shadows and the hero's place in
  a finisher use `foot`, not `pos.y`. The camera draws back as whoever is locked rises.
- The camera (`game/camera.ts`) keeps to the open side of a corner (`room`, `clear`, `squeeze`) and stops at roofs: `place.ts`
  turns the `over` chunks into a height map (`inRoof`, `low`).
- `cam.passing`: big things rushing by in a line (the train). The eye and what it aims at stay on the hero's side of them, and
  what they hit is thrown towards the eye. The aim leans towards the locked foe only as far as the ground under the hero
  stays in the picture (`lead`), and drops to him when he lies there.
- Handing the eye back from a staged shot, `cam.set(null, .9)` swings it *round* the hero with a level horizon. Blending
  positions and rotations directly went through his head and over the sky. If he was not in the last shot, it cuts.
- `lens()` in `game.ts` hides whoever is pressed against the camera. It measures to the line from root to head, so it is
  right for people who lie down.
- A finisher picks an open direction with ground at the same height (`past` in `player.ts`). Where the eye must stand
  closer than planned, `cam.wide()` widens the lens instead of cropping. The bars and buttons fade (`.hush`) so that only
  the ghost's last words are on the picture.
- A boss is named once: `hud.meet(kanji, title)` shows the card, then the name comes to rest over the health bar.

### The great Forms (special moves)

When the ring round the crest is full, one button plays one of five short films with a single blow at the end (`game/arts.ts`;
light, water, leaves and the dragon in `fx/art.ts`; his moves in `tools/anim/arts.py`). Four are learned along the story (`need` in `ARTS`).
A new one is shown first; after that they take turns.

- A film has two halves: `...A`, which can be cut short once it has been seen, and `...B(fast)`, which sets everything it needs for itself
  and strikes. With "Special moves: Short" in the settings only the second is played.
- The world stands still meanwhile (`g.freeze`, `g.still`), and nobody is moved who is not part of it. **Whatever a film touches is put back in
  `clear()`**, because a scene, a defeat or the player can end it at any instant: time, light, sky, lens, sword, whoever hangs in the air.
- Shots are given from where he and they stand (`view`, `versus`, `round`): metres to his left, up, and ahead. `up:` is the same moment composed
  for an upright screen; without one the wide shot is used as it is. Look at both, with the black bars, which hide a fifth of the height:
  `film.cjs w=852 h=393 hud=1` and `film.cjs w=390 h=844 hud=1`. At its end it names the cuts in which his eyes are out of sight (close-ups of hands are meant).
- `view` turns the camera until neither wall, tree nor person stands before him (`hides`), and lets it look over what is low. A shot that looks *past* him needs `by:` him: it then turns
  about him, and in a narrow place the eye comes nearer to him instead of being pushed past him, out of the picture. What else must stay in
  the picture goes in `has:`. Films start wherever the player stands, so try them from many places: `cover.cjs`.
- What the camera knows: walls and posts from the walk map (cells of 25 cm), leaves from `place.leafy` (leaf *area* per cube; counting corners missed
  the long cards of the firs), people from where they stand. At a cut, whoever is in the way steps aside (`aside`).
- Roofs: under one, the two that go high up wait their turn (`next`); from beneath eaves or branches they move to the nearest open sky (`airy`); a shot from high
  above (`above`) comes down below the roof when there is one within reach. The snow station (`l3`, `f2`) is where to look at all this.
- When a great one has stopped fighting and waits to be heard (`player.waits`), the ring does not glow, and its button listens like the others.
- "Flashing light: Soft" in the settings leaves out the black and white pictures of the blow.
- "Special moves" on the title (`flow.practice`) is a street where the ring is always full; pausing there lists all five.
- Their sounds (`art.bin`) load after the title, so they never hold up the start.

## Motion

Clips are poses given by intent and solved with IK (`tools/anim/solve.py`, `clips.py`). At run time `anim/body.ts` adds weight:
lean, trailing hips, feet that stay put and find stairs. Blends are inertial. `anim/springs.ts` moves hair and cloth; it is
independent of frame rate, banks with turns, and each chain has a cone it cannot leave.

Whoever lands must be given a pose for lying there: a clip that ends in the air leaves them bent backwards on their feet. Foes
go `air`, `down` (`fallC`), `rise` (`riseC`); a cut while they lie there lifts them again. A broken guard is `breakC` to the knees,
then `weepC` round and round, and `breakC` again from `upT` to stand up. A clip that leaves the feet off the ground, or places
them itself, belongs in `OFF_FEET` (`chars/figure.ts`). Look at every new move from the side: `tools/check/side.cjs`.

## Making things

Python needs numpy, scipy, Pillow, trimesh, embreex, shapely, mapbox_earcut and meshoptimizer.

| What | Command |
|---|---|
| Surfaces | `python tools/env/textures.py [preview.png] [names]` |
| Foliage | `python tools/env/leaves.py` |
| Clouds | `python tools/env/clouds.py heap` or `deck`, with an optional preview (`tidy` removes crumbs and pinholes) |
| Places | `python tools/env/levels.py l1 [l2 ...]` |
| Clips | `python tools/anim/clips.py`; only the great Forms: `python tools/anim/arts.py` |
| Cast | `python tools/chars/cast.py kaito [...]` or `tools/chars/all.sh` |
| Voices | `node tools/audio/lines.mjs > lines.json`, then `tools/audio/voices.py` |
| Lettering | `python tools/fonts.py` after new kanji or accents |

**Solids** (`tools/env/geo.py`): a `lathe` profile runs from the top down to be seen from outside, from the bottom up to be
seen from within (a well, a bowl). Turned the wrong way it looks like a black hollow, not like an error. `box` is closed;
keep it so. Loose pieces that a scene brings along (`gtrain`, `gbench`) are small places of their own, loaded with `Place.load`; only the
place one stands in is told to keep still (`Game.enter`), so these can be put down and moved.

**Things that woke up** (`src/chars/yokai.ts`): the lantern and umbrella ghosts are built in code from `sheet()`, a paper surface
of rows and columns with its own colours, creases and holes. Parts that move are named child groups (`jaw`, `lids`).

**Tailoring** (`tools/chars/outfit.py`): a `Tailor` cuts garments from cross-sections of the body under them, so nothing
needs to be fitted by hand. Collars, lapels, plackets and shoulder boards are pieces of their own. Skin that is always
covered is removed, so it cannot poke through. `dye.py` paints cloth as folds first and colour second, and its relief is
what the game's light moves over. Check a new costume close up, from behind and in a deep lunge.

Paint and relief sheets come in `hi` and `lo`. Relief is JPEG at 4:4:4, because WebP halves the colour resolution, which is
where the slope is kept.

## Testing without a graphics card

`?test` hands the clock to scripts. WebGL (`gl=1`) is about four times faster than WebGPU in software: use it for behaviour,
and WebGPU for the last look (`gpu=1` in the newer tools; the switches Chromium needs for it are in `args()` in `tools/check/scenes.cjs`,
and one browser cannot hold two WebGPU games).

| Tool | What it does |
|---|---|
| `tools/story.cjs <out> <chapter> <beat>` | Plays the story itself and photographs every line. **The beat is a number from 0.** `every=16` adds fight pictures, `god=1`, `stop=2.path`, `again=30` repeats, `probe=file.js` runs a watcher, `phone=1` leaves only what an iPhone 14 Pro has (`gl=1` for WebGL) |
| `tools/check/monkey.cjs ch=1 seed=7` | Plays at random, pausing, skipping, leaving and restarting at bad moments; reports errors, hangs, dark screens, a picture with no place in it, leftovers |
| `tools/check/slow.cjs url= mbit=1` | The start of the story from a built copy on a phone's bad connection, with real taps: what is on the screen second by second (`save=2,0` continues there, `early=1` presses Enter too soon) |
| `tools/check/view.cjs out=v/a scenes=street,stage` | Photographs places as a phone shows them, with brightness numbers |
| `tools/check/line.cjs out=v/a ch=3 beat=6 ids=c60` | Photographs chosen story lines. `around=mio` shows a face from sixteen sides, to pick an angle |
| `tools/check/heads.cjs out=v/h ch=4` | Every spoken line of a chapter: a head cut off by the frame, a face covered by anything at all (the frame is drawn with and without the head and compared), feet that hover or sink. `w=1024 h=768` for a tablet. Run it after touching a scene |
| `tools/check/hidden.cjs out=v/h ch=2` | The same measurement in fights: how much of the hero can be seen, twice a second |
| `tools/check/side.cjs out=v/s who=husk what=fall` | Films a body from the side: thrown and getting up (`fall`), guard broken (`break`), or any clip by name |
| `tools/check/ui.cjs out=v/ui` | Measures every on-screen piece at five phone sizes and lists overlaps |
| `tools/check/phone.cjs out=v/ph` | The real page in real time: touch, sound, hiding, turning |
| `tools/check/webkit.sh build <dir>`, `run <dir> <files>` | Safari's own shader compiler, built here: does an iPhone take every shader of a `phone=1` run? |
| `tools/check/reach.cjs` | Can every goal be walked to? |
| `tools/check/film.cjs out=v/r.jpg art=dragon` | A great Form as a contact sheet, anywhere and against anyone (`place= at= mood= boss=`), whole, `short=1` or `skip=1.5` |
| `tools/check/strip.cjs out=v/s.png clips=w_iai,w_draw` | One row of pictures per clip: the quickest way to judge a move |
| `tools/check/fx.cjs out=v/f.jpg js=<file>` | A contact sheet of effects staged by a small script |
| `tools/check/cover.cjs out=v/c place=l1` | The great Forms from random places in every fight: the shots in which something stands before him |
| `tools/check/practice.cjs out=v/p` | The practice street as somebody would use it, with touch or keys. `badge=1`: with a host's badge in the corner, and nothing of ours under it |
| `tools/check/same.cjs out=v/d` | An old copy of the game against this one, dot by dot, in twelve places (`scenes.cjs`), also in the middle of a film |
| `tools/check/twins.cjs a=v/old b=v/new out=v/t.jpg` | Every line of the story as two copies show it (`heads.cjs all=1`), old beside new: has a scene lost something? |
| `tools/check/cost.cjs`, `speed.cjs` | How much there is to draw, before and after; what a frame costs the processor. Run them alone |

## Packing

`vite build` runs `squeeze` (`vite.config.ts`): models and binary files are deflated behind the four letters `WTZ1`, and
`core/net.ts` unpacks them, because plain web hosts do not compress such files. For a host that serves only pages, pictures
and text, `node tools/wrap.mjs <dist> <out>` turns every `.bin` and `.glb` into text and tells the page so (`WRAPPED`).
The claude.ai page is made this way. The page must also start inside a frame without storage: `localStorage` may throw.

For a normal web address, `node tools/host.mjs <dist> <https://the.address/>` adds what a link needs: the picture people see when it is sent, an icon and
full screen for the home screen, and `_headers`, so that a browser keeps everything whose address changes with its content (`tools/host/` holds the pictures).
https://weeping-thunder.higgsfield.app is made this way: the finished folder is `app/public` of the site "weeping-thunder" there, with no server code. That
host puts a badge in the bottom corner, where the thumb fights; it stays, and `--foot` in `style.css` lifts the buttons, subtitles and lists above it.

## Releasing

The site is built by `.github/workflows/weeping-thunder-pages.yml`, only when `weeping-thunder/RELEASE` changes. It puts Vowbreaker
at the root and this game in `/weeping-thunder/`. The `github-pages` environment accepts only branches its owner has listed
(Settings, Environments, github-pages, Deployment branches and tags). A run from any other branch fails within seconds with
"not allowed to deploy to github-pages": nothing is waiting for approval then, the owner has to add the branch first. That is
the owner's decision; do not work around it. Raise the number in `RELEASE` when a version is finished and the branch is listed. The
file does not exist until the first release: create it (`1`) once the branch is listed. Merging into the default branch is not
another way: every push there runs `pages.yml`, which puts that branch's own game on the front page in place of Vowbreaker.
