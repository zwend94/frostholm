// A row of pictures of one movement, frame by frame: node tools/filmstrip.js <out.png> <setup js> <frames> <step seconds> [w h]
// The setup runs once; window.STEP(dt) then moves the world on by dt seconds and draws one frame.
const { chromium } = require('playwright');
(async () => {
  const [out, setup, n, dt, w, h] = [process.argv[2], process.argv[3], +process.argv[4] || 8, +process.argv[5] || 0.1, +process.argv[6] || 360, +process.argv[7] || 360];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: w, height: h } }), errs = [];
  p.on('pageerror', e => errs.push(e.stack.split('\n').slice(0, 3).join(' | '))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await p.addInitScript(() => { // our own clock: one frame for each STEP
    let now = 1000, q = []; const raf = window.requestAnimationFrame.bind(window); window.__free = true;
    window.requestAnimationFrame = f => window.__free ? raf(t => { now = Math.max(now, performance0()); f(now); }) : (q.push(f), q.length);
    const performance0 = performance.now.bind(performance); performance.now = () => window.__free ? performance0() : now;
    window.HOLD = () => { now = performance0(); window.__free = false; }; window.STEP = dt => { now += dt * 1000; const f = q; q = []; f.forEach(g => g(now)); };
  });
  await p.goto('http://localhost:8765/index.html'); await p.waitForFunction(() => window.FrostView && FrostView.stats, null, { timeout: 90000 });
  await p.evaluate(() => { window.FROST_STILL = true; window.S = FrostSim; window.V = FrostView; [...document.body.children].forEach(e => { if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.visibility = 'hidden'; }); }); await p.waitForTimeout(1500);
  await p.evaluate(() => HOLD()); await p.waitForTimeout(400); await p.evaluate(setup); const shots = [];
  for (let i = 0; i < n; i++) { await p.evaluate(d => { const k = Math.max(1, Math.round(d / 0.0167)); for (let j = 0; j < k; j++) { if (window.EACH) EACH(d / k); if (j < k - 1) { const r = V.renderer.render; V.renderer.render = () => {}; STEP(d / k); V.renderer.render = r; } else STEP(d / k); } }, dt); shots.push((await p.screenshot({ type: 'png' })).toString('base64')); }
  const cols = Math.min(n, +process.env.COLS || 6), rows = Math.ceil(n / cols), s = await b.newPage({ viewport: { width: cols * w, height: rows * h } }); await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px);line-height:0">${shots.map(x => `<img src="data:image/png;base64,${x}">`).join('')}`); await s.screenshot({ path: out });
  console.log(errs.length ? errs.slice(0, 6).join('\n') : 'no errors', await p.evaluate(() => window.NOTE ? JSON.stringify(NOTE()) : '')); await b.close();
})();
