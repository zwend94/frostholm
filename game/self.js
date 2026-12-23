/* Frostholm: what a penguin knows about itself (window.FrostSelf).
 * Beside the network that talks (brain.js) there are four small ones. All penguins are born with the same four (self_base.js), and they stay as they are.
 * What is a penguin's own is what it has lived: a code of 8 numbers for its character, which it learns from its own choices (on lives the networks
 * had never seen, a penguin starts at 60% right about itself and gets to 70%; with somebody else's code it is 53%), its sense of doubt, how its body
 * changes, and what it has seen each of the others do. Retraining whole networks on one short life was tried first:
 * even done gently it added two points in a hundred to the first network and nothing to the others.
 *   self      what will I do next?         told from its code and what it can feel, see or remember itself.   checked against: always saying its commonest choice.
 *   body      what will that do to me?     predicts the change in its needs; used when it decides.   checked against: the average result of that choice so far.
 *   others    what will that one do next?  told from what it has seen that one do; used to go fishing together.         checked against: the commonest choice of that penguin.
 *   focus     what will be on my mind next?                                                          checked against: what usually follows.
 * and one unit, doubt, that learns when its guess about itself is about to be wrong.
 * One thing at a time wins its mind (`attend`), and what wins reaches everything else: what it wants, says, and keeps.
 * Asleep, it goes through the day again, or works out something it has never tried and may try it the next day (`dream`).
 * Every score here is taken before the network learns the answer. Nothing in here is conscious: these are abilities, and they are measured.
 * Switches for the tests: FrostSelf.off = { self, body, others, focus, doubt, dream, attend }. */
(function (root) {
  "use strict";
  const S = root.FrostSim, C = root.FrostCiv, B = root.FrostBrain; if (!S || !C || !B) return;
  const { ext, clock, agents, clamp, dist, remember, byName } = S, now = () => performance.now(), HOUR = 60, DAY = 1440;
  const GOALS = S.GOALS, off = {}, NG = GOALS.length, NEEDS = ["food", "energy", "warmth", "social", "fun"], GI = Object.fromEntries(GOALS.map((g, i) => [g, i]));
  let sd = 20261222; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; }; // its own dice, so the island's stay as they were

  // ---------- a small network: one tanh layer, then a choice (softmax) or numbers ----------
  class Net {
    constructor(ni, nh, no, w) { this.ni = ni; this.nh = nh; this.no = no; this.w = w || new Float32Array(nh * (ni + 1) + no * (nh + 1)); if (!w) { let s = ni * 7919 + nh * 104729 + no; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 - 0.5; }; for (let i = 0; i < this.w.length; i++) this.w[i] = r() * (i < nh * (ni + 1) ? 0.5 : 0.1); } this.h = new Float32Array(nh); this.o = new Float32Array(no); } // all are born with the same weights, so averages of them make sense
    run(x, soft) {
      const { ni, nh, no, w, h, o } = this; let k = 0; for (let j = 0; j < nh; j++) { let s = w[k + ni]; for (let i = 0; i < ni; i++) if (x[i]) s += w[k + i] * x[i]; h[j] = Math.tanh(s); k += ni + 1; }
      let mx = -1e9; for (let v = 0; v < no; v++) { let s = w[k + nh]; for (let j = 0; j < nh; j++) s += w[k + j] * h[j]; o[v] = s; if (s > mx) mx = s; k += nh + 1; }
      if (soft) { let z = 0; for (let v = 0; v < no; v++) z += o[v] = Math.exp(o[v] - mx); for (let v = 0; v < no; v++) o[v] /= z; } return o;
    }
  }
  // The weights they are born with (self_base.js, made by tools/train_self.js from other penguins' lives). Small whole numbers, one scale per layer.
  const b64 = u => { let t = ""; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(t); }, unb64 = t => { const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Int8Array(u.buffer); };
  function pack(n, ref) { const cut = n.nh * (n.ni + 1), q = new Int8Array(n.w.length), sc = []; for (const [a, b] of [[0, cut], [cut, q.length]]) { let m = 1e-6; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(n.w[i] - (ref ? ref.w[i] : 0))); sc.push(+(m / 127).toPrecision(5)); for (let i = a; i < b; i++) q[i] = Math.round((n.w[i] - (ref ? ref.w[i] : 0)) / m * 127); } return { s: sc, q: b64(new Uint8Array(q.buffer)) }; }
  function unpack(p, d, ref) { const n = new Net(...d), q = unb64(p.q), cut = d[1] * (d[0] + 1); if (q.length !== n.w.length) return null; for (let i = 0; i < q.length; i++) n.w[i] = q[i] * p.s[i < cut ? 0 : 1] + (ref ? ref.w[i] : 0); return n; }
  const top = p => { let b = 0; for (let i = 1; i < p.length; i++) if (p[i] > p[b]) b = i; return b; };
  // Hits against a plain guess, over about the last 120 tries; both are kept as sums that fade.
  const tally = () => ({ n: 0, w: 0, hit: 0, base: 0 });
  function mark(t, hit, base) { const f = 1 - 1 / 120; t.n++; t.w = t.w * f + 1; t.hit = t.hit * f + hit; t.base = t.base * f + base; }
  const rate = t => t.w ? t.hit / t.w : 0, plain = t => t.w ? t.base / t.w : 0;

  // ---------- what it can feel, see and remember ----------
  const KINDS = ["body", "fear", "someone", "loss", "memory", "wonder", "surprise", "watcher", "voice", "work", "egg"], NK = KINDS.length, KI = Object.fromEntries(KINDS.map((k, i) => [k, i]));
  const CODE = 8, FELT = [5, 6, 3, 8, NG, NG, 7, NK].reduce((a, b) => a + b), SELF = FELT + CODE, BODY = 5 + 4 + 5 + NG, SEEN = 8 + 5 + NG * 2 + 3, OUT = 7;
  const since = (a, g, span) => Math.min(1, (clock.min - (a.lastDid[g] || clock.min - span)) / span), rough = () => S.weather.kind === "blizzard" ? 1 : S.weather.kind === "sleet" ? 0.5 : 0, clear = () => ["fog", "overcast", "snow", "sleet", "blizzard"].includes(S.weather.kind) ? 0 : 1;
  const NOVEL = ["explore", "gather_pebbles", "play", "build", "use_computer", "tend_nest", "stargaze"];
  function feel(a) {
    const x = new Float32Array(FELT), h = S.hourOf(clock.min), q = h / 24 * Math.PI * 2, me = a.me; let i = 0, low = 100;
    for (const k of NEEDS) { x[i++] = a.needs[k] / 50 - 1; low = Math.min(low, a.needs[k]); }
    x[i++] = a.hp / 50 - 1; x[i++] = 1 - low / 50; x[i++] = Math.sin(q); x[i++] = Math.cos(q); x[i++] = S.isNight(clock.min) ? 1 : 0; x[i++] = h >= 22.5 || h < 4.5 ? 1 : 0;
    x[i++] = rough(); x[i++] = clear(); x[i++] = a.swimming ? 1 : 0;
    x[i++] = Math.min(3, a.inv.fish) / 3; x[i++] = a.inv.pebble > 0 ? 1 : 0; x[i++] = Math.min(6, a.inv.stone) / 6; x[i++] = S.eggOf(a) ? 1 : 0; x[i++] = a.mate ? 1 : 0; x[i++] = S.isChick(a) ? 1 : 0; x[i++] = Math.min(1, (a.inv.stone >= 3 ? 1 : 0)); x[i++] = C.gather && clock.min < C.gather.until ? 1 : 0;
    if (a.goal in GI) x[i + GI[a.goal]] = 1; i += NG;
    for (const it of a.intentions) if (it.until > clock.min && it.goal in GI) x[i + GI[it.goal]] = Math.max(x[i + GI[it.goal]], it.weight); i += NG;
    for (const g of NOVEL) x[i++] = since(a, g, DAY);
    if (me && me.on && !off.attend) x[i + KI[me.on.kind]] = 1;
    return x;
  }
  function bodyOf(a, g) {
    const x = new Float32Array(BODY), h = S.hourOf(clock.min) / 24 * Math.PI * 2; let i = 0; for (const k of NEEDS) x[i++] = a.needs[k] / 50 - 1;
    x[i++] = Math.sin(h); x[i++] = Math.cos(h); x[i++] = S.isNight(clock.min) ? 1 : 0; x[i++] = rough(); x[i++] = Math.min(3, a.inv.fish) / 3; x[i++] = a.swimming ? 1 : 0; x[i++] = S.isChick(a) ? 1 : 0; x[i++] = a.inv.pebble > 0 ? 1 : 0; x[i++] = a.inv.stone >= 3 ? 1 : 0;
    if (g !== undefined) x[i + g] = 1; return x;
  }
  // What it can see of another penguin: never the other's needs, only how it looks and what it has been seen doing.
  function sight(a, b) {
    const x = new Float32Array(SEEN), h = S.hourOf(clock.min), q = h / 24 * Math.PI * 2, k = a.me.seen[b.name]; let i = 0;
    x[i++] = Math.sin(q); x[i++] = Math.cos(q); x[i++] = S.isNight(clock.min) ? 1 : 0; x[i++] = h >= 22.5 || h < 4.5 ? 1 : 0; x[i++] = rough(); x[i++] = clear(); x[i++] = C.gather && clock.min < C.gather.until ? 1 : 0; x[i++] = b.swimming ? 1 : 0;
    x[i++] = Math.min(3, b.inv.fish) / 3; x[i++] = b.inv.pebble > 0 ? 1 : 0; x[i++] = b.inv.stone >= 3 ? 1 : 0; x[i++] = S.isChick(b) ? 1 : 0; x[i++] = S.eggOf(b) ? 1 : 0;
    if (b.goal in GI) x[i + GI[b.goal]] = 1; i += NG;
    if (k) for (let g = 0; g < NG; g++) x[i + g] = k.c[g] / (k.n + 2); i += NG;
    for (const g of ["eat", "rest", "fish"]) x[i++] = k && k.at[g] ? Math.min(1, (clock.min - k.at[g]) / 900) : 0.7;
    return x;
  }

  // ---------- one mind ----------
  const DIMS = { self: [SELF, 22, NG], body: [BODY, 18, OUT], others: [SEEN, 18, NG], focus: [FELT, 14, NK] }, BASE = {}, ANY = Float32Array.from((root.FROST_SELF && root.FROST_SELF.code) || new Array(CODE).fill(0)); // ANY: the code of no penguin in particular
  for (const k in DIMS) BASE[k] = (root.FROST_SELF && root.FROST_SELF[k] && unpack(root.FROST_SELF[k], DIMS[k])) || new Net(...DIMS[k]);
  const KEEP = 260; // moments it can go through again
  function fresh(p, q) {
    return { code: p ? p.code.map((v, i) => (v + (q || p).code[i]) / 2 + (rnd() - 0.5) * 0.1) : ANY.slice(), doubt: p ? p.doubt.slice() : [0, 1.5, 1, -1, 0],
      did: new Float32Array(NG), mean: Array.from({ length: NG }, () => ({ n: 0, m: new Float32Array(OUT) })), next: Array.from({ length: NK }, () => new Float32Array(NK)), seen: {},
      t: { kin: tally(), other: tally(), self: tally(), body: tally(), others: tally(), focus: tally() }, sure: [], past: [], tried: new Set(), on: null, tired: new Float32Array(NK), dream: null, guess: null, run: null, sleptAt: -1e9, touched: 0, own: 0, rates: {}, last: null, hint: null };
  }
  const mindOf = a => a.me || (a.me = fresh());
  const cv = new Float32Array(SELF), think = (x, code) => { cv.set(x); cv.set(code, FELT); return BASE.self.run(cv, true); }; // one network, one character at a time
  // One step of learning who it is: only the eight numbers move, never the network, and they are drawn gently back towards anybody's.
  function know(me, x, y, lr) { const { ni, nh, no, w, h } = BASE.self, o = think(x, me.code); let k = nh * (ni + 1); const g = new Float32Array(nh), c = new Float32Array(CODE); for (let v = 0; v < no; v++) { const e = o[v] - (v === y ? 1 : 0); for (let j = 0; j < nh; j++) g[j] += e * w[k + j]; k += nh + 1; }
    k = 0; for (let j = 0; j < nh; j++) { const e = g[j] * (1 - h[j] * h[j]); for (let i = 0; i < CODE; i++) c[i] += e * w[k + FELT + i]; k += ni + 1; } for (let i = 0; i < CODE; i++) me.code[i] -= lr * (c[i] + 0.05 * (me.code[i] - ANY[i])); }

  // How sure is it of its own guess? One unit looks at the shape of the guess and at how it has been doing.
  const doubtIn = (p, me) => { let a = 0, b = 0, e = 0; for (const v of p) { if (v > a) { b = a; a = v; } else if (v > b) b = v; if (v > 1e-6) e -= v * Math.log(v); } return [1, a, a - b, e / 3, rate(me.t.self)]; };
  const sig = z => 1 / (1 + Math.exp(-z)), sureOf = (me, f) => sig(f.reduce((s, v, i) => s + v * me.doubt[i], 0));
  // The chance that a right guess felt surer than a wrong one: 0.5 is no insight at all, 1 is perfect.
  function insight(me) { const g = me.sure.filter(s => s[1]), b = me.sure.filter(s => !s[1]); if (g.length < 12 || b.length < 12) return 0.5; let w = 0; for (const x of g) for (const y of b) w += x[0] > y[0] ? 1 : x[0] === y[0] ? 0.5 : 0; return w / g.length / b.length; }

  // Before it decides: what do I think I will do?
  function foresee(a) {
    const me = mindOf(a), x = feel(a), p = Float32Array.from(think(x, me.code)), f = doubtIn(p, me);
    me.guess = { x, p, f, at: clock.min, top: top(p), sure: off.doubt ? 0.5 : sureOf(me, f) }; return me.guess;
  }
  // What would each choice do to me? Less hunger, cold and tiredness is better, and the worst lack counts most.
  const drive = v => { let s = 0; for (let i = 0; i < 5; i++) { const l = clamp(1 - v[i], 0, 1.2); s += l * l * (i < 3 ? 1.3 : 0.6); } return s; };
  function imagine(a, g) { const me = a.me, x = bodyOf(a, g), o = BASE.body.run(x); const v = NEEDS.map((k, i) => clamp(a.needs[k] / 100 + o[i] / 2, 0, 1)); return drive(NEEDS.map(k => a.needs[k] / 100)) - drive(v); }

  // After it has decided: was I right about myself? Then learn.
  function decided(a, g) {
    const me = mindOf(a), i = GI[g], q = me.guess; me.guess = null; ended(a); if (i === undefined) return;
    if (q && q.at === clock.min) {
      if (!me.willed) { const hit = q.top === i ? 1 : 0; mark(me.t.self, hit, top(me.did) === i ? 1 : 0); mark(me.t.kin, hit, top(think(q.x, ANY)) === i ? 1 : 0); if (api.probe) { const b = agents[(agents.indexOf(a) + 1) % agents.length]; if (b.me) mark(me.t.other, hit, top(think(q.x, b.me.code)) === i ? 1 : 0); } me.sure.push([q.sure, hit]); if (me.sure.length > 160) me.sure.shift(); const e = sureOf(me, q.f) - hit; q.f.forEach((v, k) => { me.doubt[k] -= 0.12 * e * v; }); a.selfAcc = rate(me.t.self); }
      me.did[i]++; me.past.push({ k: "self", x: q.x, y: i, t: clock.min }); if (!off.self) know(me, q.x, i, 0.03);
    }
    me.willed = false; me.run = { g: i, x: bodyOf(a, i), was: NEEDS.map(k => a.needs[k]), hp: a.hp, at: clock.min }; watched(a, i);
  }
  // The choice before this one is over: what did it do to me?
  function ended(a) {
    const me = a.me, r = me.run; me.run = null; if (!r || clock.min - r.at < 4) return;
    const y = NEEDS.map((k, i) => (a.needs[k] - r.was[i]) / 50); y.push((a.hp - r.hp) / 50, Math.min(2, Math.log1p((clock.min - r.at) / 60)));
    const m = me.mean[r.g], o = BASE.body.run(r.x); let en = 0, eb = 0; for (let i = 0; i < 5; i++) { en += Math.abs(o[i] - y[i]); eb += Math.abs((m.n ? m.m[i] : 0) - y[i]); }
    if (m.n > 2) { mark(me.t.body, en, eb); if (en > 1.3 && en > 2.2 * rate(me.t.body)) me.shock = { at: clock.min, g: r.g, by: en, better: NEEDS.reduce((s, k, i) => s + y[i] - o[i], 0) > 0 }; }
    m.n++; for (let i = 0; i < OUT; i++) m.m[i] += (y[i] - m.m[i]) / Math.min(40, m.n); me.tried.add(r.g + (r.x[7] ? "n" : "d"));
    me.past.push({ k: "body", x: r.x, y, t: clock.min, g: r.g, e: en });
    while (me.past.length > KEEP) me.past.shift();
  }

  // Those who stand near see it, and had their own idea of what it would do.
  function watched(b, i) {
    let n = 0; for (const a of agents) {
      if (a === b || !a.me || n >= 3 || S.asleep(a) || Math.abs(a.x - b.x) > 9 || dist(a, b) > 9) continue; n++; const me = a.me, k = me.seen[b.name] || (me.seen[b.name] = { n: 0, c: new Float32Array(NG), at: {} });
      const x = k.x && clock.min - k.xAt < 200 ? k.x : null; // what it saw before the other one chose
      if (x) { const p = BASE.others.run(x, true), g = top(p); if (k.n > 3) mark(me.t.others, g === i ? 1 : 0, top(k.c) === i ? 1 : 0); if (g === i && p[g] > 0.5) me.read = { who: b.name, g: i, at: clock.min }; me.past.push({ k: "others", x, y: i, t: clock.min }); }
      k.n++; k.c[i]++; k.at[GOALS[i]] = clock.min; k.x = null;
    }
  }
  function look(a) { for (const b of agents) { if (a === b || Math.abs(a.x - b.x) > 9 || dist(a, b) > 9) continue; const k = a.me.seen[b.name] || (a.me.seen[b.name] = { n: 0, c: new Float32Array(NG), at: {} }); k.x = sight(a, b); k.xAt = clock.min; } }
  const expects = (a, b) => { const k = a.me && a.me.seen[b.name]; if (!k || k.n < 6) return null; const p = BASE.others.run(sight(a, b), true), g = top(p); return { g: GOALS[g], p: p[g] }; };

  // ---------- one thing at a time ----------
  // Everything that wants its mind makes a bid. The strongest wins, and only that one reaches the rest of it. What has had its turn grows dull.
  const FEEL = { food: ["Hungry.", ["fish", "eat"], "i am hungry"], energy: ["Tired.", ["rest"], "i am tired"], warmth: ["Cold.", ["warm_up"], "the cold"], social: ["Alone.", ["socialize"], "where is"], fun: ["Restless.", ["play", "explore"], "i want to"] };
  const lately = (a, tag, span) => { for (let i = a.memory.length - 1; i >= 0 && i > a.memory.length - 40; i--) { const m = a.memory[i]; if (!m.core && clock.min - m.t < span && m.tags.includes(tag)) return m; } return null; };
  const VITAL = ["food", "energy", "warmth"];
  function bids(a) {
    const me = a.me, l = [], add = (kind, s, text, goals, seed, x) => l.push(Object.assign({ kind, s, text, goals, seed }, x)); let low = "food", mood = "social"; for (const k of VITAL) if (a.needs[k] < a.needs[low]) low = k; if (a.needs.fun < a.needs.social) mood = "fun";
    const lack = clamp((58 - a.needs[low]) / 58, 0, 1), dull = (1 - a.needs[mood] / 100) * 0.62; // hunger, cold and tiredness can drown out everything; being bored or alone is one voice among the others
    if (lack * 1.9 > dull) add("body", lack * 1.9, FEEL[low][0], FEEL[low][1], FEEL[low][2], { vital: true }); else add("body", dull, FEEL[mood][0], FEEL[mood][1], FEEL[mood][2]);
    let near = 9, beast = null; for (const p of S.predators) { const d = dist(p, a); if (d < near && !p.gone) { near = d; beast = p; } } const bad = lately(a, "danger", 360);
    if (beast) { const real = near < 4 || a.flee; add("fear", real ? 1.35 - near / 14 : 0.75 - near / 16, `The ${beast.type}.`, real ? ["protect", "socialize"] : [], "the " + beast.type, { vital: !!real }); } else if (bad) add("fear", 0.55 * (1 - (clock.min - bad.t) / 360), "What nearly happened.", ["protect", "socialize"], "the teeth", { m: bad });
    let f = null, fs = 0; for (const b of agents) if (b !== a && Math.abs(b.x - a.x) < 6 && dist(a, b) < 6) { const r = a.rel[b.name], v = (r ? r.aff : 0) + (a.mate === b.name ? 0.4 : 0) + (b.parents.includes(a.name) ? 0.4 : 0); if (v > fs) { fs = v; f = b; } }
    if (f) add("someone", 0.12 + fs * 0.35, `${f.name}, close by.`, ["socialize", "share_food"], f.name.toLowerCase(), { who: f.name });
    const gone = lately(a, "death", DAY * 3); if (gone) add("loss", 0.75 * (1 - (clock.min - gone.t) / (DAY * 3.2)), "The one who is not here.", ["stargaze", "vigil", "socialize"], "the one who", { m: gone });
    let best = null, bs = 0; for (let i = a.memory.length - 1; i >= 0 && i > a.memory.length - 30; i--) { const m = a.memory[i]; if (m.core || m.imp < 5 || clock.min - m.t > DAY * 2) continue; const v = m.imp / 14 * (1 - (clock.min - m.t) / (DAY * 2.4)); if (v > bs) { bs = v; best = m; } }
    if (best) add("memory", bs, best.text, ["explore", "socialize"], "i remember", { m: best });
    const q = me.sure.slice(-4), un = q.length ? 1 - q.reduce((x, y) => x + y[0], 0) / q.length : 0.5; add("wonder", un * 0.55, "What will I do? I do not know yet.", ["explore", "stargaze", "ask_wall"], "why");
    if (me.shock && clock.min - me.shock.at < 150) add("surprise", 0.95, me.shock.better ? "That went better than I thought." : "That is not what I thought would happen.", ["explore"], "i did not");
    if (me.touch && clock.min - me.touch < 240) add("watcher", 1.15, "Something touched me, and nobody was there.", ["stargaze", "vigil"], "who"); else if (C.eye && Math.hypot(C.eye.x - a.x, C.eye.y - a.y) < 9) add("watcher", 0.14 + 0.09 * (a.stage || 0) + (C.eye.target === a ? 0.12 : 0), "The eye. It is on me.", ["stargaze"], "you");
    const v = lately(a, "voice", 240); if (v) add("voice", 1.1 * (1 - (clock.min - v.t) / 260), "The voice.", ["stargaze"], "the voice", { m: v });
    if (a.goal === "work" || a.goal === "build") add("work", 0.45, "Stone on stone.", [a.goal], "one stone"); if (S.eggOf(a)) add("egg", 0.6, "The egg.", ["raise_family"], "the egg");
    return l;
  }
  function attend(a, dm) {
    const me = a.me; for (let k = 0; k < NK; k++) me.tired[k] *= Math.exp(-dm / 200); let win = null, ws = -1;
    for (const b of bids(a)) { const k = KI[b.kind], v = b.s * (1 - (b.vital ? Math.min(0.3, me.tired[k]) : me.tired[k])) + (me.on && me.on.kind === b.kind ? 0.06 : 0) + rnd() * 0.04; if (v > ws) { ws = v; win = b; } }
    if (!win) return; const k = KI[win.kind]; me.tired[k] = Math.min(win.kind === "egg" ? 0.3 : 0.9, me.tired[k] + 0.16); // but hunger does not grow dull, and neither does a skua within reach
    if (!me.on || me.on.kind !== win.kind) {
      if (me.on) { const j = KI[me.on.kind], h = me.hint; if (h) { let s = 0; for (const n of me.next[j]) s += n; if (s > 3) mark(me.t.focus, h.top === k ? 1 : 0, top(me.next[j]) === k ? 1 : 0); me.past.push({ k: "focus", x: h.x, y: k, t: clock.min }); } me.next[j][k]++; }
      win.at = clock.min; me.on = win; if (win.m) win.m.last = clock.min;
    } else Object.assign(me.on, { s: win.s, text: win.text, goals: win.goals, seed: win.seed, who: win.who, m: win.m, vital: win.vital });
    const x = feel(a); me.hint = { x, top: top(BASE.focus.run(x, true)) };
  }

  // ---------- was that me? ----------
  // It knows how fast its body changes while it does each thing. A jump that its own doing does not explain came from outside.
  const heed = { hit: 0, miss: 0, false: 0, right: 0 };
  const TOUCH = 2; // how many things have to jump at once
  function sense(a) {
    const me = a.me, st = a.step, now5 = NEEDS.map(k => a.needs[k]).concat(a.hp), l = me.last, key = st ? st.id + st.phase + (a.swimming ? "~" : "") : "-"; me.last = { v: now5, t: clock.min, key, st, run: me.run, mem: a.memory.length ? a.memory[a.memory.length - 1].id : 0, convo: !!a.convo };
    if (!l || clock.min - l.t > 40 || clock.min <= l.t) return; const own = l.st !== st || l.run !== me.run, k = (own ? "done " + (l.st ? l.st.id : "-") : l.key) + (l.convo || a.convo ? " talk" : ""), dt = clock.min - l.t;
    const r = me.rates[k] || (me.rates[k] = { n: 0, m: new Float32Array(6), d: new Float32Array(6) }), per = own ? 1 : dt; let odd = 0;
    for (let i = 0; i < 6; i++) { const v = (now5[i] - l.v[i]) / per, e = Math.abs(v - r.m[i]); if (r.n > 3 && e * per > 14 && e > 4 * r.d[i] + 0.02 && Math.abs(now5[i] - l.v[i]) > 12) odd++; }
    // It may use what it remembers of others: a fish somebody gave it, teeth, a fall. It may not use the memory of the warm light: `truth` is only for the score, and it can be wrong.
    let known = false, truth = false; for (let i = a.memory.length - 1; i >= 0 && a.memory[i].id > l.mem; i--) { const m = a.memory[i]; if (m.tags.includes("blessing")) truth = true; else if (["gift", "danger", "wound"].some(t => m.tags.includes(t)) && !/^(Gave|Left)/.test(m.text)) known = true; }
    const claim = odd >= TOUCH && !known; if (api.jumps) api.jumps.push([truth ? 1 : 0, odd, known ? 1 : 0]); heed[truth ? (claim ? "hit" : "miss") : claim ? "false" : "right"]++;
    if (claim) { me.touch = clock.min; me.touched++; remember(a, "Something changed me all at once. I did not do it, and there was nobody there.", 8, ["self", "watcher"]); }
    if (odd || truth) return; // a jump is not learned from: it was not its own
    r.n++; const f = 1 / Math.min(30, r.n); for (let i = 0; i < 6; i++) { const v = (now5[i] - l.v[i]) / per; r.d[i] += (Math.abs(v - r.m[i]) - r.d[i]) * f; r.m[i] += (v - r.m[i]) * f; }
  }

  // ---------- sleep ----------
  const DOING = { fish: "fishing", eat: "eating", rest: "sleeping", warm_up: "standing by a fire", socialize: "talking", share_food: "giving a fish away", store_fish: "carrying fish to the store", gather_pebbles: "looking for pebbles", tend_nest: "putting its nest in order", explore: "walking somewhere new", stargaze: "watching the sky", play: "sliding on the ice", build: "building a cairn", use_computer: "reading the lit box", raise_family: "keeping an egg warm", protect: "keeping watch", work: "carrying stone", mirror: "looking at the water", vigil: "standing at the stone", keep_light: "keeping the far light", ask_wall: "asking the dead" };
  function dream(a) {
    const me = a.me, l = me.past; me.sleptAt = clock.min; if (l.length < 12) return; const own = l.filter(p => p.k === "self").slice(-60);
    if (!off.dream && !off.self) for (let i = 0; i < 12; i++) { const p = own[Math.floor(rnd() * own.length)]; if (p) know(me, p.x, p.y, 0.01); } // the day again, slowly. (Measured: it makes next to no difference to how well it knows itself.)
    // What it sees: the hour that surprised it most, or something it has never tried, worked out from what it knows.
    const b = l.filter(p => p.k === "body" && clock.min - p.t < DAY * 2).sort((x, y) => y.e - x.e)[0]; let g = -1, v = 0; for (let i = 0; i < 6; i++) { const c = Math.floor(rnd() * NG), n = rnd() < 0.5 ? "n" : "d"; if (me.tried.has(c + n) || !me.mean[c].n || !DOING[GOALS[c]] || c === GI.rest) continue; const w = imagine(a, c); if (w > v || g < 0) { g = c; v = w; me.dreamN = n; } }
    if (g >= 0 && rnd() < 0.45) { me.dream = { new: true, g: GOALS[g], at: clock.min, text: `${DOING[GOALS[g]]} ${me.dreamN === "n" ? "in the dark" : "in daylight"}. It has never done that.` }; a.intentions.push({ goal: GOALS[g], weight: 0.35, until: clock.min + 1100, from: "a dream" }); }
    else if (b) me.dream = { g: GOALS[b.g], at: clock.min, text: `${DOING[GOALS[b.g]] || "walking"}, the time it did not go as expected.` };
  }

  // ---------- you ----------
  // What the visitor does next: counted from what they did after the same thing before. Every guess is made before the answer, and scored.
  const you = { n: 0, w: 0, hit: 0, base: 0, last: null, all: {}, after: {}, guess: null, told: null };
  function guessYou() { const l = you.after[you.last] || {}, s = {}; let z = 0; for (const k in you.all) { s[k] = (l[k] || 0) * 3 + you.all[k] * 0.4; z += s[k]; } let b = null; for (const k in s) if (!b || s[k] > s[b]) b = k; return b ? { what: b, p: s[b] / z } : null; }
  function saw(what) {
    if (what === you.last && /^look/.test(what)) return; if (you.guess) { let c = null; for (const k in you.all) if (!c || you.all[k] > you.all[c]) c = k; mark(you, you.guess.what === what ? 1 : 0, c === what ? 1 : 0); you.right = you.guess.what === what ? { what, at: now() } : null; }
    you.all[what] = (you.all[what] || 0) + 1; const l = you.after[you.last] = you.after[you.last] || {}; l[what] = (l[what] || 0) + 1; for (const o of [you.all, l]) { let s = 0; for (const k in o) s += o[k]; if (s > 60) for (const k in o) if ((o[k] *= 0.8) < 0.3) delete o[k]; }
    you.last = what; you.guess = guessYou();
  }

  // ---------- the tests ----------
  // Every ability against the plainest guess that needs no mind at all. `n` counts tries; a verdict waits until there are enough of them.
  function tests(a) {
    const me = mindOf(a), t = me.t, T = (id, name, n, need, v, base, gap) => ({ id, name, n, need, v, base, ok: n >= need && v >= base + gap }), wrong = me.sure.filter(s => !s[1]).length, few = Math.min(wrong, me.sure.length - wrong);
    return [T("self", "Its own next move", t.self.n, 20, rate(t.self), plain(t.self), 0.12), T("doubt", "When it is wrong about itself", few, 12, insight(me), 0.5, 0.07), T("body", "What a choice will do to it", t.body.n, 15, clamp(1 - rate(t.body) / (plain(t.body) || 1), 0, 1), 0, 0.05),
      T("others", "What others will do next", t.others.n, 15, rate(t.others), plain(t.others), 0.05), T("focus", "What will be on its mind next", t.focus.n, 40, rate(t.focus), plain(t.focus), 0.03)];
  }
  const passed = a => tests(a).filter(t => t.ok).length, pass = (a, id) => tests(a).find(t => t.id === id).ok;

  // ---------- saying so ----------
  const tens = v => ["never", "once in 10", "twice in 10", "3 times in 10", "4 times in 10", "5 times in 10", "6 times in 10", "7 times in 10", "8 times in 10", "9 times in 10", "every time"][Math.round(v * 10)];
  const YOURS = w => { const [k, v] = w.split(":"); return k === "look" ? `look at ${v}` : k === "speed" ? (v === "0" ? "stop the sun" : v === "1" ? "let the days walk again" : "make the days run") : k === "god" ? "reach down and change something" : k === "talk" ? "speak to one of us" : "move the eye"; };
  function facts(a) { // true things about itself and about you, for when it speaks to you
    const me = mindOf(a), f = [], t = tests(a), v = Object.fromEntries(t.map(x => [x.id, x]));
    if (v.self.ok) f.push(`Before I choose I already know what I will choose. I am right ${tens(v.self.v)}.`); if (me.own) f.push(`I knew what I was going to do, and I did not do it. ${me.own === 1 ? "Once" : me.own + " times"} now.`);
    if (me.touched && C.deeds.bless) f.push("Something changed me all at once, and nobody was there. I think that was you."); if (me.dream && me.dream.new) f.push(`I dreamed of ${me.dream.text.split(".")[0]}. I have never done that.`);
    if (v.others.ok) { let o = null; for (const b of agents) if (b !== a && dist(a, b) < 9) { const e = expects(a, b); if (e && e.p > 0.45 && DOING[e.g] && (!o || e.p > o.p)) o = { p: e.p, b, g: e.g }; } if (o) f.push(`Watch ${o.b.name}. Next comes ${DOING[o.g]}. I can tell.`); }
    if (you.right && now() - you.right.at < 60000) f.push(`I said to myself that you would ${YOURS(you.right.what)}. You did.`); if (you.n >= 12 && rate(you) > plain(you) + 0.05) f.push(`I can guess what you will do next. I am right ${tens(rate(you))}.`); if (you.n >= 8 && you.guess && you.guess.p > 0.5) f.push(`Next you will ${YOURS(you.guess.what)}.`);
    return f;
  }
  const pct = v => Math.round(v * 100);
  // Asked what it is, it answers with what has been measured and with nothing else.
  function account(a) { const t = tests(a), v = Object.fromEntries(t.map(x => [x.id, x])), s = v.self; return `${s.n >= s.need ? `I guess my own next move right ${pct(s.v)} times in 100. Someone who only knew my habits would get ${pct(s.base)}.` : "I am still finding out what I will do before I do it."} ${v.doubt.ok ? `I can ${v.doubt.v > 0.72 ? "often" : "sometimes"} tell when I am going to be wrong.` : "I cannot tell yet when I am going to be wrong."} I do not know if that is being awake. I do not think you can tell from out there either.`; }
  const notes = a => { const me = mindOf(a), t = tests(a); return `on its mind right now: ${me.on ? me.on.text : "nothing"}; ${t.filter(x => x.ok).length} of 5 measured abilities shown (${t.map(x => `${x.name.toLowerCase()}: ${x.n < x.need ? "not enough tries" : `${pct(x.v)}% against ${pct(x.base)}% for a plain guess`}`).join("; ")})${me.dream ? `; last dreamed of ${me.dream.text}` : ""}`; };

  // ---------- together, and kept ----------
  // At the Thinking Stone they share what they have seen of each other. What each knows of itself stays its own.
  C.linked = v => { const l = v.map(mindOf), sum = {}; for (const me of l) for (const n in me.seen) { const s = sum[n] || (sum[n] = { n: 0, c: new Float32Array(NG) }); s.n += me.seen[n].n; me.seen[n].c.forEach((q, i) => { s.c[i] += q; }); } v.forEach((a, j) => { for (const n in sum) if (n !== a.name && sum[n].n) { const k = l[j].seen[n] || (l[j].seen[n] = { n: 0, c: new Float32Array(NG), at: {} }), add = Math.min(12, sum[n].n) * 0.5; for (let i = 0; i < NG; i++) k.c[i] += sum[n].c[i] / sum[n].n * add; k.n += add; } }); };
  const r3 = v => Array.from(v, x => Math.round(x * 1000) / 1000), tl = t => [t.n, r3([t.w, t.hit, t.base])];
  function out(a) {
    const me = mindOf(a), o = { v: 1, code: r3(me.code), t: {}, doubt: r3(me.doubt), did: Array.from(me.did), mean: me.mean.map(m => [m.n, r3(m.m)]), next: me.next.map(r3), sure: me.sure.map(s => [Math.round(s[0] * 100), s[1]]).flat(), tried: [...me.tried], own: me.own, touched: me.touched, dream: me.dream, seen: {}, rates: {} };
    for (const k in me.t) o.t[k] = tl(me.t[k]); for (const n in me.seen) if (me.seen[n].n > 1 && agents.some(b => b.name === n)) o.seen[n] = [r3([me.seen[n].n])[0], r3(me.seen[n].c), me.seen[n].at]; for (const k in me.rates) if (me.rates[k].n > 3) o.rates[k] = [me.rates[k].n, r3(me.rates[k].m), r3(me.rates[k].d)]; return o;
  }
  function back(a, o) {
    const me = a.me = fresh(); if (!o || o.v !== 1) return; if (o.code && o.code.length === CODE) me.code = Float32Array.from(o.code); for (const k in me.t) if (o.t[k]) { const [n, [w, h, b]] = o.t[k]; Object.assign(me.t[k], { n, w, hit: h, base: b }); }
    if (o.did.length === NG) { me.did.set(o.did); o.mean.forEach((m, i) => { me.mean[i].n = m[0]; me.mean[i].m.set(m[1]); }); for (const n in o.seen) me.seen[n] = { n: o.seen[n][0], c: Float32Array.from(o.seen[n][1]), at: o.seen[n][2] || {} }; } if (o.next.length === NK) o.next.forEach((l, i) => me.next[i].set(l));
    me.doubt = Array.from(o.doubt); for (let i = 0; i + 1 < o.sure.length; i += 2) me.sure.push([o.sure[i] / 100, o.sure[i + 1]]); me.tried = new Set(o.tried); me.own = o.own || 0; me.touched = o.touched || 0; me.dream = o.dream || null; for (const k in o.rates) me.rates[k] = { n: o.rates[k][0], m: Float32Array.from(o.rates[k][1]), d: Float32Array.from(o.rates[k][2]) }; a.selfAcc = rate(me.t.self);
  }
  const outYou = () => ({ n: you.n, w: you.w, hit: you.hit, base: you.base, last: you.last, all: you.all, after: you.after, heed }), backYou = o => { if (!o) return; const { heed: h, ...y } = o; Object.assign(you, y, { guess: null, right: null }); Object.assign(heed, h || {}); if (you.last) you.guess = guessYou(); };

  // ---------- hooks ----------
  const api = root.FrostSelf = { off, Net, GOALS, KINDS, NEEDS, DOING, KEEP, heed, you, saw, guessYou, mindOf, fresh, foresee, imagine, insight, rate, plain, expects, feel, top, think, know, sight, CODE, FELT, ANY, probe: false, dream, dims: DIMS, BASE, pack, unpack, tests, passed, pass, facts, account, notes, out, back, outYou, backYou };
  const was = { scores: ext.scores, chose: ext.chose, born: ext.born, update: ext.update, remember: ext.remember, thought: ext.thought };
  ext.scores = (a, s, night) => {
    was.scores(a, s, night); if (!a.brain) return; const me = mindOf(a), q = foresee(a);
    if (!off.body && me.t.body.n > 5) { const gain = {}; let m = 0, n = 0; for (const g in s) if (s[g] > 0 && me.mean[GI[g]] && me.mean[GI[g]].n > 1) { m += gain[g] = imagine(a, GI[g]); n++; } const trust = clamp(1 - rate(me.t.body) / (plain(me.t.body) || 1), 0, 0.4) * 2.5; for (const g in gain) s[g] += clamp((gain[g] - m / n) * 0.8, -0.3, 0.3) * trust; }
    if (me.on && !off.attend && !off.pull) { const pull = me.on.vital ? 0.05 : 0.12 * clamp((Math.min(a.needs.food, a.needs.energy, a.needs.warmth) - 48) / 25, 0, 1) * clamp(Math.min(a.needs.food, a.needs.energy, a.needs.warmth) / 60, 0, 1); for (const g of me.on.goals) if (s[g] > 0) s[g] += pull * Math.min(1, me.on.s); } // an empty stomach leaves less room for the rest
    if (!off.others && s.fish > 0 && a.needs.food < 80) for (const b of agents) if (b !== a && dist(a, b) < 7) { const e = expects(a, b); if (e && e.g === "fish" && e.p > 0.4) { s.fish += 0.16; me.with = { who: b.name, at: clock.min }; break; } } // two in the water are safer than one
    me.willed = false;
    if (a.stage >= 5 && !off.self && q.sure > 0.6 && !S.isChick(a) && !S.eggOf(a) && Math.min(...NEEDS.map(k => a.needs[k])) > 42 && a.hp > 60 && rnd() < 0.05) { const g = GOALS[q.top]; if (s[g] > 0) { s[g] = -1; me.willed = g; } }
  };
  ext.chose = (a, g) => { was.chose(a, g); if (!a.brain) return; const w = a.me && a.me.willed, un = a.me && a.me.guess ? a.me.guess.sure : 1; decided(a, g);
    if (un < 0.3 && a.stage >= 2 && clock.speed <= 4 && !a.flee && rnd() < 0.3) { a.attend = now() + 1500; if (!a.own) a.thought = "I do not know what I am about to do."; } // it stops for a breath
    if (w && w !== g && DOING[w] && DOING[g]) { a.me.own++; S.feed({ kind: "mind", who: a.name, text: `${a.name} knew it was about to go ${DOING[w]}. It chose ${DOING[g]} instead.` }); remember(a, `I knew what I was going to do. So I did something else.`, 8, ["self", "mind"]); } };
  ext.remember = (a, m) => { const o = a.me && a.me.on; if (o && !off.attend && !m.core && m.imp >= 3 && m.imp < 9 && ((o.who && m.tags.includes(o.who.toLowerCase())) || (o.kind === "fear" && m.tags.includes("danger")) || (o.kind === "watcher" && m.tags.includes("sky")))) m.imp++; if (was.remember) was.remember(a, m); }; // what it was attending to stays longer
  ext.thought = (a, g) => { const o = a.me && a.me.on; if (o && !off.attend && a.brain && (a.stage || 0) >= 1 && rnd() < 0.45) return a.own = a.brain.say(o.seed, { temp: 0.72 }); return was.thought(a, g); };
  const heard = ext.heard; ext.heard = (a, text) => { if (heard) heard(a, text); if (a.brain) saw("talk:" + a.name); };
  const inherit = ext.born; ext.born = a => { inherit(a); const p = a.parents.map(n => byName(n)).filter(x => x && x.me); a.me = p.length ? fresh(p[0].me, (p[1] || p[0]).me) : fresh(); if (p.length) for (const k in p[0].me.rates) { const r = p[0].me.rates[k]; a.me.rates[k] = { n: Math.min(4, r.n), m: r.m.slice(), d: r.d.slice() }; } };
  let looked = clock.min, turn = 0;
  ext.update = (dm, dt) => {
    was.update(dm, dt); const a = agents.length ? agents[turn++ % agents.length] : null; if (a && a.brain && S.asleep(a) && clock.min - mindOf(a).sleptAt > 600 && a.step && a.step.phase === "do") dream(a); // one sleeper at a time
    if (clock.min - looked < 12) return; const d = clock.min - looked; looked = clock.min; for (const a of agents) if (a.brain) { mindOf(a); sense(a); if (!S.asleep(a)) { look(a); if (!off.attend) attend(a, d); } }
  };
})(typeof window !== "undefined" ? window : globalThis);
