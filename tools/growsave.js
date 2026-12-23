/* node tools/growsave.js <seed> <days> <out.json>: grow a colony without drawing it and write its save, for screenshots of the late game (SAVE=out.json node tools/shot.js ...). */
const A = require("./env.js")(+process.argv[2] || 0, { persist: true }), days = +process.argv[3] || 6, end = A.S.clock.min + 1440 * days; while (A.S.clock.min < end) A.step(5, 16);
for (const b of A.C.built) if (!A.C.sites[b]) { console.log("FAIL finished without a place:", b); process.exitCode = 1; }
const s = A.ctx.FrostSave, minds = {}; for (const a of A.S.agents) minds[s.docId(a.name)] = s.mindOut(a); if (A.G.elder) minds.elder = { brain: A.G.elder.pack() };
require("fs").writeFileSync(process.argv[4], JSON.stringify({ w: s.worldOut(), minds })); console.log(`${A.S.agents.length} penguins, ${A.C.ERAS[A.C.era]}, built ${A.C.built.join()}, stages ${A.S.agents.map(a => a.stage).join("")}, letters ${A.C.letters ? A.C.letters.text : "none"}`);
