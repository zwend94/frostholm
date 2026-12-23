// Voice check with stand-in dictation, tts and sample. usage: node tools/talktest.js (serve game/ on 8765 first)
const { chromium } = require('playwright'), assert = require('assert');
const out = (process.env.OUT || require('os').tmpdir()) + '/';
const fake = mode => {
  const L = { p: [], f: [], s: [] }; let st = 'idle'; const T = window.__T = { spoken: [], prompts: [], gesture: [], stops: 0 };
  const set = (s, reason) => { st = s; L.s.forEach(h => h({ state: s, reason })); };
  const d = { start() { T.gesture.push(navigator.userActivation.isActive); if (mode === 'denied') { set('starting'); set('idle', 'not_granted'); return Promise.reject({ code: 'not_granted' }); } set('starting'); return new Promise(r => setTimeout(() => { set('listening'); r(); }, 50)); },
    stop() { if (st === 'idle') return Promise.resolve(); set('finishing'); return new Promise(r => setTimeout(() => { set('idle', 'stopped'); r(); }, 50)); }, active: () => st !== 'idle',
    onPartial: h => L.p.push(h), onFinal: h => L.f.push(h), onState: h => L.s.push(h) };
  T.partial = t => L.p.forEach(h => h({ text: t })); T.final = t => L.f.forEach(h => h({ text: t }));
  let end; const tts = { speak: (x, o) => { T.spoken.push([x, o]); return new Promise((r, j) => { const k = setTimeout(() => r({ playedMs: 1 }), T.spoken.length === 1 && mode === 'ok' ? 45000 : 2500); end = () => { clearTimeout(k); j({ code: 'stopped' }); }; }); }, stop: async () => { T.stops++; if (end) end(); } };
  const sample = async p => { T.prompts.push(p); await new Promise(r => setTimeout(r, 400)); if (mode === 'denied') throw { code: 'not_granted' }; return { text: JSON.stringify({ reply: 'I heard you, sky. <b>Fish</b> first, then the stars.', takeaway: 'The sky asked about stars.', next_goal: 'fish' }) }; };
  window.claude = { use: async n => mode === 'none' ? null : { dictation: d, tts, sample }[n] || null };
};
async function run(browser, mode, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: 'dark' }), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(fake, mode); await page.goto('http://localhost:8765/index.html'); await page.waitForSelector('#loading', { state: 'detached', timeout: 40000 });
  const txt = id => page.textContent(id), T = f => page.evaluate(f), until = f => page.waitForFunction(f, null, { timeout: 15000 }).catch(async e => { throw Error("waiting for " + f + " | state: " + await page.evaluate(() => [document.getElementById("talk").dataset.phase, document.getElementById("t-hint").textContent, __T.spoken.length, __T.prompts.length].join(" / ")) + " | " + e.message); });
  const idle = () => until(() => document.getElementById('talk').dataset.phase === 'idle');
  await page.click('#openTalk');
  if (mode === 'ok') {
    await until(() => document.getElementById('talk').dataset.phase === 'listening');
    await page.waitForTimeout(1500); const y0 = await T(() => Math.atan2(FrostView.camera.position.x - FrostView.cam.target.x, FrostView.camera.position.z - FrostView.cam.target.y));
    await T(() => { __T.partial('do you like'); __T.final('do you like the stars'); __T.partial(''); });
    await page.screenshot({ path: out + `talk-${w}-listen.png` });
    await until(() => __T.spoken.length === 1); await page.waitForTimeout(500); await page.screenshot({ path: out + `talk-${w}-speak.png` });
    assert((await T(() => FrostSim.agents[0].anim)) === 'talk', 'penguin stops to talk'); assert(await T(() => FrostSim.clock.hold));
    const y1 = await T(() => Math.atan2(FrostView.camera.position.x - FrostView.cam.target.x, FrostView.camera.position.z - FrostView.cam.target.y)); assert(Math.abs(Math.sin((y1 - y0) / 2)) < 0.15, 'camera holds still: ' + y0 + ' ' + y1);
    assert((await T(() => __T.gesture[0])) === true); assert((await T(() => __T.prompts[0])).includes('do you like the stars'));
    assert((await T(() => __T.spoken[0][1].voice)) === 'buttery'); assert((await T(() => document.querySelectorAll('#t-log b').length)) === 2, 'reply is text, not markup');
    assert.strictEqual(await T(() => document.getElementById('talk').dataset.phase), 'speaking'); await page.click('#t-mic'); await idle(); assert((await T(() => __T.stops)) >= 1); // the first answer is long, so this click interrupts it
    await page.click('#t-mic'); await until(() => document.getElementById('talk').dataset.phase === 'listening'); await T(() => { __T.final('and now?'); document.getElementById('t-mic').click(); }); // in one step: on a slow machine the pause would send it first, and a late click would start a new turn
    await until(() => __T.prompts.length === 2); assert((await T(() => __T.prompts[1])).includes('Their talk so far'), 'remembers the talk'); await until(() => __T.spoken.length === 2); await idle();
    assert((await T(() => FrostSim.Minds.enabled)) === false && (await T(() => FrostSim.Minds.calls)) === 0 && !(await T(() => FrostSim.clock.hold)));
    await page.click('#t-close'); await page.keyboard.press('t'); await until(() => document.getElementById('talk').dataset.phase === 'listening'); await page.click('#t-close'); await idle();
  } else {
    if (mode === 'denied') assert((await txt('#t-hint')).includes('turned off')); else { assert((await txt('#t-hint')).includes("isn't available")); assert(!(await page.isVisible('#t-mic'))); }
    await page.fill('#t-in', 'go fishing'); await page.click('#t-form [type=submit]'); await until(() => document.querySelectorAll('#t-log p').length === 2); await idle();
    assert((await txt('#t-hint')).includes('built-in')); await page.screenshot({ path: out + `talk-${mode}.png` });
  }
  assert((await T(() => document.documentElement.scrollWidth)) <= w); assert.deepStrictEqual(errs, []); await page.close(); console.log('ok', mode, w);
}
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const [m, w, h] = process.argv.slice(2); const cases = m ? [[m, +w, +h]] : [['ok', 1280, 800], ['ok', 400, 860], ['denied', 1280, 800], ['none', 400, 860]];
  let bad = 0; for (const c of cases) try { await run(browser, ...c); } catch (e) { bad++; console.log('FAIL', ...c, e.message); }
  await browser.close(); process.exit(bad);
})();
