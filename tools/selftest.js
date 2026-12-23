/* Is what the penguins know about themselves real? node tools/selftest.js [days] [seed ...] (about a minute; give each process one or two seeds)
 * Every ability is compared with a plain guess, with the network a penguin is born with, and with the mind of somebody else. */
const args = process.argv.slice(2), days = +args[0] || 8, seeds = args.slice(1).map(Number); if (!seeds.length) seeds.push(0);
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n + (x === undefined ? "" : "  " + x)); if (!c) bad++; }, mean = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : NaN, p2 = v => (v * 100).toFixed(0) + "%", run = [];
const load = () => require("./env.js");
for (const seed of seeds) {
  const E = load()(seed), { S, C, F, ctx } = E, M = ctx.FrostSelf, end = S.clock.min + days * 1440; C.learnEvery = 1e12; S.clock.speed = 4; M.probe = true; let g = 0, blessed = 0, kinds = 0, ticks = 0, moves = 0, last = new Map();
  // now and then a hand from the sky: it must be told apart from what they did themselves
  while (S.clock.min < end) { F.t += 100; S.update(0.1); if (++g % 5000 === 0) { S.god.bless(); blessed++; } for (const a of S.agents) if (a.me) { const k = a.me.on && a.me.on.kind; if (k !== last.get(a)) { last.set(a, k); moves++; } if (a.me.on) ticks++; } }
  const A = S.agents.filter(a => a.me && a.me.t.self.n >= 20), T = id => A.map(a => M.tests(a).find(t => t.id === id)).filter(t => t.n >= t.need);
  // What it expects of the others, told from what it has seen them do, and again from the record of somebody else: the difference is what it knows of that one penguin.
  const w = S.agents.flatMap(a => a.me ? a.me.past.filter(p => p.k === "others") : []), at = 13 + M.GOALS.length, hit = f => w.filter((p, i) => M.top(M.BASE.others.run(f(p, i), true)) === p.y).length / w.length, other = (p, i) => { const x = p.x.slice(); x.set(w[(i * 7 + 31) % w.length].x.subarray(at), at); return x; };
  run.push({ T, heed: M.heed, blessed, live: mean(A.map(a => M.rate(a.me.t.kin))), born: mean(A.map(a => M.plain(a.me.t.kin))), other: mean(A.map(a => M.plain(a.me.t.other))), seen: hit(p => p.x), blind: hit(other), n: A.length, stages: [0, 1, 2, 3, 4, 5].map(i => S.agents.filter(a => a.stage === i).length), save: JSON.stringify(M.out(A[0])).length, M, A, S, C });
}
const all = id => run.flatMap(r => r.T(id)), line = id => { const l = all(id); return { v: mean(l.map(t => t.v)), b: mean(l.map(t => t.base)), n: l.length, ok: l.filter(t => t.ok).length }; };
const s = line("self"), d = line("doubt"), b = line("body"), o = line("others"), f = line("focus"), H = run.reduce((x, r) => { for (const k in r.heed) x[k] = (x[k] || 0) + r.heed[k]; return x; }, {});
ok("it knows its own next move better than its habits would tell", s.v > s.b + 0.15, `${p2(s.v)} against ${p2(s.b)}, ${s.ok} of ${s.n} penguins`);
ok("it can tell when it is about to be wrong", d.v > 0.57, `${d.v.toFixed(2)} (0.5 is no insight), ${d.ok} of ${d.n}`);
ok("it knows what a choice will do to its body", b.v > 0.05, `${p2(b.v)} closer than the average of that choice, ${b.ok} of ${b.n}`);
ok("it knows what others will do next", o.v > o.b + 0.05, `${p2(o.v)} against ${p2(o.b)}, ${o.ok} of ${o.n}`);
ok("it knows what will be on its mind next", f.v > f.b + 0.03, `${p2(f.v)} against ${p2(f.b)}, ${f.ok} of ${f.n}`);
const m = k => mean(run.map(r => r[k]));
ok("it knows itself, and not just penguins", m("live") > m("born") + 0.02 && m("live") > m("other") + 0.05, `right ${p2(m("live"))} as itself, ${p2(m("born"))} as nobody in particular, ${p2(m("other"))} as somebody else`);
ok("it knows the others one by one", m("seen") > m("blind") + 0.01, `right ${p2(m("seen"))}, and ${p2(m("blind"))} when it mistakes one for another`);
// it judges by its own body and is never told: a penguin that had all it wanted when the light came has nothing to notice
ok("it can feel a hand from the sky", H.hit / (H.hit + H.miss) > 0.3, `${H.hit} noticed of ${H.hit + H.miss}`); ok("and seldom imagines one", H.false <= H.hit * 0.1, `${H.false} imagined in ${H.false + H.right} looks`);
// saved and loaded again it is the same mind
{ const { M, A } = run[0], a = A[0], x = M.feel(a), before = Array.from(M.think(x, a.me.code)), t = JSON.stringify(M.tests(a).map(t => t.n)), o = JSON.parse(JSON.stringify(M.out(a))); M.back(a, o); const after = Array.from(M.think(x, a.me.code)); ok("a saved mind comes back the same", Math.max(...before.map((v, i) => Math.abs(v - after[i]))) < 0.03 && JSON.stringify(M.tests(a).map(t => t.n)) === t, `${(run[0].save / 1024).toFixed(1)} KB`); }
// the visitor: somebody with a habit is learned, a coin is not
{ const { M } = run[0], Y = M.you, wipe = () => Object.assign(Y, { n: 0, w: 0, hit: 0, base: 0, last: null, all: {}, after: {}, guess: null }); wipe(); const h = ["look:Pip", "speed:0", "look:Kesk", "speed:1"]; for (let i = 0; i < 80; i++) M.saw(i % 11 === 10 ? "god:bless" : h[i % 4]); const v = M.rate(Y), base = M.plain(Y); wipe(); let q = 7; for (let i = 0; i < 200; i++) { q = (q * 16807) % 2147483647; M.saw("x:" + q % 6); } ok("it learns a visitor's habit, and not a coin's", v > base + 0.3 && M.rate(Y) < 0.35, `${p2(v)} against ${p2(base)}; coin ${p2(M.rate(Y))}`); wipe(); }
console.log("     stages " + run.map(r => r.stages.join("")).join(" ")); process.exit(bad ? 1 : 0);
