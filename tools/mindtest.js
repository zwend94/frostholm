const fs = require('fs'), vm = require('vm');
global.FAKE = { t: 0 };
let prompts = [];
const fakeSample = async (input, opts) => {
  prompts.push(input);
  if (input.includes('"lines"')) {
    const names = [...input.matchAll(/^(\w+) \((explorer|elder|chick|fisher)\)\. Voice/gm)].map(m => m[1]);
    return { text: 'Sure:\n' + JSON.stringify({ lines: [{ speaker: names[0], text: 'Claude-voiced hello <b>x</b>' }, { speaker: names[1], text: 'Reply from ' + names[1] }], takeaways: { [names[0]]: 'I talked to ' + names[1], [names[1]]: 'I talked to ' + names[0] }, affinity: { [names[0]]: 1, [names[1]]: 2 }, next_goal: { [names[0]]: 'explore', [names[1]]: 'nonsense_goal' } }) };
  }
  if (input.includes('"agents"')) return { text: JSON.stringify({ agents: { Claude: { plan: ['build', 'use_computer'], thought: 'Cairn day.', reflection: 'I like stone.' }, Kesk: { plan: ['tend_nest'], thought: 'Nest.', reflection: 'Old.' }, Pip: { plan: ['play'], thought: 'Play!', reflection: 'Fun.' } } }) };
  if (input.includes('"reply"')) return { text: JSON.stringify({ reply: 'The wind is right.', takeaway: 'The wind told me to stargaze.', next_goal: 'stargaze' }) };
  throw { code: 'weird' };
};
const ctx = { FAKE, performance: { now: () => FAKE.t }, console, Math, Set, Map, Float32Array, Int32Array, Uint8Array, Object, Array, String, Number, JSON, Date, Promise, setTimeout };
ctx.window = ctx; ctx.claude = { use: async name => name === 'sample' ? fakeSample : null };
vm.createContext(ctx);
for (const f of ['world.js', 'sim.js']) vm.runInContext(fs.readFileSync(require('path').join(__dirname, '../game', f), 'utf8'), ctx, { filename: f });
const S = ctx.FrostSim;
(async () => {
  const ok = await S.Minds.enable(); console.log('enabled', ok, S.Minds.status);
  S.Minds.gapMs = 0;
  let talks = { claude: 0, local: 0 }, err = null;
  S.onFeed(e => { if (e.kind === 'talk') talks[e.source]++; if (e.kind === 'plan' && e.source === 'claude') console.log('PLAN', e.who, e.text, e.plan.join(',')); if (e.kind === 'reply') console.log('REPLY', e.who, e.text, e.goal, e.source); });
  S.Minds.planDay(12);
  await new Promise(r => setTimeout(r, 10));
  await S.Minds.whisper(S.byName('Pip'), 'go look at the stars');
  console.log('Pip intentions', JSON.stringify(S.byName('Pip').intentions.slice(-1)));
  try {
    for (let i = 0; i < 4 * 60 * 24 * 3; i++) { FAKE.t += 250; S.update(0.25); if (i % 50 === 0) await new Promise(r => setTimeout(r, 0)); }
  } catch (e) { err = e; }
  console.log('error', err && err.stack);
  console.log('talks', JSON.stringify(talks), 'calls', S.Minds.calls, 'errors', S.Minds.errors, 'status', S.Minds.status, 'cairns', S.cairns.length, 'day', S.dayOf(S.clock.min));
  console.log('PROMPT SAMPLE >>>\n' + prompts.find(p => p.includes('"lines"')).slice(0, 2200));
  for (const a of S.agents) console.log(a.name, 'mem', a.memory.length, 'refl', a.reflections.map(r => r.text).slice(-2).join(' / '));
})();
