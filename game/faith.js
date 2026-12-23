/* What the penguins make of you (window.FrostFaith). Load after self.js, before persist.js.
 * Each one keeps love (-1..1) and fear (0..1) for the watcher, moved by what it saw you do. It changes what it chooses,
 * thinks and says, and whether it does what the voice asks. Kept in S.tally.faith, so it is saved with the island. */
(function () {
  "use strict";
  const S = window.FrostSim, C = window.FrostCiv; if (!S) return;
  const { ext, clock, agents, structs, key, god, tally, rnd, pick, clamp, remember, dist, byName } = S, DAY = 1440;
  const F = () => tally.faith || (tally.faith = { m: {}, shrine: "", pebbles: 0, day: -1, blessAt: -1e9 });
  const of = a => F().m[a.name] || (F().m[a.name] = [0, 0, 0, 0]); // love, fear, times died, last refusal
  const stance = a => { const [l, f] = of(a); return f > 0.55 ? "afraid" : l < -0.35 ? "defiant" : l > 0.5 ? "devout" : f > 0.3 ? "wary" : l > 0.2 ? "grateful" : "unsure"; };
  const move = (a, love, fear) => { const r = of(a); r[0] = clamp(r[0] + love, -1, 1); r[1] = clamp(r[1] + fear, 0, 1); };
  const note = (a, text, imp, core) => remember(a, text, imp, ["watcher", "faith"], core ? { core: true } : undefined);
  const say = (kind, a, text) => S.feed({ kind, who: a && a.name, text });
  const near = (p, a) => !p || dist(a, p) < 14;

  const LINES = {
    afraid: ["Is it looking at me?", "Keep still. It might not see me.", "Please not me.", "The sky can kill. I know that now."],
    defiant: ["I will not do what it says.", "It is not my friend.", "We were here before it looked.", "Let it throw what it likes."],
    devout: ["The warm one watches over us.", "I will leave it a pebble.", "Thank you, sky.", "It listens. I am sure it listens."],
    wary: ["The sky is not always kind.", "I watch it back."],
    grateful: ["It fed us once.", "Maybe the sky means well."],
  };

  // ---------- what you do ----------
  const wrap = (name, fn) => { const was = god[name]; if (was) god[name] = fn(was.bind(god)); };
  wrap("smite", was => a => {
    const ok = a && !a.dead, msg = was(a);
    if (ok && a.dead) for (const b of agents) {
      const saw = near(a, b), friend = b.rel[a.name] && b.rel[a.name].aff > 0.4;
      move(b, saw ? (friend ? -0.45 : -0.25) : -0.08, saw ? 0.4 : 0.15);
      if (saw) note(b, `I saw the lightning take ${a.name}. It came from the one who watches.`, friend ? 10 : 8, friend);
    }
    return msg;
  });
  wrap("curse", was => a => {
    const before = a && a.cursed, msg = was(a); if (!a || a.dead || before) return msg;
    if (a.cursed) { move(a, -0.35, 0.35); note(a, "Something whispered in me and I wanted to hurt them. That was not me.", 9, true); for (const b of agents) if (b !== a && near(a, b)) { move(b, -0.12, 0.25); note(b, `The sky got into ${a.name}. It could get into me.`, 7); } }
    else if (/refused/.test(msg)) { move(a, -0.4, -0.1); note(a, "It told me to kill and I said no. I can say no to it.", 10, true); say("mind", a, `${a.name} looks up and stays looking.`); }
    return msg;
  });
  wrap("madnessToggle", was => () => {
    const before = god.madness, msg = was();
    if (!before && god.madness) for (const b of agents) { move(b, -0.45, 0.5); note(b, "The sky turned red and we turned on each other. It wanted to watch.", 10, true); }
    return msg;
  });
  wrap("bless", was => () => {
    const msg = was(), again = clock.min - F().blessAt < DAY; F().blessAt = clock.min; // a gift every hour is soon only weather
    for (const b of agents) move(b, again ? 0.04 : 0.28, again ? -0.02 : -0.18);
    return msg;
  });
  wrap("storm", was => () => { const msg = was(); for (const b of agents) move(b, -0.08, 0.1); return msg; });
  wrap("beasts", was => () => {
    const n = S.predators.length, msg = was();
    if (S.predators.length > n) for (const b of agents) { move(b, -0.12, 0.15); note(b, "The one who watches called the teeth to our shore.", 7); }
    return msg;
  });
  wrap("raise", was => () => {
    const causes = new Map(S.graves.map(g => [g, g.cause])), msg = was(), back = agents.filter(a => causes.has(a)); if (!back.length) return msg;
    for (const a of back) {
      const r = of(a), how = causes.get(a) || "something"; r[2]++;
      move(a, how === "smitten from above" ? -0.2 : 0.2, 0.3);
      note(a, `I remember dying: ${how}. It was dark and very quiet, and then I was on the snow again.${r[2] > 1 ? ` That is ${r[2]} times.` : ""}`, 10, true);
      a.thought = "I was dead. I remember it.";
    }
    for (const b of agents) if (!back.includes(b)) { move(b, 0.1, 0.1); note(b, `${back.length === 1 ? back[0].name : "The dead"} got up again. Someone up there can undo dying.`, 8); }
    say("mind", back[0], `${back[0].name} touches the place where it fell.`);
    return msg;
  });

  // ---------- what they do about it ----------
  const scores = ext.scores;
  ext.scores = (a, s, night) => {
    if (scores) scores(a, s, night);
    const [love, fear] = of(a), who = stance(a);
    if (fear > 0.3) { s.protect += fear * 0.7; s.socialize += fear * 0.4; s.explore -= fear * 0.6; s.stargaze -= fear; }
    if (love > 0.35 && night && s.stargaze > 0) s.stargaze += love * 0.7;
    if (who === "afraid" || who === "defiant") {
      const n = a.intentions.length; a.intentions = a.intentions.filter(i => i.from !== "the voice");
      if (a.intentions.length < n) { of(a)[3] = clock.min; a.thought = who === "afraid" ? "I heard it. I am too frightened to move towards it." : "No."; note(a, "The voice asked something of me and I did not do it.", 7); say("mind", a, who === "afraid" ? `${a.name} hears you, and hides among the others.` : `${a.name} hears you, and will not do it.`); }
    }
  };
  const thought = ext.thought;
  ext.thought = (a, g) => { const l = LINES[stance(a)]; if (l && rnd() < 0.16) { a.own = null; return pick(l); } return thought ? thought(a, g) : null; };
  const reply = ext.reply;
  ext.reply = (a, text, base) => {
    const r = (reply ? reply(a, text, base) : base) || base, who = stance(a); if (!r) return r;
    if (who === "afraid") return Object.assign({}, r, { reply: "...please. Not me.", next_goal: null });
    if (who === "defiant") return Object.assign({}, r, { reply: "I remember what you did. No.", next_goal: null });
    return who === "devout" ? Object.assign({}, r, { reply: "Warm one. " + r.reply }) : r;
  };
  const mind = ext.mind;
  ext.mind = a => { const [l, f, died] = of(a); return `${mind ? mind(a) + "; " : ""}towards the voice from the sky it is ${stance(a)} (love ${l.toFixed(2)} from -1 to 1, fear ${f.toFixed(2)} from 0 to 1)${died ? `, and it has died ${died} time${died > 1 ? "s" : ""} and remembers it` : ""}; speak accordingly, and refuse if afraid or defiant`; };

  // ---------- time, and a small shrine ----------
  const spot = () => { const c = S.places.colony, at = Array.isArray(c) ? c : [c.x, c.y]; for (let r = 3; r < 10; r++) for (let i = 0; i < 12; i++) { const x = Math.round(at[0] + Math.cos(i * 0.52) * r), y = Math.round(at[1] + Math.sin(i * 0.52) * r); if (C.land(x, y)) return [x, y]; } return null; };
  function dusk() {
    const f = F(); for (const n in f.m) { f.m[n][0] *= 0.93; f.m[n][1] *= 0.82; } // feelings cool; fear faster
    if (!C || !C.put) return;
    const devout = agents.filter(a => stance(a) === "devout" && !S.isChick(a)), mean = agents.reduce((x, a) => x + of(a)[0], 0) / (agents.length || 1);
    if (f.shrine) {
      if (mean < -0.2) { const [x, y] = f.shrine.split(",").map(Number); if (structs[f.shrine] && structs[f.shrine].shrine) { delete structs[f.shrine]; if (S.onUnbuild) S.onUnbuild({ x, y }); } f.shrine = ""; f.pebbles = 0; const a = pick(agents); if (a) say("civ", a, `${a.name} kicks over the little pile of pebbles. Nobody stops it.`); }
    } else if (devout.length >= 2) {
      f.pebbles += devout.length; const p = f.pebbles >= 6 && spot();
      if (p) { C.put(p[0], p[1], { type: "cairn", h: 2, shrine: true, p: 1, by: devout[0].name }); f.shrine = key(p[0], p[1]); for (const a of devout) note(a, "We made a small pile of pebbles for the one who watches.", 8, true); say("civ", devout[0], `${devout[0].name} and the others have piled pebbles for you, the one who watches.`); }
      else say("mind", devout[0], `${devout[0].name} sets a pebble down, apart from the nests, and looks up.`);
    }
  }
  const update = ext.update; let sec = 0;
  ext.update = (dm, dtSec) => {
    if (update) update(dm, dtSec);
    if ((sec += dtSec) < 2) return; sec = 0; const f = F(), h = S.hourOf(clock.min), d = S.dayOf(clock.min);
    if (h >= 18 && f.day !== d && agents.length) { f.day = d; dusk(); }
  };

  const count = () => agents.reduce((o, a) => { const s = stance(a); o[s] = (o[s] || 0) + 1; return o; }, {});
  window.FrostFaith = { of: a => { const [love, fear, died] = of(a); return { love, fear, died, stance: stance(a) }; }, stance, count, dusk };
})();
