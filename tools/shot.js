const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = (process.env.OUT || require('os').tmpdir()) + '/';
  const [w, h, tag, steps] = [+process.argv[2], +process.argv[3], process.argv[4], process.argv[5]];
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: 'dark' });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
  if (process.env.SAVE) { const j = require('fs').readFileSync(process.env.SAVE, 'utf8'); await page.route('**/save.json', r => r.fulfill({ contentType: 'application/json', body: j })); }
  const t0 = Date.now(); await page.goto('http://localhost:8765/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.FrostView && window.FrostView.stats, null, { timeout: 45000 }).catch(async e => { console.log('the page did not start:', errs.slice(0, 8).join('\n') || e.message); await browser.close(); process.exit(1); }); await page.evaluate(() => { window.FROST_STILL = true; }); if (process.env.SAVE) await page.evaluate(async () => { const j = await (await fetch('save.json')).json(); FrostSave.restore(j.w, j.minds); FrostView.setTarget(FrostSim.agents[0]); }); if (process.env.NOHUD) await page.addStyleTag({ content: 'body > *:not(#view),body > * *{visibility:hidden!important}' }); await page.waitForTimeout(+process.env.WAIT || 2500);
  let n = 0;
  for (const st of steps.split('|')) {
    await page.evaluate(st);
    await page.waitForTimeout(+process.env.STEP || 3000);
    await page.screenshot({ path: out + tag + '-' + (n++) + '.png' });
  }
  console.log(tag, ((Date.now() - t0) / 1000).toFixed(0) + ' s', await page.evaluate(() => JSON.stringify({ calls: FrostView.renderer.info.render.calls, tris: FrostView.renderer.info.render.triangles, n: FrostSim.agents.length })));
  console.log(errs.slice(0, 15).join('\n'));
  await browser.close();
})();
