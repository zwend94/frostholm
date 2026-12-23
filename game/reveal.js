/* The opening flyover, and a cut to each finished work and new age with a title card (window.FrostReveal). It only borrows the camera:
 * render.js calls frame() after its own camera each frame. Both are off when a browser is driven by a test (add ?reveal to the address to see them). */
(function () {
  "use strict";
  const S = window.FrostSim, C = window.FrostCiv; if (!S || !C) return;
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches, asked = /[?&](reveal|intro)\b/.test(location.search);
  const off = () => window.FROST_STILL || (navigator.webdriver && !asked);
  const INTRO = 15, HOLD = 7, GAP = 6, now = () => performance.now() / 1000;
  const ease = u => u * u * (3 - 2 * u), mix = (a, b, k) => a + (b - a) * k;
  let shot = null, queue = [], seen = null, checked = 0, lastEnd = -1e9, introDone = false, down = false;

  const css = document.createElement("style");
  css.textContent = `#reveal { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(var(--dockH, 90px) + 24px); z-index: 25; width: max-content; max-width: min(460px, calc(100vw - 24px)); padding: 12px 18px 14px; text-align: center; }
#reveal[hidden], #reveal-skip[hidden] { display: none; }
#reveal small { display: block; color: var(--muted); font-size: 13px; } #reveal b { display: block; margin: 2px 0 4px; font: 26px/1.15 var(--stencil); letter-spacing: 0.03em; }
#reveal p { margin: 0 0 10px; font-size: 14px; line-height: 1.4; }
#reveal button, #reveal-skip { cursor: pointer; font: inherit; color: var(--text); border: 1px solid var(--line); border-radius: var(--r); padding: 8px 16px; background: transparent; }
#reveal-skip { position: fixed; right: 12px; bottom: calc(var(--dockH, 90px) + 24px); z-index: 25; background: var(--ink); }`;
  document.head.appendChild(css);
  const card = document.createElement("div"); card.id = "reveal"; card.className = "glass"; card.hidden = true;
  const kicker = document.createElement("small"), title = document.createElement("b"), line = document.createElement("p"), ok = document.createElement("button");
  ok.type = "button"; ok.textContent = "Carry on"; card.append(kicker, title, line, ok);
  const skip = document.createElement("button"); skip.id = "reveal-skip"; skip.type = "button"; skip.textContent = "Skip"; skip.hidden = true;
  document.body.append(card, skip);

  function end() {
    if (!shot) return; const V = window.FrostView; if (V && !shot.intro && !shot.still) V.cam.jump = true; // a cut back, never a swoop through the hills
    shot = null; card.hidden = true; skip.hidden = true; lastEnd = now();
  }
  ok.addEventListener("click", end); skip.addEventListener("click", end);
  // Any hand on the island ends what is showing: the camera is the visitor's.
  window.addEventListener("pointerdown", e => { if (e.target.id === "view") down = true; if (shot && !card.contains(e.target) && e.target !== skip) end(); }, true);
  for (const n of ["pointerup", "pointercancel"]) window.addEventListener(n, () => { down = false; }, true);
  window.addEventListener("wheel", () => { if (shot) end(); }, { capture: true, passive: true });
  window.addEventListener("keydown", e => { if (!shot || e.key === "Tab" || e.key === "Shift" || (card.contains(e.target) && e.key !== "Escape")) return; if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); } end(); }, true);
  window.addEventListener("frost:mode", () => { if (shot) end(); });
  window.addEventListener("frost:restored", () => { seen = null; queue = []; });

  const open = id => { const el = document.getElementById(id); return !!el && !el.hidden; };
  const launching = () => { const V = window.FrostSpaceView, p = window.FrostSpace && FrostSpace.phase; return !!(V && (V.watching || V.orbiting)) || p === "countdown" || p === "ascent"; };
  const busy = () => down || launching() || open("talk") || open("god") || document.hidden || performance.now() - window.FrostView.cam.lastInput < 4000;

  function news() {
    const built = C.built.slice(), era = C.era;
    if (!seen) { seen = { built: new Set(built), era }; return; }
    const fresh = built.filter(id => !seen.built.has(id)), age = era > seen.era; if (!fresh.length && !age) return;
    for (const id of fresh) seen.built.add(id); seen.era = Math.max(seen.era, era);
    const p = C.PROJECTS.find(q => q.id === fresh[fresh.length - 1]), site = p && C.sites[p.id] || C.sites.stone || C.sites.circle;
    const name = p ? p.name[0].toUpperCase() + p.name.slice(1) : "";
    queue.push({ kicker: age && p ? name + " is finished" : p ? "Finished" : "A new age", title: age ? C.ERAS[era] : name, line: p ? p.done : "Something in them has changed.", site: site && site.slice(), r: p && p.r || 3, at: now() });
    if (queue.length > 2) queue.splice(0, queue.length - 2); // the newest matter most
  }

  function show(q) {
    const V = window.FrostView; kicker.textContent = q.kicker; title.textContent = q.title; line.textContent = q.line; card.hidden = false; const say = document.getElementById("say"); if (say) say.textContent = `${q.title}. ${q.line}`;
    shot = { t0: now(), t: 0, secs: HOLD, still: V.cam.mode === "cinematic" || !q.site }; // the film keeps its own camera
    if (shot.still) return;
    const x = q.site[0] + 0.5, z = q.site[1] + 0.5, y = V.groundAt(x, z) + 0.6, dist = (4 + q.r * 1.4) * (V.camera.aspect < 0.8 ? 1.35 : 1);
    // the side and height from which the ground does not stand in the way
    let best = null, score = -1e9;
    for (let i = 0; i < 8; i++) for (const pitch of [0.28, 0.5, 0.8]) {
      const yaw = i * Math.PI / 4; let bad = 0; for (let k = 2; k <= 8; k++) { const d = dist * k / 8; if (V.groundAt(x + Math.sin(yaw) * Math.cos(pitch) * d, z + Math.cos(yaw) * Math.cos(pitch) * d) + 0.2 > y + Math.sin(pitch) * d) bad++; }
      const s = -bad * 2 - pitch + Math.cos(yaw - 0.5) * 0.2; if (s > score) { score = s; best = { yaw, pitch }; }
    }
    Object.assign(shot, { x, y, z, dist, yaw: best.yaw, pitch: best.pitch });
  }

  function place(V, px, py, pz, lx, ly, lz) {
    const floor = V.groundAt(px, pz) + 0.5; if (py < floor) py = floor;
    V.cam.pos.set(px, py, pz); V.cam.look.set(lx, ly, lz); V.camera.position.copy(V.cam.pos); V.camera.lookAt(V.cam.look);
  }

  // The first sight of the island should be the island: if the one you would follow is under the station roof, follow someone outside.
  function outdoors(V) {
    const st = S.places.station, d = (a, p) => Math.hypot(a.x - p[0], a.y - p[1]), a = V.cam.target; if (!a || d(a, st) > 8) return;
    const out = S.agents.filter(b => !b.dead && !b.swimming && d(b, st) > 8).sort((x, y) => d(x, S.places.colony) - d(y, S.places.colony))[0]; if (out) V.setTarget(out);
  }

  function frame(dt) {
    const V = window.FrostView; if (!V) return;
    if (!introDone) {
      if (off() || calm) introDone = true;
      else if (!document.getElementById("loading") && !document.hidden) { introDone = true; outdoors(V); shot = { intro: true, t0: now(), t: 0, secs: INTRO }; skip.hidden = false; }
    }
    if ((checked -= dt) <= 0) { checked = 0.5; news(); }
    if (off()) { queue = []; if (shot) end(); return; }
    if (!shot) { queue = queue.filter(q => now() - q.at < 90); if (queue.length && introDone && now() - lastEnd > GAP && !busy()) show(queue.shift()); return; }
    if (launching()) { end(); return; }
    shot.t = now() - shot.t0; if (shot.t >= shot.secs) { end(); return; }
    if (shot.intro) {
      const a = V.cam.target, m = V.models.get(a); if (!m) return;
      const u = shot.t / shot.secs, k = ease(u), colony = S.places.colony, p = m.root.position, far = V.camera.aspect < 0.8 ? 1.4 : 1;
      // round the colony from high out, then down to just behind the one you follow
      const down = ease(Math.max(0, (u - 0.55) / 0.45)), lx = mix(colony[0] + 0.5, p.x, down), lz = mix(colony[1] + 0.5, p.z, down), ly = mix(1, p.y + 0.35, down);
      const behind = m.yaw + Math.PI, yaw = behind - 2.4 * (1 - k), dist = mix(34 * far, Math.max(4.6, V.cam.dist), k), pitch = mix(0.55, 0.8, k); // end high enough to clear the station roof
      place(V, lx + Math.sin(yaw) * Math.cos(pitch) * dist, ly + Math.sin(pitch) * dist, lz + Math.cos(yaw) * Math.cos(pitch) * dist, lx, ly, lz);
    } else if (!shot.still) {
      const yaw = shot.yaw + (calm ? 0 : shot.t * 0.06), c = Math.cos(shot.pitch) * shot.dist;
      place(V, shot.x + Math.sin(yaw) * c, shot.y + Math.sin(shot.pitch) * shot.dist, shot.z + Math.cos(yaw) * c, shot.x, shot.y, shot.z);
    }
  }

  window.FrostReveal = { frame, skip: end, get active() { return !!shot; }, get waiting() { return queue.length; } };
})();
