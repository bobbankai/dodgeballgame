# Weeping Thunder (哭雷) — design

An original anime action game in three.js on WebGPU. Third person, stylish sword combat, five chapters
and an epilogue. A first playthrough should take 35 to 45 minutes. Separate from Inkbound and Emberfall: nothing
is shared with them at runtime.

## Premise

Three years ago the **Long Rain** fell on the valley of Amagiri for seven days, and took thousands.
When someone dies with something left unsaid, the words do not die with them. They rot, and grow a body.
That is an **Urei** (憂い, "sorrow"). The **Tomurai** (弔い, "mourners") are the swordsmen who cut them.
At the moment of the cut the mourner hears the words that were never said. *Cutting is easy. Listening is
the job.*

## Cast (all models restyled from CC0 VRoid samples)

| Who | Base | Look | Role |
|---|---|---|---|
| **Kaito Minase**, 17 | HairSample_Male | navy-black hair with a white lightning streak, blue eyes, torn dark haori with storm lining, red scarf, bell at the belt | player |
| **Hina Minase**, 10 | Vivi | brown bob, yellow raincoat, red umbrella | his sister; the voice in the bell |
| **Kagari** | Darkness_Shibu | crimson bob, captain's white coat | captain; carried Kaito out of the flood |
| **Itsuki Kurose**, 18 | Sakurada_Fumiriya | silver hair, amber eyes; later black-lightning marks | best friend; Chapter 4 boss |
| **Shigure, the Umbrella Mother** | Sendagaya_Shino | drowned indigo kimono, veil of rain, halo of umbrellas | Chapter 1 boss |
| **Tsubaki, the Fox Dancer** | HairSample_Female | white hair and fox ears, vermilion stage robes, fans | Chapter 2 boss |
| **Mio, the Last Conductor** | Victoria_Rubin | long pale hair, conductor's coat and cap, lantern-staff | Chapter 3 boss |
| **Kokurai, the Weeping Storm** | HairSample_Male | Kaito in negative: white hair, black skin split by light | final boss |

## The spine of the story

Kaito carries Hina's bell and hears her voice in it. He was struck by lightning the night she died and cannot
remember her last words. He became a Tomurai to find the Weeping Storm, the Urei of that night, and kill it.
Each person he cuts teaches him one part of what he refuses to see:

1. *Shigure* never got to say **"I'm home."** — the living wait too.
2. *Tsubaki* never got to ask **"Was it beautiful?"** — someone has to stay and watch.
3. *Mio* never said **"Don't go"**, so she never lets the train arrive. — keeping someone is not loving them.
4. *Itsuki* could not cut his own little brother, and feeds him instead. — he is what Kaito will become.
5. The Weeping Storm is not Hina's sorrow. It is **Kaito's**. He is alive, but the words he never said grew
   a body the night she died, and the voice in the bell is Hina, held here by him.

What he never said: that afternoon he shouted *"Stop following me. I wish I didn't have a sister."* He went out
without an umbrella. She came out into the storm to bring it to him. Her last words, which he hears only at the very
end: **"You forgot your umbrella, nii-chan."** She had tied a rain doll (teru-teru-bōzu) to it so that it would be
sunny for him tomorrow. She was never angry.

Rain dolls hang at every checkpoint. The umbrella, the bell and the doll run through every chapter.

## Chapters

Each one is: title card, three to five fights with something new in each, a place worth looking at, a boss with
two or three phases and one idea of its own, the boss's **last words** (backstory), then a **memory** of Hina.

| # | Title | Place and light | New | Boss idea |
|---|---|---|---|---|
| 1 | **Lantern Rain** | flooded lantern street, night, rain, wet stone, paper lanterns | basics, parry, Requiem, *First Form: Thread of Rain* | umbrellas shield her; deflect them back |
| 2 | **Nine Days' Dance** | maple valley at golden hour, falling leaves, a stage over water | air combat, *Second Form: Scattering Leaves* | she fights to a beat; afterwards you **sit and watch** her last dance |
| 3 | **The Last Train** | a train crossing a mirror sea under stars | fight along the carriages, *Third Form: Drum of Heaven* | carriages, then the mirror sea; bells call the train through the arena |
| 4 | **The One Who Couldn't Let Go** | the ruined Tomurai citadel, wind-blown grass, storm light | *Weeping Thunder* (the last great Form) | duel with a mirror of your own moves |
| 5 | **The House at the End of the Rain** | red spider lilies, black sun, then rain | *Zero Form: Clear Sky* | the storm, then the storm's true size, then no fighting at all: carry the umbrella |
| – | Epilogue | the same valley, morning, clear | | |

## Combat

Light string of five, heavy finishers branching from each light, launcher, air string, dive. Dodge with a perfect
window (time slows, next hit is a flash-step). Block and **deflect** (tight window) breaks posture. A broken enemy
can be given a **Requiem**: one cut, an ink impact frame, their words. Hits fill **Thunder**; Forms spend it. They also fill the ring round
the crest, and a full ring is one **great Form**: the world stands still for a short film, and one blow ends it.

| Great Form | From | What is seen |
|---|---|---|
| 雨断 **Rain, Severed** | the start | the rain stops in the air; he puts the sword away; one draw, and the drops fall in halves |
| 千糸 **A Thousand Threads** | First Form | he passes through them too fast to see; threads of light stay where he passed, and are all cut at once |
| 葉嵐 **Storm of Leaves** | Second Form | the leaves rise with him in a column; he comes down through the middle of it |
| 落天 **The Sky Falls** | Third Form | he leaps through the clouds to where the moon is, and falls back as lightning |
| 哭雷 **Weeping Thunder** | Chapter 4 | a dragon of lightning comes down to his raised sword, and goes where he points |

Enemies: Shizuku (dripping husks in paper masks), Kasa (umbrella yokai), Chōchin (lantern ghosts, ranged),
Yoroi (armoured hollows), Kage (assassins), Oni (brutes).

## Look

Anime-bright, painterly, high contrast between warm light and cool shadow. In order of importance:
1. **Characters**: cel ramp with hue-shifted shadow, clean faces (smoothed face normals), hair highlight band,
   depth rim light, ink outlines of constant screen width, light from lamps and lightning wrapping the figure.
2. **Places**: chunky hand-made shapes, painted textures (CC0 scans passed through a painterly filter), edge wear and
   occlusion baked in, brush-broken shadow edges, bounce light, moss, wetness, snow.
3. **Air**: height fog lit by the shadow map, god rays, painted cloud skies, rain, leaves, petals.
4. **Effects**: lightning, slash arcs, impact frames, shockwaves, decals.
5. **Finish**: AO, bloom, depth of field in scenes, filmic grade per chapter.

Quality tiers: `ultra`, `high`, `medium`, `low` with dynamic resolution. WebGPU first; three.js falls back to WebGL 2.
