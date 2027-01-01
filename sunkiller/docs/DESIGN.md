# The Boy Who Killed the Sun

Dark fantasy action-adventure. three.js on WebGPU. A prologue, four chapters, three endings.
The priority order for every decision: **1. animation and cutscenes, 2. the ability cinematics,
3. mood and light, 4. everything else.**

## Premise

The sun used to hang low over the summit of the Sunstair, close enough to touch. Seven years ago a
ten-year-old boy, **Lior**, carried his dying sister **Orli** (6) up the stair to borrow a little of its
warmth. He touched it and it broke. The world went dark, and the **Hush**, a darkness that eats sound,
came in through the hole. What was left of humanity went underground.

Lior is seventeen. The last live cinder of the sun is lodged in his right arm. He wants to put it back.
Everybody he is trying to save is hunting him.

**The twist.** Orli is not dead. When the sun broke she shut the door behind it with herself: her soul
fills the hole and holds the Hush out. There is only one hole. If the sun goes back, there is no room
for her.

**The bracelet.** Their mother could only afford four letter beads, so she strung them in a ring: start
on one bead and it reads L-I-O-R, start on another and it reads O-R-L-I. Both names mean *my light*.
(Both really are Hebrew names meaning "my light", and really are anagrams.) The bracelet carries the
whole story: comfort in the prologue, the test that exposes the lure, the key to the true ending.

**Glim**, the mote of light that has followed Lior for seven years, is the bit of Orli that could get out.

## Cast

| Who | What they want | Look |
|---|---|---|
| **Lior**, 17 | to put it back | black hair burnt gold-white at the tips, amber eyes with a sun-ring iris, right arm charred black and cracked with gold, travelling coat, half cloak, his sister's long yellow scarf |
| **Lior**, 10 | to make her warm | same boy, small, linen shirt |
| **Orli**, 6 | to know if they are there yet | small, white-blonde hair, cream night-dress, the yellow scarf; as a spirit she is made of light |
| **Orli**, 13 | true ending only | hair darker, the scarf, a summer dress |
| **Hesper**, First Lantern of the Vigil | never to have opened the gate | long black coat, short cape, brass, grey streak, lantern-lance. She was the guard who let the children through, because the boy said please |
| **Pim**, 8 | to know what colour it was | born after; patched hood, sells paper suns |
| **The Vigil** | the boy's head | hooded, brass masks, lantern-spears |
| **Glim** | to stay near him | a moth-sized mote that chimes |

### The giants (what the Hush makes out of what people lost)
1. **The Mourner**: a stag the size of a church, all ribs and antlers, a skull that weeps black. Hundreds
   of dead lanterns hang in its antlers, one for everyone it took. When it dies they light again, one by
   one, and rise.
2. **False Dawn**: an angler leviathan under the black lake. Its lure looks like sunrise with a little
   girl standing in it. The mountains on the horizon are its teeth: you are already in its mouth.
3. **Nadir**: the night itself. Two hands the size of hills reach round the dead sun; the dead sun is
   its pupil, and it opens.

Small Hushborn: **Skulk** (hound: circles, lunges), **Husk** (tall, long arms: slow sweeps, grabs),
**Snuffer** (floating, spits dark, puts lamps out).

## Abilities: the Four Lights

Each has a full cutscene, played in the real location with the real enemies, then hands control back
without a cut. The first use of each is a longer story version. All are skippable after the first time.
Radiance (the meter) fills from hits, perfect dodges and lamps.

### First Light: DAYBREAK (Chapter One)
A single cut that opens the horizon.
1. *Black. Silence.* Extreme close-up, eyes shut, embers rising past. They snap open: the iris ignites
   into a sun ring.
2. Low wide. He grips the burnt wrist; gold runs up the cracks from fingertips to shoulder; light-cracks
   race out along the ground; scarf and stones lift.
3. Orbiting medium. He draws a blade of light out of his own palm.
4. Silhouette. Stance. Everything black but the edge of the blade and the edge of his face. Title.
5. The cut: three impact frames.
6. Ultra wide. A line of dawn crosses the whole screen; the dark slides apart along it.
7. He is behind them, kneeling, back to the light. The blade comes apart into motes. The blast arrives
   late. He breathes out.

### Second Light: SUNFALL (Chapter Two)
1. Ground level. Palm to stone. Launch: dust ring, the camera chases him straight up.
2. Weightless above the dark, back to us. Motes stream in from everywhere to his raised hand. Close-up:
   the star is reflected in his eyes and the cracks climb his neck.
3. The star grows to the size of a house. He holds it over his head, a speck against it. Title.
4. He throws it. We ride down with it; every shadow below stretches and runs.
5. Silence, white, black silhouettes. Then the ring, the pillar, the sound.
6. He lands on one knee in falling sparks and looks at his hand.

### Third Light: THE LAST NOON (Chapter Three)
He opens the last sunny day he remembers, and the thing in front of him has to stand in it.
1. Dark. Bees, faintly. One sunflower opens at his feet.
2. Palms together, then open: a tiny field of gold in his hands.
3. Daylight spreads from his feet in a ring; grass and sunflowers come up in the wave; the night burns
   off the sky like paper; cobalt, white cloud, noon.
4. A little girl runs through the frame laughing with a pinwheel, a boy after her. Lior watches. Title.
5. The sun climbs. Every shadow shrinks. The creature's shadow shrinks to a point under its feet.
   He says, quietly: "Noon."
6. It goes up in petals.
7. The girl turns and waves. The field burns away from the edges in. One petal lands in his palm and
   turns to ash.

### Last Light: LIOR, ORLI (Chapter Four, once)
She climbs on his back the way she did in the prologue. "Up." "Up." He stands, and climbs the dark.

## Story, beat by beat

The full script with every line is in `src/story/script.ts`. Beats:

**Prologue: Lastlight.** Golden hour above the clouds. Playable: climb the Sunstair with Orli on his back
("Are we there yet?" "Almost."). The guard at the gate. The summit. The sun breaks. *"I was ten years
old when I killed the sun. I only meant to borrow it."* Title card.

**One: The Dark Above.** Seven years on. A petrified sunflower field, all still facing the way it went
down. A drowned village. Lamps. First Hushborn. Bead **L**. The Hush falls; the Mourner. DAYBREAK. The
lanterns rise. On the ridge, Hesper sees the light.

**Two: Hearthdeep.** A city under the mountain, thousands of lamps, forty days of oil. The wanted posters
still show a ten-year-old. Pim and the paper suns ("Warm's not a colour." "It was, though."). Bead **I**.
Hesper on the bridge: *"Don't say please this time."* The duel. The roof breaks. SUNFALL saves the city in
front of everyone. He falls.

**Three: False Dawn.** A black mirror lake and a sunrise that should not be there. Orli is standing in it,
wearing the scarf he has round his own neck. The mountains are teeth. The fight. Bead **O**. THE LAST NOON.
Glim opens, and it is her. *"I'm the door." "For seven years?" "I count the beads." "...It's getting
heavier, Lior. And I'm still only six."*

**Four: The Crown.** The same stair, in ruins. Bead **R**. Hesper at the same gate, and what she does with
it this time. Nadir. LAST LIGHT. The choice.

### Endings
- **Sunrise**: he puts it back. "Don't say sorry. Say *almost*." Pim walks out of the ground: "Oh. ...It *is*
  a colour."
- **Two Stars**: "You're holding it wrong. Shove over." He holds the door with her. The world stays dark, with
  two stars in it.
- **The Boy Who Became the Sun** (needs all four beads): "Count the beads. Start on the O." He goes in and
  she comes out. "I'm not going anywhere, Orli. I'm going *everywhere*." Seven years later she sits in the
  sunflowers before dawn. "Morning, Lior."

## Colour script

| Place | Key | Fill | Accent |
|---|---|---|---|
| Prologue | peach-gold low sun | teal | her yellow scarf |
| The Dark Above | thin cold ring of the dead sun | blue-black, teal fog | the only warm thing is him |
| Hearthdeep | honey lamplight | bottle green | brass |
| False Dawn | crimson-to-gold horizon | black mirror | bone white |
| The Last Noon | white noon | cobalt | sunflower |
| The Crown | white-hot eclipse ring | violet black | gold cracks |
| Endings | rose dawn / indigo with two stars / clear morning | | |

Rule: outside the prologue and the Last Noon, warm light is precious. If something is gold, it matters.

## Direction rules for cutscenes

- Silence before scale. The Hush removes all sound before a giant arrives.
- Every shot has a reason to end. Cut on movement; hold on faces.
- Faces do the work in quiet scenes: brows lead, then eyes, then mouth. Blinks land on thoughts and cuts.
- Nothing starts or stops all at once: hips, chest, head, arms, hands, cloth, in that order.
- Power is anticipation. The bigger the hit, the longer the stillness before it.
- Long lens for feeling, wide lens low to the ground for size. Something small in frame for scale.
- Slow things are big. Giants move at a third of human speed with heavy settling.

## Play

Third person. Light combo (4), charged heavy, blink dodge (perfect dodge slows time and gives Radiance),
lock-on, the Lights, lamps to light (checkpoint, healing, safety from the Hush). Outside light the Hush
drains him slowly. Giants can only be hurt where there is light, so lamps are the arena's mechanic.
Keyboard + mouse, gamepad, touch. Quality tiers for phones. WebGPU first, WebGL2 as the automatic fallback.
A **Cinema** on the title screen replays every cutscene and ability.
