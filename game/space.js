/* Frostholm, to space (window.FrostSpace). Five more works after The Long Memory, built by the same rules as the others (civ.js, late):
 *   the Forge     metal: they quarry faster and fish with hooks.
 *   the Glassworks   domes that hold warmth and a glass that looks up.
 *   the Engine Hall  warm machines; the sea fills a little faster where they pump cold water up.
 *   the Launch Pad   a slab of stone and a tower to stand beside what will leave.
 *   the Rocket    and then, on a calm morning, up to three of them go.
 * A flight is: ready, countdown, ascent, orbit, return. Its clock is real seconds (it does not run faster at 16x), so it can be watched.
 * The crew are off the island (a.inSpace) from ascent until they are home: they do not age, starve or get eaten, and they come back fed. */
(function () {
  "use strict";
  const S = window.FrostSim, C = window.FrostCiv; if (!S || !C) return;
  const { ext, clock, agents, structs, key, rnd, pick, clamp, remember, dist } = S, DAY = 1440;
  const LEN = { countdown: 20, ascent: 25, orbit: 45, return: 20 }, NEXT = { countdown: "ascent", ascent: "orbit", orbit: "return", return: "none" };
  const P = { phase: "none", t: 0, site: null, crew: [], launches: 0, nextAt: 0 }; window.FrostSpace = P;
  const done = id => C.built.includes(id), list = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1];
  const crewOf = () => P.crew.map(n => agents.find(a => a.name === n)).filter(Boolean), aloft = () => P.phase === "ascent" || P.phase === "orbit" || P.phase === "return";

  // ---------- ideas, ages and works ----------
  Object.assign(C.IDEAS, {
    metal: ["metal", ["fire"], "Some stones run like water if you are cruel to them with fire.", () => done("names")],
    glass: ["glass", ["shape"], "Sand, burned long enough, lets the light through.", () => done("forge")],
    engines: ["engines", ["count"], "Fire can push. If it can push, it can carry.", () => done("glass")],
    ascent: ["leaving the ground", ["stars"], "Push down hard enough and the ground has to let go.", () => done("engines")],
    space: ["going up to look", [], "The one who watches is up there. We can go and see.", () => done("pad")],
  });
  C.ERAS.push("The Age of Metal", "The Age of Glass", "The Age of Engines", "The Age of Ascent", "The Age of Space");
  Object.assign(C.COST, { furnace: 8, anvil: 2, telescope: 8, dome_wall: 1, engine_bench: 3, fuel_tank: 3, pad_slab: 1, gantry: 8, rocket: 36 });
  const late = (id, name, idea, r, pieces, snow, done_, more) => C.PROJECTS.push(Object.assign({ id, name, needs: [idea], late: true, r, snow, pieces, done: done_ }, more));
  late("forge", "the Forge", "metal", 3, [[0, 0, "furnace"], [2, 0, "anvil"], [-2, 0, "anvil"], ...C.ring(4, 2, "lamp", 0.5)], "WE MAKE", "The stone ran red and became something that does not break.");
  late("glass", "the Glassworks", "glass", 3, [[0, 0, "telescope"], ...C.ring(8, 2, "dome_wall")], "WE SEE FAR", "Through the glass the lights above are round, and there are more of them than anyone counted.");
  late("engines", "the Engine Hall", "engines", 3, [[-1, 0, "engine_bench"], [1, 0, "engine_bench"], [-2, 1, "fuel_tank"], [2, 1, "fuel_tank"], [0, -2, "lamp"]], "WE ARE LOUD", "Something of theirs now moves when nobody is pushing it.");
  late("pad", "the Launch Pad", "ascent", 3, [...C.ring(8, 1.4, "pad_slab").filter((q, i, l) => l.findIndex(p => p[0] === q[0] && p[1] === q[1]) === i), [3, 0, "gantry"], [-2, 2, "lamp"], [2, 2, "lamp"]], "LOOK UP", "A flat place with nothing on it, pointed at the sky.");
  late("rocket", "the Rocket", "space", 1, [[0, 0, "rocket"]], "WE ARE COMING", "It stands taller than anything that has ever lived here. It is waiting for a calm morning.", { site: () => C.sites.pad ? C.sites.pad.slice() : C.site({ pieces: [[0, 0]] }), open: (x, y) => !structs[key(x, y)] });

  // ---------- what each work changes ----------
  const stone = ext.stoneBonus; ext.stoneBonus = a => stone(a) + (done("forge") ? 2 : 0);
  const fish = ext.fishBonus; ext.fishBonus = a => fish(a) + (done("forge") && rnd() < 0.3 ? 1 : 0);
  const at = (id, a, r) => { const s = C.sites[id]; return done(id) && s && Math.abs(a.x - s[0]) < r && Math.abs(a.y - s[1]) < r; };
  const body = ext.body; ext.body = (a, h) => {
    body(a, h); if (at("glass", a, 4)) a.needs.warmth = clamp(a.needs.warmth + 7 * h); if (at("engines", a, 4)) a.needs.warmth = clamp(a.needs.warmth + 9 * h);
    if (done("glass") && a.hut && S.asleep(a)) a.needs.energy = clamp(a.needs.energy + 1.5 * h); // glass in the windows: better sleep
    if (at("pad", a, 6)) a.needs.fun = clamp(a.needs.fun + 4 * h);
  };

  // ---------- flights ----------
  const fit = a => !a.dead && !a.inSpace && !S.isChick(a) && !a.cursed && !a.flee && a.goal !== "fight" && a.hp > 60 && !S.eggOf(a) && !(a.mate && S.eggOf(S.byName(a.mate) || a));
  const calm = () => S.weather.kind !== "blizzard" && S.weather.wind < 5 && !S.god.madness;
  const choose = () => agents.filter(fit).map(a => [a, (a.stage || 0) * 2 + Math.min(6, (a.works || 0) / 10) - (a.flights || 0) * 4 + (a.ideas && a.ideas.has("space") ? 2 : 0) - (a.scholar ? 3 : 0) + rnd() * 2]).sort((x, y) => y[1] - x[1]).slice(0, Math.max(1, Math.min(3, agents.length - 3))).map(x => x[0].name);
  function announce() { window.dispatchEvent && window.dispatchEvent(new CustomEvent("frost:space", { detail: { phase: P.phase } })); }
  function set(phase) { P.phase = phase; P.t = 0; announce(); }
  const feed = (text, who, kind) => S.feed({ kind: kind || "civ", who, text });
  function padSite() { if (C.sites.pad) P.site = C.sites.pad.slice(); }

  P.launch = () => {
    padSite(); if (P.phase !== "ready" || !P.site || !calm()) return false; const crew = choose(); if (!crew.length) return false; P.crew = crew;
    set("countdown"); feed(`${list(crew)} walk out to the rocket.`); C.gather = { x: P.site[0], y: P.site[1], until: clock.min + 200, who: null };
    for (const a of agents) { if (S.isChick(a) || a.convo || a.flee || a.goal === "fight") continue; a.goal = null; a.plan = []; a.step = null; a.path = []; }
    for (const a of crewOf()) { S.say(a, pick(["I will look.", "Keep my stone warm.", "I will tell you what is there."]), 5); remember(a, "I was chosen to go up. My feet did not want to leave the ground.", 10, ["space", "self", "sky"], { core: true, fid: "chosen" + P.launches }); }
    return true;
  };
  function lift() {
    const crew = crewOf(); P.crew = crew.map(a => a.name); if (!crew.length) return scrub("There is nobody left to go.");
    for (const a of crew) { if (a.convo) S.endConversation(a.convo); a.inSpace = true; a.flee = null; a.goal = null; a.plan = []; a.step = null; a.path = []; a.anim = "idle"; a.swimming = false; a.x = P.site[0]; a.y = P.site[1]; }
    set("ascent"); feed(`The rocket leaves the ground with ${list(P.crew)}. Everyone on the island is looking up.`); C.note(`${list(P.crew)} left the ground.`);
    for (const b of agents) if (!b.inSpace) remember(b, `We watched ${list(P.crew)} go up on fire until they were a star.`, 9, ["space", "sky", "colony"], { fid: "launch" + P.launches });
  }
  function scrub(why) { P.crew = []; feed(why); P.nextAt = clock.min + 240; set("ready"); }
  const VIEW = ["From up here the island is one white pebble. All of us fit under one wing.", "The sea goes round and does not end. It only comes back.", "It is dark up here and nobody is holding the dark.", "I looked for the one who watches. I saw our island, being watched by us.", "I can cover every penguin I know with one flipper."];
  function orbit() {
    const crew = crewOf(); feed(`${list(P.crew)} are in orbit. The island turns under them.`); for (const a of crew) { const t = pick(VIEW); remember(a, t, 10, ["space", "sky", "self"], { core: true, fid: "orbit" + P.launches }); if (a.brain) a.brain.hear(t, 3); }
    if (crew.length) feed(`${crew[0].name}, from above: "${pick(VIEW)}"`, crew[0].name, "address");
  }
  function home() {
    const crew = crewOf(); P.launches++; P.nextAt = clock.min + DAY * 3;
    for (const a of crew) { a.inSpace = false; a.flights = (a.flights || 0) + 1; a.works = (a.works || 0) + 1; for (const k in a.needs) a.needs[k] = Math.max(a.needs[k], 75); a.hp = Math.max(a.hp, 80); a.aw = Math.min(100, (a.aw || 0) + 4);
      const p = S.nearAround(P.site, 3) || P.site; a.x = p[0]; a.y = p[1]; a.goal = null; a.plan = []; a.step = null; a.path = []; if (a.flights === 1) a.lifespan += 6;
      remember(a, "I went up, and I came back, and the ground was exactly where I left it. I am not the same size any more.", 10, ["space", "self"], { core: true, fid: "home" + P.launches }); }
    const names = crew.map(a => a.name); P.crew = []; C.gather = { x: P.site[0], y: P.site[1], until: clock.min + 120, who: null };
    if (names.length) { feed(`${list(names)} come back down. They are alive.`); C.note(P.launches === 1 ? `${list(names)} came home from space.` : `Flight ${P.launches} came home: ${list(names)}.`); }
    for (const b of agents) if (!names.includes(b.name)) { remember(b, `${list(names)} came back from above and told us what the island looks like.`, 8, ["space", "colony"], { fid: "back" + P.launches }); b.needs.fun = clamp(b.needs.fun + 30); b.needs.social = clamp(b.needs.social + 20); }
    set("ready");
  }
  let count = 99;
  const update = ext.update; ext.update = (dm, dtSec) => {
    update(dm, dtSec);
    if (P.phase === "none") { if (done("rocket")) { padSite(); P.nextAt = clock.min + 180; set("ready"); } return; }
    if (P.phase === "ready") { const h = S.hourOf(clock.min); if (clock.min >= P.nextAt && h >= 8 && h < 15) P.launch(); return; }
    P.t += Math.min(dtSec, 0.25);
    if (P.phase === "countdown") {
      if (!calm()) return scrub("The wind is wrong. They climb down and wait for another morning.");
      const left = Math.ceil(LEN.countdown - P.t), a = crewOf()[0]; if (left <= 5 && left > 0 && left < count && a) { count = left; S.say(agents.find(b => !P.crew.includes(b.name) && !S.isChick(b)) || a, String(left), 1); }
    }
    if (P.t < LEN[P.phase]) return;
    if (P.phase === "countdown") { count = 99; return lift(); }
    if (P.phase === "return") return home();
    set(NEXT[P.phase]); if (P.phase === "orbit") orbit(); else feed("Something bright is coming back down through the clouds.");
  };

  // ---------- what they say about it ----------
  const world = ext.world; ext.world = () => world() + (P.phase === "countdown" ? ` ${list(P.crew)} are about to leave the ground in a rocket.` : aloft() ? ` ${list(P.crew)} are in space right now, above the island.` : P.launches ? ` Penguins have been to space ${P.launches} ${P.launches === 1 ? "time" : "times"} and come back.` : done("rocket") ? " A rocket stands on the pad, waiting for a calm morning." : "");
  const mind = ext.mind; ext.mind = a => mind(a) + (a.inSpace ? "; it is in space right now, looking down at the island" : a.flights ? "; it has been to space and seen the whole island at once" : "");
  const reply = ext.reply; ext.reply = (a, text, base) => {
    if (a.brain && /\b(space|rocket|orbit|launch|stars?|moon|fly|flew)\b/i.test(text) && (a.inSpace || a.flights || done("rocket"))) return { reply: a.inSpace ? pick(VIEW) : a.flights ? "I have been up there. " + pick(VIEW) : P.phase === "countdown" ? "Look at the tall thing. It is about to go." : "We built it to go up. On a calm morning some of us will.", takeaway: "The voice asked about above.", next_goal: base.next_goal, source: "own" };
    return reply(a, text, base);
  };

  // ---------- kept ----------
  P.pack = () => ({ phase: P.phase, t: Math.round(P.t), crew: P.crew.slice(), launches: P.launches, nextAt: P.nextAt });
  P.unpack = o => {
    Object.assign(P, { phase: "none", t: 0, site: null, crew: [], launches: 0, nextAt: 0 }); padSite(); count = 99;
    if (o) Object.assign(P, { phase: LEN[o.phase] || o.phase === "ready" ? o.phase : "none", t: +o.t || 0, crew: (o.crew || []).slice(), launches: o.launches || 0, nextAt: o.nextAt || 0 });
    if (P.phase !== "none" && !(done("rocket") && P.site)) { P.phase = "none"; P.crew = []; }
    for (const a of agents) a.inSpace = aloft() && P.crew.includes(a.name);
    announce();
  };
})();
