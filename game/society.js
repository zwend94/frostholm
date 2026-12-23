/* Frostholm: living together (window.FrostSociety).
 *   The store    fish are carried to a real place by those who share, and eaten there by those the rules allow. It is a buffer, not a kitchen.
 *   Councils     when something keeps going wrong the colony meets in the First Circle. The best-liked grown penguin puts a law to them,
 *                others speak for and against, everyone votes by what they have been through, and a law that passes changes what they do.
 *   The journal  every evening whoever keeps the computer writes the day down: Claude does it when the minds are on, otherwise it is put together here from what happened.
 *   Ties         who is paired with whom, whose child is whose, who likes and who avoids whom, for the panel. */
(function () {
  "use strict";
  const S = window.FrostSim, C = window.FrostCiv; if (!S || !C) return;
  const { ext, clock, agents, structs, key, rnd, pick, clamp, remember, dist } = S, DAY = 1440, now = () => performance.now();
  const has = (a, i) => !!a.ideas && a.ideas.has(i), adult = a => !S.isChick(a), law = id => soc.laws.some(l => l.id === id);
  const soc = window.FrostSociety = { laws: [], council: null, speaker: null, days: [], lastCouncil: -1e9, tried: {}, woes: { hungry: 0, thin: 0, killed: 0, cold: 0, theft: 0 }, jots: [], last: null, wrote: 0, stored: 0 };

  // ---------- the store ----------
  const SMALL = 14, FULL = 60; let spot = null, looked = -1e9;
  // The village has a proper one with a roof. Before that it is a ring of flat stones in the snow.
  function larder() {
    const s = spot && structs[key(spot[0], spot[1])]; if (s && s.type === "store" && !(s.p < 1)) return spot;
    if (clock.min - looked < 20 && clock.min >= looked) return s && s.type === "cache" ? spot : null; looked = clock.min; spot = null; let c = null;
    for (const k in structs) { const q = structs[k]; if (q.type === "store" && !(q.p < 1)) { spot = k.split(",").map(Number); break; } if (q.type === "cache") c = k.split(",").map(Number); }
    return spot = spot || c;
  }
  const roofed = () => { const l = larder(); return !!l && structs[key(l[0], l[1])].type === "store"; };
  const cap = () => roofed() ? FULL : SMALL, home = a => !a.swimming && !S.islandAt(Math.round(a.x), Math.round(a.y));
  const gives = a => adult(a) && (has(a, "share") || law("store"));
  soc.larder = larder; soc.cap = cap;
  ext.mayStore = a => gives(a) && C.store < cap() && home(a);
  // Who may eat from it: chicks and those on an egg early, the grown only when they need it, and with the chicks' law in force hardly ever while it is low.
  ext.mayEat = a => { if (C.store < 1 || !home(a) || !larder()) return false; const f = a.needs.food, low = C.store < cap() * 0.3; if (!adult(a)) return f < 75; if (law("eggs") && S.eggOf(a)) return f < 65; return f < (low ? (law("chicks") ? 12 : 24) : 38); };
  function lay(a) {
    let l = larder();
    if (!l) { const x = Math.round(a.step.target ? a.step.target[0] : a.x), y = Math.round(a.step.target ? a.step.target[1] : a.y); if (!free(x, y)) return; C.put(x, y, { type: "cache", by: a.name }); l = spot = [x, y]; S.feed({ kind: "civ", who: a.name, text: `${a.name} makes a ring of flat stones in the snow and lays a fish in it. It is not for anyone.` }); C.note(`${a.name} left a fish for whoever might need it. That was the first store.`); }
    const n = Math.min(cap() - C.store, Math.max(1, a.inv.fish - (a.needs.food < 60 ? 1 : 0)), a.inv.fish); if (n < 1) return;
    a.inv.fish -= n; C.store += n; soc.stored += n; soc.last = a.name; a.gave = (a.gave || 0) + n; a.needs.fun = clamp(a.needs.fun + 4); remember(a, `I put ${n === 1 ? "a fish" : n + " fish"} in the store. I don't know who will eat ${n === 1 ? "it" : "them"}.`, 4, ["food", "colony", "store"]);
    if (rnd() < 0.2) S.feed({ kind: "event", who: a.name, text: `${a.name} carries ${n === 1 ? "a fish" : n + " fish"} to the store. It holds ${C.store} now.` });
  }
  function dine(a) {
    if (!ext.mayEat(a)) return; const n = Math.min(C.store, a.needs.food < 34 ? 2 : 1), who = soc.last && soc.last !== a.name ? soc.last : null; C.store -= n; a.needs.food = clamp(a.needs.food + 32 * n);
    remember(a, who ? `I was hungry and there was fish in the store. ${who} caught it.` : "I was hungry and the store had fish. Someone I don't know caught it.", 5, ["food", "colony", "store"]); if (who && a.rel[who]) a.rel[who].aff = clamp(a.rel[who].aff + 0.03, -1, 1);
  }
  const free = (x, y) => S.passable(x, y) && S.kindAt(x, y) === "land" && S.tileAt(x, y) !== "F" && !structs[key(x, y)] && !S.eggs.some(e => e.x === x && e.y === y);
  function cacheSpot() { for (let i = 0; i < 30; i++) { const p = S.nearAround(S.places.colony, 5); if (p && free(p[0], p[1]) && !agents.some(b => Math.round(b.x) === p[0] && Math.round(b.y) === p[1])) return p; } return null; }
  function moveIn() { // the village store is up: the old pile goes inside
    if (!roofed()) return; for (const k in structs) if (structs[k].type === "cache") { const [x, y] = k.split(",").map(Number); if (S.onUnbuild) S.onUnbuild({ x, y }); delete structs[k]; S.feed({ kind: "civ", text: "They carry the fish from the old stone ring into the new store, one at a time." }); }
  }

  // ---------- laws ----------
  // sore: how badly the island needs it (1 is enough to call a council). lean: what in a penguin's own life makes it vote yes.
  const w = (a, g) => (a.persona.w[g] || 1) - 1, W = soc.woes;
  const LAWS = [
    { id: "store", name: "The store law", text: "One fish in three goes to the store.", sore: () => W.hungry / 14, lean: a => 0.25 + (has(a, "share") ? 0.6 : 0) + (a.needs.food < 45 ? 0.3 : 0) - w(a, "fish") * 0.3 - (a.inv.fish > 1 ? 0.25 : 0),
      why: "There are mornings when some of us have nothing. The sea is not empty on those mornings.", pro: "I ate a fish once that someone else caught. I am still here.", con: "I caught it. I am wet and I caught it." },
    { id: "chicks", name: "The chicks' law", text: "When the store is low, the chicks eat first.", need: () => !!larder(), sore: () => agents.filter(a => !adult(a)).length * 0.22 + W.hungry / 24, lean: a => 0.35 + (a.kids ? 0.6 : 0) + (a.mate ? 0.15 : 0) + w(a, "raise_family") * 0.4 - (a.needs.food < 40 ? 0.35 : 0),
      why: "I can wait a day. A chick cannot wait a day.", pro: "Mine would have stood at the back. They are small.", con: "If I fall over in the water, who feeds the chick then?" },
    { id: "catch", name: "The small-catch law", text: "When the water is thin, take one fish and no more.", sore: () => W.thin / 16, lean: a => 0.3 + (has(a, "count") ? 0.4 : 0) - w(a, "fish") * 0.4 + (a.needs.food > 60 ? 0.2 : -0.2),
      why: "I counted. We take them faster than they come.", pro: "The small ones are next year. Leave next year alone.", con: "One fish is half a dinner." },
    { id: "far", name: "The far-water law", text: "The strong fish at Glacier Bay. The home water is for the old and the young.", need: () => agents.some(a => a.skills.has("rafting") && a.memory.some(m => m.text.includes("Glacier Bay"))), sore: () => W.thin / 22, lean: a => 0.3 + w(a, "explore") * 0.6 + (a.skills.has("rafting") ? 0.2 : -0.1) + (S.ageOf(a) > 25 ? 0.4 : 0),
      why: "There is a green sea under the ice wall and nobody is in it.", pro: "I have been there. It is far, and it is full.", con: "Things fall off that ice. I have heard it." },
    { id: "watch", name: "The watch law", text: "Somebody always stands watch.", sore: () => W.killed * 0.7 + W.theft * 0.35, lean: a => 0.4 + w(a, "protect") * 0.6 + Math.min(0.5, (a.losses || 0) * 0.12) - w(a, "play") * 0.3,
      why: "Nobody was looking. That is all that happened. Nobody was looking.", pro: "I will take the first night.", con: "I would rather sleep and be fast." },
    { id: "eggs", name: "The egg law", text: "Whoever keeps an egg is fed by the rest.", need: () => !!larder(), sore: () => W.cold * 0.7 + (agents.length > 9 && agents.filter(a => !adult(a)).length < 2 ? 0.7 : 0) + S.eggs.length * 0.15, lean: a => 0.35 + (a.mate ? 0.45 : 0) + (S.eggOf(a) ? 0.8 : 0) + w(a, "raise_family") * 0.4,
      why: "Fewer of us stand here every winter. An egg goes cold when somebody has to go and eat.", pro: "I left ours for one hour.", con: "It is their egg. I did not lay it." },
  ];
  soc.LAWS = LAWS; soc.law = law;
  ext.oneFish = () => law("catch") && S.sea.fish / S.sea.cap < 0.6;
  ext.farShare = a => law("far") && a.hp > 70 && a.skills.has("rafting") ? 0.6 : 0.42;
  ext.stored = () => C.store;

  // ---------- the council ----------
  const standing = a => { let s = 0, n = 0; for (const b of agents) if (b !== a && b.rel[a.name]) { s += b.rel[a.name].aff; n++; } return (n ? s / n : 0) + Math.min(0.2, (a.works || 0) * 0.01) + (a.firsts || 0) * 0.04 + (a.stage || 0) * 0.02 + (a.gave || 0) * 0.004; };
  soc.standing = standing;
  const fit = a => adult(a) && !a.dead && home(a) && Math.hypot(a.x - S.places.colony[0], a.y - S.places.colony[1]) < 45 && a.needs.food > 18 && !a.flee && a.goal !== "fight" && !a.cursed;
  function wanted(floor) {
    let best = null, bs = floor; for (const l of LAWS) { if (law(l.id) || (l.need && !l.need()) || clock.min - (soc.tried[l.id] || -1e9) < DAY * 4) continue; const s = l.sore(); if (s >= bs) { bs = s; best = l; } } return best;
  }
  function callCouncil(force) {
    const site = C.sites.circle; if (soc.council || !site || !C.built.includes("circle") || S.god.madness || (window.FrostAges && window.FrostAges.crew) || (C.gather && clock.min < C.gather.until)) return false;
    const h = S.hourOf(clock.min), since = clock.min - soc.lastCouncil; if (!force && (h < 8.5 || h > 13 || since < DAY * 2 || S.weather.kind === "blizzard")) return false;
    const crowd = agents.filter(fit); if (crowd.length < 5) return false; const l = wanted(force ? -1 : since > DAY * 5 ? 0.5 : 1); if (!l) return false;
    const lead = crowd.slice().sort((a, b) => standing(b) - standing(a))[0], was = soc.speaker; soc.speaker = lead.name; soc.lastCouncil = clock.min;
    if (was !== lead.name) { S.feed({ kind: "civ", who: lead.name, text: was ? `The colony listens to ${lead.name} now.` : `Nobody chose ${lead.name}. Everyone just looks at ${lead.name} when something is wrong.` }); if (!was) C.note(`They began to listen to ${lead.name}.`); }
    soc.council = { law: l.id, by: lead.name, x: site[0], y: site[1], from: clock.min, next: 0, i: -1, yes: [], no: [] }; C.gather = { x: site[0], y: site[1], until: clock.min + 560, who: null, council: true };
    S.feed({ kind: "civ", who: lead.name, text: `${lead.name} calls everyone to the First Circle.` });
    for (const a of crowd) { if (a.convo && !a.convo.pending) S.endConversation(a.convo); if (!a.convo && !(a.step && (a.step.id === "brood" || a.step.id === "eatFish" || a.step.id === "eatStore"))) { a.goal = null; a.plan = []; a.step = null; a.path = []; } }
    return true;
  }
  soc.call = () => callCouncil(true);
  ext.quiet = a => !!soc.council && !!a.step && a.step.id === "vigil" && !!a.step.center && !!a.step.center.council; // nobody chats on the way or while somebody speaks
  const there = () => agents.filter(a => a.step && a.step.id === "vigil" && a.step.phase === "do" && a.step.center && a.step.center.council);
  function close(c) {
    soc.council = null; if (C.gather && C.gather.council) C.gather = null;
    for (const a of agents) if (a.step && a.step.id === "vigil" && a.step.center && a.step.center.council) { if (a.step.phase === "do") a.step.left = 0; else { a.goal = null; a.plan = []; a.step = null; a.path = []; } }
  }
  const BEAT = 16; // minutes of island time for one thing said: four seconds at normal speed
  function sitting() {
    const c = soc.council; if (!c) return; const l = LAWS.find(q => q.id === c.law), lead = S.byName(c.by), v = there(), beat = f => now() + BEAT * (f || 1) / 4 / Math.max(1, clock.speed) * 1000;
    const talk = (a, t) => { S.say(a, t, Math.max(1.2, BEAT / 4 / Math.max(1, clock.speed))); S.feed({ kind: "council", who: a.name, text: t }); };
    if (S.god.madness || !lead || lead.dead) { S.feed({ kind: "civ", text: "The council breaks up." }); return close(c); }
    if (c.i < 0) { // they are still coming
      const all = agents.filter(fit).length, late = clock.min - c.from; if (v.includes(lead) && (v.length >= all * 0.62 && late > 40 || late > 150 && v.length >= Math.max(4, all * 0.3))) { c.i = 0; c.next = 0; c.v = v.map(a => a.name); C.gather.until = clock.min + 300; }
      else if (late > 270) { S.feed({ kind: "civ", text: "Too few of them came. They will talk about it another day." }); soc.lastCouncil = clock.min - DAY * 1.2; close(c); } return;
    }
    if (now() < c.next) return;
    const lean = a => l.lean(a) + ((a.rel[c.by] || {}).aff || 0) * 0.25 - 0.45, order = v.filter(a => a !== lead).sort((a, b) => lean(b) - lean(a)); c.next = beat();
    if (c.i === 0) talk(lead, l.why);
    else if (c.i === 1) { const a = order[0]; if (a) { c.pro = a.name; talk(a, l.pro); } }
    else if (c.i === 2) { const a = order[order.length - 1]; if (a && a.name !== c.pro) { c.con = a.name; talk(a, l.con); } }
    else if (c.i === 3) talk(lead, l.text + " Who is for it?");
    else if (c.i === 4) {
      for (const a of v) { const yes = a === lead || a.name === c.pro || (a.name !== c.con && lean(a) + (rnd() - 0.5) * 0.35 > 0); (yes ? c.yes : c.no).push(a.name); if (yes) S.pose(a, "ayes", c.next = beat(1.4)); }
      c.next = beat(1.4);
    } else if (c.i === 5) {
      const pass = c.yes.length > c.no.length, vote = `${c.yes.length} to ${c.no.length}`, first = !soc.laws.length; soc.tried[l.id] = clock.min;
      if (pass) { soc.laws.push({ id: l.id, day: S.dayOf(clock.min), yes: c.yes.length, no: c.no.length, by: c.by }); S.feed({ kind: "civ", who: c.by, text: `${first ? "The colony makes its first law" : "The colony makes a law"}, ${vote}: "${l.text}"` }); C.note(`${l.name}, ${vote}: "${l.text}"`); S.say(lead, "Then that is what we do.", 4); }
      else { S.feed({ kind: "civ", who: c.by, text: `They vote it down, ${c.no.length} to ${c.yes.length}. It was: "${l.text}"` }); C.note(`They voted down ${l.name.toLowerCase().replace(/^the /, "the ")}, ${c.no.length} to ${c.yes.length}.`); S.say(lead, "Then we do not. I will remember who said so.", 4); }
      for (const a of v) { const y = c.yes.includes(a.name); remember(a, pass ? `We made a law in the Circle. ${l.text} I was ${y ? "for" : "against"} it.` : `We voted in the Circle and it was no. I was ${y ? "for" : "against"} it.`, 8, ["law", "colony", c.by.toLowerCase()], { fid: "law:" + l.id + S.dayOf(clock.min) }); a.needs.social = clamp(a.needs.social + 30); if (a !== lead && a.rel[c.by]) a.rel[c.by].aff = clamp(a.rel[c.by].aff + (y ? 0.04 : -0.06), -1, 1); if (a !== lead && lead.rel[a.name]) lead.rel[a.name].aff = clamp(lead.rel[a.name].aff + (y ? 0.03 : -0.05), -1, 1); }
      W[{ store: "hungry", chicks: "hungry", catch: "thin", far: "thin", watch: "killed", eggs: "cold" }[l.id]] *= 0.4;
    } else return close(c);
    c.i++;
  }

  // ---------- the journal ----------
  const WEIGHT = [[/dies: /, 6], [/makes (its first|a) law|vote it down/, 6], [/is finished\.|begins\.$/, 5], [/discovers /, 4], [/hatches!|dead penguin/, 4], [/first to/, 4], [/become a pair|went cold|lays .* beside the nests/, 3], [/have an egg|Orca|swims ashore|bell|has dropped|calls everyone/, 2], [/./, 1]];
  S.onFeed(e => { if (!["life", "death", "civ", "idea", "event", "god"].includes(e.kind) || !e.text) return; const t = String(e.text); if (soc.jots.some(j => j.t === t)) return; soc.jots.push({ t: t.slice(0, 190), k: e.kind, w: WEIGHT.find(q => q[0].test(t))[1] }); if (soc.jots.length > 90) soc.jots.splice(soc.jots.findIndex(j => j.w === 1) + 1 || 1, 1); });
  const keeper = () => agents.find(a => a.scholar) || agents.find(adult) || agents[0];
  const list = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1], num = n => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] || String(n);
  const SKY = { clear: ["Clear, and the shadows were long.", "Sun all day. It does not warm anything, but it is polite.", "Blue sky. Everyone's feathers looked new.", "You could see all four islands from the ridge."], overcast: ["A grey lid on everything.", "Low cloud. The mountain was not there today.", "Grey sea, grey sky, and us in between.", "No sun and no wind. The sea sounded close."], fog: ["Fog. I wrote this down by feel.", "Fog until late. We found each other by shouting.", "Fog. I walked into Kesk's favourite rock and said sorry to it."], snow: ["Snow, small and steady.", "It snowed, and nobody mentioned it.", "New snow. Every one of us left a line in it.", "Snow on the keys again."], blizzard: ["Blizzard. The door is a wall now.", "The wind took the day. We gave it up without a fight.", "Wind and white. I counted by touching."], sleet: ["Sleet, which is rain that has changed its mind.", "Wet from the side all day.", "Sleet. The lamps hissed."] };
  const END = [() => C.store > 25 && `There are ${C.store} fish in the store. I went and looked at them twice.`, () => C.store > 0 && C.store < 6 && soc.laws.length && `The store is down to ${num(C.store)}.`, () => W.thin > 8 && "The water is thin again.", () => S.eggs.length > 1 && `${S.eggs.length} eggs tonight, and someone awake beside each of them.`, () => agents.length > 25 && `I counted ${agents.length} of us before dark. It takes a while now.`, () => agents.length < 9 && `There are ${num(agents.length)} of us. I can say all the names in one breath.`, () => C.awake && "The light above is still there. I waved. I don't know why.", () => "Nothing else, or nothing I saw.", () => "The computer hums. That is all for today.", () => "I looked at the sea for a while before writing this.", () => "Somebody is humming outside. I will go and see who.", () => soc.speaker && S.byName(soc.speaker) && soc.speaker !== keeper().name && `${soc.speaker} came in to ask what I was writing. "You," I said.`, () => "My feet are cold. Goodnight."];
  let ended = [], skyAt = "";
  // Put together here when Claude is not writing it. Every sentence is about something that happened that day.
  function plain(jots) {
    const sky = pick((SKY[S.weather.kind] || SKY.overcast).filter(t => t !== skyAt)), out = [], dead = jots.filter(j => / dies: /.test(j.t)), born = jots.filter(j => /hatches!/.test(j.t)), rest = jots.filter(j => !dead.includes(j) && !born.includes(j) && j.w > 1).sort((a, b) => b.w - a.w);
    if (rnd() < 0.55 || dead.length + born.length + rest.length < 2) { out.push(skyAt = sky); }
    if (dead.length === 1) out.push(dead[0].t.replace(/ \d+ remain\.$/, "").replace(/^(\S.*?) dies: (.*?), aged (.*?)\.?$/, (_, n, c, a) => `${n} died today, ${c === "old age" ? "of old age" : c}, at ${a}.`)); else if (dead.length) out.push(`We lost ${list(dead.slice(0, 5).map(j => j.t.split(" dies: ")[0]))}${dead.length > 5 ? ` and ${num(dead.length - 5)} more` : ""}.`);
    if (born.length) out.push(`${list(born.map(j => j.t.split(" hatches!")[0]))} hatched.`);
    for (const j of rest.slice(0, dead.length + born.length ? 1 : 2)) out.push(j.t);
    if (out.length < 2) { const j = jots.filter(q => q.w === 1 && q.k !== "god"); if (j.length) out.push(pick(j).t); }
    const ends = END.map((f, i) => [i, f()]).filter(e => e[1] && !ended.includes(e[0])), e = ends.find(q => q[0] < 7 && rnd() < 0.6) || pick(ends); if (e) { ended = ended.concat(e[0]).slice(-5); out.push(e[1]); } return out.join(" ");
  }
  function prompt(a, d, jots) {
    const best = jots.slice().sort((x, y) => y.w - x.w).slice(0, 10), facts = jots.filter(j => best.includes(j)).map(j => "- " + j.t).join("\n"), prev = soc.days[soc.days.length - 1];
    return `You are ${a.name}, a gentoo penguin in Frostholm, a simulated sub-Antarctic island. You keep the island's journal on an old computer in an abandoned station. Voice: ${a.persona.voice}. It is the evening of day ${d}. Weather: ${S.weather.kind}. ${agents.length} named penguins live here, ${S.eggs.length} eggs, ${C.store} fish in the shared store. ${soc.laws.length ? "Laws the colony has made: " + soc.laws.map(l => LAWS.find(q => q.id === l.id).text).join(" ") : "There are no laws yet."}

What happened today, in order:
${facts || "- Nothing much."}
${prev ? `\nYesterday you wrote: "${prev.text}"\n` : ""}
Write today's entry: 2 to 4 sentences, under 80 words, first person, dry, plain and specific. Use only what is listed above; do not invent events or names. If somebody died, say so simply. No emoji, no headings, do not start with the weather every time.
Reply with JSON only: {"entry":"..."}`;
  }
  function enter(d, a, text, src) { soc.days = soc.days.filter(q => q.d !== d); soc.days.push({ d, text: String(text).slice(0, 520), by: a.name, src }); if (soc.days.length > 40) soc.days.shift(); remember(a, `I wrote down day ${d}.`, 3, ["writing", "computer"]); S.feed({ kind: "journal", who: a.name, text: String(text).slice(0, 520), source: src }); }
  let askedAt = -1e12;
  function evening() {
    const h = S.hourOf(clock.min), d = S.dayOf(clock.min) - (h < 5 ? 1 : 0); if ((h >= 5 && h < 21) || soc.wrote >= d || !agents.length) return; const M = S.Minds, a = keeper(), jots = soc.jots;
    if (M.enabled && M.sample && M.calls < M.budget + 20 && Date.now() - askedAt > 75000 && !(typeof document !== "undefined" && document.hidden)) { // a page of its own reserve, but at high speed not every day
      if (M.busy || Date.now() < M.backoffUntil) { if (h >= 21 && h < 23) return; } // Claude is busy with somebody else: wait a little
      else { soc.wrote = d; askedAt = Date.now(); soc.jots = []; const back = plain(jots); M.ask(prompt(a, d, jots), "quick").then(r => { const t = r && typeof r.entry === "string" && r.entry.trim(); enter(d, a, t || back, t ? "claude" : "local"); }); return; }
    }
    soc.wrote = d; soc.jots = []; enter(d, a, plain(jots), "local");
  }

  // ---------- into the simulation ----------
  const was = { scores: ext.scores, begin: ext.begin, finish: ext.finish, world: ext.world, update: ext.update, died: ext.died };
  ext.scores = (a, s, night) => {
    was.scores(a, s, night); const n = a.needs, g = C.gather;
    if (g && g.council && s.vigil) s.vigil = a.name === (soc.council || {}).by ? 3.4 : 2.7;
    const some = a.inv.fish > 0 || S.stock(a.x) > 0.45; s.store_fish = gives(a) && some && home(a) && n.food > 45 && n.energy > 30 && C.store < cap() ? 0.75 + 0.85 * (1 - C.store / cap()) + (law("store") ? 0.35 : 0) + (a.inv.fish > 1 ? 0.3 : 0) - (night ? 0.6 : 0) : 0;
    if (law("watch") && s.protect > 0 && !agents.some(b => b !== a && b.step && b.step.id === "guard")) s.protect += 0.7;
  };
  ext.begin = (a, st, go) => {
    if (st.id === "stock") { const l = larder(); st.dur = 10; st.anim = "give"; if (l) return go(l, true); const p = cacheSpot(); return !!p && go(p, true); }
    if (st.id === "eatStore") { const l = larder(); st.dur = 9; st.anim = "eat"; return !!l && go(l, true); }
    if (st.id === "vigil" && C.gather && C.gather.council) {
      const c = C.gather; st.center = c; st.dur = 500; st.anim = "attend"; if (soc.council && a.name === soc.council.by) return go([c.x, c.y]);
      for (let i = 0; i < 40; i++) { const r = rnd() * 6.283, d = 1.6 + rnd() * (1 + i * 0.08), x = Math.round(c.x + Math.cos(r) * d), y = Math.round(c.y + Math.sin(r) * d); if ((x !== c.x || y !== c.y) && S.passable(x, y) && !S.isWater(x, y) && !agents.some(b => b !== a && b.step && b.step.id === "vigil" && b.step.target && b.step.target[0] === x && b.step.target[1] === y)) return go([x, y]); }
      return false;
    }
    return was.begin(a, st, go);
  };
  ext.finish = (a, st) => { if (st.id === "stock") lay(a); else if (st.id === "eatStore") dine(a); else was.finish(a, st); };
  ext.world = () => `${was.world()} ${larder() ? `The shared store holds ${C.store} of ${cap()} fish.` : ""} ${soc.laws.length ? "Laws they voted for: " + soc.laws.map(l => LAWS.find(q => q.id === l.id).text).join(" ") : ""}${soc.speaker && S.byName(soc.speaker) ? ` They listen to ${soc.speaker}.` : ""}`;
  ext.died = (a, cause) => { was.died(a, cause); if (/seal|orca|skua/.test(cause)) W.killed++; if (/starv/.test(cause)) W.hungry += 6; };
  S.onFeed(e => { if (e.kind === "death" && /went cold/.test(e.text)) W.cold++; });
  let hour = clock.min;
  ext.update = (dm, dtSec) => {
    was.update(dm, dtSec); sitting(); if (clock.min - hour < 60 && clock.min >= hour) return; hour = clock.min;
    W.hungry += agents.filter(a => a.needs.food < 16).length * 0.5; if (S.sea.fish / S.sea.cap < 0.5) W.thin++; for (const k in W) W[k] *= 0.985;
    const l = larder(); moveIn(); if (l && C.store > 6 && S.predators.some(p => p.type === "skua") && rnd() < (law("watch") ? 0.012 : 0.04) && !agents.some(a => Math.hypot(a.x - l[0], a.y - l[1]) < 7)) { const n = Math.min(C.store, 1 + Math.floor(rnd() * 3)); C.store -= n; W.theft++; S.feed({ kind: "event", text: `A skua takes ${n === 1 ? "a fish" : n + " fish"} from the store. Nobody was looking.` }); }
    if (!soc.council) callCouncil(); evening();
  };

  // ---------- ties, for the panel ----------
  // Pairs and parents for everyone; likes and dislikes only for one penguin, or nobody could read it.
  soc.ties = who => {
    const A = agents, out = []; for (const a of A) { if (a.mate && a.name < a.mate && S.byName(a.mate)) out.push({ a: a.name, b: a.mate, k: "pair" }); for (const p of a.parents) if (A.some(b => b.name === p)) out.push({ a: p, b: a.name, k: "kin" }); }
    if (who && who.rel) for (const [n, r] of Object.entries(who.rel).filter(([n]) => A.some(b => b.name === n) && !out.some(t => (t.a === who.name && t.b === n) || (t.b === who.name && t.a === n))).sort((x, y) => y[1].aff - x[1].aff)) { if (r.aff > 0.5 && out.filter(t => t.k === "fond").length < 6) out.push({ a: who.name, b: n, k: "fond" }); else if (r.aff < 0) out.push({ a: who.name, b: n, k: "wary" }); }
    return out;
  };
  // Families: a pair or a lone parent with the children still alive, then everybody else.
  soc.families = () => {
    const left = new Set(agents.map(a => a.name)), out = []; for (const a of agents.slice().sort((x, y) => S.ageOf(y) - S.ageOf(x))) { if (!left.has(a.name)) continue; const m = a.mate && S.byName(a.mate), heads = m && !m.dead ? [a, m] : [a], kids = agents.filter(b => !heads.includes(b) && b.parents.some(p => heads.some(h => h.name === p))); if (heads.length < 2 && !kids.length) continue; heads.forEach(h => left.delete(h.name)); kids.forEach(k => { if (!k.mate) left.delete(k.name); }); out.push({ heads, kids, egg: S.eggs.some(e => e.parents.some(p => heads.some(h => h.name === p))) }); }
    return { families: out, alone: agents.filter(a => left.has(a.name)) };
  };

  // ---------- saving ----------
  soc.pack = () => ({ laws: soc.laws, speaker: soc.speaker, days: soc.days.slice(-30), lastCouncil: Math.round(soc.lastCouncil), tried: soc.tried, woes: Object.fromEntries(Object.entries(W).map(([k, v]) => [k, +v.toFixed(2)])), jots: soc.jots.slice(-30), last: soc.last, wrote: soc.wrote, stored: soc.stored });
  soc.unpack = o => { spot = null; looked = -1e9; hour = clock.min; soc.council = null; if (C.gather && C.gather.council) C.gather = null; o = o || {}; Object.assign(soc, { laws: (o.laws || []).filter(l => LAWS.some(q => q.id === l.id)), speaker: o.speaker || null, days: o.days || [], lastCouncil: o.lastCouncil === undefined ? -1e9 : o.lastCouncil, tried: o.tried || {}, jots: o.jots || [], last: o.last || null, wrote: o.wrote === undefined ? S.dayOf(clock.min) - 1 : o.wrote, stored: o.stored || 0 }); for (const k in W) W[k] = (o.woes || {})[k] || 0; };
  soc.wrote = S.dayOf(clock.min) - 1;
})();
