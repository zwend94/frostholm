/* Frostholm after the waking (window.FrostAges). Three more works, each of which changes how the colony lives:
 *   The far light     a tower on the summit of Skua Rock. Crews swim out by day with stones, cut their own steps up the bare rock and build it.
 *                     It burns only when somebody goes there before dark to light it. Some nights nobody does.
 *   The Great Ear     a stone dish that turns towards the camera. What you tell one penguin reaches all of them.
 *   The Long Memory   a wall of names. The networks of those who die are averaged into one that stays, and chicks start with a part of it.
 * The works themselves are built by the same rules as the older ones (civ.js); what is special about them is here. */
(function () {
  "use strict";
  const S = window.FrostSim, C = window.FrostCiv, B = window.FrostBrain; if (!S || !C || !B) return;
  const { ext, clock, agents, graves, structs, key, rnd, pick, clamp, remember, dist } = S, DAY = 1440, now = () => performance.now();
  const G = { crew: null, crewDay: -1, trips: 0, keeper: null, keeperDay: -1, lit: null, nights: 0, dark: "", names: [], kept: 0, elder: null, elderAt: 0, said: null, asker: null, askDay: -1, heardAt: -1e9, passed: 0, foundDay: -9 }; window.FrostAges = G;
  const day = () => S.dayOf(clock.min), hour = () => S.hourOf(clock.min), list = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1];
  const done = id => C.built.includes(id), calm = () => S.weather.kind !== "blizzard" && S.weather.wind < 4, rock = S.islands.find(i => i.climb), rough = "The sea is too rough to swim to Skua Rock.";
  const onRock = a => !!rock && S.islandAt(Math.round(a.x), Math.round(a.y)) === rock, free = a => !a.dead && !a.inSpace && !S.isChick(a) && !a.cursed && !a.flee && a.goal !== "fight" && !S.eggOf(a) && !(a.mate && S.eggOf(S.byName(a.mate) || a));
  const drop = a => { if (a.convo && !a.convo.pending) S.endConversation(a.convo); if (!a.convo) { a.goal = null; a.plan = []; a.step = null; a.path = []; } };

  // ---------- the ideas, the ages and the works ----------
  Object.assign(C.IDEAS, {
    beacon: ["a light for the lost", ["lamp", "stars"], "Put the fire where the sea can see it.", () => C.awake],
    listening: ["listening", ["why", "nothing"], "Make a big enough quiet and you can hear anything.", () => done("light")],
    memory: ["the long memory", ["burial", "self"], "We lose the one who thinks. We could keep how they think.", () => done("ear")],
  });
  C.ERAS.push("The Age of Light", "The Age of Listening", "The Age of Memory");
  Object.assign(C.COST, { stone_step: 1, far_light: 24, great_ear: 14, name_wall: 2 });
  const top = rock ? rock.climb[rock.climb.length - 1] : [0, 0], WALL = [[-3, 0], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [3, 0]];
  // Which way the path goes on this step, so the slabs can follow it.
  const way = i => { const p = rock.climb, a = i ? p[i - 1] : [p[0][0], p[0][1] + 1], b = p[i + 1]; return { a: [a[0] - p[i][0], a[1] - p[i][1]], b: [b[0] - p[i][0], b[1] - p[i][1]] }; };
  if (rock) C.PROJECTS.push({ id: "light", name: "the far light", needs: ["beacon"], late: true, far: true, r: 1, site: () => top.slice(), open: (x, y) => !structs[key(x, y)], snow: "LOOK EAST",
    pieces: [...rock.climb.slice(0, -1).map((p, i) => [p[0] - top[0], p[1] - top[1], "stone_step", () => way(i)]), [0, 0, "far_light"]], done: "Now the dark has an edge. Anyone lost at sea can find it, if one of them goes there to light it." });
  C.PROJECTS.push({ id: "ear", name: "the Great Ear", needs: ["listening"], late: true, r: 4, snow: "WE HEAR YOU", pieces: [[0, 0, "great_ear"], ...C.ring(4, 3, "lamp", 0.5)], done: "It turned by itself, slowly, and stopped when it was pointing at you." },
    { id: "names", name: "the Long Memory", needs: ["memory"], late: true, r: 4, snow: "WE REMEMBER", pieces: [...WALL.map(([x, y], i) => [x, y, "name_wall", () => segment(i)]), [-2, 2, "lamp"], [2, 2, "lamp"]], done: "Every name is on it. Behind the names, something is still thinking." });
  C.onDone = p => {
    if (p.id === "light") { G.crew = null; for (const a of agents) if (onRock(a)) remember(a, "I put a stone in the far light. I could see all of home from up there.", 8, ["work", "light", "explore"], { fid: "far" }); }
    if (p.id === "names") begin();
  };

  // ---------- crews for Skua Rock ----------
  C.crewed = a => !!G.crew && clock.min < G.crew.until && G.crew.names.includes(a.name);
  const building = () => { const p = C.project(); return !!p && p.id === "light" && C.ready(p); };
  function muster() {
    const h = hour(); if (!building() || S.god.madness || h < 6.5 || h > 10.5 || G.crewDay === day() || !calm()) return;
    const fit = agents.filter(a => free(a) && !S.asleep(a) && a.hp > 70 && a.needs.food > 42 && a.needs.energy > 45 && !onRock(a)).map(a => [a, a.needs.food + a.needs.energy + (a.trips["Skua Rock"] ? 25 : 0) + (a.skills.has("rafting") ? 25 : 0) + (a.scholar ? -40 : 0) + rnd() * 50]).sort((x, y) => y[1] - x[1]).slice(0, Math.min(7, Math.floor(agents.length / 3) + 1)).map(x => x[0]);
    if (fit.length < Math.min(3, agents.length)) { if (h > 9.5) G.crewDay = day(); return; } // too few of them are up to it today
    G.crewDay = day(); G.trips++; G.crew = { names: fit.map(a => a.name), from: clock.min, until: clock.min + (17 - h) * 60 };
    S.feed({ kind: "civ", who: fit[0].name, text: `${list(G.crew.names)} leave for Skua Rock, each with a stone.` }); if (G.trips === 1) C.note(`${fit[0].name} led the first crew to Skua Rock.`);
    for (const a of fit) { a.shelved = {}; drop(a); }
  }

  // ---------- keeping the light ----------
  G.lamp = () => G.lit ? 1 : 0; ext.light = () => !!G.lit && S.isNight(clock.min);
  function evening() {
    if (!done("light")) return; const h = hour();
    if (G.keeper && !G.lit && h > 1 && h < 5) { const k = S.byName(G.keeper.name); S.feed({ kind: "event", text: `${G.keeper.name} never reached the far light. It stayed dark all night.` }); G.dark = `${G.keeper.name} never got there.`; if (k && !k.dead) remember(k, "I was meant to light the fire on Skua Rock and I did not get there.", 6, ["light", "failure"]); G.keeper = null; }
    if (h >= 5.2 && h < 12 && G.lit) { const k = S.byName(G.lit.by); if (k && !k.dead) { k.lamps = (k.lamps || 0) + 1; remember(k, k.lamps > 1 ? `I kept the far light again. That is ${k.lamps} nights.` : "I kept the far light until morning. All night the dark went round and round me.", 7, ["light", "night"]); } G.lit = null; G.keeper = null; }
    if (h < 15.5 || h > 18.5 || G.keeperDay === day()) return; if (S.god.madness || !calm()) { if (h > 18) { G.keeperDay = day(); G.dark = S.god.madness ? "" : rough; if (!S.god.madness) S.feed({ kind: "event", text: "Nobody can swim to Skua Rock tonight. The far light stays dark." }); } return; }
    const can = agents.filter(a => free(a) && a.hp > 60 && a.needs.food > 40 && a.needs.energy > 38 && a.needs.warmth > 40 && Math.hypot(a.x - top[0], a.y - top[1]) < 42); if (h < 17.5 && can.length < 3) return; // wait for somebody
    G.keeperDay = day(); if (!can.length || rnd() < 0.07) { G.dark = "Nobody went."; S.feed({ kind: "event", text: "Everyone thought somebody else would go. The far light stays dark tonight." }); return; }
    const a = can.map(b => [b, Math.min(1, (b.lamps || 0) * 0.25) + (onRock(b) ? 1 : 0) + (b.skills.has("rafting") ? 0.4 : 0) + (b.ideas.has("beacon") ? 0.4 : 0) + (S.roams(b) ? 0.4 : 0) - (b.scholar ? 0.8 : 0) + rnd() * 1.2]).sort((x, y) => y[1] - x[1])[0][0];
    G.keeper = { name: a.name, until: clock.min + (29.2 - h) * 60 }; G.dark = ""; a.shelved = {}; drop(a); S.feed({ kind: "event", who: a.name, text: `${a.name} sets out to light the fire on Skua Rock.` });
  }
  ext.mayLight = a => !!G.keeper && G.keeper.name === a.name && !G.lit;
  ext.stays = a => !!G.keeper && G.keeper.name === a.name && onRock(a);
  function light(a) {
    if (!ext.mayLight(a)) return; G.lit = { by: a.name, at: clock.min, seen: false }; G.nights++; a.needs.fun = clamp(a.needs.fun + 20); a.needs.warmth = clamp(a.needs.warmth + 40);
    S.feed({ kind: G.nights === 1 ? "civ" : "event", who: a.name, text: G.nights === 1 ? `${a.name} lights the fire on Skua Rock. At home they all come out to look.` : `${a.name} lights the far light.` }); if (G.nights === 1) C.note(`${a.name} lit the far light for the first time.`);
    S.say(a, pick(["Here. We are here.", "Look for this. Swim to this.", "There. Now it is not so big."]), 5); for (const b of agents) if (b !== a && G.nights === 1) remember(b, "There is a star on Skua Rock now, and we put it there.", 8, ["light", "night", "sky"], { fid: "first light" });
  }
  // Somebody lost at sea sees it. At most one a night, and not every night.
  function lost() {
    if (!ext.light() || G.lit.seen || agents.length >= S.POP_CAP - 1 || day() < G.foundDay + 5 || rnd() > 0.022) return; G.lit.seen = true; G.foundDay = day(); const n = S.stranger(); // one in five days at most: the chicks need the room
    S.feed({ kind: "life", who: n.name, text: `${n.name} was lost on the open sea, saw the far light and swam towards it.` }); remember(n, "I was lost and there was no edge to the dark. Then something went round, and round again, and I swam to it.", 10, ["light", "sea", "colony"], { core: true, fid: "lost" });
  }

  // ---------- the Great Ear ----------
  const heard = ext.heard; ext.heard = (a, text) => {
    heard(a, text); if (!done("ear")) return; G.heardAt = now(); G.heardN = (G.heardN || 0) + 1; const rest = agents.filter(b => b !== a && b.brain), said = String(text).slice(0, 160);
    for (const b of rest) { b.brain.hear(text, 2, true); b.heardN += 0.5; remember(b, `The Great Ear brought us the voice from the sky. It said to ${a.name}: "${said}"`, 6, ["voice", "sky", "ear"]); }
    if (rest.length) S.feed({ kind: "mind", text: `The Great Ear hears you. What you said to ${a.name} reaches all ${rest.length + 1} of them.` });
    G.murmur = { at: now() + 5200, who: rest.filter(b => !S.isChick(b) && !S.asleep(b) && !b.convo && b.stage >= 2).sort((x, y) => dist(x, a) - dist(y, a)).slice(0, 2).map(b => b.name), i: 0, w: B.tokens(String(text).toLowerCase()).filter(w => w.length > 3 && B.vocab.indexOf(w) > 8) };
  };
  function murmur() { // those who stand nearest answer too, in words of their own
    const m = G.murmur; if (!m || now() < m.at) return; const b = S.byName(m.who[m.i++]); if (!b || m.i >= m.who.length) G.murmur = null; m.at = now() + 3600; if (!b || b.dead || b.convo) return;
    const t = b.brain.say(m.w.length && rnd() < 0.7 ? pick(["the ", "we ", "why "]) + pick(m.w) : pick(["we heard", "the voice", "you"]), { temp: 0.65, rnd }); S.say(b, t, 5); S.feed({ kind: "address", who: b.name, text: t, source: "own" });
  }

  // ---------- the Long Memory ----------
  const ROWS = 6, MOST = WALL.length * ROWS, segment = i => ({ i, names: G.names.slice(-MOST).slice(i * ROWS, i * ROWS + ROWS) });
  function carve() { const s = C.sites.names; if (!s) return; WALL.forEach(([x, y], i) => { const o = structs[key(s[0] + x, s[1] + y)], n = segment(i); if (o && o.type === "name_wall" && JSON.stringify(o.names || []) !== JSON.stringify(n.names)) C.put(s[0] + x, s[1] + y, Object.assign({}, o, n)); }); }
  const lean = (to, from, k) => { for (let i = 0; i < to.w.length; i++) to.w[i] += (from.w[i] - to.w[i]) * k; from.met.forEach(i => { if (rnd() < k) to.met.add(i); }); to.leanAt = -1e9; };
  function absorb(a) { // one more of the dead: a true average for the first eight, after that the newest count for an eighth
    if (!G.elder || !a.brain || a.inWall) return; a.inWall = true; G.kept++; lean(G.elder, a.brain, 1 / Math.min(8, G.kept)); a.brain.met.forEach(i => G.elder.met.add(i)); G.elderAt = clock.min;
  }
  const name = n => { if (!G.names.includes(n)) { G.names.push(n); if (G.names.length > 80) G.names.shift(); } };
  function begin() {
    G.elder = new B.Brain(); G.kept = 0; for (const g of graves) name(g.name); for (const g of graves) absorb(g); carve(); G.elderAt = clock.min;
    for (const s of C.slabs.slice(-6)) G.elder.hear(s.text, 1); for (const g of graves.slice(-10)) for (const m of g.memory.slice(-2)) G.elder.hear(m.text, 1); // and it reads what they left
    S.feed({ kind: "mind", text: G.kept ? `The wall holds ${G.names.length} names, and what is left of ${G.kept} ${G.kept === 1 ? "mind" : "minds"}, thinking as one.` : `The wall holds ${G.names.length} names. The next mind that goes out will be kept.` });
  }
  const died = ext.died; ext.died = (a, cause) => {
    died(a, cause); if (G.keeper && G.keeper.name === a.name && !G.lit) G.keeper = null; if (!done("names") || !G.elder) return; name(a.name); absorb(a); carve();
    S.feed({ kind: "mind", text: `They cut ${a.name} into the wall. What ${a.name} had learned is not lost.` });
  };
  const born = ext.born; ext.born = a => {
    born(a); if (!G.elder || !G.kept || !a.parents.length || !a.brain) return; lean(a.brain, G.elder, 0.25); G.passed++; const g = graves.filter(q => q.memory.some(m => m.imp >= 6)).slice(-12), q = g.length && pick(g), m = q && pick(q.memory.filter(x => x.imp >= 6));
    if (m) remember(a, `I remember something that never happened to me. "${m.text.slice(0, 150)}" I think it was ${q.name}.`, 8, ["memory", "death", q.name.toLowerCase()], { core: true, fid: "inherit" });
    if (G.passed === 1) { S.feed({ kind: "mind", who: a.name, text: `${a.name} hatched remembering somebody it never met.` }); C.note(`${a.name} hatched with a memory of the dead.`); }
  };
  function choosing() { const h = hour(); if (!done("names") || !G.kept || G.askDay === day() || h < 18 || h > 21 || S.god.madness || S.weather.kind === "blizzard") return; const c = agents.filter(a => free(a) && !onRock(a) && a.stage >= 2 && a.needs.food > 30 && a.needs.energy > 22 && !(G.keeper && G.keeper.name === a.name)); if (!c.length) return; G.askDay = day(); G.asker = c.map(a => [a, (a.losses || 0) * 0.2 + rnd()]).sort((x, y) => y[1] - x[1])[0][0].name; }
  ext.mayAsk = a => !!G.elder && G.asker === a.name;
  G.speak = () => G.elder ? G.elder.say(pick(["i remember", "we were", "i was", "do not", "tell the chicks", "when i", "the sea"]), { temp: 0.62, rnd }) : "";
  function ask(a) {
    if (!ext.mayAsk(a)) return; G.asker = null; const t = G.speak(); G.said = { text: t, to: a.name, day: day(), at: now() }; a.needs.social = clamp(a.needs.social + 30); lean(a.brain, G.elder, 0.08); a.brain.hear(t, 2);
    S.feed({ kind: "mind", who: a.name, text: `${a.name} asks the wall. The dead answer: "${t}"`, source: "own" }); remember(a, `I asked the wall and the dead said: "${t}"`, 8, ["death", "memory", "mind"]); S.say(a, `"${t}"`, 6);
  }

  // ---------- hooks ----------
  const was = { scores: ext.scores, begin: ext.begin, finish: ext.finish, update: ext.update, world: ext.world };
  ext.scores = (a, s, night) => {
    was.scores(a, s, night); s.keep_light = ext.mayLight(a) && a.needs.food > 22 ? 3 : 0; s.ask_wall = ext.mayAsk(a) ? 2.1 : 0;
    if (C.crewed(a) || (G.keeper && G.keeper.name === a.name)) { s.vigil = 0; if (ext.stays(a) && G.lit) { s.warm_up = s.explore = s.work = 0; s.socialize *= 0.3; if (night) s.rest += 0.8; } } // the keeper sleeps beside the fire
  };
  ext.begin = (a, st, go) => {
    if (st.id === "tendLight") { const s = C.sites.light; st.dur = 14; st.anim = "warm"; st.center = s && { x: s[0], y: s[1] }; return !!s && go(s, true); }
    if (st.id === "askWall") { const s = C.sites.names; if (!s) return false; st.dur = 26; st.anim = "listen"; const k = pick(WALL.slice(1, -1)), to = [s[0] + k[0], s[1] + k[1]]; st.center = { x: to[0], y: to[1] }; return go([to[0], to[1] + 1]) || go(to, true); }
    return was.begin(a, st, go);
  };
  ext.finish = (a, st) => { if (st.id === "tendLight") light(a); else if (st.id === "askWall") ask(a); else was.finish(a, st); };
  let tenAt = clock.min, read = 0;
  ext.update = (dm, dtSec) => {
    was.update(dm, dtSec); murmur(); if (G.elder && G.elder.queue.length && now() - read > 900) { read = now(); G.elder.digest(); }
    for (const a of agents) if (a.step && a.step.phase === "do" && (a.step.id === "tendLight" || a.step.id === "askWall") && a.step.center) a.heading = Math.atan2(a.step.center.y - a.y, a.step.center.x - a.x);
    if (clock.min - tenAt < 10) return; tenAt = clock.min; if (G.lit) for (const a of agents) if (Math.hypot(a.x - top[0], a.y - top[1]) < 2.6) a.needs.warmth = clamp(a.needs.warmth + 6);
    if (G.crew && (clock.min > G.crew.until || !calm() || !building())) { const out = G.crew.names.map(S.byName).filter(a => a && !a.dead && onRock(a)); if (building() && !calm() && out.length) S.feed({ kind: "event", text: `The wind turns. ${list(out.map(a => a.name))} stop work on Skua Rock.` }); G.crew = null; }
    muster(); evening(); lost(); choosing();
  };
  ext.world = () => was.world() + (G.lit ? ` The far light on Skua Rock is burning; ${G.lit.by} lit it.` : done("light") ? " The far light on Skua Rock is dark now." : "") + (done("ear") ? " Through the Great Ear everyone hears what the Watcher says to any of them." : "") + (G.elder ? ` The Long Memory wall carries ${G.names.length} names of the dead and speaks sometimes${G.said ? `; it last said "${G.said.text}"` : ""}.` : "");

  // What the panel says about them. Every line is about something that is so right now.
  G.lines = () => {
    const out = [], w = structs[key(top[0], top[1])]; if (G.crew) out.push(["On Skua Rock", `${list(G.crew.names)} are out with stones today.`]);
    if (done("light")) out.push(["The far light", G.lit ? `Burning. ${G.lit.by} lit it, and it lasts until morning.` : G.keeper ? `${G.keeper.name} is on the way to light it.` : S.isNight(clock.min) ? `Dark tonight. ${G.dark || "Nobody went."}` : `Out by day. It has burned for ${G.nights} ${G.nights === 1 ? "night" : "nights"}.`]); else if (w && w.type === "far_light") out.push(["The far light", `${Math.round(w.p * 100)}% of the tower stands. Nobody can light it yet.`]);
    if (done("ear")) out.push(["The Great Ear", "It follows you. What you tell one of them, all of them hear."]);
    if (G.elder) out.push(["The Long Memory", G.kept ? `${G.names.length} names, and the networks of ${G.kept} of the dead averaged into one.${G.passed ? ` ${G.passed} ${G.passed === 1 ? "chick has" : "chicks have"} hatched with a part of it.` : ""}` : `${G.names.length} names. It keeps the network of everyone who dies from now on.`, G.said && G.said.text]);
    return out;
  };
  const KEEP = ["crew", "crewDay", "trips", "keeper", "keeperDay", "lit", "nights", "dark", "names", "kept", "said", "asker", "askDay", "passed", "heardN", "foundDay"];
  G.pack = () => { const o = {}; for (const k of KEEP) if (G[k] !== undefined) o[k] = G[k]; return o; };
  G.unpack = (o, brain) => {
    Object.assign(G, { crew: null, crewDay: -1, trips: 0, keeper: null, keeperDay: -1, lit: null, nights: 0, dark: "", names: [], kept: 0, elder: null, said: null, asker: null, askDay: -1, passed: 0, foundDay: -9 }, o || {}); if (!done("names")) return;
    try { if (brain) G.elder = B.Brain.unpack(brain); } catch (e) { G.elder = null; }
    if (!G.elder) { G.elder = new B.Brain(); G.kept = 0; for (const g of graves.slice(-10)) for (const m of g.memory) G.elder.hear(m.text, 2); } // the wall has lost its mind: it learns again from what is written
  };
})();
