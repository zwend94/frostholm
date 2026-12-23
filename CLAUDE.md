# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Frostholm is a 3D browser simulation of a penguin colony (`game/`), started from a snapshot of a Python text-world engine (`penguin.py`). There is no build step, bundler or linter: `game/` is plain scripts served as they are. `ROADMAP.md` records how each subsystem works and why its numbers were chosen; read the matching stage before changing one.

## Commands

```bash
python3 export_world.py                      # regenerate game/world.js from state.json, world_layout.json, STAGE.txt
(cd game && python3 -m http.server 8765)     # serve the page; most browser tests expect this port
node --check game/<file>.js                  # syntax check
npm install                                  # only for api/mind.mjs (the Anthropic SDK)
```

Each test is its own script that prints `ok` / `FAIL` lines or a report; there is no runner. Run the ones that cover what you touched.

```bash
# Simulation only, no browser. Arguments are usually [days] [seed] [speed]
node tools/simtest.js; node tools/mindtest.js; node tools/godtest.js
node tools/counciltest.js; node tools/stalltest.js; node tools/faithtest.js
node tools/civtest.js 13 0 4                 # The Awake comes between day 10 and 14
node tools/agetest.js 30 0; node tools/spacetest.js
node tools/savetest.js 0 6
node tools/lifetest.js 45 0                  # seeds 0 to 3, also SPEED=16 ... 40 1; colony never under 5
QUIET=1 node tools/societytest.js 55 0       # worst fall in population well under 40%
node tools/selftest.js 9 0                   # one or two seeds per process
node tools/perftest.js 0 4 1                 # p99 well under 30 ms

# Browser (Playwright), with game/ served on 8765
node tools/pagetest.js normal; node tools/pagetest.js slow 390 700
node tools/a11ytest.js; node tools/costtest.js; node tools/soundtest.js
node tools/talktest.js ok 800 500            # run it alone
node tools/webtest.mjs                       # starts its own servers; add "api" for the endpoint checks only
node tools/shot.js 1280 800 tag "<js step>|<js step>"   # screenshots; OUT=dir, NOHUD=1, SAVE=save.json
node tools/growsave.js 1 10 out.json         # grow a colony to use as SAVE for late-game screenshots
```

- Playwright is not in `package.json`; it must be installed globally or be on `NODE_PATH`.
- Browser tests draw in software. Run at most two at once or they time out; some take minutes.
- `simtest.js`, `mindtest.js` and `pg` hard-code `/home/user/penguin_world`. Elsewhere they fail, or silently use that other copy; change the path (or run `python3 penguin.py <command>`) before trusting them.
- Colonies are partly random even with a fixed seed. `savetest.js` fails now and then for that reason, so rerun it before blaming a change.

## Architecture

**Load order matters.** Every file in `game/` is an IIFE that publishes one global (`FrostSim`, `FrostCiv`, ...) and reads the ones before it. `index.html` loads two groups:

1. `<script>` tags, in order: `web` → `world` → `sim` → `brain_base` → `brain` → `civ` → `society` → `ages` → `space` → `self_base` → `self` → `faith` → `persist`. This is the simulation and never touches three.js.
2. The `var files = [...]` list, loaded once a saved island has been restored (or after 7 seconds): everything that draws, sounds or controls, ending with `render`, `spaceview`, `hud`, `reveal`.

A new simulation file needs a script tag before `persist.js` **and** a `run(...)` line in `tools/env.js`, which loads the simulation in Node's `vm` with a fake clock for the tests. A new view file goes in the `files` list.

**Simulation core (`sim.js`).** Needs feed a utility score that picks a goal, a small GOAP search chains actions to reach it, and A* walks the tiles. Memory is a stream retrieved by recency, importance and relevance. `S.update(dtSec)` advances everything; 1× is 4 game minutes per real second. Later layers do not edit the core: they wrap hooks on `S.ext` (`ext.update`, `ext.mind`, `ext.scores`, `ext.reply`, `ext.remember`, ...), normally calling the previous hook first.

**Layers on top.** `brain.js` is each penguin's own small language model, trained as it lives. `self.js` holds four fixed shared networks that predict the penguin itself and others. `civ.js` owns ideas, stages of awakening and the ordered building projects; `ages.js` and `space.js` add "late" projects by the same rules. `society.js` is the fish store, councils, laws and journal. `faith.js` is what they make of the visitor.

**Drawing only reads the simulation.** What happens is decided in the simulation files; view files decide how it looks. Exceptions are visitor actions sent through `S.god`, whispers, talk and launch. The sea exists twice, in the shader and as `theSea.at(x, z)` in `weather.js`; change both together.

**World data.** `world.js` is generated, so edit `state.json`, `world_layout.json` or `export_world.py` instead. The home island's tiles must stay unchanged: `persist.js` uses their fingerprint to recognise and shift older saves.

**Saving (`persist.js`).** One `world` document, one `p-<name>` per penguin, and `elder`. Restored data can be read-only, which is why `restore` copies it first. Saves with `v: 1` must stay loadable; `tools/old_save_*.json` are fixtures for that. New state needs packing, unpacking and a default for saves made before it. Saved brains only fit the `brain_base.js` they grew from, so do not retrain it casually; if the inputs of `self.js` change, retrain with `tools/train_self.js`.

**Two hosts, one page.** As a Claude artifact the page is given `window.claude`, whose `use(name)` returns `db`, `user`, `sample`, `dictation` or `tts`. On Vercel, `web.js` provides that object instead: `db` and `user` over IndexedDB, and `sample` through `POST /api/mind`; `dictation` and `tts` are missing there. `web.js` does nothing if `window.claude` exists. Any capability can be missing, and the local minds must cover for it.

**Claude's part.** `S.Minds` in `sim.js` holds the prompts, budget (80 calls a page load, plus 20 for whispers and the journal) and fallbacks. `api/mind.mjs` stays shut unless `ANTHROPIC_API_KEY` and `ISLAND_CODE` are set in Vercel, because the site is public and each call costs money. `CLAUDE_MODEL` is optional.

## Deployment

Vercel is linked to the GitHub repository: every push to `main` goes live, and branches get a preview that needs a Vercel login. `vercel.json` serves `game/` as the site root and `api/` as functions. The Claude artifact is a separate copy and does not follow the repository. "How each scheduled run works" in `ROADMAP.md` describes updating that artifact; its scheduled task is switched off.

## Rules the project keeps

- The page never claims the penguins are conscious. Keep the "What is real here" note in `index.html` true, and never let a self-knowledge score see the answer before it guesses.
- Text from visitors, Claude or the simulation goes into the page through `textContent`.
- The page must work at 400 px wide, by keyboard, in light and dark, and with reduced motion.
- Materials that stand outside go through `FrostSnow.wrap(...)` so snow settles on them.
- Set `window.FROST_STILL = true` in browser scripts to stop the automatic quality changes and the opening flyover. The flyover is also off under automation unless the address has `?reveal`.
