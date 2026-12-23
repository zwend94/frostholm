/* Saving the island (window.FrostSave). Each visitor has a private copy in the page's own database:
 *   data/users/<id>/world      clock, buildings, history, light state of every penguin
 *   data/users/<id>/p-<name>   one penguin's memories and brain
 *   data/users/<id>/elder      the averaged networks of the dead (ages.js)
 * Nothing is written until a first read has answered, so a slow start can never overwrite a saved world.
 * One tab saves at a time (a short lease). When the database is not available the island still runs, unsaved. */
(function () {
  "use strict";
  const S = window.FrostSim, C = window.FrostCiv, B = window.FrostBrain, D = S.D, { clock, agents, graves, structs, ext } = S;
  const save = { state: "starting", at: 0, restored: false, error: "" }; window.FrostSave = save;
  const r2 = v => Math.round(v * 100) / 100, plain = o => JSON.parse(JSON.stringify(o)), docId = n => "p-" + n.replace(/[^\w.-]/g, "_");
  // Saves belong to the home island, wherever it sits in the sea: when the sea grows, everything is moved by the difference.
  let h = 0; for (const c of D.tiles.join("")) h = (h * 31 + c.charCodeAt(0)) | 0; const SIG = D.home_sig || `${S.W}x${S.H}:${h}`, OFF = D.home_offset || [0, 0];
  function moved(w) {
    const [ox, oy] = w.off || [0, 0], dx = OFF[0] - ox, dy = OFF[1] - oy; if (!dx && !dy) return w;
    const at = o => { if (o && typeof o.x === "number") { o.x += dx; o.y += dy; } if (o && o.hut) o.hut = [o.hut[0] + dx, o.hut[1] + dy]; }, key = k => { const [x, y] = k.split(",").map(Number); return `${x + dx},${y + dy}`; };
    [w.agents, w.graves, w.eggs, w.cairns, w.tally && w.tally.relics].forEach(l => (l || []).forEach(at)); w.built = (w.built || []).map(([k, o]) => [key(k), o]); at(w.civ && w.civ.letters);
    for (const k in w.civ.sites) w.civ.sites[k] = [w.civ.sites[k][0] + dx, w.civ.sites[k][1] + dy]; if (w.civ.letters) w.civ.letters.pts = w.civ.letters.pts.map((v, i) => v + (i % 2 ? dy : dx)); return w;
  }
  const X = window.FrostSelf;
  const KEEP = ["name", "role", "color", "hp", "born", "came", "lifespan", "parents", "mate", "nextEgg", "kids", "scholar", "kills", "aw", "stage", "mirrored", "selfAcc", "losses", "heardN", "links", "watched", "did", "firsts", "works", "hut", "chat", "lastChat", "lastDid", "cursed", "cause", "kind", "trips", "away", "relic", "gave", "courtAt", "lamps", "inWall", "inSpace", "flights"];
  const born = new Set(Object.keys(structs)); // what the island had before anyone built

  const memOut = (a, k) => a.memory.slice().sort((x, y) => (y.core ? 5 : 0) + y.imp + (clock.min - y.t < 1440 ? 3 : 0) - (x.core ? 5 : 0) - x.imp - (clock.min - x.t < 1440 ? 3 : 0)).slice(0, k).sort((x, y) => x.t - y.t).map(m => ({ i: m.id, t: Math.round(m.t), x: m.text, m: m.imp, g: m.tags.slice(0, 6), f: m.fid, c: m.core ? 1 : undefined, r: m.reflection ? 1 : undefined }));
  function light(a) {
    const o = {}; for (const k of KEEP) if (a[k] !== undefined) o[k] = a[k];
    const alive = new Set(agents.map(b => b.name)), rel = {}; for (const n in a.rel) if (alive.has(n)) { const r = a.rel[n]; rel[n] = [r2(r.aff), r2(r.fam), r.talks]; }
    const lc = {}; for (const n in a.lastChat || {}) if (alive.has(n)) lc[n] = Math.round(a.lastChat[n]); o.lastChat = lc;
    o.needs = {}; for (const k in a.needs) o.needs[k] = Math.round(a.needs[k]);
    return Object.assign(o, { x: r2(a.x), y: r2(a.y), inv: a.inv, skills: [...a.skills], ideas: [...(a.ideas || [])], rel, voice: a.persona.voice, w: Object.fromEntries(Object.entries(a.persona.w).map(([k, v]) => [k, r2(v)])), vk: S.homeVoice(a.name), thought: a.thought });
  }
  function worldOut() {
    const built = []; for (const k in structs) if (!born.has(k)) built.push([k, structs[k]]); const L = C.letters;
    return plain({
      v: 1, sig: SIG, off: OFF, brains: B.sig, savedAt: Date.now(), min: Math.round(clock.min), weather: { kind: S.weather.kind, wind: S.weather.wind, untilMin: S.weather.untilMin, dir: r2(S.weather.dir), lying: r2(S.weather.lying || 0) }, madness: S.god.madness, state: S.state(), taught: B.taught,
      agents: agents.map(light), graves: graves.slice(-24).map(g => Object.assign(light(g), { mem: memOut(g, 4), rel: {}, chat: [] })), eggs: S.eggs.map(e => Object.assign({}, e)), tally: S.tally, fish: Math.round(S.sea.fish), bay: Math.round(S.sea.bay), preds: S.predators.filter(p => p.type !== "orca").map(p => p.type).slice(0, 8), extras: S.extras.length, built, cairns: S.cairns,
      society: window.FrostSociety ? window.FrostSociety.pack() : undefined, ages: window.FrostAges ? window.FrostAges.pack() : undefined, space: window.FrostSpace ? window.FrostSpace.pack() : undefined, you: X ? X.outYou() : undefined,
      civ: { written: [...C.written], chronicle: C.chronicle, sites: C.sites, built: C.built, progress: C.progress, store: C.store, awake: C.awake, awakeAt: C.awakeAt, links: C.links, slabs: C.slabs, deeds: C.deeds, visits: C.visits, lost: C.lost, spoken: C.spoken, first3: C.first3, first4: C.first4, first5: C.first5, duskDay: C.duskDay, letters: L && Object.assign({}, L, { pts: L.pts.flat().map(r2) }) },
      feed: S.feedLog.filter(e => ["mind", "civ", "idea", "address", "death", "god"].includes(e.kind)).slice(-14),
    });
  }
  const mindOut = a => Object.assign({ mem: memOut(a, 60), brain: a.brain.pack() }, X ? { self: X.out(a) } : {});

  function revive(o, mind, sameBrains) {
    S.PERSONA[o.name] = { role: o.role, color: o.color, voice: o.voice, w: o.w }; S.VOICE[o.name] = S.VOICE[o.vk] || S.VOICE.Claude;
    const a = S.makeAgent(o.name, o.x, o.y, o.needs); for (const k of KEEP) if (o[k] !== undefined) a[k] = o[k];
    a.inv = o.inv; a.skills = new Set(o.skills); a.flee = null; a.hurtBy = null; a.thought = o.thought || "";
    a.rel = {}; for (const n in o.rel) a.rel[n] = { aff: o.rel[n][0], fam: o.rel[n][1], talks: o.rel[n][2] };
    for (const m of (mind && mind.mem) || o.mem || []) { S.remember(a, m.x, m.m, m.g, { id: m.i, t: m.t, last: m.t, fid: m.f, core: !!m.c, reflection: !!m.r }); }
    a.reflections = a.memory.filter(m => m.reflection); a.importanceSinceReflect = 0;
    const st = { aw: o.aw, stage: o.stage, selfAcc: o.selfAcc, losses: o.losses, heardN: o.heardN, links: o.links, watched: o.watched, did: o.did }; let brain = null;
    if (mind && mind.brain && sameBrains) try { brain = B.Brain.unpack(mind.brain); } catch (e) { brain = null; }
    a.ideas = new Set(o.ideas); C.newMind(a, brain); for (const k in st) if (st[k] !== undefined) a[k] = st[k];
    if (X) X.back(a, mind && mind.self);
    if (!brain) a.memory.forEach(m => a.brain.hear(m.text, 2)); // no saved brain: it learns again from what it remembers
    B.names([a.name]); return a;
  }
  function restore(w, minds) { w = plain(w); minds = plain(minds || {}); // the store hands out read-only objects, and everything here goes on being written to
   
    const same = w.sig === SIG; if (same) moved(w); const quiet = ext.remember; ext.remember = null;
    for (const k in structs) if (!born.has(k)) { const [x, y] = k.split(",").map(Number); delete structs[k]; if (S.onUnbuild) S.onUnbuild({ x, y }); }
    B.restore(w.taught || []); C.teachVerbs(); if (X) X.backYou(w.you);
    clock.min = w.min; Object.assign(S.weather, w.weather); S.god.madness = !!w.madness; Object.assign(S.tally, w.tally, { travellers: w.tally.travellers || 0 }); S.sea.fish = w.fish; S.sea.bay = w.bay === undefined ? S.sea.bayCap : w.bay; S.sync(w.state || {});
    agents.length = 0; graves.length = 0; const sameB = w.brains === B.sig;
    for (const o of w.agents) agents.push(revive(o, minds[docId(o.name)], sameB)); for (const o of w.graves || []) { const g = revive(o, null, false); g.dead = true; g.deadAt = -1e9; g.anim = "dead"; graves.push(g); }
    for (const a of agents) for (const b of agents) if (a !== b && !a.rel[b.name]) a.rel[b.name] = { aff: 0.3, fam: 0.2, talks: 0 };
    S.eggs.length = 0; w.eggs.forEach(e => S.eggs.push(e)); S.extras.length = Math.min(S.extras.length, w.extras); S.predators.length = 0; (w.preds || []).forEach(t => S.addPredator(t));
    const c = w.civ; Object.assign(C, { written: new Set(c.written), chronicle: c.chronicle, sites: c.sites, built: c.built, progress: c.progress, store: c.store, awake: c.awake, awakeAt: c.awakeAt, links: c.links, slabs: c.slabs, lost: c.lost, spoken: c.spoken, first3: c.first3, first4: c.first4, first5: c.first5, duskDay: c.duskDay, visits: c.visits }); Object.assign(C.deeds, c.deeds);
    if (c.letters) { const p = c.letters.pts; C.letters = Object.assign({}, c.letters, { pts: Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2], p[i * 2 + 1]]) }); }
    if (!same) delete S.tally.relics; S.cairns.length = 0;
    if (same) { for (const [k, o] of w.built) { const [x, y] = k.split(",").map(Number); structs[k] = o; if (S.onBuild) S.onBuild(Object.assign({ x, y }, o)); } w.cairns.forEach(q => S.cairns.push(q));
      for (const a of agents) if (!S.passable(Math.round(a.x), Math.round(a.y))) { const p = S.nearestOf(S.shoreLand, a) || S.places.colony; a.x = p[0]; a.y = p[1]; } } // where it swam there may be ice or land now
    else { C.rebuild(); for (const a of agents) { const p = S.nearAround(S.places.colony, 5) || S.places.colony; a.x = p[0]; a.y = p[1]; a.hut = null; } for (const e of S.eggs) { const p = S.nearAround(S.places.colony, 3) || S.places.colony; e.x = p[0]; e.y = p[1]; } C.homes(); }
    if (window.FrostSociety) window.FrostSociety.unpack(w.society); if (window.FrostAges) window.FrostAges.unpack(w.ages, sameB && minds.elder && minds.elder.brain); if (window.FrostSpace) window.FrostSpace.unpack(w.space);
    ext.remember = quiet;
    const away = Date.now() - w.savedAt; C.awayMs = away;
    if (away > 3e5) { C.visits++; for (const a of agents) if (a.stage >= 3) S.remember(a, "The sun stopped and none of us could move. Then you came back and it moved again.", 9, ["watcher", "sky"], { fid: "away" + C.visits }); }
    (w.feed || []).forEach(e => S.feedLog.push(e)); save.restored = true;
    window.dispatchEvent && window.dispatchEvent(new CustomEvent("frost:restored", { detail: { away } }));
  }
  Object.assign(save, { worldOut, mindOut, restore, docId });

  const use = n => { try { return window.claude && window.claude.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } };
  let col = null, busy = false, turn = 0, stored = new Set(), elderAt = 0; let holder = "tab-" + Math.random().toString(36).slice(2);
  try { holder = sessionStorage.getItem("frost-tab") || holder; sessionStorage.setItem("frost-tab", holder); } catch (e) {} // a reload is still the same tab
  async function push(all) {
    if (!col || busy || save.state === "off" || save.stopped) return; busy = true;
    try {
      const lock = await col.doc("lock").acquire({ holder, ttlMs: 75000 }); if (!lock.acquired) { save.state = "elsewhere"; return; }
      const w = worldOut(); if (JSON.stringify(w).length > 235000) { w.graves = w.graves.slice(-6); w.feed = []; w.civ.chronicle = w.civ.chronicle.slice(-25); }
      await col.doc("world").set(w);
      const n = all ? agents.length : Math.min(3, agents.length), list = Array.from({ length: n }, (_, i) => agents[(turn + i) % agents.length]).concat(all ? [] : agents.filter(a => !stored.has(docId(a.name))).slice(0, 3)); turn += n;
      for (const a of new Set(list)) if (a && a.brain) { await col.doc(docId(a.name)).set(plain(mindOut(a))); stored.add(docId(a.name)); }
      const E = window.FrostAges; if (E && E.elder && (all || elderAt !== E.elderAt)) { await col.doc("elder").set(plain({ brain: E.elder.pack() })); elderAt = E.elderAt; }
      const live = new Set(agents.map(a => docId(a.name))); for (const id of [...stored]) if (!live.has(id)) { await col.doc(id).delete(); stored.delete(id); }
      save.state = "saved"; save.at = Date.now();
    } catch (e) { save.error = (e && e.code) || "error"; save.state = e && (e.code === "quota_exceeded" || e.code === "invalid_argument" || e.code === "revoked" || e.code === "not_granted") ? "off" : "retrying"; }
    finally { busy = false; }
  }
  save.push = push;
  // Start again with a new island. The page reloads itself afterwards.
  save.erase = async () => { save.stopped = true; if (col) { while (busy) await new Promise(r => setTimeout(r, 100)); for (const id of ["world", "elder", ...stored]) await col.doc(id).delete(); } };
  save.ready = (async () => {
    const [db, user] = await Promise.all([use("db"), use("user")]); const id = db && user ? await user.id().catch(() => null) : null;
    if (!db || !id) { save.state = "off"; return false; }
    try {
      const c = db.collection("data/users/" + id), snap = await c.get(); if (snap.metadata && snap.metadata.fromCache) { const again = await c.doc("world").get(); if (again.metadata && again.metadata.fromCache) { save.state = "off"; return false; } }
      const minds = {}; let w = null; snap.docs.forEach(d => { if (d.id === "world") w = d.data(); else if (d.id === "elder") minds.elder = d.data(); else if (/^p-/.test(d.id)) { minds[d.id] = d.data(); stored.add(d.id); } });
      if (w && w.v === 1) restore(w, minds); col = c; save.state = "on";
      setInterval(() => { if (!clock.paused && !document.hidden) push(); }, 30000); setTimeout(() => push(), 8000); document.addEventListener("visibilitychange", () => { if (document.hidden) push(); });
      return save.restored;
    } catch (e) { save.state = "off"; save.error = (e && e.code) || String(e); return false; }
  })();
})();
