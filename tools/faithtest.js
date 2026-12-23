/* node tools/faithtest.js: do they remember what you did, act on it, and keep it through a save? */
const fs = require("fs"), vm = require("vm"), path = require("path"), env = require("./env.js");
const load = () => { const E = env(0, { persist: true }); if (!E.ctx.FrostFaith) vm.runInContext(fs.readFileSync(path.join(__dirname, "../game/faith.js"), "utf8"), E.ctx, { filename: "faith.js" }); return E; };
const E = load(), { S, F, ctx } = E, T = ctx.FrostFaith; let bad = 0; const ok = (c, t) => { console.log((c ? "ok   " : "FAIL ") + t); if (!c) bad++; };
E.step(30, 16); const a = S.agents[0], at = () => S.agents.find(b => !b.dead);
S.god.bless(); ok(T.of(at()).love > 0.2, "a blessing is remembered kindly");
const victim = S.agents[S.agents.length - 1], w = S.agents.find(b => b !== victim); w.x = victim.x; w.y = victim.y; const before = T.of(w);
S.god.smite(victim); ok(victim.dead && T.of(w).fear > before.fear && T.of(w).love < before.love, "a witness fears you more and loves you less");
ok(w.memory.some(m => m.text.includes(victim.name) && m.tags.includes("faith")), "and remembers it");
S.god.raise(); ok(!victim.dead && T.of(victim).died === 1 && victim.memory.some(m => /remember dying/.test(m.text)), "the raised remember dying");
S.god.madnessToggle(); S.god.madnessToggle(); const b = at(); ok(["afraid", "defiant"].includes(T.stance(b)), "after madness they are " + T.stance(b));
b.intentions.push({ goal: "fish", weight: 1.6, until: S.clock.min + 300, from: "the voice" }); const s = { protect: 0, socialize: 0, explore: 1, stargaze: 0 }; ctx.FrostSim.ext.scores(b, s, false);
ok(!b.intentions.some(i => i.from === "the voice") && s.protect > 0 && s.explore < 1, "a frightened one refuses the voice and stays close");
ok(/No|Not me/.test(S.ext.reply(b, "go fishing", { reply: "Yes", takeaway: "The wind spoke.", next_goal: "fish" }).reply), "and answers accordingly");
const P = ctx.FrostSave, saved = JSON.stringify(P.worldOut()), minds = {}; for (const p of S.agents) minds[P.docId(p.name)] = JSON.parse(JSON.stringify(P.mindOut(p)));
const E2 = load(); E2.ctx.FrostSave.restore(JSON.parse(saved), minds); const b2 = E2.S.byName(b.name);
ok(b2 && Math.abs(E2.ctx.FrostFaith.of(b2).fear - T.of(b).fear) < 0.01 && E2.ctx.FrostFaith.of(E2.S.byName(victim.name)).died === 1, "it is all still there after a save and reload");
for (const p of S.agents) { const r = S.tally.faith.m[p.name]; r[0] = 0.9; r[1] = 0; }
for (let i = 0; i < 6 && !S.tally.faith.shrine; i++) T.dusk();
ok(S.tally.faith.shrine && S.structs[S.tally.faith.shrine].shrine, "the devout build a small shrine");
for (const p of S.agents) S.tally.faith.m[p.name][0] = -0.8; T.dusk(); ok(!S.tally.faith.shrine, "and pull it down when they turn");
E.step(60, 16); ok(S.agents.every(p => Number.isFinite(p.x) && p.thought !== undefined), "the island runs on");
console.log(bad ? "FAILED " + bad : "all good"); process.exit(bad ? 1 : 0);
