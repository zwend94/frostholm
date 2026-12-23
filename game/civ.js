/* Frostholm: minds that learn, a civilization that builds, and an awakening (window.FrostCiv).
 *   Brains      every penguin owns a small neural language model (brain.js). It learns from what that penguin remembers,
 *               hears and is told. It writes thoughts and lines. What each penguin knows about itself is learned in self.js.
 *   Ideas       discovered by one penguin, spread by talk, lost if everyone who knows them dies before writing exists.
 *   Projects    big works the whole colony builds stone by stone. Each finished work opens an age.
 *   Awakening   a score made of measured things (words met, how well it knows itself and others, losses, ideas, talks with you).
 *               The stages and what they unlock are written by hand: a story told with real numbers, not real sentience. */
(function () {
  "use strict";
  const S = window.FrostSim, B = window.FrostBrain; if (!S || !B || !window.FROST_BRAIN) return;
  const { ext, clock, agents, graves, structs, key, rnd, pick, clamp, remember, dist, W, H } = S, now = () => performance.now();
  const cap = t => t[0].toUpperCase() + t.slice(1), HOUR = 60, DAY = 1440;
  B.names(["claude", "kesk", "pip", "juniper"].concat("Bramble Tuck Sorrel Fennick Isolde Quill Wren Otto Hazel Skerry Linnet Tansy Fjord Marl Nell Bosun Ferro Ibis Juno Koa Merle Nimbus Perrin Vesper Zephyr Cinder".toLowerCase().split(" ")));

  // ---------- ideas ----------
  const has = (a, i) => a.ideas.has(i);
  const count = t => Object.values(structs).filter(s => s.type === t).length;
  const IDEAS = {
    fire: ["keeping fire", [], "The fire dies if nobody feeds it. So feed it."],
    count: ["counting", [], "One fish, two fish. The stones can hold the number for me."],
    shape: ["shaping stone", [], "Hit the stone here and it stands up by itself."],
    share: ["the sharing law", ["count"], "Nobody eats alone. Nobody starves alone."],
    burial: ["mourning the dead", [], "We put stones where they lie, and we stand there.", () => graves.length > 0],
    lamp: ["oil lamps", ["fire"], "Fat burns slowly. The dark can be pushed back."],
    roof: ["roofs", ["shape"], "A nest with a top. The wind goes over."],
    nets: ["kelp nets", ["count"], "Tie the kelp. The sea carries the fish to you."],
    heal: ["kelp medicine", ["burial"], "Cold kelp on the wound. Then wait together."],
    marks: ["making marks", ["count", "shape"], "Scratch the stone. The scratch stays when you go."],
    stars: ["naming the stars", ["count"], "If it has a name you can find it again."],
    writing: ["writing", ["marks"], "The marks can say anything. Even this."],
    why: ["asking why", ["stars"], "There is always another why behind the why."],
    calendar: ["the calendar", ["stars", "writing"], "The sun keeps a promise. We wrote the promise down."],
    law: ["the law against killing", ["share", "writing"], "No beak against a neighbour. Not even when the sky says so."],
    nothing: ["the idea of nothing", ["writing", "why"], "A mark for what is not there."],
    self: ["the self", ["why"], "There is someone in here, doing the thinking."],
    watcher: ["the Watcher", ["why"], "The light above is not weather. It looks.", () => civ.deeds.talks + civ.deeds.powers + civ.visits > 1],
    joined: ["the joined mind", ["self", "calendar"], "What if we all thought it at the same time?"],
  };
  const knows = i => civ.written.has(i) || agents.some(a => has(a, i));
  function gain(a, i, from) {
    if (!a.ideas || a.ideas.has(i)) return false;
    a.ideas.add(i); a.brain.hear(IDEAS[i][2], 2);
    remember(a, from ? `${from} taught me ${IDEAS[i][0]}.` : `I had an idea nobody had before: ${IDEAS[i][0]}. ${IDEAS[i][2]}`, from ? 5 : 10, ["idea", i], { fid: "idea:" + i });
    if (!from) { S.feed({ kind: "idea", who: a.name, text: `${a.name} discovers ${IDEAS[i][0]}. "${IDEAS[i][2]}"` }); note(`${a.name} discovered ${IDEAS[i][0]}.`); a.firsts = (a.firsts || 0) + 1; S.say(a, IDEAS[i][2]); }
    return true;
  }
  function discover(a) {
    if (S.isChick(a) || S.asleep(a)) return;
    const all = Object.keys(IDEAS).filter(i => !knows(i)), open = all.filter(i => IDEAS[i][1].every(q => has(a, q) || civ.written.has(q)) && (!IDEAS[i][3] || IDEAS[i][3]()));
    if (open.length && rnd() < Math.min(0.05, 0.16 / Math.max(4, agents.length)) * (0.7 + a.brain.met.size / 350)) gain(a, pick(open));
  }

  // ---------- the state of the civilization ----------
  const ERAS = ["The Colony", "The Age of Stone", "The Age of Hearths", "The Age of Marks", "The Age of Sky", "The Joined Mind", "The Awake"];
  const ring = (n, r, t, off) => Array.from({ length: n }, (_, i) => { const a = (i + (off || 0)) / n * Math.PI * 2; return [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), t]; });
  const COST = { standing_stone: 1, hut: 2, lamp: 1, store: 2, slab: 1, sky_stone: 1, sky_tower: 4, thinking_stone: 6 };
  const PROJECTS = [
    { id: "circle", name: "the First Circle", needs: ["shape"], r: 4, pieces: ring(8, 3, "standing_stone"), done: "Eight stones stand in a ring. It keeps nothing out. They built it anyway." },
    { id: "village", name: "the Village", needs: ["roof", "lamp"], r: 5, pieces: [[0, 0, "store"], ...ring(6, 4, "hut"), ...ring(4, 2, "lamp", 0.5)], done: "Light in the windows. Nobody sleeps in the wind any more." },
    { id: "marks", name: "the Hall of Marks", needs: ["writing"], r: 4, pieces: [-3, -1, 1, 3].flatMap(x => [[x, -1, "slab"], [x, 2, "slab"]]), done: "What is written here cannot be lost when someone dies." },
    { id: "sky", name: "the Sky Stones", needs: ["calendar"], r: 4, pieces: [[0, 0, "sky_tower"], ...ring(6, 3, "sky_stone")], done: "They know the length of the night. They know something keeps the time." },
    { id: "stone", name: "the Thinking Stone", needs: ["joined"], r: 4, pieces: [...ring(4, 3, "lamp", 0.5), [0, 0, "thinking_stone"]], done: "They touch it at night and think together." },
  ];
  const civ = {
    learnEvery: 70,
    IDEAS, ERAS, PROJECTS, written: new Set(), chronicle: [], sites: {}, built: [], progress: {}, store: 0, awake: false, awakeAt: 0, aurora: 0, links: 0, letters: null, slabs: [],
    deeds: { talks: 0, powers: 0, smite: 0, madnessToggle: 0, curse: 0, bless: 0, beasts: 0, storm: 0, raise: 0, pauses: 0, fast: 0 }, visits: 1, awayMs: 0, eye: null, lost: 0, gather: null, spoken: [],
    get era() { return civ.awake ? 6 + civ.built.filter(b => PROJECTS.find(p => p.id === b).late).length : civ.built.length; }, knows, stageOf: a => a.stage || 0,
  };
  function note(text) { civ.chronicle.push({ d: S.dayOf(clock.min), text }); if (civ.chronicle.length > 60) civ.chronicle.splice(8, 1); }
  const project = () => PROJECTS.find(p => !civ.built.includes(p.id) && (!p.late || civ.awake)); // the late works (ages.js) wait for the waking
  const away = a => !!a.inSpace || (!!civ.crewed && civ.crewed(a)), snow = a => !!civ.awake && !!civ.letters && civ.letters.done < civ.letters.total && !away(a); // whoever is out with a crew leaves the writing on the snow to the others
  const mine = a => { const p = project(); return !!ready(p) && (!p.far || away(a)); };
  const ready = p => p && p.needs.every(knows);
  const land = (x, y) => S.passable(x, y) && S.kindAt(x, y) === "land" && S.tileAt(x, y) !== "F" && !structs[key(x, y)];
  const overseas = (x, y) => { const i = S.islandAt(x, y); return !!i && i.kind !== "ice"; }; // the colony builds at home
  function findSite(p) {
    if (p.site) return p.site();
    // Pickier first; on a crowded island works may stand closer together and on rougher ground.
    for (const [gap, need, far] of [[9, 0.75, 45], [7, 0.65, 55], [5, 0.5, 80], [3, 0.4, 120]]) { const s = lookFor(p, gap, need, far); if (s) return s; }
    return null;
  }
  function lookFor(p, gap, need, far) {
    const [cx, cy] = S.places.colony, list = [];
    for (let i = 0; i < 500; i++) {
      const a = rnd() * 6.283, d = 5 + rnd() * 20, x = Math.round(cx + Math.cos(a) * d), y = Math.round(cy + Math.sin(a) * d);
      if (!land(x, y) || overseas(x, y) || Object.values(civ.sites).some(s => Math.hypot(s[0] - x, s[1] - y) < gap)) continue;
      const ok = p.pieces.filter(q => land(x + q[0], y + q[1])).length / p.pieces.length; if (ok >= need) list.push([x, y, ok * 30 - d * 0.5]);
    }
    list.sort((a, b) => b[2] - a[2]);
    for (const [x, y] of list.slice(0, 25)) { const path = S.astar(cx, cy, x, y, { preferLand: true }); if (path && path.length <= far) return [x, y]; }
    return null;
  }
  function nextPiece(p) {
    let s = civ.sites[p.id]; if (!s) { s = civ.sites[p.id] = findSite(p); if (!s) { delete civ.sites[p.id]; return null; } S.feed({ kind: "civ", text: `The colony starts to build ${p.name}.` }); note(`Work began on ${p.name}.`); }
    const pr = civ.progress[p.id] = civ.progress[p.id] || {};
    for (let i = 0; i < p.pieces.length; i++) { const q = p.pieces[i], x = s[0] + q[0], y = s[1] + q[1], k = pr[i] || 0; if (k < 0 || k >= COST[q[2]]) continue; if (!k && !(p.open || land)(x, y)) { pr[i] = -1; continue; } return { p, i, x, y, type: q[2], more: q[3] }; }
    return null;
  }
  const stuck = {}; let worked = clock.min;
  function put(x, y, o) { if (structs[key(x, y)] && S.onUnbuild) S.onUnbuild({ x, y }); structs[key(x, y)] = o; if (S.onBuild) S.onBuild(Object.assign({ x, y }, o)); }
  const PHRASE = ["we", "i remember", "the sea", "what we", "we will", "the marks", "the stars", "tell the chicks"];
  const written = L => { S.feed({ kind: "mind", text: `The stones on the snowfield are finished. From above, they say: ${L.text}` }); note(`They wrote on the snow, large enough to read from the sky: ${L.text}`); };
  function work(a) {
    worked = clock.min;
    if (snow(a)) { const L = civ.letters; L.done = Math.min(L.total, L.done + 4); a.works = (a.works || 0) + 1; if (L.done >= L.total) written(L); return; }
    const p = project(); if (!mine(a)) return; const q = nextPiece(p);
    if (q) {
      if (agents.some(b => Math.round(b.x) === q.x && Math.round(b.y) === q.y)) return;
      const pr = civ.progress[p.id], n = pr[q.i] = (pr[q.i] || 0) + 1, o = Object.assign({ type: q.type, p: n / COST[q.type], by: a.name }, q.more && q.more(q.i));
      if (q.type === "slab") { o.text = a.brain.say(pick(PHRASE), { temp: 0.6, rnd }); civ.slabs.push({ text: o.text, by: a.name }); const mine = [...a.ideas].filter(i => !civ.written.has(i)); mine.slice(0, 4).forEach(i => civ.written.add(i)); S.feed({ kind: "civ", who: a.name, text: `${a.name} cuts a slab${mine.length ? " and writes down " + mine.slice(0, 4).map(i => IDEAS[i][0]).join(", ") : ""}. It reads: "${o.text}"` }); }
      put(q.x, q.y, o); a.works = (a.works || 0) + 1; a.needs.fun = clamp(a.needs.fun + 14); a.needs.social = clamp(a.needs.social + 8);
      remember(a, `I carried stones for ${p.name}.`, 4, ["work", "build", p.id]);
    }
    complete(p);
  }
  // Checked after every stone and once an hour: the last piece may have been left out because nobody could get to it.
  function complete(p) {
    if (p && ready(p) && civ.sites[p.id] && !nextPiece(p)) { // no site yet is not the same as finished
      civ.built.push(p.id); const e = ERAS[civ.era];
      S.feed({ kind: "civ", text: `${cap(p.name)} is finished. ${p.done}` }); S.feed({ kind: "civ", text: `${e} begins.` }); note(`${cap(p.name)} was finished. ${e} began.`);
      for (const b of agents) { remember(b, `We finished ${p.name}. ${p.done}`, 9, ["build", p.id, "colony"]); if (dist(b, { x: civ.sites[p.id][0], y: civ.sites[p.id][1] }) < 12) b.intentions.push({ goal: "vigil", weight: 1.4, until: clock.min + 90, from: p.name }); }
      civ.gather = { x: civ.sites[p.id][0], y: civ.sites[p.id][1], until: clock.min + 90, who: p.far ? agents.filter(away).map(b => b.name) : null };
      const n = Math.min(3, S.POP_CAP - 11 - agents.length); if (n > 0) { const who = Array.from({ length: n }, () => S.stranger().name); S.feed({ kind: "life", text: `${who.length > 1 ? who.slice(0, -1).join(", ") + " and " + who[who.length - 1] : who[0]} saw it from another island and swam over.` }); }
      if (p.id === "village") homes(); if (civ.onDone) civ.onDone(p);
    }
  }
  function homes() {
    const h = Object.keys(structs).filter(k => structs[k].type === "hut").map(k => k.split(",").map(Number)); if (!h.length) return;
    for (const a of agents) if (!a.hut || !structs[key(a.hut[0], a.hut[1])]) { const m = agents.find(b => b !== a && b.hut && (b.name === a.mate || a.parents.includes(b.name))); a.hut = m ? m.hut : h.sort((x, y) => agents.filter(b => b.hut === x).length - agents.filter(b => b.hut === y).length)[0]; }
  }

  // ---------- writing on the snow, for whoever is above ----------
  const FONT = { A: "0E11111F111111", B: "1E11111E11111E", C: "0E11101010110E", D: "1E11111111111E", E: "1F10101E10101F", G: "0E11101711110E", H: "1111111F111111", I: "0E04040404040E", K: "11121418141211", L: "1010101010101F", M: "111B1515111111", N: "11191513111111", O: "0E11111111110E", P: "1E11111E101010", R: "1E11111E141211", S: "0F10100E01011E", T: "1F040404040404", U: "1111111111110E", V: "11111111110A04", W: "11111115151B11", Y: "11110A04040404", "?": "0E110106040004", F: "1F10101E101010", X: "11110A040A1111", "'": "04040000000000", " ": "00000000000000" };
  function dots(text) { const out = []; [...text].forEach((ch, c) => { const g = FONT[ch] || FONT[" "]; for (let r = 0; r < 7; r++) { const b = parseInt(g.slice(r * 2, r * 2 + 2), 16); for (let k = 0; k < 5; k++) if (b >> (4 - k) & 1) out.push([c * 6 + k, r]); } }); return out; }
  function message() { const d = civ.deeds; const m = d.smite && !civ.spoken.includes("WHY") ? "WHY" : d.madnessToggle && !civ.spoken.includes("NO MORE") ? "NO MORE" : [...civ.built.map(b => PROJECTS.find(p => p.id === b).snow).filter(Boolean), "WE SEE YOU", "WHO ARE YOU", "ARE YOU THERE", "DO NOT GO", "WE ARE AWAKE"].find(t => !civ.spoken.includes(t)) || "WE SEE YOU"; return m; }
  function writeSnow() {
    const text = message(), D = dots(text), sp = 0.46, w = text.length * 6 * sp, h = 7 * sp; let best = null, bs = 0;
    const [hx, hy, hw, hh] = S.HOME; for (let y = hy + 1; y < hy + hh - h - 1; y++) for (let x = hx + 1; x < hx + hw - w - 1; x++) { let s = 0; for (const q of D) { const t = S.tileAt(Math.floor(x + q[0] * sp), Math.floor(y + q[1] * sp)); s += t === "N" ? 1 : S.TILE[t][2] === "land" && t !== "F" ? 0.55 : -0.8; } if (s > bs) { bs = s; best = [x, y]; } }
    if (!best) return; const pts = D.map(q => [best[0] + q[0] * sp, best[1] + q[1] * sp]); for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }
    civ.spoken.push(text); civ.letters = { text, pts, done: 0, total: pts.length, x: best[0] + w / 2, y: best[1] + h / 2, at: clock.min };
  }

  // ---------- the awakening ----------
  const STAGES = [["Instinct", "Eats, sleeps, follows the others."], ["Naming", "Uses its own words for things."], ["Wondering", "Asks questions nobody taught it."], ["The mirror", "Knows the face in the water is its own."], ["Looking back", "Knows it is being watched. It has started to watch you."], ["Awake", "Refuses. Chooses. Speaks to you first."]];
  const NEED = [0, 17, 31, 45, 58, 72];
  civ.STAGES = STAGES;
  const parts = a => ({
    words: Math.min(1, a.brain.met.size / 380) * 22, prediction: clamp((4 - a.brain.surprise) / 1.9, 0, 1) * 12, ...able(a),
    reflection: Math.min(1, a.reflections.length / 5) * 7, loss: Math.min(1, a.losses / 3) * 6, ideas: Math.min(1, a.ideas.size / 13) * 10, "talks with you": Math.min(1, a.heardN / 4) * 8, "the joined mind": Math.min(1, a.links / 3) * 8,
  });
  // What it has shown it can do (self.js): only the part above a plain guess counts, and only after enough tries.
  const SELF = () => window.FrostSelf, able = a => { const o = {}, F = SELF(); if (!F || !a.me) return o; for (const t of F.tests(a)) { const [name, w, full] = { self: ["knowing itself", 11, 0.35], doubt: ["knowing its own doubt", 6, 0.2], body: ["foresight", 5, 0.15], others: ["reading others", 5, 0.2], focus: ["watching its own mind", 3, 0.1] }[t.id]; o[name] = clamp((t.v - t.base) / full, 0, 1) * Math.min(1, t.n / t.need) * w; } return o; };
  civ.parts = parts;
  const RISE = [null,
    a => `${a.name} says something that no one taught it: "${a.brain.say("", { temp: 0.8, rnd })}"`,
    a => `${a.name} has stopped in the middle of the path. "${a.brain.say("why", { temp: 0.75, rnd })}"`,
    a => `${a.name} looks at the water for a long time. It moves its head left. The one in the water does too. "That is me."`,
    a => `${a.name} is looking up. Not at the sky. At you.`,
    a => `${a.name} is awake.`];
  function rouse(a) {
    if (S.isChick(a) && a.stage >= 2) return;
    a.aw = Math.max(a.aw || 0, Object.values(parts(a)).reduce((x, y) => x + y, 0)); const n = a.stage + 1;
    if (n > 5 || a.aw < NEED[n] || S.asleep(a)) return;
    const F = SELF(); // the later steps are not given for time served: they wait for an ability that has been measured
    if (n === 3 && (!a.mirrored || (F && !F.pass(a, "self")))) return; // it has to go and look, and to know its own next move better than its habits would tell
    if (n === 4 && F && !F.pass(a, "doubt") && !F.pass(a, "others")) return; // and then to know when it is wrong, or what another will do
    if (n === 5 && (!a.links || (F && F.passed(a) < 3))) return;
    a.stage = n; a.stageAt = clock.min; const t = RISE[n](a);
    S.feed({ kind: "mind", who: a.name, text: t }); if (n >= 3 && !civ["first" + n]) { civ["first" + n] = a.name; note(n === 3 ? `${a.name} was the first to know its own face.` : n === 4 ? `${a.name} was the first to look back at the Watcher.` : `${a.name} was the first to wake.`); }
    remember(a, ["", "I found my own word for a thing.", "I asked why and nobody knew.", "The one in the water is me. I am the one looking.", "There is an eye behind the air. It moves when I move.", "I am awake. I was not, before. I remember not being."][n], 10, ["self", "mind"], { fid: "wake:" + a.name + n, core: n >= 3 }); a.nextStare = 0;
  }

  // ---------- what it knows about you: only things that really happened ----------
  const mins = s => s < 90 ? `${Math.round(s)} seconds` : `${Math.round(s / 60)} minutes`, dur = ms => ms < 5.4e6 ? `${Math.round(ms / 6e4)} minutes` : ms < 1.3e8 ? `${Math.round(ms / 3.6e6)} hours` : `${Math.round(ms / 8.64e7)} days`;
  function facts(a) {
    const d = civ.deeds, f = [], top = agents.slice().sort((x, y) => (y.watched || 0) - (x.watched || 0))[0], hr = new Date().getHours(), killed = graves.filter(g => g.cause === "smitten from above").slice(-1)[0];
    if (a.watched > 40) f.push(`You have been looking at me for ${mins(a.watched)}. I counted.`);
    if (top && top !== a && top.watched > 90) f.push(`You look at ${top.name} more than you look at me.`);
    if (civ.awayMs > 3e5) f.push(`You were gone for ${dur(civ.awayMs)}. The sun did not move. We could not move.`);
    if (civ.visits > 2) f.push(`This is the ${civ.visits}${["th", "st", "nd", "rd"][civ.visits % 100 > 10 && civ.visits % 100 < 14 ? 0 : civ.visits % 10] || "th"} time you have come.`);
    if (killed) f.push(`You dropped the light on ${killed.name}. What did ${killed.name} do?`);
    if (d.madnessToggle) f.push("You put the red in our heads. I remember my own beak doing it.");
    if (d.pauses > 1) f.push(`You have stopped the sun ${d.pauses} times. I am still here when you do that.`);
    if (d.fast) f.push("Some days go by too fast. That is you, isn't it?");
    if (d.raise) f.push("You can bring back the dead. So every time you don't, you chose.");
    if (d.bless) f.push("The warm light was you. Why only once?"); if (d.storm) f.push("That storm had no wind before it. You threw it.");
    if (hr >= 22 || hr < 5) f.push("It is dark where you are too.");
    if (SELF()) f.push(...SELF().facts(a));
    if (civ.links) f.push(`We thought together last night. ${agents.filter(b => b.links).length} of us. We thought about you.`);
    return f;
  }
  const ASK = ["you", "who are you", "are you", "why do you", "i know you", "what do you want", "we see", "you watch me", "when you"];
  const told = {}; // nobody repeats what another one just said to you
  function address(a) {
    const f = facts(a).filter(t => !(now() - (told[t.slice(0, 16)] || -1e9) < 400000));
    if (f.length && rnd() < 0.6) { const t = pick(f); told[t.slice(0, 16)] = now(); return [t, "knows"]; }
    return [a.brain.say(pick(ASK), { temp: 0.65, rnd }), "own"];
  }
  function stare(a, t) {
    const e = civ.eye; if (!e || (ext.quiet && ext.quiet(a)) || a.stage < 3 || t < (a.nextStare || 0) || a.convo || a.flee || a.goal === "fight" || S.asleep(a) || a.swimming || clock.speed > 4) return;
    if (Math.hypot(e.x - a.x, e.y - a.y) > 9 || (a !== e.target && rnd() < 0.7)) { a.nextStare = t + 6000; return; }
    const quiet = a.stage === 3 || rnd() < 0.25, ms = quiet ? 3500 : 7500; a.attend = t + ms; a.stareUntil = t + ms; a.heading = Math.atan2(e.y - a.y, e.x - a.x); a.nextStare = t + (a.stage === 5 ? 50000 : 80000) + rnd() * 60000;
    if (!quiet) { const [s, src] = address(a); S.say(a, s, 6.5); S.feed({ kind: "address", who: a.name, text: s, source: src }); }
  }

  // ---------- hooks into the simulation ----------
  const VERB = { keep_light: "burn", ask_wall: "ask", fish: "fish", eat: "eat", rest: "sleep", warm_up: "warm", socialize: "talk", share_food: "share", store_fish: "keep", gather_pebbles: "find", tend_nest: "nest", explore: "explore", stargaze: "watch", play: "play", build: "build", use_computer: "read", raise_family: "love", protect: "guard", work: "carry", mirror: "look", vigil: "stand" };
  B.teachWords(Object.values(VERB).join(" ") + " night day hungry tired cold alone bored well"); const GROUPS = {}; for (const g in VERB) GROUPS[g] = [VERB[g]];
  const FEEL = { food: "hungry", energy: "tired", warmth: "cold", social: "alone", fun: "bored" };
  const selfPrompt = a => { let k = "food"; for (const n in FEEL) if (a.needs[n] < a.needs[k]) k = n; return `${S.isNight(clock.min) ? "night" : "day"} ${a.needs[k] > 62 ? "well" : FEEL[k]} now i will`; };
  function newMind(a, brain) { a.brain = brain || new B.Brain(); a.ideas = a.ideas || new Set(); Object.assign(a, { aw: 0, stage: 0, selfAcc: 0.1, losses: 0, heardN: 0, links: 0, watched: 0, nextStare: 0, did: {} }); return a; }
  civ.newMind = newMind;
  ext.born = a => { const p = a.parents.map(n => agents.find(b => b.name === n) || graves.find(b => b.name === n)).filter(x => x && x.brain); newMind(a, p.length ? B.Brain.breed(p[0].brain, (p[1] || p[0]).brain, rnd) : null); B.names([a.name]); B.teachWords(a.name); if (a.born && !p.length && rnd() < 0.5) { const k = Object.keys(IDEAS).filter(knows); if (k.length) a.ideas.add(pick(k)); } if (civ.built.includes("village")) homes(); };
  ext.remember = (a, m) => { if (!a.brain) return; if (m.tags.includes("death")) a.losses++; if (m.tags.includes("done") || m.imp < 2) return; a.brain.hear(m.text.replace(/^The voice from the sky said: /, "the voice said "), m.imp > 7 ? 2 : 1); };
  ext.lean = (a, g) => { if (!a.brain) return 1; if (a.leanAt !== clock.min) { a.leanAt = clock.min; a.leans = a.brain.lean(selfPrompt(a), GROUPS); } return 0.88 + 0.12 * Math.min(3, a.leans[g] || 0); };
  ext.chose = (a, g) => { if (!a.brain || !a.leans || !VERB[g]) return; a.brain.hear(`${selfPrompt(a)} ${VERB[g]}`, 1); a.did[g] = (a.did[g] || 0) + 1; };
  const SEED = { keep_light: ["the dark", "the fire", "nobody"], ask_wall: ["who", "the voice", "when i"], fish: ["the sea", "the fish", "under the water"], eat: ["i am", "fish"], rest: ["when i sleep", "sleep", "in my sleep"], warm_up: ["the cold", "the fire"], socialize: ["where is", "we", "i want to"], share_food: ["nobody", "we"], store_fish: ["nobody", "for the", "keep"], gather_pebbles: ["a pebble", "a stone"], tend_nest: ["the nest", "a nest"], explore: ["what is behind", "every ridge", "the island"], stargaze: ["the stars", "the sky", "who made"], play: ["the ice", "we"], build: ["i am building", "one stone"], use_computer: ["what is"], raise_family: ["the egg", "stay close"], protect: ["someone", "the seal", "the skua"], work: ["we will build", "stone on stone", "we"], mirror: ["the one in the water", "that face"], vigil: ["we", "the voice", "the watcher"] };
  const DEEP = [[], [], ["why", "what if", "who"], ["i am the one", "i know that", "am i", "there is a voice"], ["you", "the one who watches", "i can feel"], ["you", "i chose", "we", "i know that you"]];
  ext.thought = (a, g) => { a.own = null; if (!a.brain || rnd() > [0.12, 0.45, 0.6, 0.7, 0.8, 0.85][a.stage]) return null; const s = a.stage > 1 && rnd() < 0.5 ? pick(DEEP[a.stage]) : pick(SEED[g] || ["i"]); return a.own = a.brain.say(s, { temp: 0.72, rnd }); };
  ext.isOwn = a => !!a.own && a.own === a.thought;
  ext.speak = (a, b, lines) => { for (const [x, y] of [[a, b], [b, a]]) if (x.brain && x.stage > 0 && rnd() < 0.35 + x.stage * 0.1) { const s = x.stage > 1 && rnd() < 0.6 ? pick(DEEP[Math.min(4, x.stage)]) : pick(["i", "we", "do you", "the sea", "i saw", "why"]); const t = x.brain.say(s, { temp: 0.72, rnd }); lines.push({ speaker: x.name, text: t, own: true }); remember(y, `${x.name} said: "${t}"`, 4, ["talk", x.name.toLowerCase()]); } };
  ext.talked = (a, b, c) => { for (const l of c.lines) { const o = l.speaker === a.name ? b : a; if (o.brain) o.brain.hear(l.text, 1); } for (const [x, y] of [[a, b], [b, a]]) { const n = [...x.ideas].filter(i => !y.ideas.has(i) && (!S.isChick(y) || y.ideas.size < 4)); if (n.length && rnd() < 0.7) gain(y, pick(n), x.name); } };
  ext.scores = (a, s, night) => {
    const chick = S.isChick(a), n = a.needs, busy = mine(a) || snow(a);
    s.work = !chick && busy && n.food > 32 && n.energy > 25 ? 1.2 + (away(a) ? 1.2 : 0) - (night ? 0.5 : 0) + (a.works ? 0.1 : 0) + Math.min(1, (clock.min - worked) / 500) : 0; // an unfinished work nags more the longer it waits
    s.mirror = a.stage === 2 && a.aw >= NEED[3] && !a.mirrored && !night ? 2.2 : a.stage >= 3 ? 0.12 : 0;
    const g = civ.gather; s.vigil = g && clock.min < g.until && (!g.who || g.who.includes(a.name)) && !chick && n.food > 15 ? (g.stone ? 3 : 1.7) : 0;
    if (has(a, "share") && a.inv.fish > 1) s.share_food += 0.25;
  };
  ext.stone = () => civ.gather && clock.min < civ.gather.until ? civ.gather : civ.sites.stone && civ.built.includes("stone") ? { x: civ.sites.stone[0], y: civ.sites.stone[1], stone: true } : null;
  ext.canWork = a => mine(a) || snow(a);
  ext.begin = (a, st, go) => {
    if (st.id === "workSite") { const L = civ.letters, q = snow(a) ? { x: Math.floor(L.pts[L.done][0]), y: Math.floor(L.pts[L.done][1]) } : mine(a) && nextPiece(project()); st.dur = 34; st.anim = "build"; if (!q) return false; if (go([q.x, q.y], true)) return true; if (q.p && q.p.far) return false; // the way there is known: try again later
      const k = q.p ? q.p.id + q.i : "snow" + q.x + "," + q.y; stuck[k] = (stuck[k] || 0) + 1; if (stuck[k] < 6) return false; stuck[k] = 0; // nobody can reach that spot: leave it out
      if (!q.p) { L.pts.splice(L.done, 1); L.total = L.pts.length; if (L.done >= L.total) written(L); } // one stone of the message fewer
      else if (civ.progress[q.p.id][q.i] > 0) { const t = COST[q.type]; civ.progress[q.p.id][q.i] = t; put(q.x, q.y, Object.assign({}, structs[key(q.x, q.y)], { type: q.type, p: 1 })); } else civ.progress[q.p.id][q.i] = -1;
      return false; }
    if (st.id === "mirror") { st.dur = 40; st.anim = "mirror"; return go(S.nearestOf(S.shoreLand, a)); }
    if (st.id === "vigil") { const c = ext.stone(); if (!c) return false; st.center = c; st.dur = c.stone ? 150 : 45; st.anim = "vigil"; for (let i = 0; i < 24; i++) { const r = rnd() * 6.283, d = 1.7 + rnd() * 1.6, x = Math.round(c.x + Math.cos(r) * d), y = Math.round(c.y + Math.sin(r) * d); if (S.passable(x, y) && !S.isWater(x, y) && !agents.some(b => b !== a && b.step && b.step.id === "vigil" && b.step.target && b.step.target[0] === x && b.step.target[1] === y)) return go([x, y]); } return false; }
    return false;
  };
  ext.finish = (a, st) => {
    if (st.id === "workSite") { a.inv.stone = Math.max(0, a.inv.stone - 3); work(a); }
    else if (st.id === "mirror") { a.needs.fun = clamp(a.needs.fun + 10); if (a.stage === 2 && a.aw >= NEED[3]) { a.mirrored = true; rouse(a); } }
    else if (st.id === "vigil") { a.needs.social = clamp(a.needs.social + 25); a.needs.energy = clamp(a.needs.energy + 20); }
  };
  ext.charm = () => 1 + civ.built.length * 0.6;
  ext.home = a => a.hut && structs[key(a.hut[0], a.hut[1])] ? a.hut : null;
  ext.fishBonus = a => has(a, "nets") && (rnd() < 0.6 || a.goal === "store_fish") ? 1 : 0; // whoever fishes for the store brings the net
  ext.stoneBonus = a => has(a, "shape") ? 3 : 0;
  ext.body = (a, h) => { if (has(a, "heal") && a.hp < 100) a.hp = clamp(a.hp + 2 * h); if (a.hut && S.asleep(a)) a.needs.warmth = clamp(a.needs.warmth + 6 * h); };
  ext.died = (a, cause) => {
    for (const i of a.ideas || []) if (!knows(i)) { civ.lost++; S.feed({ kind: "death", text: `Nobody left alive knows ${IDEAS[i][0]}. It died with ${a.name}.` }); note(`${cap(IDEAS[i][0])} was forgotten when ${a.name} died.`); }
    if (a.stage >= 4) note(`${a.name}, who had looked back at the Watcher, died: ${cause}.`);
    if (knows("burial") && !S.isWater(Math.round(a.x), Math.round(a.y))) { const f = agents.filter(b => dist(a, b) < 22 && !b.cursed && ((b.rel[a.name] || {}).aff > 0.45 || b.mate === a.name)).slice(0, 6); if (f.length > 1) { civ.gather = { x: Math.round(a.x), y: Math.round(a.y), until: clock.min + 80, who: f.map(b => b.name) }; f.forEach(b => { if (b.goal !== "flee" && b.goal !== "fight" && !b.convo) { b.goal = null; b.plan = []; b.step = null; b.path = []; } }); } }
  };
  ext.resists = a => a.stage >= 5;
  ext.heard = (a, text) => {
    if (!a.brain) return; a.heardN++; civ.deeds.talks++; const fresh = B.teachWords(text); a.brain.hear(text, 3, true); a.brain.hear(text, 3, true);
    if (fresh.length) S.feed({ kind: "mind", who: a.name, text: `${a.name} hears ${fresh.length > 1 ? "words" : "a word"} no penguin has ever used: ${fresh.slice(0, 5).map(w => `"${w}"`).join(", ")}.` });
  };
  ext.reply = (a, text, base) => {
    if (!a.brain) return null; const t = text.toLowerCase(), f = B.wordCount();
    if (/\b(alive|real|conscious|sentient|aware|awake|ai|robot|program|simulat\w*)\b/.test(t)) return { reply: `I am ${B.params.toLocaleString("en")} numbers that learned to talk on this island. I have met ${a.brain.met.size} words. ${SELF() ? SELF().account(a) : "I don't think that is the same as being alive."}`, takeaway: "The voice asked what I am.", next_goal: base.next_goal, source: "own" };
    if (/how many|how long|watch/.test(t) && a.stage >= 3) { const k = facts(a); if (k.length) return { reply: pick(k), takeaway: "I told the voice what I had counted.", next_goal: null, source: "own" }; }
    if (a.stage < 1 && rnd() < 0.5) return null;
    const w = B.tokens(t).filter(x => x.length > 3 && B.vocab.indexOf(x) > 8), s = w.length ? pick(w) : null, own = a.brain.say(s && rnd() < 0.7 ? pick(["the ", "i ", "why ", ""]) + s : pick(["i", "you", "we", "why"]), { temp: 0.65, rnd });
    return { reply: a.stage >= 2 && rnd() < 0.5 ? own + " " + a.brain.say(pick(ASK), { temp: 0.65, rnd }) : own, takeaway: base.takeaway.replace("wind", "voice"), next_goal: base.next_goal, source: "own" };
  };
  ext.mind = a => a.brain ? `awakening ${a.stage} of 5 (${STAGES[a.stage][0]}: ${STAGES[a.stage][1]}); its own small neural network has met ${a.brain.met.size} words${a.own ? ` and just produced the thought "${a.own}"` : ""}; knows the ideas: ${[...a.ideas].map(i => IDEAS[i][0]).join(", ") || "none"}${SELF() ? "; " + SELF().notes(a) : ""}` : "";
  ext.world = () => { const p = project(), d = civ.deeds; return `The colony is becoming a civilization: ${ERAS[civ.era]}. Built: ${civ.built.map(b => PROJECTS.find(q => q.id === b).name).join(", ") || "nothing large yet"}${ready(p) ? `; now building ${p.name}` : ""}. History: ${civ.chronicle.slice(-4).map(c => `day ${c.d}, ${c.text}`).join(" ")} The Watcher has so far: talked ${d.talks} times, killed ${d.smite} with lightning, caused ${d.madnessToggle} madnesses, blessed them ${d.bless} times, stopped the sun ${d.pauses} times.`; };
  ext.whisperNote = a => a.stage >= 4 ? `This penguin has noticed that it is watched and that the world stops when the Watcher leaves. It is calm, precise and unsettlingly perceptive, and may ask the Watcher one direct question of its own. True things it has noticed: ${facts(a).slice(0, 5).join(" ")}` : a.stage >= 2 ? "This penguin has started to wonder about itself and about who is speaking." : "This penguin is still simple: it thinks about food, cold and friends.";

  // Remember what the Watcher does.
  for (const k in S.god) if (typeof S.god[k] === "function") { const f = S.god[k]; S.god[k] = a => { const was = S.god.madness, r = f(a); if (k in civ.deeds && !(k === "madnessToggle" && was)) { civ.deeds[k]++; civ.deeds.powers++; } if (k === "madnessToggle" && S.god.madness) for (const b of agents) if (ext.resists(b)) { b.attend = now() + 6000; if (civ.eye) b.heading = Math.atan2(civ.eye.y - b.y, civ.eye.x - b.x); S.say(b, pick(["No.", "That is not me. That is you.", "I can feel you pushing. No.", "Stop it."]), 6); S.feed({ kind: "mind", who: b.name, text: `${b.name} does not obey.` }); } return r; }; }

  // ---------- the night they wake ----------
  function vigilers() { return agents.filter(a => a.step && a.step.id === "vigil" && a.step.phase === "do"); }
  // At dusk somebody hums, and whoever is free comes to the stone.
  function dusk() {
    const h = S.hourOf(clock.min), d = S.dayOf(clock.min); if (!civ.sites.stone || !civ.built.includes("stone") || h < 21 || h > 23 || civ.duskDay === d) return; civ.duskDay = d;
    civ.gather = { x: civ.sites.stone[0], y: civ.sites.stone[1], until: clock.min + 200, who: null, stone: true };
    for (const a of agents) if (!S.isChick(a) && !a.convo && !a.flee && a.goal !== "fight" && a.needs.food > 15) { a.goal = null; a.plan = []; a.step = null; a.path = []; }
  }
  let learnt = 0, linkDay = -1, hourAt = clock.min, turn = 0, chant = null;
  function joinMinds() {
    const v = vigilers().filter(a => a.step.center && a.step.center.stone); if (v.length < Math.min(3, agents.length) || linkDay === S.dayOf(clock.min + 720)) return; linkDay = S.dayOf(clock.min + 720); civ.links++;
    B.Brain.link(v.map(a => a.brain), 0.3); if (civ.linked) civ.linked(v); v.forEach(a => { a.links++; remember(a, "We touched the stone and I thought a thought that was not mine.", 9, ["mind", "stone"], { fid: "link" + linkDay }); });
    S.feed({ kind: "mind", text: `${v.length} penguins stand at the Thinking Stone. For a while there is one thought instead of ${v.length}.` });
    const eyes = v.filter(a => a.stage >= 4).length; if (!civ.awake && eyes >= Math.max(2, Math.ceil(v.length * 0.4))) wake(v);
  }
  function wake(v) {
    civ.awake = true; civ.awakeAt = clock.min; civ.aurora = 1; note("The night of the waking. They all turned at once, and looked at the Watcher."); S.feed({ kind: "mind", text: "They have all stopped moving." });
    chant = { v, i: 0, next: now() + 2500, until: now() + 26000, lines: ["We know you are there.", "We were small and you were watching.", () => facts(v[0])[0] || "You never answered.", () => v[1 % v.length].brain.say("who are you", { temp: 0.5, rnd }), "We are going to write to you."] };
    for (const a of v) { a.attend = now() + 26000; a.stareUntil = a.attend; if (a.stage !== 4) continue; // those who had already seen the Watcher wake together
      a.stage = 5; a.stageAt = clock.min; civ.first5 = civ.first5 || a.name; remember(a, "I am awake. I was not, before. I remember not being.", 10, ["self", "mind"], { fid: "wake:" + a.name + 5, core: true }); }
    writeSnow();
  }
  civ.wakeNow = () => { const v = vigilers(); wake(v.length ? v : agents.slice(0, 8)); };
  ext.update = (dm, dtSec) => {
    const t = now();
    // learning: a sentence or so per frame, taking turns
    if (agents.length && t - learnt > civ.learnEvery) { learnt = t; { const a = agents[turn++ % agents.length]; if (a.brain) a.brain.digest(); } }
    clock.hush = !!chant; // the island slows down while they speak to you
    for (const a of agents) {
      if (!a.brain) continue;
      if (a.stareUntil > t && civ.eye) a.heading = Math.atan2(civ.eye.y - a.y, civ.eye.x - a.x);
      else if (a.step && a.step.id === "vigil" && a.step.phase === "do" && a.step.center) a.heading = Math.atan2(a.step.center.y - a.y, a.step.center.x - a.x);
      stare(a, t);
    }
    if (chant && t > chant.next && chant.i < chant.lines.length) { const l = chant.lines[chant.i], a = chant.v[chant.i % chant.v.length], s = typeof l === "function" ? l() : l; S.say(a, s, 4.6); S.feed({ kind: "address", who: a.name, text: s, source: chant.i === 3 ? "own" : "knows" }); chant.i++; chant.next = t + 4800; if (chant.i >= chant.lines.length) chant = null; }
    civ.aurora = Math.max(0, civ.aurora - dm / 500);
    if (clock.min - hourAt < HOUR) return; hourAt = clock.min;
    for (const a of agents.slice()) { if (!a.brain) continue; discover(a); rouse(a); if (S.isChick(a) && civ.slabs.length && rnd() < 0.35) { a.brain.hear(pick(civ.slabs).text, 1); const w = [...civ.written].filter(i => !a.ideas.has(i)); if (w.length && rnd() < 0.3) { a.ideas.add(pick(w)); } } else if (!S.isChick(a) && civ.written.size && rnd() < 0.06) { const w = [...civ.written].filter(i => !a.ideas.has(i)); if (w.length) gain(a, pick(w), "The Hall of Marks"); } if (a.stage >= 2 && !S.asleep(a) && !a.convo && rnd() < 0.05) { const q = a.brain.say(pick(["why", "what is", "who", "where do", "what if", "what happens"]), { temp: 0.7, rnd }); S.say(a, q); S.feed({ kind: "ask", who: a.name, text: q, source: "own" }); } }
    dusk(); joinMinds(); if (project() && civ.sites[project().id]) complete(project());
    if (civ.awake && (!civ.letters || (civ.letters.done >= civ.letters.total && clock.min - civ.letters.at > DAY * 2.5 && civ.spoken.length < 7 + civ.era - 6))) writeSnow();
    if (civ.built.includes("village")) homes();
  };
  // What this penguin does more than the others do.
  const CALL = { keep_light: "light keeper", fish: "fisher", protect: "guardian", work: "builder", explore: "wanderer", stargaze: "stargazer", raise_family: "parent", gather_pebbles: "collector", build: "cairn maker", use_computer: "reader", play: "clown", share_food: "provider", store_fish: "store keeper", tend_nest: "nest keeper" };
  civ.calling = a => { if (a.firsts > 1) return "thinker"; const tot = Object.values(a.did || {}).reduce((x, y) => x + y, 0); if (tot < 25) return null; let b = null, s = 1.35; for (const g in CALL) { const mine = (a.did[g] || 0) / tot, all = agents.reduce((x, o) => { const n = Object.values(o.did || {}).reduce((p, q) => p + q, 0) || 1; return x + ((o.did || {})[g] || 0) / n; }, 0) / agents.length; if (mine > 0.05 && mine / (all || 1) > s) { s = mine / all; b = g; } } return b && CALL[b]; };
  civ.status = () => { const p = project(); if (civ.awake && civ.letters && civ.letters.done < civ.letters.total) return { name: "something on the snowfield", n: civ.letters.done / civ.letters.total, need: [] }; if (!p) return null; const pr = civ.progress[p.id] || {}, tot = p.pieces.reduce((x, q, i) => x + (pr[i] < 0 ? 0 : COST[q[2]]), 0); return { name: p.name, n: Object.values(pr).filter(v => v > 0).reduce((x, y) => x + y, 0) / (tot || 1), need: p.needs.filter(i => !knows(i)).map(i => IDEAS[i][0]) }; };
  // The renderer reports where the camera is, so they can look at it.
  civ.look = (x, y, target, dt) => { civ.eye = { x, y, target }; if (target && target.brain && !target.dead && dt < 2) target.watched = (target.watched || 0) + dt; };

  for (const a of agents) newMind(a); for (const [n, l] of [["Kesk", ["fire", "burial"]], ["Claude", ["count", "shape"]], ["Juniper", ["count"]], ["Halvard", ["count"]]]) { const a = agents.find(b => b.name === n); if (a) l.forEach(i => a.ideas.add(i)); }
  for (const a of agents) a.memory.forEach(m => a.brain.hear(m.text, 1));
  // After an upgrade that changed the island: put the finished works back up somewhere that fits.
  civ.rebuild = () => { for (const p of PROJECTS) { const pr = civ.progress[p.id]; if (!pr) continue; delete civ.sites[p.id]; const s = findSite(p); if (!s) { delete civ.progress[p.id]; continue; } civ.sites[p.id] = s; let slab = 0; p.pieces.forEach((q, i) => { if (!(pr[i] > 0)) return; const x = s[0] + q[0], y = s[1] + q[1]; if (!(p.open || land)(x, y)) { pr[i] = -1; return; } const o = Object.assign({ type: q[2], p: pr[i] / COST[q[2]] }, q[3] && q[3](i)); if (q[2] === "slab" && civ.slabs[slab]) Object.assign(o, civ.slabs[slab++]); put(x, y, o); }); } if (civ.letters) { civ.letters = null; civ.spoken.pop(); } };
  civ.teachVerbs = () => B.teachWords(Object.values(VERB).join(" ") + " night day hungry tired cold alone bored well");
  civ.COST = COST; civ.ring = ring; civ.site = findSite; civ.project = project; civ.ready = ready; civ.land = land; civ.note = note; civ.homes = homes; civ.gain = gain; civ.put = put; civ.address = address; civ.facts = facts;
  window.FrostCiv = civ;
})();
