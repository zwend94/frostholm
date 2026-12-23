/* node tools/spacetest.js [days] [seedShift] [-v]: to space. A woken colony with the earlier late works done builds the Forge, Glassworks,
 * Engine Hall, Launch Pad and Rocket, sends a crew up and gets it home; then saves mid-flight, loads, and loads a save from before all this. */
const days = +process.argv[2] || 30, seed = +process.argv[3] || 0, v = process.argv.includes("-v"), make = require("./env.js"), A = make(seed, { persist: true }), { S, C, F, ctx } = A, P = ctx.FrostSpace; let bad = 0;
const ok = (x, t) => { console.log((x ? "ok   " : "FAIL ") + t); if (!x) bad++; };
const go = (f, d) => { const end = S.clock.min + 1440 * d; S.clock.speed = 16; while (S.clock.min < end && !f()) { F.t += 50; S.update(0.05); } return !!f(); };
if (v) S.onFeed(e => { if (["civ", "idea", "death", "address"].includes(e.kind)) console.log(`  d${S.dayOf(e.min)} [${e.kind}] ${e.text}`); });
go(() => false, 1); while (S.agents.length < 16) S.stranger();
const EARLY = ["circle", "village", "marks", "sky", "stone", "light", "ear", "names"];
for (const id of EARLY) C.built.push(id); S.agents.forEach(a => { for (const i of Object.keys(C.IDEAS)) if (!["metal", "glass", "engines", "ascent", "space"].includes(i)) a.ideas.add(i); a.stage = 3; a.mirrored = true; }); C.wakeNow();
ok(C.project().id === "forge", "after the Long Memory comes the Forge"); const e0 = C.era, d0 = S.dayOf(S.clock.min);
for (const id of ["forge", "glass", "engines", "pad", "rocket"]) ok(go(() => C.built.includes(id), days), `${id} stands on day ${S.dayOf(S.clock.min) - d0}`);
ok(C.era === e0 + 5 && C.ERAS[C.era] === "The Age of Space", "the Age of Space begins");
ok(go(() => P.phase === "countdown", 8), `countdown: ${P.crew.join(", ")}`); const crew = P.crew.slice(), phases = [];
ctx.dispatchEvent = e => { if (e.type === "frost:space") phases.push(e.detail.phase); };
const step = () => { F.t += 250; S.clock.speed = 1; S.update(0.25); };
for (let i = 0; i < 400 && P.phase !== "orbit"; i++) step(); ok(P.phase === "orbit", "up and into orbit");
const up = () => crew.map(n => S.agents.find(a => a.name === n)); ok(up().every(a => a && a.inSpace), "the crew are away");
{ const before = JSON.stringify(up().map(a => [a.needs, a.hp])); for (let i = 0; i < 80; i++) step(); ok(before === JSON.stringify(up().map(a => [a.needs, a.hp])), "nothing happens to their bodies up there"); }
{ const a = up()[0]; S.god.smite(a); ok(!a.dead, "lightning does not reach them"); }
const save = () => { const X = ctx.FrostSave, w = JSON.parse(JSON.stringify(X.worldOut())), minds = {}; for (const a of S.agents) minds[X.docId(a.name)] = JSON.parse(JSON.stringify(X.mindOut(a))); if (ctx.FrostAges.elder) minds.elder = JSON.parse(JSON.stringify({ brain: ctx.FrostAges.elder.pack() })); return { w, minds }; };
const mid = save(); console.log(`     world ${(JSON.stringify(mid.w).length / 1024).toFixed(0)} KiB`); ok(JSON.stringify(mid.w).length < 235000, "the world fits");
{ const N = make(seed, { persist: true }); N.ctx.FrostSave.restore(JSON.parse(JSON.stringify(mid.w)), JSON.parse(JSON.stringify(mid.minds))); const Q = N.ctx.FrostSpace; ok(Q.phase === P.phase && Q.crew.join() === crew.join() && N.S.agents.filter(a => a.inSpace).length === crew.length, "loaded mid-flight, still up there"); for (let i = 0; i < 600 && Q.phase !== "ready"; i++) { N.F.t += 250; N.S.clock.speed = 1; N.S.update(0.25); } ok(Q.phase === "ready" && Q.launches === 1 && !N.S.agents.some(a => a.inSpace), "and comes home there"); }
for (let i = 0; i < 600 && P.phase !== "ready"; i++) step();
ok(P.phase === "ready" && P.launches === 1 && up().every(a => a && !a.inSpace && !a.dead && a.needs.food >= 74 && a.flights === 1), "home, alive and fed");
ok(phases.join() === "ascent,orbit,return,ready", "the view is told each step: " + phases.join()); ctx.dispatchEvent = () => {};
ok(up().every(a => S.passable(Math.round(a.x), Math.round(a.y))), "they stand on ground");
{ const a = up()[0], r = ctx.FrostCiv ? S.ext.reply(a, "What did you see in space?", {}) : null; ok(r && /been up there/.test(r.reply), "they can tell you about it"); }
ok(go(() => P.launches >= 2, 16), "and it flies again");
{ S.weather.kind = "clear"; go(() => P.phase === "ready", 2); S.weather.kind = "clear"; S.weather.wind = 1; if (P.launch()) { S.weather.kind = "blizzard"; S.weather.wind = 5; step(); ok(P.phase === "ready" && !S.agents.some(a => a.inSpace), "a storm scrubs the countdown"); } }
{ const o = save(); delete o.w.space; o.w.civ.built = EARLY.slice(); for (const k of ["forge", "glass", "engines", "pad", "rocket"]) { delete o.w.civ.sites[k]; delete o.w.civ.progress[k]; } o.w.built = o.w.built.filter(q => !["furnace", "anvil", "telescope", "dome_wall", "engine_bench", "fuel_tank", "pad_slab", "gantry", "rocket"].includes(q[1].type)); o.w.agents.forEach(a => { delete a.inSpace; delete a.flights; });
  const N = make(seed, { persist: true }); N.ctx.FrostSave.restore(o.w, o.minds); ok(N.C.ERAS[N.C.era] === "The Age of Memory" && N.C.project().id === "forge" && N.ctx.FrostSpace.phase === "none", "a save from before loads and goes on to the Forge"); N.step(60, 16); ok(N.S.agents.length > 5, "and runs"); }
ok(S.agents.length > 8, `${S.agents.length} alive on day ${S.dayOf(S.clock.min)}`);
process.exitCode = bad ? 1 : 0;
