const fs = require('fs'), vm = require('vm');
global.FAKE = { t: 0 };
const ctx = { FAKE, window: {}, performance: { now: () => FAKE.t }, console, Math, Set, Map, Float32Array, Int32Array, Uint8Array, Object, Array, String, Number, JSON, Date };
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['world.js', 'sim.js']) vm.runInContext(fs.readFileSync(require('path').join(__dirname, '../game', f), 'utf8'), ctx, { filename: f });
const S = ctx.FrostSim;
let t0 = Date.now();
S.clock.speed = 1;
const goals = {}; let talks = 0;
S.onFeed(e => { if (e.kind === 'talk') { talks++; if (talks <= 3) console.log('TALK', e.a, e.b, e.lines.map(l => l.speaker + ': ' + l.text).join(' | ')); } else if (e.kind !== 'world') console.log(e.kind.toUpperCase(), S.hhmm(e.min), e.who || '', e.text || ''); });
for (let i = 0; i < 4 * 60 * 6; i++) { // ~2 game days at 0.25s/step*4min = 1 game min per step
  FAKE.t += 250; S.update(0.25);
  for (const a of S.agents) goals[a.name + ':' + a.goal] = (goals[a.name + ':' + a.goal] || 0) + 1;
  if (S.agents.some(a => !isFinite(a.x) || !isFinite(a.y))) { console.log('NaN position!'); break; }
}
console.log('ms', Date.now() - t0, 'day', S.dayOf(S.clock.min), S.hhmm(S.clock.min), 'talks', talks);
console.log(Object.entries(goals).sort().map(([k, v]) => k + '=' + v).join('  '));
for (const a of S.agents) console.log(a.name, JSON.stringify(a.needs, (k, v) => typeof v === 'number' ? Math.round(v) : v), JSON.stringify(a.inv), 'mem', a.memory.length, 'refl', a.reflections.length, 'pos', a.x.toFixed(1), a.y.toFixed(1));
console.log('cairns', S.cairns.length);
