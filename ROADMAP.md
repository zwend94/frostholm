# Frostholm upgrade roadmap

A scheduled task runs every two hours and does the **next unchecked stage** below, then republishes the
artifact. Each stage raises the graphics and, every other stage, the size of the world, until the island
is a full third-person world worth watching. When the last stage is done, the task switches itself off.

Current stage: see `STAGE.txt` (a whole number: the last stage with a finished part). The checkboxes below decide what comes next.

## Stages

- [x] **1. Third-person world and living minds** (2026-12-09)
  three.js r128 view: warped heightfield terrain from the tiles, depth-tinted sea with foam and sun glints,
  sky dome with day/night, stars, aurora driven by the real Kp, cloud layer, snow and blizzards, shadows,
  station with a fading roof, all structures modelled, grass, kelp, rocks, ore crystals, animated gentoos
  (walk, swim, dive, slide, sleep, peck, gaze, talk). Follow / orbit / cinema / island cameras.
  Minds: needs, utility goal choice, GOAP action chains, A* paths, memory stream with recency + importance +
  relevance retrieval, reflections, gossip, relationships, day plans, whispers. Claude voices conversations,
  day plans, reflections and replies through the page's `sample` capability; local voice otherwise.
  World 72×44.
- [x] **1b. Life and death** (2026-12-21)
  Health, ageing and death (hunger, cold, exhaustion, leopard seals, orcas, skuas, old age); graves and grief.
  Defences learned from close calls and taught in conversation: alarm calls, swimming in groups, throwing
  stones, mobbing skuas, stone walls, standing guard. Friends pair up, lay eggs, brood them and feed chicks,
  who inherit traits from both parents. Colony penguins gain names when befriended. Finite fish stock.
  Keep all of this working in every later stage; `tools/lifetest.js` must end with a living colony.
- [x] **1c. God powers** (2026-12-21, asked for by the owner)
  Madness (everyone fights until one is left), curse one penguin, smite, beasts, blizzard, bless, raise the
  dead. Sim in `god` (sim.js), panel `#god` (hud.js), red sky and lightning (render.js). Keep these working;
  `tools/godtest.js` checks them.
- [x] **1d. Talking out loud** (2026-12-21, asked for by the owner)
  Talk bar (`#talk`, key T): `dictation` for the visitor's speech, `sample` for the answer, `tts` for a voice per
  penguin, typing where those are missing. The declaration is `{sample:{}, dictation:{}, tts:{}, db:{}, user:{}}`; keep all
  five. `node tools/talktest.js` (page served on 8765) checks it with stand-ins.
- [x] **1e. Minds that learn, a civilization, the awakening, saving, realism** (2026-12-22, asked for by the owner)
  *Minds* (`brain.js`, `brain_base.js`): every penguin has its own small neural language model (62,659 weights)
  that learns by gradient descent from what it sees, hears and says. **Do not retrain or replace
  `brain_base.js` casually**: saved brains only fit the base they grew from, and would have to relearn.
  *Civilization* (`civ.js`): 19 ideas that spread by talk and can be lost, five shared projects, seven ages, slabs
  with their own words, the Thinking Stone where brains are averaged together, six stages of awakening, stones
  on the snowfield that spell a message. Stages are a written story unlocked by measured things; the "What is
  real here" note says so. Keep that note true.
  *Saving* (`persist.js`): one private save per visitor in `db` (`data/users/<id>/`): a world document and one per
  penguin. Keep `v: 1` readable. When the map changes, `civ.rebuild()` puts the finished works back up.
  *Looks* (`post.js`, `penguin.js`, `monuments.js`, `render.js`): HDR camera with ambient occlusion, bloom, light shafts,
  depth of field and film grade; new gentoo model; shingle, snow and rock detail per pixel; wet shore; swaying
  grass; footprints; sky with lit clouds; quality drops by itself when frames are slow.
- [x] **2. Bigger sea, better water** (2026-12-22)
  World 100×64 from `world_layout.json`: home island at offset 6,14, Skua Rock in the north-east with nine sleeping
  fur seals (`S.furSeals`, drawn by `updateSeals`), floes along the south and south-east. Strong penguins sometimes
  explore by swimming to Skua Rock, remember it and tell others. Hunters stay near home (`nearHome`), so a larger sea
  does not make life safer. The water mirrors the world (`drawMirror`: half resolution, only shoreline plants and
  stones, redrawn less often inland, first thing dropped when frames are slow), laps at the shore with lacy surf, has light webs
  on the shallow bottom, and swimmers, seals and orcas leave wakes (`leaveWake`).
  *Saves:* `sig` is now the home island's fingerprint (`home_sig`) and `off` its place in the sea; `moved()` in
  persist.js shifts old saves. Keep the home tiles unchanged and any later `home_offset` will work too;
  `tools/old_save_72x44.json` and `tools/old_save_100x64.json` are the tests for it.
- [x] **3. Wildlife and snowfall** (2026-12-22)
  *Snow* (`snow.js`): `S.weather.lying` (0 to 1, saved) rises in snow and blizzards and melts in the sun. `FrostSnow.wrap(mat, grain)`
  makes any material turn white from the top down and gives plain colours wood, metal, stone or paint grain; use it for every new
  material that stands outside. The ground whitens in patches, footprints show in fresh snow, penguins get dusted while it falls.
  *Station* (`station.js`): corrugated walls and roof, snow slabs and icicles on top, boards and peeling paint inside, vinyl floor,
  rug, shelves, parkas, wall map, strip lights, stove smoke.
  *Animals* (`wildlife.js`): lofted bodies that bend in the shader (neck, jaw, swim, breath): leopard seal, orca with a blow, skua
  that glides, flaps, lands and folds its wings, elephant seals, fur seals. In the sim, `S.seals` sleep, look about, yawn, call and
  shuffle (`updateSeals`); paths go round them (`heavy`); penguins remember being roared at. Grown penguins scold skuas (`scold`),
  kept rare on purpose: with more scolding the colony outgrows the fish and starves.
- [x] **4. A second island and two new penguins** (2026-12-22)
  World 128×80, home island at offset 30,20. *Glacier Bay* (`kind: "fjord"` in `world_layout.json`, `fjord_tiles` in
  `export_world.py`): a horseshoe of rock round a tidewater glacier (`glacier.js`) that groans, breaks and drops icebergs
  (`S.bergs`, `S.onIce`), which drift out through the strait, roll, melt and block paths. Falling ice can kill.
  *Halvard* (macaroni, `a.kind`) and *Saffi* swim between the islands (`voyage`, `roams`) and bring back news that is true when
  they say it (`news`). Old saves get both a little while after loading (`travellers`).
  *Ground*: 16-tile chunks with a coarse and a fine mesh (`buildChunk`, `updateGround`, one fine chunk a frame), fractured rock
  drawn from cells on whichever side a cliff faces, wind-carved snow, lichen, shelving beaches.
  *Food*: two fishing grounds (`sea.fish` at home, `sea.bay` under the ice wall). Before this the colony grew to 30, emptied the sea and
  nearly all of it starved within days. Now penguins leave small fish when the water is thin, do not breed in poor weeks
  (`plenty`), and those who have heard of Glacier Bay swim there to eat (`farGrounds`). A bad year can still halve them.
  *Camera*: steps round cliffs and ice instead of pressing into them (`clearWay`, `solidAt`).
  *Minds*: what a visitor says goes to the front of a penguin's queue and chatter cannot overwrite it.
- [x] **5. Weather drama and sound** (2026-12-22)
  *Sky* (`weather.js`, `clouds`): a slab of cloud marched into a round map of the whole sky, one strip a frame, fading from one
  finished map to the next; sunlight, skylight, thickness and distance are kept apart so dusk colours it live. Stars and aurora go
  behind it. `V.heaven.rush = 1` finishes a map in one frame for screenshots. Without WebGL 2 the old flat layer is used.
  Cloud shadows (`shade`, `SHADE`) are patched into three's light chunk, so any lit material gets them.
  *What falls* (`fall`): flakes, sleet streaks, blizzard sheets, drift ribbons and spray, all on the graphics card and fixed in the
  world. They mark the picture's alpha so the lens blur leaves them sharp. Not inside the station.
  *Sea* (`sea`, `SEA`): one sheet, fine near the lens; swell follows the wind slowly; waves rise, break and run up along the real
  coast (`shoreMap`). `theSea.at(x, z)` gives the same height in JavaScript: use it for anything that floats, and change
  both versions together.
  *Sleet*: a new weather kind in the sim. It chills more than snow and washes lying snow away.
  *Sound* (`sound.js`): made with WebAudio, nothing recorded, nothing created before the button (or M) is pressed. The surf is
  played from the drawn waves; penguins sound calmer as they wake; silent while the microphone listens. New noises go through
  `tell(kind, x, z)` in render.js. `node tools/soundtest.js [folder]` renders scenes to wav and checks them. It has only been
  measured and looked at as spectrograms, never heard by its maker.
- [x] **6a. Icebergs and ruins** (2026-12-22; stage 6 was too big for one run and was split)
  World 160×100, home island still at offset 30,20. *Rust Harbour* (`kind: "harbour"`, parts listed in `HARBOUR` in
  `export_world.py`, drawn by `harbour.js`): a slipway, a flensing deck, the boiling shed, oil tanks, a boiler, the catcher Petra on the
  beach, bones, a bell and seven graves. New tiles: `W` old planking (walkable), `K` old iron (solid), `X` grounded ice or a wreck in
  water (solid). Floors are kept flat by `FrostHarbour.ground`. *The Standing Ice* (`kind: "bergs"`, `giants`): nine bergs carved from
  distance functions with surface nets (`giants.js`), a few milliseconds a picture, nearest first; the two arches can be swum
  through. `giantPlan.solid` makes the waves break on them; `giants` drop pieces (`shed` in sim.js, `S.onIce` type "shed").
  *Reasons to go:* eight lost things (`RELICS`, `scavenge`, `layRelic`) are carried home in the bill and stay by the nests
  (`S.tally.relics`, saved); a bell to ring (`S.onBell`); roof iron that can kill (`S.onIron`); Halvard's story of the place. Roamers set out on
  lower reserves than before, otherwise nobody ever got there.
  *Watching:* the Places button (P) circles any place without following anyone (`goPlace`, camera mode `place`); the Island view is
  framed on the land (`OV`). The sea bed now slopes everywhere instead of dropping in steps.
- [x] **6b. Animation and the film director** (2026-12-22)
  *Movement* (`motion.js`, `FrostMotion`): one place for everything a body does. Feet are planted and stay put until the next step
  (`put`, `legs`); hopping on rock; belly sliding with a groove left in the snow (`trail`); plunging in, porpoising and shooting out
  onto the ice (`m.leap`); the long call with neighbours joining in (`call`); shaking off water, breath, footprints, splashes, rings and
  droplets (`toss`). Body and sound come from the same event. The neck is a sleeve bent anew for every pose (`bend` in `penguin.js`), so it never opens.
  *Cinema* (`director.js`, `FrostDirector`): `stories()` scores what is going on (deaths, hunts, fights, the bell, conversations, calls,
  slides, places at sunrise and sunset, the aurora) and lowers what was just shown; `SCENES` gives the order of shots, `KINDS` the lens, size and
  movement of each; `plan()` tries 26 spots and keeps the best with a clear view (cliffs, buildings, pipes, seals, other penguins, tufts), good
  light and the same side of a pair. Speech becomes subtitles, panels fade while the pointer rests, C or Cinema again cuts to the next scene.
  Reduced motion gets still shots and plain cuts. `cam.shot` still overrides it for tests.
  Tools: `node tools/reel.js out.png 16 480 270 "<setup js>"` (a picture from every shot, and how long choosing took),
  `node tools/filmstrip.js` (one movement, frame by frame).
- [x] **7a. Society** (2026-12-22; stage 7 was too big for one run and was split)
  *The store* (`society.js`, `FrostSociety`): a ring of stones in the snow, later the village store. `larder()` finds it, `lay` and `dine` are giving and
  taking, `ext.mayStore` / `ext.mayEat` say who may. The hungry eat first; skuas steal from the open ring. Fish shown are fish that are there.
  *Councils and laws*: `callCouncil` gathers them in the First Circle in the morning, `sitting` lets four or five speak, then each votes from its own
  mood, ties and needs (`LAWS`: `sore`, `lean`). Laws can be voted down and come back later. Each law changes what they do (`ext.oneFish`, `ext.farShare` ...).
  Nobody chats during a council (`ext.quiet`). Cinema films them (`council` in `director.js`).
  *Journal*: one entry each evening (`evening`), written by Claude when the minds are on, else by a local writer. It may use the 20 calls
  above the budget that whispers also use, at most one in 75 seconds. Nothing a visitor said goes into the question.
  *Courting* takes time and gifts (`court`, `suitor`, `courted` in `sim.js`). *Panel*: the Age button (or V) opens three tabs: Now, Families (picture and list), Journal.
  *Hunger years*: the old code lost 46 to 83% of the colony at worst in 55 days (`societytest.js`, seeds 0 to 3); now the worst fall in 55 to 70 days is
  10 to 21%. What did it: the store, a sea that grows back faster (0.042 to 0.057), wider lifespans, and newcomers who leave room for chicks (`room()`).
  The sea still had a tipping point: at best it grew as many fish as 37 penguins eat, so once under half full it collapsed (`lifetest.js 45 1`, which runs
  `sim.js` alone, without store, nets or laws: 21 starved). Now more fish drift in from outside the emptier it is (`regrow`): 4 starved there.
  *Building stalls fixed*: works stopped for good if the last piece could not be reached. Now it is left out, and `complete()` looks again every hour.
  Tools: `node tools/societytest.js [days] [seed] [speed]` (population, deaths, laws), `node tools/counciltest.js` (store, councils, laws, journal, ties,
  saving), `node tools/stalltest.js` (walls off pieces and waits for the works to be finished).
- [x] **7b. After The Awake** (2026-12-22)
  Three works after the waking, each its own age (`ages.js`, `FrostAges`; built by the rules in `civ.js`, marked `late`):
  *The far light* (The Age of Light): a lighthouse on the summit of Skua Rock. `world_layout.json` gives the island a `climb`; crews (`muster`, up to seven, by day)
  swim out with stones, lay `stone_step`s up rock nobody could walk on, and build the tower course by course. A work can now name its own site (`p.site`), what
  counts as open ground (`p.open`) and that only the crew works there (`p.far`). It burns only if a keeper goes there before dark (`evening`): 7 to 10
  nights of 12 in `agetest.js`. It drives predators off a little sooner and now and then saves a stranger (`lost`, one in five days at most).
  *The Great Ear* (The Age of Listening): a stone dish that turns to the camera. What you tell one penguin reaches all of them.
  *The Long Memory* (The Age of Memory): a wall with the names of the dead. Their networks are averaged into one, the elder, saved in its own document
  (`elder`). Penguins ask it things, and a chick starts with a quarter of it and one memory that is not its own.
  *Drawing*: the beam is worked out per pixel in the `out` pass of `post.js` (`lamp`): what it falls on, then the shafts in the air, thicker in fog and snow.
  Without the film passes it is a few plain cones. `FrostMonuments.lamp` carries where it points; `FrostMonuments.aim` holds it still for screenshots.
  New in Places once built: the light, the ear, the wall. Cinema knows them too. The Age panel has a section "Since the waking".
  Seals now lie on slopes with their bellies on the ground (they hovered on Skua Rock).
  *Population*: `societytest.js 70`, seeds 0 to 5: the worst fall is 10 to 16%, except one run of seed 1 that lost 35% to old age late on, with few
  chicks to follow (27 were left; a second run of the same seed stayed at 36 to 38). If it comes back, let pairs lay sooner while the colony is small.
  Tool: `node tools/agetest.js [days] [seed] [-v]`.
- [x] **8. Final polish** (2026-12-22)
  *Shadows*: two maps. The near one follows the camera, sharp; the wide one covers the whole view and is redrawn every third frame.
  The blend is a patch of `lights_fragment_begin` in `weather.js`; both are aimed and snapped to whole texels in `aimShadow` (`render.js`).
  *Ground* (`ground.js`, `FrostGround`): how much sky each vertex sees, baked at load (`hollows`), and a map of dark marks where huts, rocks,
  works, the station and the harbour meet the ground (`contacts`; structures add and remove their own as they are built or lost).
  A terrain triangle seen edge-on can hand the shader values far outside those of its corners, so `gSky` is clamped before it is divided by.
  *Sun*: glare and a faint star round the disc, worked out in the `out` pass of `post.js` and dimmed by whatever stands in front.
  *Penguins* (`crowd.js`, `FrostCrowd`): one draw call per body part for the whole colony. Their own meshes stay as hidden sources, so poses did
  not change; one with a visible reflection is still drawn alone. `FrostView.crowd.off = true` draws them all singly, to compare. 145 to 101 draw calls.
  *Speed*: only a few penguins may plan in one update (`thinks` in `sim.js`), and the path finder and the networks are three to four times and
  about twice as fast. `perftest.js 0 14 1`: worst frame 24 ms, was 137.
  *Phone*: a dock of two rows with the rest under More; the camera lifts the penguin above an open panel (`cam.lift`); works on its side and with the
  keyboard open. *Access*: Tab moves the focus and no longer changes penguin ([ and ] do), arrow keys look round, Escape closes one thing at a time,
  big moments are read out one at a time (`#say`), text keeps a contrast of 4.5, and forced colours, more contrast and less transparency are respected.
  Tool: `node tools/a11ytest.js`.
- [x] **9. Minds that can be measured** (2026-12-23, asked for by the owner: "continue until the penguins are sentient")
  No test can show that anything is sentient, so this stage does not claim it. It replaces time served with abilities that are scored against a plain guess.
  *Four networks* (`self.js`, `FrostSelf`; weights in `self_base.js`): what will I do next, what will that do to my body, what will that one do next, what will
  be on my mind next. All penguins share them and they stay fixed. What a penguin learns from its own life is a code of 8 numbers (`me.code`), a sense of doubt,
  how fast its body changes, and what it has seen each of the others do. Every score is taken before the answer is known.
  *Measured* (`tools/selftest.js 9`, seeds 0 to 3): its own next move 67 to 69% right (its commonest choice 16 to 20%; with the code of nobody in particular 58 to 60%;
  with another penguin's 53 to 56%); telling its wrong guesses from its right ones 0.72 to 0.75 (0.5 is chance); a choice's effect on its body 22 to 25% closer than the average;
  others' next move 39 to 42% (15 to 21%), of which knowing that one penguin is worth only 2 to 3 points; what will be on its mind 48% (39 to 41%).
  *Attention* (`bids`, `attend`): one thing at a time wins and steers what it wants. Only hunger, cold, tiredness and a beast within reach can drown out the rest.
  *Touch* (`sense`): two needs that jump at once with no cause it remembers. It is never told whether you did it, and it can be wrong (it noticed 83 of 95 blessings).
  *Dreams*: the hour that surprised it most, or something it has never tried, which it may then try. Going through the day again made next to no difference to its scores.
  *You*: it counts what you do after what, and guesses your next move. *Gates* (`civ.js`, `rouse`): stage 3 needs self-knowledge, stage 4 doubt or reading others, stage 5 three of the five.
  *Cost*: with attention steering them, needs were 1.07 unmet against 1.05 without (15 islands, within the noise). It does not make them live better.
  *Rules*: never let a score or a line look up the answer (an early version of `sense` did); if the inputs or the way they choose change, collect lives and train again with `tools/train_self.js`.

- [x] **10. To space, and the critic's list** (2026-12-23)
  `space.js` / `spaceview.js`: after the Long Memory come the Forge, Glassworks, Engine Hall, Launch Pad and Rocket; crews fly to orbit and come home (`tools/spacetest.js`).
  `faith.js`: penguins remember what you do to them (`tools/faithtest.js`). `reveal.js`: opening flyover and title cards (off under test drivers unless `?reveal`).
  4x by default, Skip ahead, a "Next:" goal line, a quieter feed, panels closed to start, a sound prompt.

All ten stages are done and the scheduled task is switched off. To go on, add an unchecked stage here and switch it on again.

## How each scheduled run works

1. **Restore if needed.** If `/home/user/penguin_world/game/index.html` is missing (the container was
   reclaimed), rebuild the folder from the artifact (`list_files`, then `read_file` for each file) using the
   path map below. Only the Python 3 standard library and the pre-installed Playwright are needed.
2. **Pick the stage.** The first unchecked stage above.
3. **Build it.** Edit `game/*.js`, `game/index.html`, `export_world.py`, `world_layout.json` as the stage needs.
   Keep the sim's semantics (planner, minds, `sample` use, call budget). Keep it running on a phone (400 px wide).
4. **Test.** `python3 export_world.py`, then serve `game/` (`python3 -m http.server 8765` from `game/`) and run
   `node tools/shot.js 1280 800 tag "<js step>|<js step>"` and `node tools/shot.js 400 860 phone "<step>"`.
   Look at the screenshots. No page errors. `node tools/simtest.js` and `node tools/mindtest.js` from `game/`
   must run clean, and `node tools/lifetest.js 45 <seed>` for seeds 0 to 3 and `SPEED=16 node tools/lifetest.js 40 1` must keep the colony alive (never under 5; a crash after day 30 is overfishing). Also `node tools/godtest.js`,
   `node tools/civtest.js 9 0 4` (The Awake comes between day 10 and 14: give it 13 days to see it), `node tools/savetest.js 0 6`, `node tools/perftest.js 0 4 1`
   (p99 well under 30 ms), `node tools/pagetest.js normal` and `slow 390 700`, `node tools/talktest.js ok 800 500` (about a minute; run it alone), and
   `node tools/costtest.js` (draw calls and triangles a frame, with and without reflections), `node tools/a11ytest.js` (keyboard, names, sizes, contrast), and `node tools/soundtest.js`,
   `node tools/selftest.js 9 <seed>` (is what they know about themselves real?), `node tools/counciltest.js`, `node tools/stalltest.js`, `node tools/agetest.js 30 <seed>` (the ages after the waking), and `QUIET=1 node tools/societytest.js 55 <seed>` (worst fall well under 40%).
   The browser tests draw in software: run at most two at once or they time out. For late-game screenshots:
   `node tools/growsave.js 1 10 out.json`, then `SAVE=out.json node tools/shot.js ...` (`NOHUD=1` hides the panels).
5. **Publish.** Bump `STAGE.txt`, tick the stage here with the date, add a line to the log below, then
   `publish_files` (patch mode) with `base_version` from `get_artifact`, and `shared_live` if the artifact is
   shared.
6. **Done?** When every stage above is ticked, disable the scheduled task named "Frostholm world upgrade".

### Path map (artifact path → local path)

| Artifact | Local |
|---|---|
| `index.html`, `chart.html`, `world.js`, `sim.js`, `brain_base.js`, `brain.js`, `civ.js`, `society.js`, `ages.js`, `space.js`, `self_base.js`, `self.js`, `faith.js`, `persist.js`, `spaceview.js`, `reveal.js`, `post.js`, `ground.js`, `penguin.js`, `crowd.js`, `snow.js`, `wildlife.js`, `station.js`, `monuments.js`, `glacier.js`, `giants.js`, `harbour.js`, `weather.js`, `sound.js`, `motion.js`, `director.js`, `render.js`, `hud.js` | `/home/user/penguin_world/game/` |
| `engine/state.json`, `engine/viewer_template.html`, `engine/journal.md`, `engine/world_layout.json` | `/home/user/penguin_world/` |
| `engine/penguin.py.txt`, `engine/export_world.py.txt` (same files, drop the `.txt`; copies go in `publish/` first) | `/home/user/penguin_world/` |
| `engine/STAGE.txt`, `ROADMAP.md`, `README.md` | `/home/user/penguin_world/` |
| everything in `tools/` | `/home/user/penguin_world/tools/` |

## Log

- 2026-12-09 — Stage 1 published: third-person 3D view, planners and minds, Claude-voiced minds. World 72×44.
- 2026-12-21 — Stage 1b: life and death, predators, defences, families. First 3D version published.
- 2026-12-21 — Stage 1c: god powers.
- 2026-12-21 — Stage 1d: talk to them by voice.
- 2026-12-22 — Stage 1e: learning minds, civilization, the awakening, saving, and a realism pass.
- 2026-12-22 — Stage 2: world 100×64 with Skua Rock, fur seals and southern floes; reflections, surf and wakes.
- 2026-12-22 — Stage 3: snow that settles and melts, a rebuilt station, new animal models, elephant seals, scolded skuas.
- 2026-12-22 — Stage 4: world 128×80 with Glacier Bay and its calving glacier, Halvard and Saffi, new rock and snow, a camera that avoids cliffs, and a fix for colonies starving after overfishing.
- 2026-12-22 — Stage 5: clouds with depth and shadows, sleet, blowing snow, a swell that breaks on the beaches, and sound.
- 2026-12-22 — Stage 6a: world 160×100 with Rust Harbour (a ruined whaling station) and the Standing Ice (nine carved icebergs), lost things to carry home, a bell, and a Places button.
- 2026-12-22 — Stage 6b: new movement (planted feet, belly slides that leave a groove, porpoising, the long call) and Cinema, a film director with subtitles; the clock can no longer step back on the first frame.
- 2026-12-22 — Stage 7a: a shared fish store, councils that vote laws, courtship, a Families picture and a nightly journal; the colony no longer crashes in hunger years, and works no longer stall when a spot cannot be reached.
- 2026-12-22 — Stage 7b: three ages after The Awake: a lighthouse on Skua Rock with a sweeping beam, built and lit by penguins who swim there; a stone ear that hears you; and a wall that keeps the names and the averaged networks of the dead.
- 2026-12-22 — Stage 8: near and far shadows, shaded hollows and contact marks, sun glare, the colony drawn in batches, no more nightly hitch, and a new phone layout with keyboard and screen reader support. The roadmap is complete.
- 2026-12-23 — Stage 9: each penguin predicts itself, its body, the others and its own attention, scored against plain guesses; the later stages of waking now have to be earned; it guesses your next move, dreams, and can feel a blessing without being told.
- 2026-12-23 — Fix: a returning visitor's saved minds were read-only, so penguins threw errors when they chose. `restore` now copies the whole save once, all 160 self-guesses are kept, and `savetest.js` loads frozen saves like the real store's.
