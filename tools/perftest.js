// How long one 100 ms frame of the simulation takes with a full colony: node tools/perftest.js [seed] [days before measuring] [speed]
const { S, C, F, step } = require("./env.js")(+process.argv[2] || 0), days = +process.argv[3] || 5, sp = +process.argv[4] || 1;
const now = () => performance.now(), end = S.clock.min + days * 1440; while (S.clock.min < end) step(5, 16);
S.clock.speed = sp; const ts = [], T0 = now(); while (ts.length < 6000 && now() - T0 < 20000) { const a = now(); F.t += 33; S.update(1 / 30); ts.push([now() - a, S.clock.min]); }
const v = ts.map(q => q[0]).sort((a, b) => a - b), q = f => v[Math.floor(v.length * f)].toFixed(1);
console.log(`seed ${process.argv[2] || 0} speed ${sp}: ${S.agents.length} penguins, ${ts.length} frames, mean ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2)} ms, p95 ${q(0.95)}, p99 ${q(0.99)}, worst ${v[v.length - 1].toFixed(0)} ms, over 30 ms: ${v.filter(x => x > 30).length}`);
console.log("worst at", ts.slice().sort((a, b) => b[0] - a[0]).slice(0, 6).map(q => `${q[0].toFixed(0)}ms@${S.hhmm(q[1])}`).join(" "));
