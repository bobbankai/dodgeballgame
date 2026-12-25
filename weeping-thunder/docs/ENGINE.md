# How it is built, and the rules that keep it working

For whoever changes it next. The story and look are in `DESIGN.md`. Everything in `public/` is generated: change the
tool, not the file.

## The picture

A frame (`render/pipeline.ts`): sun shadows, mirror (water, puddles), the main pass (lit and fogged colour with 1/distance beside it,
and a small second picture with the normal and the kind of thing, `gbuf.ts`), occlusion and lit air at half size, `resolve` (occlusion, worn edges, ink lines, rim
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
- **Lines** (`toon.ts`, `tools/chars/paint.py`): the outline has a weight that is painted into every corner (`widths`: thick under a chin or a hem, thin where the light comes from, running out to nothing at the tip of a lock), and it takes the colour of what it goes round. Lines *inside* a shape
  (folds, seams, strands of hair, the lines of a hand) lie in the alpha of the cloth and body sheets (`ink_of`, `Sheet.figured` for woven patterns) and thin out with distance instead of flickering. A face has a map of its own (`facemap.py`): for every spot how far a lamp may go round before it lies in shadow,
  so that the shadow of nose and brow comes in as one clean shape. The white of an eye is white and its shade cool (`whites`); a warm one looks sallow in the rain.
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
- **Mirror** (`mirror.ts`, `mirrored` and `rainRipple` in `paint.ts`): `hide` is what it leaves out, `show` what only it shows. It is drawn every other frame, so it is looked up with the
  matrix it was drawn with (`mirrorTex.mat`), never by screen position; otherwise reflections swim when the eye turns.
- **A river that rises**: `place.flood(y)` lifts the water of a place together with everything that asks how high it lies (mirror, rain, foam); `place.bed(x, z)` is the bare ground, also where nobody can walk. The sheet leaves out what lay above the water when
  the place was built, so it can climb over fields, not over a road. The opening uses both, with a town whose streets hang on wires of their own (`farTown`, `flotsam` in `props.ts`).
- **Things in the way**: `inSight()` dithers whatever stands between the eye and the hero. Giants use `cu.big`; roofs,
  awnings, banners and lanterns (chunk group `over`) use `paintMaterial(true)`. A foe who steps between the eye and the
  hero falls back to its ink outlines (`cu.way`, set in `lens()`), and he is seen through it.
- **Local exposure** (`le0`, `leBlur`, `around`) is an eighth of the size and stops at the outline of things, except where the picture is out of focus (`melts`): there its steps would show as stitches in the soft sky.
- Surface shaders end in `sane()`: one NaN pixel otherwise blooms into a coloured blot.
- What is painted on the corners (`color`, `lit`, `weight`) is read through `painted()`, which keeps it between 0 and 1. At the rim of a sliver of a triangle the chip reads on past its corners; a colour three times too bright, squared, burned as a dot
  (up to 2,600 where 1 is white), and still water showed that dot as a white blot, there for one frame. `tools/check/dots.cjs` counts them, and must find none.
- Nothing is drawn as one enormous triangle: the water was a square of 260 to 900 m, and for a frame now and then it lay in front of the road it runs under (`Place.sheet` cuts it into pieces and leaves out what the ground hides). `tools/check/blots.cjs` finds what is there for one frame only.
- `normalize()` of something that can be nothing at all (a speed of zero) gives no number, and a corner of a card that is no number takes the whole card away without a word: the flash and the glow of every blow were missing for months. Divide by `max(length, …)` instead, and let `tools/check/seen.cjs` look for whatever is drawn but not seen.

### Quality and speed

`QUALITY` in `pipeline.ts` has four tiers. Phones start on `medium` unless the player says otherwise. `render/governor.ts` keeps every tier smooth.

With WebGPU it **asks the chip** after every picture how long it worked on it (`stopwatch`), and makes the picture as large as fits into about two
thirds of the time there is. So it turns down long before a frame comes late, there is room for a heavier view, and a phone that is never pushed to
its limit stays cool and keeps its speed. A new size waits for the next cut where it can. Only when the picture is as small as it may get are
things taken away (`LADDER`: mirror, far shadow, air, grass). Ultra on a phone starts at two million dots and moves between 1.25 and three million, which
is every dot an iPhone 14 Pro has. The settings show what it measured ("graphics 9.8 ms, game 3.1 ms of 16.7").

WebGL cannot be asked. There only the coming of frames can be watched, and **every step down is a trial, kept only if frames really came faster**: a
phone in Low Power Mode, or a page inside another page, is held to 30 frames a second whatever is drawn, and reading that as
"too slow" once cut the picture to half its size. It never goes below .45 million pixels. A climb costs up to 60 MB, and phones close a page that takes too
much: two climbs that were the last thing a page did end the climbing for good. Meshes that never move and are far away go on `STILL_LAYER`, so the wide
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
- **Two small pictures of the world, not two large ones.** A phone's chip holds what it draws in a small store of its own, and is slow when that overflows: colour
  (half floats) carries 1/distance as its fourth number, and the second picture is eight bits a number. Nothing may be added there. What is laid over the
  world later (rain, sparks) leaves that fourth number alone (`veiling`). Nothing is read back from memory that was just written.
- **One letter to the chip a frame** (`oneGo` in `lean.ts`): in Safari each `submit` is a trip to another process. Passes that need the same shared numbers at
  different values (shadows, mirror, view) have a letter each, the rest share one.
- **Whoever has no holes is drawn the quick way** (`charMaterial(...).quick`, `F.plain()` in `lens()`): a surface that may let something through (`discard`, dissolving,
  ghosts, somebody close to the eye) keeps the chip from skipping what is hidden behind it. The full shaders are used only while they are needed.
- **Grass is lit at its corners**, and leaves say how much of a pixel they cover instead of throwing dots away.
- **Shaders skip what comes to nothing**: puddles where it is dry, stars by day, shadow where no sun can reach. Inside
  such an `If` a picture is looked up through `within()`, `dFdx` and `fwidth` stay outside, and what is used after it needs `.toVar()`.
  The skipped part must already be nothing at the border, or a line shows there. `branching()` makes shadow look-ups legal there.
- **Far scenery is lighter.** `versions()` in `tools/env/geo.py` keeps up to four simpler versions of every piece, each off by no more than
  `FAR` metres; light and colour painted on the corners count as much as shape. `Place.lighten` picks one for each picture (view,
  mirror, both shadow maps) by how much of a dot the difference could be (`MISS`). `same.cjs full=1` shows what it changes.
- **Grass** stands in patches (`plot`): only those in view are drawn, the nearest first.
- **No litter in a frame.** What is thrown away sixty times a second comes back as a stutter. Lists that change each frame are filled in
  place, and only the part in use goes to the graphics chip (`send()` in `fx.ts`).

### Nothing is made in sight

A shader, a picture or a shape that is needed for the first time holds up the frame that needs it: that was a quarter to half a second for every
leading figure who stepped out, in the middle of a film. All of it now happens behind the dark:

- **`Game.ready()`**, on the loading screen (`trust.draw`: one picture at a time, each waited for), draws unseen whatever has no place and no owner: every kind of effect (`wakeFx`), the ring round a fight,
  a danger strip, his mirror images, the great Forms, a blade and an umbrella.
- **`Game.dress(cast)`** is the dressing room. Whoever appears soon is unpacked, armed and drawn far below the ground, once with everything and once the
  quick way, in the world, in the water and as a shadow; the bodies then wait as spares. Every beat says who appears in it and how many at once
  (`who: ['hina', 'kage*2']`), every chapter who lives in its memory (`past`). `Flow.prep` dresses all of them up to the next change of place while the
  curtain is down, `Ctx.memory` its own in the white. **A new figure in a scene or a wave belongs in `who`**, or the game stumbles over it again.
  They come one after the other, because a picture just unpacked lies in memory twice; nobody is pushed off a full shelf for them; and
  on a slow line it is given up after nine seconds.
- **A new place is drawn whole before the curtain opens** (`newly`, `Place.wake`): three pictures of everything there is, wherever the eye is, with
  the train that comes later, every kind of grass, and the rain that has not begun.
- **A thing is shaped once** (`alike` in `props.ts`): the next sword shares the shape of the first and costs nothing. So never change the geometry of a thing.
- **A wave steps out one with each picture**, not all in the same.
- Easily broken again by: a material made for each object (make one for all, with `onObjectUpdate` for what differs, as `strip()` does); something three.js
  rewrites when it is first drawn (`skinIndex`), so that the second body looks new to it; a shader that goes with its last wearer (`shared()`).

`tools/check/hitch.cjs ch=1` plays a chapter on WebGPU as an iPhone runs it, without drawing a dot, and lists every visible moment in which something was
made or that took long. `why=8` says where the time of the longest went. It should end with "0 shaders made in sight, 0 described anew".

### Loading (`core/net.ts`)

No download is waited on for ever: a request that brings nothing for 15 s (longer on each retry) is dropped and asked again,
because a phone can leave one hanging with no error. `tools/wrap.mjs` cuts big `.bin`/`.glb` files into pieces of about
1.6 MB (`PARTS`), and lists sizes (`SIZES`) for the loading bar. The waiting screen shows bytes arriving, and after 30 s of
nothing says what it is waiting for. A new first-screen file belongs in the list in `main.ts`.

**No place, no picture.** Between two places there is only sky, so `Game.render` keeps the curtain down until a place stands, whoever lifted
it, and opens from there. What a scene waits for is counted in `g.loads`. When the curtain has been down for a moment with something on its
way, `hud.waiting()` says so with the megabytes counting (in ink on a memory's white, at the foot of a chapter card): a dark screen without a
word looks like the end of the game. The title fetches all that the first entry of its menu waits for (`Flow.ahead`), and each part the next place. What is only needed later goes through `later()`: one file after the
other, and only while nothing else is on its way. The rain on the loading screen is plain CSS, which the browser moves by itself however busy the game is.
Try it with `tools/check/slow.cjs`; everything looks fine on a fast line.

### Memory (phones close a page that takes too much)

`render/keep.ts`: three.js remembers every mesh it ever drew.
- `forget(o)` when something leaves for good. `geometry.dispose()` alone is not enough.
- `handOver(texture)` drops the decoded pixels once the graphics chip has them.
- `shared(material)` and `keepShaders()` keep shaders alive when their last wearer leaves, so they are not built again.
- Bodies are reused: `figure(name)` borrows one, `fig.free()` gives it back. `SIZES` in `figure.ts` sets how large a
  character's sheets are per tier and how many MB of idle characters are kept. A new part of the story puts away whoever has no part in it (`clearShelf`).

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
  speaks first (`cam.star`, set by `st.say`); where two do not fit side by side it also steps back, and `st.two` looks at them one behind the other. Close-ups of things are left alone.
  `has: ['kaito', 'hina']` in a shot names who must be in it, and what: any object may stand in the list (the doll in his hand). Frame for a wide screen; check with `heads.cjs w=390 h=690` and `board.cjs w=258 h=559 cols=10 rows=4 every=9`.
- A camera beside a tree or post sees the edge of its shadow as a ruled line across the field: stand off that line.
- `Flow.watch()` restarts the part if the screen stays dark for 14 s with nothing loading, spoken or pressable.

### Filmed

`story/stage.ts` directs; the chapters only say what is seen. A picture is composed for a wide screen with the bars down (they hide a fifth of the height).

- `cu` a face, `eyesOn` nothing but the eyes, `ots` over a shoulder, `two` both, `hand` a hand or what it holds, `along` the eye goes along or around, `vertigo` the
  world rushes away behind a face that stays, `shot` anything else. `az` is the angle on somebody, 0 in front, positive to their left. `cu` picks an angle nobody
  else stands in, steps back through a longer lens where there is room, sinks to look into a bowed face, and leaves room on the side they look to.
- **A cut follows the voice**: `say` holds a new picture back for a breath, so one hears who speaks and then sees them. `{ now: true }` cuts at once. In a long line the eye goes to
  the one who listens and comes back closer; `{ cover: false }` where one picture must hold.
- Whoever sits or lies is filmed from the height of one who kneels beside them (`cu('kagari', { h: .35 })`): from below, a collar hides the chin and a knee the rest. Two people in one picture, one near and one far,
  need one lens that goes from the one to the other: `focus: () => (g.cam.st > 2.5 ? far : near)()`.
- A film between two people is measured from where they stand, and a player may have run off or turned round while the boss was being unpacked: `duel()` puts them back and `entrance()` turns them to each other first.
- `cut: [[.4, () => st.hand(...)]]` in `say` cuts at that part of the line, by your own hand ; one that sets no camera (only a gesture, a face) keeps the picture there is (`cam.keep()`). Nobody else is shown meanwhile, and `chat` takes such cuts too: `[id, cuts]`. Two or three short pictures say more than a long one:
  `tools/check/cuts.cjs` lists every shot that stands too long.
- Show the thing itself: `hand`, `bell` (the bell on his sash, with `src/chars/charm.ts` it swings by itself), `st.lay` (the sheath put down on the ground), `cu.ebbL` / `ebbR` (a hand that turns to light, `ebbing` in `toon.ts`).
- `st.glass(who)`: somebody who is only in the water. Turn the camera over (`roll: PI, roll2: PI`) and a reflection stands upright (chapter five, `e06`).
- **After a fight everybody stands where it ended.** Shots there are given from the two of them (`p`, `d`), never from a place on the map.
- **Nobody without a head**: `cu` turns to an angle in which nobody else is cut off at the neck. In your own `shot`, keep whoever stands beside the lens out of it, or whole in it. `narrow()` leaves more air round people who are far away.
- **A scene opens on its own first picture.** The curtain stays down over a new place until a shot has been made there (`cam.lost`), so load whoever plays in it first and make the picture then.
- What is sharp follows the eyes (`focus`), and `rack` turns the ring when the other one speaks. There is film light in scenes only (`U.key`, `U.back`, set in `camera.ts`): from the side the sun
  is on, or `light: -1 | 1`. A very bright moment wants a darker mood, not less film light: `g.setMood({ ...MOODS.x, sunPow: .2 })`.
- **Light is made for a picture, not for a place.** `light` in any shot may be a whole set-up (`Film` in `camera.ts`): `side` the lamp comes from, `key` how strong, `back` the rim behind, `up` from below, `veil` the haze over what is far, `shade` how dark the side away from the lamp, `mist`, `col`. Night and grief want little key and much back. Whoever is filmed gets the finishing of a
  film with it (`veil`, `shade`, `mist` in `pipeline.ts`: five variants of the last pass, all made behind the curtain).
- **Manga panels**: `await st.panel(0, 2, { tint })` freezes the picture into the left half of the page, the next shot plays in the other; `st.unpanel()` lets them fly. Two or three, at the height of a scene, never in a quiet one. `st.recall('rain')` lays photographs of the past over the picture, `st.still('glad')` a single one (`STILLS` in `album.ts`, photographed by `tools/album.cjs` like the album).
- **Does the picture show what the words say?** Read a scene with the sound off. When she says that the doll will stop the rain, one sees the doll; when he says to cut off its head, two fingers do it.
- `st.behind(k, { at })` looks past somebody at what they see; `st.palm` shows what lies in an open hand. `slide` in a shot moves the picture on the page, for panels.
- Umbrellas: `st.lean(who, u)` keeps one upright whatever the hand does, its canopy framing the head. One between the lens and a face steps aside until the next cut (`shades` in `game.ts`). Those that circle Shigure lie aslant in films: high behind her, and in front they sink and stand upright (`Shigure.sync`).
- The glow of a lamp fades within a metre or so of the lens, or a lantern beside the camera whitens the picture.
- **How a boss steps in** is in `story/entrances.ts`: a few seconds of film between the last word and the first blow, with their own move, their sign and their name. The boss of the fight plays in it (`st.guest`),
  the hero answers (`answer`), and everything is put back in `finally`. Whoever was beaten there before goes straight to the fight. `Boss.film` is the short turn when it gets worse. `tools/check/meet.cjs` photographs all of it.
- The big signs of a new wave (`letters`) are hidden while a scene plays.
- Look for a picture first (`tools/check/scout.cjs`: one place, many cameras), and look at a whole scene as a storyboard before and after changing it: `tools/check/board.cjs`, wide and upright.

### Acted

Every line has a performance (`tools/anim/acting.txt`: resting pose, feelings and when they come, what the body does). `st.say` plays it by itself: body `v_<line>`, face, lips, eyes.

- A line begins and ends in its **resting pose** (`q_stand`, `q_kneel2`, ... in `poses.json`). `st.play(who, 'kneel_both')` and the other old names are led there by `TO` in `anim/acts.ts`; what a hand held goes on
  being held. From one to the other people go by a motion of their own (`moves.json`: kneeling down, getting up), and a line that begins meanwhile waits for the body, not for the voice.
- A performance starts only from the pose it was made for. If somebody only stands there and talks, compare the pose in `acting.txt` with the one the scene puts them in.
- Whoever listens nods or shifts their weight in long lines (`LISTEN`), and looks at the one who speaks. In an extreme close-up a body keeps still (`calm`).
- Walks are chosen by speed (`paced`), so that no foot slides.
- A quiet gesture that has to be exact is written, not generated: `v_<line>` in `moves.json` lays keys of one hand over the performance of that line (Kagari reaching after him, `v_d20`). While nobody speaks, small motions
  of their own (`rest`) keep people alive.
- **Both hands, written down.** `"v_<line>": { "both": 1, "keys": [[t, { "R": [x, y, z], "L": ..., "look": [yaw, pitch], "s": [yaw, pitch, roll], "cR": .8 }], ...], "to": "<pose>" }` in `moves.json`: feet and seat stay as they rest, arms, trunk and head follow the keys
  (hands are measured from the neck, x to the figure's left, z forward). `"loop": 1` makes a resting pose of its own that breathes (`offer`), and `from` / `to` tie a line to it. `pL` / `pR` is the first finger: up to .6 it points, from .8 on it and the second are a pair of scissors, shut, and at 1 open.
  Leaving such a pose needs a `st.play` of the ordinary one, or the next line does not fit. A gesture that moves the whole body is a clip in `clips.py` named `h_<line>`; `ev.to` in it says in which pose it ends.
- `st.carry(who, 'lunch')` holds one arm in a clip while the rest of the body acts and walks on. `st.ears('tsubaki', 1)` lays a fox's ears back.
- Whoever looks at somebody **keeps the head still** while the body bows, sways or walks (`trunk` in `figure.ts`): the neck gives way at once, and the eyes never have to climb behind their lids to make up for it.
- The generator was trained on people in chairs with a back. Those who sit on an edge (`"open": 1` in `poses.json`) are sat upright (`situp` in `acted.py`).
- **Whoever sits needs something under them.** `sit_edge` holds the thighs `.376` (the young Kaito) and `.226` (Hina) above the pose's own floor: put them that far below the boards, far enough forward that the shins hang free of the edge, and give a coat its seat (`fig.springs.seat = { p, f }`:
  a point of the edge and the way the legs hang; cloth behind the edge lies on it, cloth before it falls). A look from the side tells at once whether somebody sits on air. Whoever climbs a step gets it as points of the walk (`e87`), or they float up a ramp nobody sees.
- `tools/check/acts.cjs` measures all performances in two seconds: nobody may sink into the ground, lie down, lean back on nothing (more than 17°) or walk off in one. The generator likes to kneel too deep: `ground()` (`solve.py`) lifts whoever does until knees and toes rest on
  the floor, and `calm()` (`perform.py`) makes the way out of the resting pose and back as long as it takes to be without a jerk.
- Whoever holds a thing with a handle has a closed hand, whatever the clip says (`grasp`), and an arm that hangs straight down with a bare sword stands a little off the coat (`clear`). In scenes (`Figure.scene`) sleeves, scarf and coat lie under the arms and never over the hands
  (`under` in `anim/springs.ts`). `fig.tremor = 1` lets the hands shake; sobbing does so by itself; `st.release()` ends it.
- **Hands** (`hands()` in `figure.ts`): fingers and thumb close around what they hold. The left hand finds the hilt by itself (`Hilt` in `anim/body.ts`): when a clip brings it close and closed, the shoulder comes along and the sword gives
  the last centimetres. It needs `userData.grip` on the weapon; `tools/check/grip.cjs` measures it. What is held sits where the palm really is
  (measured from the hand's own bones), and `WRAP` says how far each joint bends round a handle. `tips.L` / `tips.R` is where a string is held; a thing that is only held loosely says `userData.loose`. A sheathed sword is part of the body
  (`held.saya`): `Hilt.home` brings the hand to it, `home()` in `clips.py` poses it there, and the ends of the sash give way (`aside`).
- The face is made from the sound of the voice (lips, cheeks, brows), the feelings are laid over it (`chars/face.ts`), and the eyes move by themselves (`gaze` in `figure.ts`).
- `st.mime(who, id)`: lips that move, and nothing is heard.
- Hina's album beside the closing credits (`story/album.ts`) is photographed from the scenes: run `tools/album.cjs` again after changing how things look.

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
- **Blows have weight** (`Track.beat` in `animator.ts`): a cut is prepared slowly, struck fast, and rests before he lets go of it, unless the player is already asking for the next one (`eager`). The time of the hit itself does not move, so nothing changes in how a fight plays. The blade is drawn longer while it cuts (`smear`).
- **Blades that lock** (`clash` in `game/moments.ts`): in the last third of Itsuki, and of what wears his face, a deflected or answered blow can end in a lock. Every tap pushes, he pushes back; won, it breaks his guard, lost, it costs eight health and never the fight.
- **The last cut of a fight** (`lastCut`): if a blade ends it from near by, the world holds its breath for .8 s, seen from low down past whoever falls. Control is back after 1.2 s.
- **The last cut of a boss** (`finish` in `game/arts.ts`) is a film of eleven seconds: across the field, blade against blade, eyes, the stroke, silence, and what they have to say. From the second boss on it can be skipped; "Special moves: Short" plays only its end. The last one of all carries five pictures of the story (`carried`).
  `tools/check/moment.cjs` and `meet.cjs what=cut page=1` photograph all of these.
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
independent of frame rate, banks with turns, and each chain has a cone it cannot leave. A chain named `rib_mask…` hangs over a face: it can swing away from it and never back through it.

Whoever lands must be given a pose for lying there: a clip that ends in the air leaves them bent backwards on their feet. Foes
go `air`, `down` (`fallC`), `rise` (`riseC`); a cut while they lie there lifts them again. A broken guard is `breakC` to the knees,
then `weepC` round and round, and `breakC` again from `upT` to stand up. A clip that leaves the feet off the ground, or places
them itself, belongs in `OFF_FEET` (`chars/figure.ts`). Look at every new move from the side: `tools/check/side.cjs`.

## Making things

Python needs numpy, scipy, Pillow, trimesh, embreex, shapely, mapbox_earcut and meshoptimizer.

| What | Command |
|---|---|
| Surfaces | `python tools/env/textures.py [preview.png] [names]` |
| Foliage | `python tools/env/leaves.py only 2` paints one cell of the sheet anew and leaves the rest alone; without `only` the whole sheet comes out a little different |
| Clouds | `python tools/env/clouds.py heap` or `deck`, with an optional preview (`tidy` removes crumbs and pinholes) |
| Places | `python tools/env/levels.py l1 [l2 ...]` |
| Clips | `python tools/anim/clips.py`; only the great Forms: `python tools/anim/arts.py`; one new clip, the rest untouched: `clips.py add <name>` |
| Acting | see below |
| Album | `node tools/album.cjs [only=rain,bell]` with the game being served; the stills that scenes lay over the picture are made with it |
| Opening | see below |
| Cast | `tools/chars/all.sh [kaito ...]`: `cast.py` for each, then `solid.py`, which finds what of a body has no holes (it always has to come last) |
| Voices | see below |
| Lettering | `python tools/fonts.py` after new kanji or accents |

**What grows** (`tools/env/kit.py`): `tree()` is the everyday one with painted leaves. An old bare one is grown by `cherry()`: a trunk in folds (`limb`), limbs that go wide before they go up (`grown`), three more orders of twigs,
posts under the heavy limbs (`crutch`), a straw rope (`girdle`). It gives back where it would flower; the place keeps those points (`extra=dict(bloom=...)`), and `Place.bloom(u)` opens painted bunches on them, from the trunk outwards
(`blossoms` in `paint.ts`). A place with `petals` has no tree and lets them rise from the water. `fx.bloom` strews a handful from two open hands, in the colours of the light that is there. What drifts in the air is cut from corners, a shape for each kind (`flake` in `weather.ts`): a picture with holes would cost a phone more.

**Hand-made things** (`tools/env/kit*.py`). What people have made shows who they were. `pen()` draws with a child's brush on any surface, `doll()` hangs a paper-and-cloth doll with a face, `washi()` is paper with a lamp behind it, `andon()` the lamp the two children painted, `waiting()` the window where they
wait up (`machiya(wait=z)`), `lived_in()` (`kit3.py`) the room of the house: three cushions and four pairs of eyes on the wall. A castle wall (`ruin`) is `fitted()`, every stone cut to its neighbours, with a piece of its white wall (`dobei`) and `ivy`. Coats of paint lie at least 1.2 mm apart: a place stores its corners in half millimetres.
All kits draw from one stream of random numbers: give a new thing a generator of its own (`back = own(g, key, draws=n)` … `back()`), or everything built after it moves.

**Small things people hold** (`src/chars/props.ts`): `rainDoll(cu, sad, cord, big)` hangs from the finger tips (`userData.hang`), `lunch`, `pillow`, `cat` (`perch`: it sits on something), `flood` the water in a dream. A new one is written with `Shape` and wears the shader of the figures. Take a thing out of a hand with
`delete figure.held.R`, never with `null`. Letters are paper with real folds and a hand of their own for each writer (`LETTERS` in `story/kit.ts`). A photograph that no scene shows is posed for: `tools/album/<name>.ts` exports `pose(c)`, and `tools/album.cjs only=<name>` takes it.

**Sounds** (`tools/audio/sfx.py`) all come from one stream of noise. A new one goes into `late()`, which gives the stream back as it was, so that nothing else changes by a single bit.

**Faces, drawn** (`tools/chars/paint.py`, `facemap.py`): brows are strokes that swell and end in a hair, teeth are one bright shape with a line under it, the whites are shaded under the lid. The map that says where light ends on a face has no islands: hollows are filled up to their rim. Of sun and lamp the stronger one
draws the shadow on a face, never both.

**How loud** (`src/audio/audio.ts`): while somebody speaks, everything else steps back (`room`, `bedG`), most in the rain, and comes back half a second after the last word. A voice stands 9 to 13 dB above the rest; measure that after a change. Shouts
have several takes (`k_light1`, `k_light2`): `voice('k_light')` takes one that was not the last.

**Voices** (`tools/audio/record.py`; how each line is said: `direct.txt`): `node tools/audio/lines.mjs > lines.json`, then `ask` writes the requests for VoxCPM2 (Apache 2.0; the C++ port `audio.cpp` runs it without a
graphics card, about 20 s a line on four cores), `judge` listens to every take (are the words right, how natural, how high, how fast), `choose` picks and says which to ask again, `master` cuts and levels, `pack` writes
`public/audio/v_*.bin` with the track of the face right behind each voice. The cast was designed from descriptions; nobody's voice is imitated. The credits say that they are made with AI: leave that in.

**Faces** (`tools/anim/faces.py`): NVIDIA Audio2Face-3D turns each voice into 52 movements of a face, brought here onto what these faces can do. It runs between `master` and `pack`.

**Performances** (`tools/anim/perform.py`): `jobs` writes what NVIDIA Kimodo has to make from the words in `acting.txt` (`kimodo.py`, two minutes a line on four cores), `pack` brings it onto the cast's bones, stretches it to
the length of the voice and ties both ends to the resting pose. A recorded dancer or anybody else from the CMU database comes in through `cmu.py`; `parts` in `moves.json` cuts several recordings into one motion. The encoder of the words
needs 9 GB of memory: never beside the voices.

**The opening** (`tools/opening`): a film of 43.5 seconds, shot in the game itself. `shots.js` is the cut: every shot with its place in the song (160 beats a minute, nine pictures a beat, 24 a second), who stands where, what the eye does and what is written over it. `film.cjs` sets each one up in the running game and photographs
it picture by picture (`part=1/3` side by side; about 25 minutes in all; `every=9` for a first look), `cut.sh <pictures> <out.mp4>` makes the film of it (17 MB; larger looks no better). The song is the cue `opening` in `tools/audio/score.py`. In the game `ui/film.ts` shows it between the storm and the first night, and from the title: it is fetched while the title is read, runs without sound of its own, and
the song follows it (`reel` in `audio.ts`). Nothing waits for it for more than a few seconds. There is one for wide screens and one for upright ones. **It has to be filmed again when figures or places change their looks.**

**Solids** (`tools/env/geo.py`): a `lathe` profile runs from the top down to be seen from outside, from the bottom up to be
seen from within (a well, a bowl). Turned the wrong way it looks like a black hollow, not like an error. `box` is closed;
keep it so. Loose pieces that a scene brings along (`gtrain`, `gbench`) are small places of their own, loaded with `Place.load`; only the
place one stands in is told to keep still (`Game.enter`), so these can be put down and moved.
Small pieces on a figure need normals that point outwards: the shader of the figures sets a surface that faces away from the eye back by a centimetre (`layered`), and a light worn on paper then burns behind the paper, unseen.

**Things that woke up** (`src/chars/yokai.ts`): the lantern and umbrella ghosts are built in code from `sheet()`, a paper surface
of rows and columns with its own colours, creases and holes. Parts that move are named child groups (`jaw`, `lids`).

**Tailoring** (`tools/chars/outfit.py`): a `Tailor` cuts garments from cross-sections of the body under them, so nothing
needs to be fitted by hand. Collars, lapels, plackets and shoulder boards are pieces of their own. Skin that is always
covered is removed, so it cannot poke through. `sleeves(bend=)` gives a wide sleeve room in the crook of the arm, `bobbles()` ties a child's hair. `dye.py` paints cloth as folds first and colour second, and its relief is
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
| `tools/check/leave.cjs ch=1 beat=6 line=ma10 t=2 do=leave` | Skips (`skip`), leaves for the title or starts again (`again`) at exactly that moment of a line, or of a fight (`what=clash`, `finish`, `last`), and says what is left lying about |
| `tools/check/slow.cjs url= mbit=1` | The start of the story from a built copy on a phone's bad connection, with real taps: what is on the screen second by second (`save=2,0` continues there, `early=1` presses Enter too soon) |
| `tools/check/view.cjs out=v/a scenes=street,stage` | Photographs places as a phone shows them, with brightness numbers |
| `tools/check/line.cjs out=v/a ch=3 beat=6 ids=c60` | Photographs chosen story lines. `around=mio` shows a face from sixteen sides, to pick an angle |
| `tools/check/board.cjs out=v/b ch=4 beat=6 from=md9 to=md11 every=.8` | A storyboard: a picture every so many seconds between two lines (or `only=d82,d83`), `w=300 h=650` for an upright phone, `page=1` with everything that lies over the picture. The way to judge acting and cuts |
| `tools/check/cuts.cjs ch=1` | The cutting room: every shot longer than 5.5 s, what is said over it, how far the eye travels, and the length of the middle shot. Draws nothing, so it takes 20 seconds |
| `tools/check/scout.cjs out=v/a.jpg place=l2 at=f3 shots='[...]'` | One place, many cameras, one sheet: finding a picture before a scene is written |
| `tools/check/meet.cjs out=v/m boss=mio` | How a boss steps into the ring (`what=meet`), gets worse (`turn`, `turn2`) and gives way (`last`); `what=cut page=1` is the film of his last cut (`short=1`: with short films) |
| `tools/check/moment.cjs o.jpg what=clash` | Blades that lock, or the last cut of a fight (`what=last foe=oni`), forced and photographed |
| `tools/cover.cjs out=v/cov.jpg frames=6` | The picture people see when somebody sends them the link (`tools/host/cover.jpg`): the title without its menu, a row of moments to choose from. Run it alone, and again when the figures or the street change |
| `tools/check/reel.cjs <mp4> <dir>` | The opening film in the running game: shown, skipped, late, broken, missing; the phone turned or put away in the middle of it (`turn`, `away`). Run it alone: a busy machine plays no film, and the game rightly goes on without it |
| `tools/check/acts.cjs`, `grip.cjs` | Every performance and every hold on the sword, measured |
| `tools/check/face.cjs` | One face through all its feelings, or through a line; `light=1` lit as in a scene, `look=.5` the whole figure |
| `tools/check/heads.cjs out=v/h ch=4` | Every spoken line of a chapter: a head cut off by the frame, a face covered by anything at all (the frame is drawn with and without the head and compared), feet that hover or sink. `w=1024 h=768` for a tablet. Run it after touching a scene |
| `tools/check/rest.cjs out=v/r ch=4` | The same lines, asked what holds everybody up: whoever sits beside the bench, kneels in the air or leans on nothing. Run it after moving a seat, a mark or a person |
| `tools/check/hidden.cjs out=v/h ch=2` | The same measurement in fights: how much of the hero can be seen, twice a second |
| `tools/check/side.cjs out=v/s who=husk what=fall` | Films a body from the side: thrown and getting up (`fall`), guard broken (`break`), or any clip by name |
| `tools/check/ui.cjs out=v/ui` | Measures every on-screen piece at five phone sizes and lists overlaps |
| `tools/check/phone.cjs out=v/ph` | The real page in real time: touch, sound, hiding, turning |
| `tools/check/alarm.cjs [places=l3b:sea] [gone=1]` | Does the game's own look at its picture (`render/trust.ts`) ever cry wolf? It looks round in many places of every map. A false alarm loads the page again in the middle of a fight, so it must end with "0 false"; `gone=1` takes the walls away and counts how often that is noticed. Open roofs, things that swing and twigs thinner than a dot are not held against the picture |
| `tools/check/webkit.sh build <dir>`, `run <dir> <files>` | Safari's own shader compiler, built here: does an iPhone take every shader of a `phone=1` run? |
| `tools/check/reach.cjs` | Can every goal be walked to? |
| `tools/check/film.cjs out=v/r.jpg art=dragon` | A great Form as a contact sheet, anywhere and against anyone (`place= at= mood= boss=`), whole, `short=1` or `skip=1.5` |
| `tools/check/strip.cjs out=v/s.png clips=w_iai,w_draw` | One row of pictures per clip: the quickest way to judge a move |
| `tools/check/fx.cjs out=v/f.jpg js=<file>` | A contact sheet of effects staged by a small script |
| `tools/check/cover.cjs out=v/c place=l1` | The great Forms from random places in every fight: the shots in which something stands before him |
| `tools/check/practice.cjs out=v/p` | The practice street as somebody would use it, with touch or keys. `badge=1`: with a host's badge in the corner, and nothing of ours under it |
| `tools/check/same.cjs out=v/d` | An old copy of the game against this one, dot by dot, in twelve places (`scenes.cjs`), also in the middle of a film |
| `tools/check/mouths.cjs out=v/m ch=4` | Can one see the lips of whoever speaks? Three looks in every line at both corners of the mouth and at the chin; what is in between (a collar, a hand, hair) is named and photographed. About 40 s a chapter. |
| `tools/check/twins.cjs a=v/old b=v/new out=v/t.jpg` | Every line of the story as two copies show it (`heads.cjs all=1`), old beside new: has a scene lost something? |
| `tools/check/cost.cjs`, `speed.cjs` | How much there is to draw, before and after; what a frame costs the processor. Run them alone |
| `tools/check/hitch.cjs ch=1` | What would make a phone stumble: every visible moment of a chapter in which a shader, a picture or a shape had to be made first, or the program took too long. `arts=1` with the great Forms, `why=8` with reasons, `all=1` also what happens in the dark |
| `tools/check/dots.cjs` | Single dots that burn, in the picture and in the mirror, read in their full brightness. Must end with "0 dots". |
| `tools/check/blots.cjs` | What stands in one picture and is gone in the next: draws every frame along a small move of the eye, compares neighbours, and names what has to be left out for a find to go. Thin lattices in the mirror of a very small picture are found too; those are not worth a worry. |
| `tools/check/seen.cjs` | Is what should be seen really seen? Every effect and every warning on the ground, in rain, on water, in grass and in the last place: the picture with it against the picture without it. Must end with "all seen". |
| `tools/check/frame.cjs` | The bill of one frame as an iPhone's chip would write it: passes, what is read from and written to memory, letters |

## Packing

`vite build` runs `squeeze` (`vite.config.ts`): models and binary files are deflated behind the four letters `WTZ1`, and
`core/net.ts` unpacks them, because plain web hosts do not compress such files. For a host that serves only pages, pictures
and text, `node tools/wrap.mjs <dist> <out>` turns every `.bin` and `.glb` into text and tells the page so (`WRAPPED`). With a third word, a folder the page
does not have yet (`v2`), everything the game downloads goes in there (`FROM`): the new version then arrives in several parts beside the one being played, and the last part, with `index.html`, changes over at once.
The claude.ai page is made this way (`v3` is the one being played now). One state of such a page may hold 256 MiB in all, old folder and new one together: send the
small files first while there is room, and what is left in the last call, the one that brings `index.html` and takes the old folder away.
The page must also start inside a frame without storage: `localStorage` may throw.

For a normal web address, `node tools/host.mjs <dist> <https://the.address/>` adds what a link needs: the picture people see when it is sent, an icon and
full screen for the home screen, and `_headers`, so that a browser keeps everything whose address changes with its content (`tools/host/` holds the pictures).
https://weeping-thunder.higgsfield.app is made this way: the finished folder is `app/public` of the site "weeping-thunder" there, with no server code. That
host puts a badge in the bottom corner, where the thumb fights; it stays, and `--foot` in `style.css` lifts the buttons, subtitles and lists above it.

## Saving

The save holds the chapter, the part (beat) and how far into it (`story/progress.ts`): the scenes, fights and duels already
behind, the waves beaten of a fight under way, and where he last stood; written after each step, every second of walking,
and when the game is put away. Continue plays the part again from its start: what is behind passes at once (walks too),
and he is put back on his spot. So a part must run the same steps in the same order each time, and what a step leaves
behind must be there when it is only skipped through. Dying and "Start this part again" begin the part afresh.

## Releasing

The site is built by `.github/workflows/weeping-thunder-pages.yml`, only when `weeping-thunder/RELEASE` changes. It puts Vowbreaker
at the root and this game in `/weeping-thunder/`. The `github-pages` environment accepts only branches its owner has listed
(Settings, Environments, github-pages, Deployment branches and tags). A run from any other branch fails within seconds with
"not allowed to deploy to github-pages": nothing is waiting for approval then, the owner has to add the branch first. That is
the owner's decision; do not work around it. Raise the number in `RELEASE` when a version is finished and the branch is listed. The
file does not exist until the first release: create it (`1`) once the branch is listed. Merging into the default branch is not
another way: every push there runs `pages.yml`, which puts that branch's own game on the front page in place of Vowbreaker.
