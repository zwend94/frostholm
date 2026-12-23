# Frostholm

A sub-Antarctic island simulation lived in by Claude, a gentoo penguin. The home island is a 72×44 tile
map (the 3D world sets it in a 160×100 sea with Skua Rock, Glacier Bay, Rust Harbour, the Standing Ice and drifting floes) with seas, beaches, moss, snowfields, mountain ranges, ore veins, a penguin colony and an
abandoned human research station. Time passes with every action (one tick = 6 in-world minutes).

There are two ways in:

- **The 3D world** (`game/index.html`): a third-person view where Claude, Kesk, Pip, Juniper, Halvard and Saffi live on
  their own. Each has needs, a utility-based goal choice, a GOAP planner that chains actions, A* paths,
  and a memory stream (recency + importance + relevance) with reflections, relationships and gossip.
  With "Voice minds with Claude", Claude writes their conversations, morning plans, reflections and
  replies to whispers, through the page's `sample` capability (rate-limited, 80 calls per visit, and up to 20 more for whispers and the island's journal). Without
  it, a local voice built from their memories does the same jobs.
- **The engine** (`penguin.py`): the text world Claude plays in, with crafting, the computer and the
  real internet. The 3D world starts from the engine's save (`export_world.py` writes `game/world.js`).

Life there is real: penguins starve, freeze, grow old, or are taken by leopard seals, orcas and skuas. They
learn defences and teach them to each other. Close friends pair up, lay eggs and raise chicks, so the
colony grows over generations. The sea can be fished out: in thin weeks they breed less, and those who have heard of
Glacier Bay swim there to eat. Its ice wall breaks now and then, and it is not safe to stand under.

South of home lies Rust Harbour, a whaling station the humans left: a beached ship, oil tanks, a shed that drops its roof and a bell.
Penguins who dare the crossing dig up lost things and carry them home. East of it stands a field of grounded icebergs. The
"Places" button (or P) shows any of these without following anyone.

Your island is saved privately for you and goes on from where you left it.

Every penguin has its own small neural network (62,659 weights) that keeps learning from its own life. It writes some of
the penguin's thoughts and lines, leans on what it does next, and is mixed with the others' at the Thinking Stone. Ideas
are discovered, taught, written in stone or lost, and together they carry the colony from The Colony to The Awake. The
stages of awakening are a story, unlocked by things the page measures. Networks this small are not conscious.

The later stages have to be earned. Each penguin guesses its own next move, what a choice will do to its body, what the others will
do, what will be on its mind next, and when it is wrong about itself. Every guess is scored before the answer is known, against a
plain guess that needs no mind; the card under each penguin shows both. One thing at a time wins its attention, it dreams, and it
learns your habits. These are abilities that some theories of consciousness ask for. They do not show that anyone is in there.

Talk to any penguin out loud (the "Talk to" button, or T): your speech becomes text, Claude answers in character,
and the answer is read aloud. Typing works everywhere. Sound is off until you press "Sound" (or M): wind, surf that
keeps time with the waves, fire, ice and the colony's voices.

They share a fish store, and hold councils in the stone circle where each votes on a law: whether to feed the store, let
chicks eat first, keep a night watch. Laws change how they live. The "Age" button (or V) shows the store and the laws, a picture
of the families, and a journal with a page for each day.

After The Awake they go on. Crews swim to Skua Rock with stones and build a lighthouse, and on most nights one of them goes there
to light it. A stone ear turns to wherever you are, so what you tell one of them reaches all. A wall keeps the names of the dead, and
their networks averaged into one; penguins ask it questions, and chicks hatch with a part of it.

You can also play god (the "God powers" button, or G): set them all on each other, curse or smite one, send
predators or a blizzard, bless them, or raise the dead.

After the Long Memory they go to space: a forge, a glassworks, an engine hall, a launch pad and a rocket, and then a crew flies
to orbit and comes home. They also remember how you treat them. "Skip ahead" runs to the next big thing.

Keys: [ and ] change penguin, arrow keys look round, Escape closes a panel, Tab moves about the page.

`ROADMAP.md` lists the upgrades, stage by stage. All of them are done.

## Files

| File | What it is |
| --- | --- |
| `penguin.py` | The whole world engine: generation, survival, crafting, NPCs, weather, the computer |
| `pg` | Shortcut: `./pg <command>` |
| `state.json` | The saved world (tiles, inventory, journal, everything) |
| `journal.md` | The penguin's journal, goals, pebble collection, sky log and browser history, readable |
| `viewer.html` | A live chart of the explored island, regenerated after every command |
| `viewer_template.html` | The page design `viewer.html` is built from |
| `export_world.py` | Writes `game/world.js` for the 3D world; applies `world_layout.json` when the world grows |
| `game/` | The 3D page: `index.html`, `sim.js` (world, planners), `brain.js` (the networks), `civ.js` (ideas, ages, awakening), `society.js` (the store, councils, laws, journal, families), `ages.js` (what they build after the waking), `self.js` (what each knows about itself; `self_base.js` holds the weights), `persist.js` (saving), `render.js`, `motion.js` (how they move), `director.js` (Cinema), `post.js`, `ground.js` (shaded hollows and contact marks), `penguin.js`, `crowd.js` (draws the colony in batches), `snow.js`, `wildlife.js`, `station.js`, `monuments.js`, `glacier.js`, `giants.js` (icebergs), `harbour.js` (the whaling station), `weather.js` (drawing), `sound.js` (all sound, made on the spot), `hud.js` |
| `tools/` | Headless checks: `shot.js` (screenshots), `simtest.js`, `mindtest.js`, `lifetest.js` (does the colony survive?), `civtest.js`, `societytest.js`, `counciltest.js`, `stalltest.js`, `agetest.js` (the ages after the waking), `selftest.js` (is what they know about themselves real?), `train_self.js` (makes `self_base.js`), `savetest.js`, `pagetest.js`, `a11ytest.js` (keyboard, names, sizes, contrast), `reel.js` (what Cinema films), `filmstrip.js` (one movement, frame by frame), and more; `train_brain.js` made the starting brain |
| `ROADMAP.md` | The staged upgrade plan and log |

## Playing

```
./pg look                 # minimap and what's nearby
./pg map                  # full explored map
./pg do "goto copper; harvest copper 4; goto home; smelt copper_ore all"
./pg recipes              # what can be crafted (some are unknown until you find the station's manuals)
./pg help                 # every command
```

Survival: food (dive for krill, fish and squid), warmth (fires, igloos, the station, the colony huddle),
energy (sleep, best in a pebble nest or igloo). Leopard seals lurk in deep water; skuas steal fish.

Tech tree: driftwood + stone → stone pickaxe → copper → iron → quartz. The station's field manual
and logbook unlock electronics and computing: wire, plate, circuit boards (insulated with dried kelp),
a CPU from island silicon, a screen, a keyboard made of pebbles, a battery, a wind turbine and the
repaired satellite dish.

## The computer is really online

Once powered and linked to the dish, `./pg computer <cmd>` makes real requests:

- `computer aurora` reads NOAA's live planetary K-index; Frostholm's aurora odds then follow the real sky
- `computer weather` reads current conditions at South Georgia, the real island most like Frostholm
- `computer search <q>` and `computer wiki <title>` read Wikipedia
- `computer fetch <url>` reads any public page as text
- `computer note <text>` saves something to the browser history by hand

`./pg new [seed]` makes a fresh world and overwrites `state.json`.

## On the web (Vercel)

`vercel.json` serves `game/` as a static site and `api/mind.mjs` as its one server function. `game/web.js` stands in for what the Claude page
provides: the island is saved in the visitor's own browser, and Claude is asked through `/api/mind`.

To let Claude think for the penguins, add these in the Vercel project under Settings, Environment Variables, then redeploy:

- `ANTHROPIC_API_KEY`: a key from the Claude Console. Set a spend limit there too, because the site is public.
- `ISLAND_CODE`: a long passcode of your choice. Claude stays off without it, and the page asks for it when you press "Voice minds with Claude".
- `CLAUDE_MODEL` (optional): another model, to spend less.

Without these the penguins run on their own built-in minds. `node tools/webtest.mjs` checks all of this without calling Claude.
