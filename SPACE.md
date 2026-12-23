# Stage 10: to space (contract between the parts)
Five works after The Long Memory, built by penguins under the same rules as ages.js (late projects, carried pieces):
| project id | era added to C.ERAS | piece types (C.COST keys) |
| forge | The Age of Metal | furnace, anvil |
| glass | The Age of Glass | telescope, dome_wall |
| engines | The Age of Engines | engine_bench, fuel_tank |
| pad | The Age of Ascent | pad_slab, gantry |
| rocket | The Age of Space | rocket (one piece, several work units) |
Structures are in S.structs as {type, p (0..1 built), by}.
window.FrostSpace = { phase: "none"|"ready"|"countdown"|"ascent"|"orbit"|"return", t (seconds spent in the phase, real time at 1x, advanced by space.js), site: [x,y] of the pad, crew: [names], launches, pack(), unpack(o), launch() }
window event "frost:space" with detail {phase} on every change.
Crew penguins are away (hidden, safe, not starving) from ascent until they return.
File owners: LOGIC = game/space.js, game/persist.js, game/civ.js, game/index.html script tags (space.js after ages.js, spaceview.js after render.js), tools/spacetest.js, tools/env.js.
VIEW = game/spaceview.js, game/render.js, game/director.js, game/hud.js, game/sound.js, markup/CSS in index.html (not the script tags; use small targeted edits).
Nobody else edits these. Do not publish; the parent does.
