/* node tools/civtest.js [days] [seedShift] [speed]: does the colony build a civilization and wake up? */
const [days, seed, speed] = [+process.argv[2] || 14, +process.argv[3] || 0, +process.argv[4] || 4], E = require("./env.js")(seed), { S, C, F } = E, t0 = Date.now(), v = process.argv[5];
let bad = 0; const ages = [], seen = {}; S.onFeed(e => { seen[e.kind] = (seen[e.kind] || 0) + 1; if (v && ["mind", "civ", "idea", "address", "ask"].includes(e.kind)) console.log(`d${S.dayOf(e.min)} ${S.hhmm(e.min)} [${e.kind}] ${e.who && !e.text.startsWith(e.who) ? e.who + ": " : ""}${e.text}`); });
const start = S.clock.min, end = start + days * 1440; S.clock.speed = speed; let era = 0, eyeT = 0, n = 0, ms = 0, worst = 0;
while (S.clock.min < end && Date.now() - t0 < 100000) {
  F.t += 100; if (F.t - eyeT > 400 && S.agents.length) { eyeT = F.t; const a = S.agents[Math.floor(F.t / 60000) % S.agents.length]; C.look(a.x + 2, a.y + 2, a, 0.4); }
  const q = performance.now(); S.update(0.1); const d = performance.now() - q; ms += d; n++; worst = Math.max(worst, d);
  if (C.era !== era) { era = C.era; ages.push(`${C.ERAS[era]} day ${((S.clock.min - start) / 1440).toFixed(1)}`); }
  for (const a of S.agents) if (!a.brain || !(a.aw >= 0) || Number.isNaN(a.x) || Number.isNaN(a.brain.surprise)) bad++;
}
const A = S.agents, st = [0, 0, 0, 0, 0, 0]; A.forEach(a => st[a.stage]++); const avg = f => (A.reduce((x, a) => x + f(a), 0) / (A.length || 1)).toFixed(2);
console.log(`seed ${seed} speed ${speed}: ${((S.clock.min - start) / 1440).toFixed(1)} days, ${A.length} alive, ${S.graves.length} dead | ages: ${ages.join("; ") || "none"} | ideas ${Object.keys(C.IDEAS).filter(C.knows).length}/${Object.keys(C.IDEAS).length}, lost ${C.lost} | stages ${st} | awake ${C.awake} letters ${C.letters && C.letters.text} | words ${avg(a => a.brain.met.size)} surprise ${avg(a => a.brain.surprise)} self ${avg(a => a.selfAcc)} aw ${avg(a => a.aw)} | update ${(ms / n).toFixed(2)}ms worst ${worst.toFixed(0)}ms | feed ${JSON.stringify(seen)}`);
if (bad) { console.log("BAD VALUES", bad); process.exit(1); } process.exit(A.length ? 0 : 1);
