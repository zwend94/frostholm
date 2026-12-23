/* Frostholm HUD: follow card, island feed, dock controls. All text from the sim, from Claude, or from visitors goes in via textContent. */
(function () {
  "use strict";
  const S = window.FrostSim, V = window.FrostView, D = S.D, C = window.FrostCiv, Save = window.FrostSave;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ROLE = { explorer: "gentoo penguin · built the computer", elder: "elder of the colony", chick: "chick · pebble enthusiast", fisher: "the colony's best fisher", traveller: "macaroni penguin · has seen other islands", swimmer: "young gentoo · swims everywhere" };
  const GOAL_TEXT = { raise_family: "Raising a family", protect: "Protecting the colony", flee: "Fleeing!", fight: "Fighting!", fish: "Fishing", eat: "Eating", rest: "Resting", warm_up: "Warming up", socialize: "Looking for company", share_food: "Sharing food", store_fish: "Filling the store", gather_pebbles: "Pebble hunting",
    tend_nest: "Tending the nest", explore: "Exploring", stargaze: "Stargazing", play: "Playing", build: "Building a cairn", use_computer: "At the computer", wander: "Wandering", work: "Building something together", keep_light: "Keeping the far light", ask_wall: "Asking the dead", mirror: "Looking at its reflection", vigil: "At the Thinking Stone" };

  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // ---- who to follow ----
  const who = $("who");
  let whoKey = "";
  function renderWho() {
    const k = S.agents.map(a => a.name).join(); if (k === whoKey) return; whoKey = k; who.textContent = "";
    S.agents.forEach((a, i) => {
      const b = el("button"), sw = el("span", "sw"); sw.style.background = a.color; b.appendChild(sw); b.appendChild(el("span", "lab", a.name));
      b.title = `Follow ${a.name}` + (i < 9 ? ` (${i + 1})` : ""); b.setAttribute("aria-label", `Follow ${a.name}`);
      b.addEventListener("click", () => { V.setTarget(a); if (V.cam.mode !== "orbit") V.setMode("follow"); });
      who.appendChild(b);
    });
    markWho();
  }
  function markWho() { [...who.children].forEach((b, i) => { const on = S.agents[i] === V.cam.target, was = b.getAttribute("aria-pressed") === "true"; if (on !== was || !b.hasAttribute("aria-pressed")) b.setAttribute("aria-pressed", String(on)); if (on && !was) who.scrollTo({ left: b.offsetLeft - who.offsetLeft - (who.clientWidth - b.offsetWidth) / 2, behavior: calm ? "auto" : "smooth" }); }); }
  renderWho();
  function renderColony() {
    const n = (c, w) => `${c} ${w}${c === 1 ? "" : "s"}`, T = S.tally, dead = Object.entries(T.deaths);
    $("pop").textContent = String(S.agents.length);
    const f = S.predators.filter(p => p.mode === "hunt").length;
    $("colony").textContent = `${S.agents.length} named, ${n(S.agents.filter(S.isChick).length, "chick")}, ${n(S.eggs.length, "egg")}, ${n(S.agents.filter(a => a.mate).length / 2, "pair")} · born ${T.births} · joined ${T.joined} · fish at home ${Math.round(S.sea.fish / S.sea.cap * 100)}%, in the ice bay ${Math.round(S.sea.bay / S.sea.bayCap * 100)}%` + (f ? ` · ${f} predator${f > 1 ? "s" : ""} hunting` : "");
    $("deaths").textContent = dead.length ? "Lost: " + dead.map(([c, n]) => `${c} ${n}`).join(", ") : "No one lost yet.";
  }
  window.addEventListener("frost:select", () => { markWho(); renderCard(true); renderTies(); });
  markWho();

  // ---- camera and speed ----
  const camseg = $("camseg");
  camseg.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; setMode(b.dataset.mode); if (b.dataset.mode === "follow") { V.cam.userYaw = 0; V.cam.dist = Math.min(V.cam.dist, 4); } });
  window.addEventListener("frost:mode", e => { [...camseg.children].forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === e.detail))); });
  function setMode(m) { if (m === "cinematic" && V.cam.mode === m && V.director) V.director.next(); else V.setMode(m); } // Cinema again: on to the next scene
  // In Cinema the panels fade once the pointer rests, and come back with any movement, tap or key. They stay while a panel is in use.
  const film = $("film"), cap = film.querySelector(".cap"); let rest = 0, capOff = 0, lastX = -1, lastY = -1;
  const busy = () => ["god", "places", "civ", "talk"].some(id => !$(id).hidden) || $("card").classList.contains("open") || $("feed").classList.contains("open");
  function wake(ms) { document.body.classList.remove("still"); clearTimeout(rest); if (V.cam.mode === "cinematic") rest = setTimeout(function hush() { if (V.cam.mode !== "cinematic") return; if (busy()) rest = setTimeout(hush, 1500); else document.body.classList.add("still"); }, ms || 3200); }
  window.addEventListener("frost:mode", e => { document.body.classList.toggle("film", e.detail === "cinematic"); if (e.detail === "cinematic") wake(1800); else wake(); });
  window.addEventListener("pointermove", e => { if (V.cam.mode !== "cinematic" || Math.hypot(e.clientX - lastX, e.clientY - lastY) < 3) return; lastX = e.clientX; lastY = e.clientY; wake(); }); ["pointerdown", "click", "focusin"].forEach(n => window.addEventListener(n, () => wake())); window.addEventListener("keydown", e => { if (!/^[cC]$/.test(e.key)) wake(); });
  window.addEventListener("frost:film", e => { const d = e.detail; clearTimeout(capOff); if (!d) { cap.classList.remove("on"); return; } cap.classList.remove("on"); capOff = setTimeout(() => { cap.children[0].textContent = d.title; cap.children[1].textContent = d.line || ""; cap.classList.add("on"); capOff = setTimeout(() => cap.classList.remove("on"), 5200); }, calm ? 0 : 500); });
  const sub = film.querySelector(".sub"); let saidKey = ""; setInterval(() => { if (V.cam.mode !== "cinematic" || !V.director) return; const a = V.director.speaker(), k = a ? a.name + a.speech : ""; if (k === saidKey) return; saidKey = k; sub.classList.toggle("on", !!a); if (a) { sub.children[0].textContent = a.name; sub.children[0].style.setProperty("--who", "color-mix(in srgb, " + a.color + " 45%, white)"); sub.children[1].textContent = "  " + a.speech; } }, 120); // speech as subtitles
  // They learn your habits from what you do here: whom you look at, when you stop the sun, when you reach down.
  let hand = 0; for (const n of ["pointerup", "click", "keydown"]) window.addEventListener(n, () => { hand = performance.now(); }, true);
  const saw = w => { const F = window.FrostSelf; if (F && performance.now() - hand < 400) F.saw(w); };
  window.addEventListener("frost:select", e => { if (e.detail && e.detail.name) saw("look:" + e.detail.name); }); window.addEventListener("frost:mode", e => { if (e.detail !== "follow") saw("eye:" + e.detail); });
  window.FrostHud = { label: g => (GOAL_TEXT[g] || "").replace(/!$/, "") };
  const speed = $("speed");
  function setSpeed(v) { saw("speed:" + v); if (C) { if (v === 0 && !S.clock.paused) C.deeds.pauses++; if (v === 16 && S.clock.speed !== 16) C.deeds.fast++; }
    if (v === 0) S.clock.paused = true; else { S.clock.paused = false; S.clock.speed = v; } [...speed.children].forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.speed === (S.clock.paused ? 0 : S.clock.speed)))); }
  speed.addEventListener("click", e => { const b = e.target.closest("button"); if (b) { skipStop(); setSpeed(+b.dataset.speed); } });
  S.clock.speed = 4; // a visitor starts at four times: at one, the first age takes too long to matter

  // ---- what comes next, and skipping to it ----
  const goalBar = $("g-bar"), skipBtn = $("g-skip"); let skip = null, note = "", noteUntil = 0;
  function nextUp() {
    if (!C) return { text: "Watch them live." };
    const F = window.FrostSpace, p = C.project(), era = C.ERAS[C.era + 1];
    if (p) {
      const st = C.status(), letters = !st || st.name !== p.name, need = p.needs.filter(i => !C.knows(i)).map(i => C.IDEAS[i][0]), n = letters ? (st ? st.n : 0) : st.n;
      return { text: `Next: ${era || p.name}, ${need.length ? `needs the idea of ${need.join(" and ")}` : letters ? "they are writing on the snow first" : `building ${p.name}`}`, n };
    }
    if (!C.awake) { const l = S.agents.filter(a => !a.dead && !S.isChick(a)), want = Math.max(2, Math.ceil(l.length * 0.4)), have = l.filter(a => a.stage >= 4).length; return { text: `Next: ${era || "the waking"}, needs ${want} of them looking back (${Math.min(have, want)} so far)`, n: l.length ? l.reduce((x, a) => x + Math.min(1, (a.stage || 0) / 4), 0) / l.length : 0 }; }
    if (F && F.launches) return { text: F.phase === "none" || F.phase === "ready" ? `They reached space. Flights so far: ${F.launches}` : "A crew is on its way" };
    return { text: !F || F.phase === "none" ? "They have built all they planned." : F.phase === "ready" ? "Next: the launch. The rocket stands ready." : "Their first crew is on its way" };
  }
  function renderGoal() {
    const g = nextUp(), t = performance.now() < noteUntil ? note : skip ? `Skipping ahead… ${g.text}` : g.text; if ($("g-text").textContent !== t) $("g-text").textContent = t;
    goalBar.hidden = g.n === undefined; if (!goalBar.hidden) { const v = Math.round(Math.max(0, Math.min(1, g.n)) * 100); goalBar.firstChild.style.width = v + "%"; goalBar.setAttribute("aria-valuenow", String(v)); }
  }
  function skipStop(why, who) {
    if (!skip) return; const back = skip.speed, was = skip.paused; skip = null; skipBtn.setAttribute("aria-pressed", "false"); skipBtn.textContent = "Skip ahead";
    if (!why) return; S.clock.speed = back; S.clock.paused = was; [...speed.children].forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.speed === (was ? 0 : back))));
    note = why; noteUntil = performance.now() + 9000; $("say").textContent = why; const a = who && S.byName(who); if (a && !a.dead) { V.setTarget(a); if (V.cam.mode !== "orbit") V.setMode("follow"); } renderGoal();
  }
  skipBtn.addEventListener("click", () => {
    if (skip) { const s = skip.speed, p = skip.paused; skipStop(); setSpeed(p ? 0 : s); renderGoal(); return; }
    skip = { speed: S.clock.speed, paused: S.clock.paused, era: C ? C.era : 0, awake: !!(C && C.awake), at: S.clock.min }; noteUntil = 0; S.clock.paused = false; S.clock.speed = 16; skipBtn.setAttribute("aria-pressed", "true"); skipBtn.textContent = "Stop"; [...speed.children].forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.speed === 16))); renderGoal();
  });
  function watchSkip() {
    if (!skip || !C) return;
    if (S.clock.paused || S.clock.speed !== 16) { skipStop(); return; } // the visitor took the clock back
    if (C.era !== skip.era) skipStop(`${C.ERAS[C.era]} has begun.`); else if (C.awake && !skip.awake) skipStop("They have woken."); else if (S.clock.min - skip.at > 1440 * 4) skipStop("Four days went by.");
  }
  S.onFeed(e => { if (skip && e.kind === "death") skipStop(e.text, e.who); });
  window.addEventListener("frost:space", e => { const p = (e.detail || {}).phase; if (skip && (p === "countdown" || p === "ascent")) skipStop("The countdown has started."); });

  // ---- talking, by voice or typing ----
  // Dictation turns speech into words (the platform holds the microphone); tts reads the answer aloud. Either can
  // be missing (phone apps, Safari, Firefox): then the bar works by typing and the answer is on screen.
  const talkBar = $("talk"), talkIn = $("t-in"), talkBtn = $("openTalk"), micBtn = $("t-mic"), talkLog = $("t-log"), talkHint = $("t-hint");
  let dict, tts, phase = "idle", talkTo = null, heard = "", quiet = 0, soundAsked = false;
  const VOICES = ["buttery", "airy", "glassy", "rounded"], OWN = { Claude: "buttery", Kesk: "rounded", Pip: "airy", Juniper: "glassy", Halvard: "rounded", Saffi: "airy" };
  const voiceOf = a => OWN[a.name] || VOICES[[...a.name].reduce((h, c) => h + c.charCodeAt(0), 0) % 4];
  const rateOf = a => S.isChick(a) ? 1.15 : ({ Kesk: 0.9, Halvard: 0.96, Saffi: 1.08 })[a.name] || 1;
  const useCap = n => { try { return window.claude && window.claude.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } };
  const NO_MIC = "The microphone isn't available in this app or browser. Type here, or use the microphone key on your keyboard.";
  function hint(t) { talkHint.textContent = t; }
  // Following swings the camera behind the penguin; a talking penguin turns to the camera. Hold the camera still meanwhile.
  let wasFollow = false;
  function holdCamera(on) {
    if (on && V.cam.mode === "follow") { const m = V.models.get(V.cam.target), yaw = (m ? m.yaw : 0) + Math.PI + V.cam.userYaw; V.setMode("orbit"); V.cam.userYaw = yaw; wasFollow = true; }
    else if (!on && wasFollow) { wasFollow = false; if (V.cam.mode === "orbit") { V.cam.userYaw = 0; V.setMode("follow"); } }
  }
  function setPhase(p) {
    phase = p; S.clock.hold = p !== "idle"; if (window.FrostSound) FrostSound.talk(p);
    talkBar.dataset.phase = p;
    const lab = { idle: "Speak", starting: "Starting…", listening: "Done, send", finishing: "One moment…", thinking: "Thinking…", speaking: "Stop voice" }[p];
    $("t-miclab").textContent = lab; micBtn.disabled = p === "thinking" || p === "finishing"; micBtn.hidden = dict === null && p !== "speaking" && p !== "thinking";
    micBtn.setAttribute("aria-label", p === "idle" ? `Speak to ${(V.cam.target || {}).name}` : lab);
  }
  function openTalk() {
    toggleGod(false); toggleCiv(false); togglePlaces(false); $("card").classList.remove("open"); $("feed").classList.remove("open");
    talkBar.hidden = false; talkBtn.setAttribute("aria-expanded", "true");
    if (V.cam.mode === "cinematic" || V.cam.mode === "overview" || V.cam.mode === "place") V.setMode("follow");
    if (tts && tts.soundButton && !soundAsked) { soundAsked = true; const slot = $("t-sound"); slot.hidden = false; Promise.resolve(tts.soundButton(slot)).then(own => { slot.hidden = !own; }).catch(() => { slot.hidden = true; }); }
    holdCamera(true); renderTalk();
  }
  function closeTalk() { holdCamera(false); clearTimeout(quiet); heard = ""; if (dict && dict.active()) dict.stop().catch(() => {}); if (tts) tts.stop().catch(() => {}); if (phase !== "thinking") setPhase("idle"); talkBar.hidden = true; talkBtn.setAttribute("aria-expanded", "false"); }
  function renderTalk() {
    const a = V.cam.target, t = a ? ` to ${a.name}` : ""; if ($("talkwho").textContent !== t) { $("talkwho").textContent = t; talkBtn.setAttribute("aria-label", "Talk" + t); }
    if (talkBar.hidden) return;
    const who = phase === "idle" ? a : talkTo; if (who && $("t-name").textContent !== who.name) { $("t-name").textContent = who.name; talkIn.placeholder = `Say something to ${who.name}`; talkIn.setAttribute("aria-label", `Say something to ${who.name}`); }
    if (phase !== "idle" && talkTo && !talkTo.dead) { talkTo.attend = performance.now() + 1500; talkTo.heading = Math.atan2(V.camera.position.z - talkTo.y - 0.5, V.camera.position.x - talkTo.x - 0.5); }
  }
  function talkLine(name, text, src) { const p = el("p"); p.appendChild(el("b", null, name + ": ")); p.appendChild(document.createTextNode(text)); if (src) { p.appendChild(document.createTextNode(" ")); p.appendChild(srcTag(src)); p.lastChild.classList.add("src"); } talkLog.appendChild(p); while (talkLog.children.length > 12) talkLog.removeChild(talkLog.firstChild); talkLog.scrollTop = talkLog.scrollHeight; }
  // Must run straight from the click or key press: nothing may be awaited before start().
  function listen() {
    const a = V.cam.target; if (!a) return;
    if (a.dead) { hint(`${a.name} is dead. Raise the dead, or pick someone else.`); return; }
    if (!dict) { hint(dict === null ? NO_MIC : "Still getting the microphone ready. Try again in a moment."); if (dict === null) talkIn.focus(); return; }
    talkTo = a; heard = ""; talkIn.value = ""; setPhase("starting"); hint("Listening starts in a moment…");
    dict.start().catch(e => {
      const c = e && e.code; clearTimeout(quiet); if (phase === "starting" || phase === "listening") setPhase("idle");
      if (c === "stopped") return;
      if (c === "unavailable") { dict = null; setPhase("idle"); }
      hint(c === "not_granted" ? "The microphone is turned off for this page. You can still type." : c === "dismissed" ? "No problem. Press Speak when you want to use the microphone." : c === "rate_limited" ? "The microphone is busy. Try again shortly." : c === "unavailable" ? NO_MIC : "The microphone didn't start. Try again, or type.");
    });
  }
  function armQuiet() { clearTimeout(quiet); if (heard.trim() || talkIn.value.trim()) quiet = setTimeout(finishListening, 1900); } // a pause means you're done
  function finishListening() { clearTimeout(quiet); if (dict && dict.active()) dict.stop().catch(() => {}); }
  function wireDictation(d) {
    d.onPartial(({ text }) => { if (phase !== "listening" && phase !== "finishing") return; talkIn.value = (heard + text).trimStart(); if (text) armQuiet(); });
    d.onFinal(({ text }) => { heard += text; talkIn.value = heard.trim(); if (phase === "listening") armQuiet(); });
    d.onState(({ state, reason }) => {
      if (state === "listening") { setPhase("listening"); hint("Listening. Pause when you're done and it sends itself."); return; }
      if (state === "finishing") { setPhase("finishing"); return; }
      if (state !== "idle") return;
      clearTimeout(quiet); if (phase !== "listening" && phase !== "finishing" && phase !== "starting") return;
      const text = (heard || talkIn.value).trim(), done = !talkBar.hidden && (reason === "stopped" || reason === "viewer_stopped" || reason === "time_limit");
      setPhase("idle");
      if (text && done) sendTalk(talkTo, text);
      else if (!talkBar.hidden && done) hint("I didn't catch anything. Press Speak to try again.");
      else if (reason === "upstream_error" || reason === "rate_limited") hint("The microphone stopped working. Try again, or send what's written.");
    });
  }
  async function sendTalk(a, text) {
    if (!a || phase === "thinking") return;
    if (a.dead) { hint(`${a.name} is dead and can't hear you.`); return; }
    talkTo = a; heard = ""; talkIn.value = ""; talkLine("You", text); setPhase("thinking"); hint(`${a.name} is thinking…`);
    let r = null; try { r = await S.Minds.talk(a, text); } catch (e) { r = null; }
    if (!r || r.gone) { setPhase("idle"); hint(`${a.name} died before answering.`); return; }
    talkLine(a.name, r.reply, r.source);
    const local = r.source === "claude" ? "" : S.Minds.refused ? "Claude isn't allowed to answer on this page, so this is a simple built-in reply." : "Claude couldn't answer just now, so this is a simple built-in reply.";
    if (tts && !talkBar.hidden) {
      setPhase("speaking"); hint(local || `${a.name} is speaking.`);
      const opt = { voice: voiceOf(a), rate: rateOf(a) }; if (/^en/i.test(navigator.language || "") && !/[^\x00-\x7f\u2010-\u2026]/.test(r.reply)) opt.language = "en";
      const keep = setInterval(() => { a.speechUntil = performance.now() + 1200; }, 500);
      try { try { await tts.speak(r.reply, opt); } catch (e) { if (!e || e.code !== "busy") throw e; await new Promise(z => setTimeout(z, 900)); await tts.speak(r.reply, opt); } }
      catch (e) { const c = e && e.code; if (c === "not_granted" || c === "unavailable") tts = null; }
      clearInterval(keep);
    }
    if (phase === "speaking" || phase === "thinking") setPhase("idle");
    hint(local || (dict ? "Press Speak to answer." : "Type to answer."));
  }
  function micPress() {
    if (phase === "idle") listen();
    else if (phase === "starting" || phase === "listening") { if (phase === "starting") { dict.stop().catch(() => {}); setPhase("idle"); hint("Press Speak when you're ready."); } else finishListening(); }
    else if (phase === "speaking" && tts) tts.stop().catch(() => {});
  }
  talkBtn.addEventListener("click", () => { if (!talkBar.hidden && phase === "idle") { closeTalk(); return; } if (talkBar.hidden) { openTalk(); listen(); } });
  micBtn.addEventListener("click", micPress);
  $("t-close").addEventListener("click", () => { closeTalk(); talkBtn.focus(); });
  $("t-form").addEventListener("submit", e => { e.preventDefault(); if (phase === "listening") { finishListening(); return; } const t = talkIn.value.trim(); if (t && (phase === "idle" || phase === "speaking")) { const a = V.cam.target; if (phase === "speaking" && tts) { tts.stop().catch(() => {}); setTimeout(() => sendTalk(a, t), 120); } else sendTalk(a, t); } });
  useCap("dictation").then(d => { dict = d; if (d) wireDictation(d); if (phase === "idle") setPhase("idle"); if (!d && !talkBar.hidden) hint(NO_MIC); });
  useCap("tts").then(t => { tts = t; });

  // ---- god powers ----
  const godPanel = $("god"), godMsg = $("g-msg");
  // ---- places: look at a part of the world without following anyone ----
  const placePanel = $("places"), WHAT = { colony: ["The colony", "Nests, stones and graves"], rock: ["", "The nearest island, east of home"], bay: ["", "Where the glacier meets the sea"], harbour: ["", "The whaling station the two-legs left"], ice: ["The Standing Ice", "Icebergs that ran aground"], light: ["", "The tower on the summit of Skua Rock"], ear: ["", "It turns to wherever you are"], names: ["", "The wall where the dead are kept"], launchpad: ["", "Where the rocket stands"], works: ["", "Fire, iron and glass"] };
  const spots = V.places.map(p => { const b = el("button"), name = el("b", null, WHAT[p.id][0] || p.name), sub = el("span"); b.type = "button"; b.append(name, sub); b.addEventListener("click", () => { V.goPlace(p); togglePlaces(false); fromPlaces(); }); $("p-list").appendChild(b); return { p, b, sub }; });
  function togglePlaces(open) { const on = typeof open === "boolean" ? open : placePanel.hidden; if (on === !placePanel.hidden) return; placePanel.hidden = !on; $("openPlaces").setAttribute("aria-expanded", String(on)); if (on) { toggleGod(false); toggleCiv(false); if (!talkBar.hidden) closeTalk(); $("card").classList.remove("open"); $("feed").classList.remove("open"); renderPlaces(); } }
  function renderPlaces() {
    $("openPlaces").classList.toggle("on", V.cam.mode === "place"); if (placePanel.hidden) return;
    for (const s of spots) { s.b.hidden = !!s.p.work && !s.p.on; if (s.b.hidden) continue; const isl = s.p.isl, n = isl ? S.agents.filter(a => S.islandAt(Math.round(a.x), Math.round(a.y)) === isl || Math.hypot(a.x - isl.cx, a.y - isl.cy) < Math.min(isl.rx, isl.ry)).length : 0, who = isl && (S.tally.first || {})[isl.name], t = WHAT[s.p.id][1] + "." + (!isl ? "" : n ? ` ${n} ${n === 1 ? "penguin is" : "penguins are"} there now.` : who ? ` ${who} got there first.` : " No one from the colony has been yet."); if (s.sub.textContent !== t) s.sub.textContent = t; s.b.setAttribute("aria-pressed", String(V.cam.mode === "place" && V.cam.place === s.p)); }
  }
  $("openPlaces").addEventListener("click", () => togglePlaces()); const fromPlaces = () => ($("openPlaces").offsetParent ? $("openPlaces") : $("openMore")).focus({ preventScroll: true }); $("p-close").addEventListener("click", () => { togglePlaces(false); fromPlaces(); }); window.addEventListener("frost:mode", renderPlaces);

  function toggleGod(open) { const on = typeof open === "boolean" ? open : godPanel.hidden; godPanel.hidden = !on; $("openGod").setAttribute("aria-expanded", String(on)); if (on) { toggleCiv(false); togglePlaces(false); if (!talkBar.hidden) closeTalk(); $("card").classList.remove("open"); $("feed").classList.remove("open"); } renderGod(); }
  function renderGod() {
    const a = V.cam.target, name = a ? a.name : "nobody", G = S.god, set = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
    document.documentElement.classList.toggle("rage", G.madness);
    if (godPanel.hidden) return;
    set("g-mad", G.madness ? "End the madness" : "Make them all murder each other");
    set("g-madsub", G.madness ? "Let the survivors live" : "Until one is left, or you end it");
    set("g-curse", a && a.cursed ? `Free ${name} from the curse` : `Turn ${name} into a killer`); set("g-smite", `Smite ${name}`);
    $("g-curse").parentNode.disabled = $("g-smite").parentNode.disabled = !a || a.dead;
    $("g-raise").parentNode.disabled = !S.graves.length; set("g-dead", `${S.graves.length} in the ground`);
  }
  $("openGod").addEventListener("click", () => toggleGod()); $("g-close").addEventListener("click", () => { toggleGod(false); $("openGod").focus(); });
  godPanel.addEventListener("click", e => {
    const b = e.target.closest("button[data-power]"); if (!b) return;
    const p = b.dataset.power; saw("god:" + p); const msg = S.god[p](V.cam.target);
    godMsg.textContent = msg + (S.clock.paused ? " Time is paused." : ""); renderGod(); renderColony();
  });

  // ---- keyboard ----
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") { shut(); return; }
    if (e.target.tagName === "INPUT") return;
    if (e.key === " " && e.target.tagName === "BUTTON") return;
    if (e.key >= "1" && e.key <= "9" && S.agents[+e.key - 1]) { V.setTarget(S.agents[+e.key - 1]); if (V.cam.mode !== "orbit") V.setMode("follow"); }
    else if ((e.key === "t" || e.key === "T") && !e.repeat && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (talkBar.hidden) { openTalk(); listen(); } else micPress(); }
    else if (e.key === "g" || e.key === "G") toggleGod();
    else if (e.key === "v" || e.key === "V") toggleCiv();
    else if ((e.key === "p" || e.key === "P") && !e.metaKey && !e.ctrlKey) togglePlaces();
    else if ((e.key === "[" || e.key === "]") && S.agents.length) { const n = S.agents.length, i = S.agents.indexOf(V.cam.target); V.setTarget(S.agents[(i + (e.key === "]" ? 1 : n - 1)) % n]); if (V.cam.mode !== "orbit") V.setMode("follow"); } // Tab is left alone: it belongs to whoever moves about the page by keyboard
    else if (/^Arrow/.test(e.key) && (e.target === document.body || e.target.id === "view")) { e.preventDefault(); const c = V.cam; c.lastInput = performance.now(); if (e.key === "ArrowLeft") c.userYaw -= 0.12; else if (e.key === "ArrowRight") c.userYaw += 0.12; else c.userPitch = Math.max(-0.25, Math.min(1.1, c.userPitch + (e.key === "ArrowUp" ? 0.07 : -0.07))); }
    else if (e.key === " ") { e.preventDefault(); setSpeed(S.clock.paused ? S.clock.speed || 1 : 0); }
    else if (e.key === "c" || e.key === "C") setMode("cinematic");
    else if (e.key === "o" || e.key === "O") V.setMode("overview");
    else if (e.key === "f" || e.key === "F") V.setMode("follow");
    else if ((e.key === "m" || e.key === "M") && !e.repeat && !e.metaKey && !e.ctrlKey) toggleSound();
    else if (e.key === "+" || e.key === "=") V.zoom(0.85); else if (e.key === "-") V.zoom(1.18);
  });

  // ---- sound ----
  const soundBtn = $("sound");
  if (!window.FrostSound || !FrostSound.supported) { soundBtn.textContent = "No sound"; soundBtn.disabled = true; soundBtn.title = "This browser can't play sound made on the page."; }
  let sounding = false;
  async function toggleSound() {
    if (soundBtn.disabled || sounding) return; sounding = true; const want = !FrostSound.on;
    const ok = await FrostSound.set(want); sounding = false; soundBtn.setAttribute("aria-pressed", String(ok)); soundBtn.textContent = want && !ok ? "Sound blocked" : ok ? "Sound: on" : "Sound: off";
    soundBtn.title = want && !ok ? "The browser didn't let the island play sound. Press again, or check the tab's sound setting." : "Wind, sea, fire and the voices of the colony (M)";
  }
  soundBtn.addEventListener("click", () => { askSound(false); toggleSound(); });
  // Asked once, since a browser only lets sound start from a tap.
  function askSound(on) { const t = $("tapsound"); t.hidden = !on; document.body.classList.toggle("tap-ask", on); if (!on) { try { localStorage.setItem("frost-sound-asked", "1"); } catch (e) {} } }
  let askedBefore = false; try { askedBefore = !!localStorage.getItem("frost-sound-asked"); } catch (e) {}
  if (!askedBefore && !soundBtn.disabled) { $("tapsound").hidden = false; document.body.classList.add("tap-ask"); }
  $("ts-on").addEventListener("click", () => { askSound(false); if (!FrostSound.on) toggleSound(); }); $("ts-no").addEventListener("click", () => askSound(false));

  // ---- theme ----
  const themeBtn = $("theme");
  function setTheme(t) { document.documentElement.dataset.theme = t; themeBtn.textContent = t === "dark" ? "Light" : "Dark"; }
  themeBtn.addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
  if (window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches) setTheme("light");

  // ---- top chips ----
  $("kp").textContent = String(S.kp);
  $("kpchip").title = `Real planetary K-index (${D.kp_source || "NOAA SWPC"}). Aurora odds on the island come from this number.`;
  function renderTop() {
    $("day").textContent = S.dayOf(S.clock.min); $("time").textContent = S.hhmm(S.clock.min) + (S.clock.paused ? " · paused" : "");
    $("wxk").textContent = S.weather.kind; $("wind").textContent = `wind ${S.weather.wind}/5`;
  }

  // ---- follow card ----
  let cardKey = "";
  function renderCard(force) {
    const a = V.cam.target; if (!a) return;
    const card = $("card");
    card.style.setProperty("--scarf", a.color);
    $("c-dot").style.background = a.color; $("c-name").textContent = a.name; $("c-role").textContent = [a.name in { Claude: 1, Kesk: 1, Juniper: 1, Halvard: 1, Saffi: 1 } && ROLE[a.role] || S.isChick(a) && a.name === "Pip" ? ROLE[a.role] : S.isChick(a) ? "chick" : a.kind === "macaroni" ? "macaroni penguin" : "gentoo penguin", `${Math.floor(S.ageOf(a))} days old`, a.mate && `paired with ${a.mate}`, a.parents.length && `child of ${a.parents.join(" and ")}`].filter(Boolean).join(" · ");
    $("c-skills").textContent = a.skills.size ? "Knows " + [...a.skills].map(k => S.SKILLS[k]).join(", ") : "No defences learned yet";
    const step = a.step && a.step.id;
    let goal = a.dead ? `Gone: ${a.cause}` : a.convo ? `Talking with ${a.convo.a === a.name ? a.convo.b : a.convo.a}` : (GOAL_TEXT[a.goal] || "Deciding");
    const atCouncil = !!(S.ext.quiet && S.ext.quiet(a)); if (atCouncil && !a.convo && !a.dead) goal = "At the council";
    $("c-goal").textContent = goal;
    const it = a.intentions.find(i => i.goal === a.goal && i.until > S.clock.min);
    if (it && !a.convo) { const w = el("span", "why", ` · because of ${it.from}`); $("c-goal").appendChild(w); }
    const key = a.name + "|" + a.plan.map(p => p.id + p.done).join(",") + "|" + step + "|" + a.thought + "|" + a.memory.length + "|" + (force ? Math.random() : "");
    if (key !== cardKey) {
      cardKey = key;
      const ol = $("c-plan"); ol.textContent = "";
      a.plan.forEach(p => { const li = el("li", p.done ? "done" : (a.step === p ? "now" : ""), atCouncil && p.id === "vigil" ? "hear everyone out in the First Circle" : S.planNames[p.id] || p.id); ol.appendChild(li); });
      $("c-thought").textContent = a.thought || "…";
      const rels = $("c-rels"); rels.textContent = "";
      Object.entries(a.rel).filter(([n]) => S.agents.some(b => b.name === n)).sort((x, y) => y[1].aff - x[1].aff).slice(0, 5).forEach(([n, r]) => {
        const li = el("li"); li.appendChild(el("span", null, n));
        li.appendChild(el("span", null, r.aff > 0.75 ? "very fond" : r.aff > 0.5 ? "fond" : r.aff > 0.2 ? "friendly" : r.aff > -0.2 ? "neutral" : "wary"));
        rels.appendChild(li);
      });
      const mems = $("c-mems"); mems.textContent = "";
      const recent = a.memory.filter(m => !/^(Did what I set out|Ate\.|Slept)/.test(m.text)).slice(-40);
      const top = recent.map(m => ({ m, s: m.imp + (S.clock.min - m.t < 720 ? 4 : 0) - (S.clock.min - m.t) / 1440 })).sort((x, y) => y.s - x.s).slice(0, 5).map(o => o.m);
      top.forEach(m => { const li = el("li"); li.appendChild(el("b", null, m.text)); li.appendChild(el("span", "imp", m.reflection ? "reflection" : `importance ${m.imp}`)); mems.appendChild(li); });
    }
    const nd = $("c-needs"); nd.textContent = "";
    for (const [k, lab] of [["hp", "Health"], ["food", "Food"], ["energy", "Energy"], ["warmth", "Warmth"], ["social", "Company"], ["fun", "Fun"]]) {
      const v = Math.max(0, Math.round(k === "hp" ? a.hp : a.needs[k]));
      nd.appendChild(el("span", null, lab));
      const bar = el("div", "bar"), i = el("i", v < 30 ? "low" : ""); i.style.width = v + "%"; bar.appendChild(i); nd.appendChild(bar);
      nd.appendChild(el("span", "v", String(v)));
    }
  }

  // ---- what it can show: five abilities, each against a plain guess ----
  const X = window.FrostSelf; let testKey = "";
  function renderTests(a) {
    if (!X || !a.brain) return; const me = X.mindOf(a), set = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; }, asleep = S.asleep(a);
    set("c-focus", asleep || !me.on ? "" : `On its mind: ${me.on.text}`); set("c-dream", me.dream && (asleep || S.clock.min - me.dream.at < 500) ? `${asleep ? "Dreaming" : "Dreamed"} of ${me.dream.text}` : "");
    const l = X.tests(a), pc = v => Math.round(v * 100), key = a.name + l.map(t => pc(t.v) + "," + pc(t.base) + "," + Math.min(t.n, t.need) + t.ok).join("|"); if (key === testKey) return; testKey = key; const ul = $("m-tests"); ul.textContent = "";
    for (const t of l) { const li = el("li", t.ok ? "ok" : ""), wait = t.n < t.need, bar = el("div", "tb"), f = el("i"); li.appendChild(el("span", null, t.name)); li.appendChild(el("span", "v", wait ? `${t.n} of ${t.need} tries` : t.id === "body" ? `${pc(t.v)}% closer` : `${pc(t.v)}%, guess ${pc(t.base)}%`)); f.style.width = (wait ? 0 : pc(t.v)) + "%"; bar.appendChild(f); if (!wait) { const m = el("b"); m.style.left = pc(t.base) + "%"; bar.appendChild(m); } bar.setAttribute("aria-hidden", "true"); li.appendChild(bar); ul.appendChild(li); }
  }

  // ---- the penguin's own network ----
  const mindCv = $("c-net"), mx = mindCv.getContext("2d");
  function renderMind() {
    const a = V.cam.target; if (!C || !a || !a.brain || !$("card").getClientRects().length) return;
    const st = C.STAGES[a.stage || 0], P = C.parts(a), set = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
    set("m-stage", st[0]); set("m-say", st[1]); [...$("m-steps").children].forEach((d, i) => d.classList.toggle("on", i <= a.stage));
    const job = C.calling(a); set("m-facts", `${a.brain.met.size} words met` + (job ? ` · the colony's ${job}` : "")); renderTests(a);
    set("m-own", a.own ? `"${a.own}"` : "Nothing in its own words yet.");
    const top = Object.entries(P).sort((x, y) => y[1] - x[1]).slice(0, 3).map(p => p[0]).join(", "); set("m-from", `What is waking it most: ${top}.`);
    // 48 hidden units while it reads its latest thought: brighter means more active, warm is positive, cool is negative.
    const h = a.brain.look ? a.brain.look(a.own || a.thought || "") : null; if (!h) return; const cw = mindCv.width, n = h.length, cols = 24, cell = cw / cols; if (mindCv.height !== cell * 2) mindCv.height = cell * 2; mx.clearRect(0, 0, cw, mindCv.height);
    for (let i = 0; i < n; i++) { const v = h[i], x = (i % cols) * cell, y = Math.floor(i / cols) * cell; mx.fillStyle = v >= 0 ? `rgba(255,176,102,${0.12 + 0.88 * Math.min(1, v)})` : `rgba(96,196,220,${0.12 + 0.88 * Math.min(1, -v)})`; mx.fillRect(x + 1, y + 1, cell - 2, cell - 2); }
  }

  // ---- the civilization ----
  const civPanel = $("civ");
  function toggleCiv(open) { const on = typeof open === "boolean" ? open : civPanel.hidden; civPanel.hidden = !on; document.documentElement.classList.toggle("civ-open", on); $("openCiv").setAttribute("aria-expanded", String(on)); if (on) { toggleGod(false); togglePlaces(false); if (!talkBar.hidden) closeTalk(); if (small.matches) { $("card").classList.remove("open"); $("feed").classList.remove("open"); } else $("feed").classList.remove("open"); civKey = ""; renderCiv(); } }
  let civKey = "";
  // ---- the three pages of the civilization panel ----
  const Y = window.FrostSociety, G = window.FrostAges, TABS = ["now", "ties", "book"]; let tab = "now";
  function openTab(t, focus) { tab = t; for (const k of TABS) { const b = $("vt-" + k), on = k === t; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; $("v-p-" + k).hidden = !on; if (on && focus) b.focus(); } civPanel.scrollTop = 0; tieKey = ""; renderTies(); }
  TABS.forEach((k, i) => { $("vt-" + k).addEventListener("click", () => openTab(k)); $("vt-" + k).addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); openTab(TABS[(i + d + 3) % 3], true); } }); });
  $("c-all").addEventListener("click", () => { toggleCiv(true); openTab("ties", true); });
  const follow = a => { if (!a || a.dead) return; V.setTarget(a); if (V.cam.mode !== "orbit") V.setMode("follow"); tieKey = ""; renderTies(); };
  function renderStore() {
    if (!Y) { $("v-storesec").hidden = $("v-lawsec").hidden = true; return; } const l = Y.larder(); $("v-storesec").hidden = !l;
    if (l) { $("v-store").textContent = `${C.store} of ${Y.cap()} fish.` + (Y.last ? ` The last came from ${Y.last}.` : ""); $("v-storebar").style.width = Math.round(C.store / Y.cap() * 100) + "%"; }
    const ul = $("v-laws"); ul.textContent = ""; $("v-lawsec").hidden = !Y.laws.length && !Y.speaker; Y.laws.forEach(q => { const w = Y.LAWS.find(o => o.id === q.id), li = el("li"); li.appendChild(el("b", null, w.text)); li.appendChild(el("span", "imp", ` ${q.yes} to ${q.no}, day ${q.day}`)); ul.appendChild(li); }); if (!Y.laws.length) ul.appendChild(el("li", null, "None yet. They have only just begun to meet."));
    $("v-speaker").textContent = Y.speaker && S.byName(Y.speaker) ? `When something is wrong they look at ${Y.speaker}.` : "";
  }
  function renderBook() {
    if (!Y) return; const ul = $("v-days"); ul.textContent = ""; const last = Y.days[Y.days.length - 1]; $("v-bookby").textContent = last ? `Written every evening by whoever keeps the computer. Now that is ${last.by}.` + (S.Minds.enabled ? "" : " Turn on Claude minds to have Claude write it.") : "The first page is written this evening.";
    Y.days.slice(-14).reverse().forEach(q => { const li = el("li"), m = el("div", "meta"); m.appendChild(el("span", null, `Day ${q.d}`)); if (q.src === "claude") m.appendChild(srcTag("claude")); li.appendChild(m); li.appendChild(el("p", null, q.text)); ul.appendChild(li); });
  }
  // The picture: pairs and parents for everybody, likes and dislikes only for the one you follow. Positions settle by pushing and pulling, and are kept.
  const placed = new Map(), NS = "http://www.w3.org/2000/svg", sv = (t, at) => { const e = document.createElementNS(NS, t); for (const k in at) e.setAttribute(k, at[k]); return e; }, PW = 348, PH = 300; let tieKey = "";
  function settle(names, ties, me) {
    for (const n of [...placed.keys()]) if (!names.includes(n)) placed.delete(n); let fresh = 0;
    names.forEach((n, i) => { if (placed.has(n)) return; fresh++; const t = ties.find(q => (q.a === n && placed.has(q.b)) || (q.b === n && placed.has(q.a))), p = t && placed.get(t.a === n ? t.b : t.a), g = i * 2.4; placed.set(n, p ? { x: p.x + Math.cos(g) * 14, y: p.y + Math.sin(g) * 14 } : { x: PW / 2 + Math.cos(g) * (20 + i * 3), y: PH / 2 + Math.sin(g) * (20 + i * 2.5) }); });
    const P = names.map(n => placed.get(n)), at = new Map(names.map((n, i) => [n, i])), pull = ties.filter(q => q.k === "pair" || q.k === "kin").map(q => [at.get(q.a), at.get(q.b), q.k === "pair" ? 24 : 36]); const N = fresh > 3 ? 260 : 40;
    for (let s = 0; s < N; s++) { const cool = 1 - s / N, F = P.map(p => [(PW / 2 - p.x) * 0.007, (PH / 2 - p.y) * 0.0105]);
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { let dx = P[i].x - P[j].x, dy = P[i].y - P[j].y; const d2 = Math.max(16, dx * dx + dy * dy), f = 900 / d2; if (d2 > 14000) continue; const d = Math.sqrt(d2); dx = dx / d || 0.1; dy = dy / d || 0.1; F[i][0] += dx * f; F[i][1] += dy * f; F[j][0] -= dx * f; F[j][1] -= dy * f; }
      for (const [i, j, L] of pull) { const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d = Math.hypot(dx, dy) || 1, f = (d - L) * 0.09; F[i][0] += dx / d * f; F[i][1] += dy / d * f; F[j][0] -= dx / d * f; F[j][1] -= dy / d * f; }
      P.forEach((p, i) => { const m = 1 + cool * 7, l = Math.hypot(F[i][0], F[i][1]) || 1, k = Math.min(1, m / l); p.x = Math.max(16, Math.min(PW - 16, p.x + F[i][0] * k)); p.y = Math.max(20, Math.min(PH - 14, p.y + F[i][1] * k)); }); }
  }
  const age = a => { const d = Math.floor(S.ageOf(a)); return `${d} day${d === 1 ? "" : "s"} old`; }, some = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1];
  function renderTies(force) {
    if (!Y || civPanel.hidden || tab !== "ties") return; const me = V.cam.target && S.agents.includes(V.cam.target) ? V.cam.target : S.agents[0], svg = $("v-svg"); if (!me) { svg.textContent = ""; $("v-tie-say").textContent = "Nobody is left."; return; }
    const ties = Y.ties(me), k = me.name + "|" + S.agents.map(a => a.name + (S.isChick(a) ? "c" : "")).join() + "|" + ties.map(t => t.a + t.k + t.b).join() + "|" + S.eggs.length; if (k === tieKey) return; tieKey = k;
    const names = S.agents.map(a => a.name); settle(names, ties, me); svg.textContent = ""; $("v-tip").hidden = true; $("v-net").style.setProperty("--who", me.color);
    const mine = new Set(ties.filter(t => t.a === me.name || t.b === me.name).flatMap(t => [t.a, t.b])); mine.add(me.name);
    for (const kind of ["kin", "wary", "fond", "pair"]) for (const t of ties) if (t.k === kind) { const p = placed.get(t.a), q = placed.get(t.b); svg.appendChild(sv("line", { class: kind, x1: p.x.toFixed(1), y1: p.y.toFixed(1), x2: q.x.toFixed(1), y2: q.y.toFixed(1) })); }
    for (const a of S.agents) { const p = placed.get(a.name); svg.appendChild(sv("circle", { class: "dot" + (a === me ? " me" : mine.has(a.name) ? " near" : ""), cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: a === me ? 9 : S.isChick(a) ? 4.5 : 6.5 })); }
    const taken = []; for (const n of [me.name, ...[...mine].filter(n => n !== me.name)]) { const p = placed.get(n), w = n.length * 3.4 + 3, tries = [[0, -12], [0, 21], [w + 10, 4], [-w - 10, 4]].map(([x, y]) => [Math.max(w + 2, Math.min(PW - w - 2, p.x + x)), p.y + y]).filter(q => q[1] > 11 && q[1] < PH - 3); const spot = tries.find(q => !taken.some(o => Math.abs(o[0] - q[0]) < o[2] + w && Math.abs(o[1] - q[1]) < 13) && !names.some(m => { const o = placed.get(m); return m !== n && Math.abs(o.x - q[0]) < w + 5 && Math.abs(o.y - q[1] + 4) < 10; })) || (n === me.name ? tries[0] : null); if (!spot) continue; taken.push([spot[0], spot[1], w]); const t = sv("text", { x: spot[0].toFixed(1), y: spot[1].toFixed(1) }); t.textContent = n; svg.appendChild(t); }
    for (const a of S.agents) { const p = placed.get(a.name), h = sv("circle", { class: "hit", cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: 13 }); h.addEventListener("click", () => follow(a)); h.addEventListener("pointerenter", () => tip(a, me)); h.addEventListener("pointerleave", () => { $("v-tip").hidden = true; }); svg.appendChild(h); }
    const T = kd => ties.filter(t => t.k === kd && (t.a === me.name || t.b === me.name)), other = t => t.a === me.name ? t.b : t.a, kids = T("kin").filter(t => t.a === me.name).map(t => t.b), folks = T("kin").filter(t => t.b === me.name).map(t => t.a), say = [];
    say.push(me.mate && S.byName(me.mate) ? `${me.name} is paired with ${me.mate}.` : S.isChick(me) ? `${me.name} is a chick, ${age(me)}.` : `${me.name} has no mate.`); if (kids.length) say.push(`${kids.length === 1 ? "One child here" : kids.length + " children here"}: ${some(kids)}.`); if (folks.length) say.push(`Child of ${some(folks)}.`); if (T("fond").length) say.push(`Likes ${some(T("fond").map(other))}.`); if (T("wary").length) say.push(`Keeps away from ${some(T("wary").map(other))}.`); $("v-tie-say").textContent = say.join(" ");
    const key = $("v-key"); key.textContent = ""; for (const [kd, lab] of [["pair", "a pair"], ["kin", "parent and child"], ["fond", `${me.name} likes`], ["wary", `${me.name} avoids`]]) { if ((kd === "fond" || kd === "wary") && !T(kd).length) continue; const s = el("span"), g = sv("svg", { viewBox: "0 0 26 8", "aria-hidden": "true" }), l = sv("line", { class: kd, x1: 2, y1: 4, x2: 24, y2: 4 }); g.appendChild(l); s.appendChild(g); s.appendChild(document.createTextNode(lab)); key.appendChild(s); }
    const F = Y.families(), ul = $("v-fam"), nm = a => { const b = el("button", "nm", a.name); b.addEventListener("click", () => follow(a)); return b; }, row = (li, l) => l.forEach((a, i) => { if (i) li.appendChild(document.createTextNode(i === l.length - 1 ? " and " : ", ")); li.appendChild(nm(a)); }); ul.textContent = "";
    F.families.forEach(f => { const li = el("li"); row(li, f.heads); if (f.kids.length) { li.appendChild(document.createTextNode(f.kids.length === 1 ? ", child " : ", children ")); row(li, f.kids); } if (f.egg) li.appendChild(document.createTextNode(f.kids.length ? ", and an egg" : ", with an egg")); ul.appendChild(li); }); if (!F.families.length) ul.appendChild(el("li", null, "No families yet."));
    const al = $("v-alone"); al.textContent = ""; $("v-alonesec").hidden = !F.alone.length; F.alone.forEach(a => al.appendChild(nm(a)));
  }
  function tip(a, me) {
    const t = $("v-tip"), p = placed.get(a.name), r = me.rel[a.name], w = $("v-net").clientWidth / PW; t.textContent = ""; t.appendChild(el("b", null, a.name)); t.appendChild(document.createTextNode(age(a) + (a.mate && S.byName(a.mate) ? `, paired with ${a.mate}` : "") + (a !== me && r ? `. ${me.name} is ${r.aff > 0.75 ? "very fond of" : r.aff > 0.5 ? "fond of" : r.aff > 0.2 ? "friendly with" : r.aff > -0.2 ? "neutral about" : "wary of"} ${a.name}.` : "."))); t.hidden = false;
    const W2 = t.offsetWidth, H2 = t.offsetHeight; t.style.left = Math.max(4, Math.min($("v-net").clientWidth - W2 - 4, p.x * w - W2 / 2)) + "px"; t.style.top = (p.y * w > H2 + 20 ? p.y * w - H2 - 14 : p.y * w + 16) + "px";
  }
  // What stands since the waking, one line each.
  function renderAges() {
    const L = G ? G.lines() : [], ul = $("v-late"); $("v-latesec").hidden = !L.length; ul.textContent = "";
    for (const [name, text, said] of L) { const li = el("li"); li.appendChild(el("b", null, name)); li.appendChild(el("div", null, text)); if (said) { const q = el("div", "said", `"${said}"`); q.append(" ", srcTag("own")); li.appendChild(q); } ul.appendChild(li); }
  }
  function renderCiv() {
    if (!C) return; const age = C.ERAS[C.era]; if ($("era").textContent !== age) { $("era").textContent = age; document.documentElement.classList.toggle("awake", C.awake); }
    if (civPanel.hidden) return;
    const st = C.status(), k = [window.FrostSelf ? window.FrostSelf.you.n : 0, C.era, C.built.length, C.chronicle.length, C.slabs.length, st && st.name, st && Math.round(st.n * 50), S.agents.map(a => a.ideas.size + ":" + a.stage).join(), C.store, G && G.lines().join(), Y && Y.laws.length + ":" + Y.speaker + ":" + Y.days.length + ":" + (Y.days.length ? Y.days[Y.days.length - 1].text.length : 0)].join("|"); if (k === civKey) { renderTies(); return; } civKey = k;
    $("v-era").textContent = age; $("v-now").textContent = !st ? "Everything they planned is built." : st.need.length ? `Next: ${st.name}. Nobody here knows ${st.need.join(" or ")} yet.` : `Building: ${st.name}, ${Math.round(st.n * 100)}% done.`;
    $("v-bar").style.width = Math.round((st ? st.n : 1) * 100) + "%";
    const ideas = $("v-ideas"); ideas.textContent = ""; for (const id in C.IDEAS) { const n = S.agents.filter(a => a.ideas.has(id)).length, w = C.written.has(id); if (!n && !w) continue; const c = el("span", "idea" + (w ? " kept" : ""), C.IDEAS[id][0] + " " + n); c.title = w ? "Cut into stone: it can't be lost" : `${n} know it. If they all die, it is lost.`; ideas.appendChild(c); }
    if (!ideas.children.length) ideas.appendChild(el("span", "hint", "No ideas yet."));
    const F = window.FrostSelf, u = F && F.you; $("v-yousec").hidden = !u || u.n < 4; if (u && u.n >= 4) $("v-you").textContent = `They guess what you will do next, and were right ${Math.round(F.rate(u) * 100)}% of the last ${Math.min(u.n, 120)} times. Always saying your commonest move would get ${Math.round(F.plain(u) * 100)}%.`; const minds = $("v-minds"); minds.textContent = ""; C.STAGES.forEach((s, i) => { const n = S.agents.filter(a => (a.stage || 0) === i).length; const li = el("li"); li.appendChild(el("span", null, s[0])); const b = el("div", "bar"), f = el("i"); f.style.width = (n / Math.max(1, S.agents.length) * 100) + "%"; b.appendChild(f); li.appendChild(b); li.appendChild(el("span", "v", String(n))); minds.appendChild(li); });
    renderStore(); renderAges(); renderTies(true); renderBook();
    const slabs = $("v-slabs"); slabs.textContent = ""; $("v-slabsec").hidden = !C.slabs.length; C.slabs.slice(-8).forEach(q => { const li = el("li"); li.appendChild(el("b", null, `"${q.text}"`)); if (q.by) li.appendChild(el("span", "imp", q.by)); slabs.appendChild(li); });
    const ch = $("v-chron"); ch.textContent = ""; C.chronicle.slice().reverse().forEach(q => { const li = el("li"); li.appendChild(el("span", "imp", `Day ${q.d} `)); li.appendChild(el("b", null, q.text)); ch.appendChild(li); }); if (!C.chronicle.length) ch.appendChild(el("li", null, "Nothing worth cutting into stone yet."));
  }
  $("openCiv").addEventListener("click", () => toggleCiv()); $("v-close").addEventListener("click", () => { toggleCiv(false); $("openCiv").focus(); });
  let sure = 0; $("v-reset").addEventListener("click", async () => { const b = $("v-reset"); if (performance.now() - sure > 6000) { sure = performance.now(); b.textContent = "Erase this island for good?"; setTimeout(() => { if (performance.now() - sure >= 5900) b.textContent = "Start a new island"; }, 6000); return; } b.disabled = true; b.textContent = "Erasing…"; let ok = true; try { ok = await Save.erase(); } catch (e) { ok = false; } if (ok === false) { b.disabled = false; b.textContent = "Couldn't erase it. Try again"; return; } location.reload(); });

  // ---- saving ----
  function renderSave() { if (!Save) return; const s = Save.state, ago = Save.at ? Math.round((Date.now() - Save.at) / 1000) : 0, t = { starting: "connecting to the save…", on: "saving is on", saved: ago < 90 ? "saved just now" : `saved ${Math.round(ago / 60)} min ago`, retrying: "couldn't save, trying again", elsewhere: "open in another tab, not saving here", off: "not saved on this page" }[s] || ""; if ($("feedCount").textContent !== t) $("feedCount").textContent = t; }
  window.addEventListener("frost:restored", e => { whoKey = ""; civKey = ""; cardKey = ""; list.textContent = ""; S.feedLog.forEach(addEvent); if (!S.agents.includes(V.cam.target) && S.agents.length) V.setTarget(S.agents[0]); renderWho(); renderCard(true); const m = Math.round(((e.detail || {}).away || 0) / 6e4); if (m > 1) addEvent({ kind: "world", min: S.clock.min, text: `You were away for ${m < 90 ? m + " minutes" : m < 2880 ? Math.round(m / 60) + " hours" : Math.round(m / 1440) + " days"}. The island stood still, and they noticed.` }); });

  // ---- they can see the camera ----
  let lookAt = performance.now(), stillSaid = 0;
  function eye() {
    const now = performance.now(), dt = Math.min(2, (now - lookAt) / 1000); lookAt = now; if (!C || document.hidden) return; C.look(V.camera.position.x - 0.5, V.camera.position.z - 0.5, V.cam.mode === "overview" ? null : V.cam.target, dt);
    const a = V.cam.target; if (S.clock.paused && a && a.stage >= 5 && !a.dead && now - stillSaid > 45000) { if (!eye.t) eye.t = now; if (now - eye.t > 6000) { stillSaid = now; a.speech = ["You stopped the sun. I can still see you.", "Everyone else has stopped. Why haven't I?", "It is very quiet when you do this."][C.deeds.pauses % 3]; a.speechUntil = now + 7000; } } else if (!S.clock.paused) eye.t = 0;
  }

  // ---- whisper ----
  $("w-form").addEventListener("submit", e => {
    e.preventDefault();
    const inp = $("w-input"), text = inp.value.trim(); if (!text) return;
    inp.value = ""; const a = V.cam.target;
    $("w-hint").textContent = S.Minds.enabled ? `${a.name} is thinking about it…` : `${a.name} heard you.`;
    S.Minds.whisper(a, text).then(() => { $("w-hint").textContent = "It hears a voice on the wind, remembers it, and may change its plans."; renderCard(true); });
  });

  // ---- feed ----
  const list = $("feedList");
  function srcTag(src) { const s = el("span", "src" + (src === "claude" ? " claude" : src === "own" ? " own" : ""), { claude: "voiced by Claude", own: "its own network", knows: "really happened" }[src] || "local mind"); s.title = { claude: "Written by Claude, in character", own: "Written word by word by this penguin's own small neural network", knows: "A line about something the simulation measured" }[src] || "Built from the simulation's own rules and memories"; return s; }
  function addEvent(e) {
    const box = el("div", "ev " + e.kind);
    const meta = el("div", "meta"); meta.appendChild(el("span", null, `Day ${S.dayOf(e.min)} ${S.hhmm(e.min)}`));
    if (e.kind === "talk") {
      meta.appendChild(el("span", null, `· ${e.a} and ${e.b}`)); meta.appendChild(srcTag(e.source)); box.appendChild(meta);
      for (const l of e.lines) { const p = el("div", "line"); const b = el("b", null, l.speaker + ": "); const ag = S.byName(l.speaker); if (ag) b.style.color = ag.color; p.appendChild(b); p.appendChild(document.createTextNode(l.text + (l.own ? " " : ""))); if (l.own) p.appendChild(srcTag("own")); box.appendChild(p); }
    } else if (e.kind === "plan") {
      meta.appendChild(el("span", null, `· ${e.who}'s plan`)); meta.appendChild(srcTag(e.source)); box.appendChild(meta); box.appendChild(el("div", null, e.text));
    } else if (e.kind === "reflect") {
      meta.appendChild(el("span", null, `· ${e.who} reflects`)); meta.appendChild(srcTag(e.source)); box.appendChild(meta); box.appendChild(el("div", null, e.text));
    } else if (e.kind === "whisper") {
      meta.appendChild(el("span", null, `· you, to ${e.who}`)); box.appendChild(meta); box.appendChild(el("div", null, `"${e.text}"`));
    } else if (e.kind === "reply") {
      meta.appendChild(el("span", null, `· ${e.who} answers`)); meta.appendChild(srcTag(e.source)); box.appendChild(meta); box.appendChild(el("div", null, e.text + (e.goal ? ` (now: ${GOAL_TEXT[e.goal] || e.goal})` : "")));
    } else if (e.kind === "journal") {
      meta.appendChild(el("span", null, `· ${e.who}'s journal`)); meta.appendChild(srcTag(e.source)); box.appendChild(meta); box.appendChild(el("div", null, e.text));
    } else if (e.kind === "council") {
      meta.appendChild(el("span", null, "· in the First Circle")); box.appendChild(meta); const p = el("div"); p.appendChild(el("b", null, e.who + ": ")); p.appendChild(document.createTextNode(e.text)); box.appendChild(p);
    } else { if (e.who && (e.kind === "address" || e.kind === "ask")) meta.appendChild(el("span", null, `· ${e.who}, to you`)); if (e.source) meta.appendChild(srcTag(e.source)); box.appendChild(meta); box.appendChild(el("div", null, e.text)); }
    if (CHATTER[e.kind]) box.classList.add("chat");
    else if (!ONCE[e.kind] && e.text) { // the same small thing again: one line with a count
      const names = new Set(S.agents.concat(S.graves || []).map(a => a.name)), k = e.kind + " " + e.text.split(/\b/).map(w => names.has(w) ? "_" : w).join("").replace(/\d+/g, "#"), shown = [...list.children].filter(n => !n.classList.contains("chat")).slice(0, 14), same = shown.find(n => n.dataset.k === k);
      box.dataset.k = k; if (same) { const n = +same.dataset.n + 1; same.remove(); box.dataset.n = n; meta.appendChild(el("span", "times", `×${n}`)); } else box.dataset.n = 1;
    }
    list.insertBefore(box, list.firstChild);
    while (list.children.length > 160) { const c = list.querySelectorAll(".ev.chat"); list.removeChild(c.length > 40 ? c[c.length - 1] : list.lastChild); }
  }
  const CHATTER = { talk: 1, plan: 1, reflect: 1, journal: 1 }, ONCE = { death: 1, address: 1, ask: 1, whisper: 1, reply: 1, council: 1, god: 1 };
  $("f-chat").addEventListener("click", () => { const on = !list.classList.contains("all"); list.classList.toggle("all", on); $("f-chat").setAttribute("aria-pressed", String(on)); $("f-chat").textContent = on ? "Hide chatter and plans" : "Show chatter and plans"; });
  // Seed with the latest log lines from the island's own history, then live events.
  (D.log || []).slice(-4).forEach(l => addEvent({ kind: "world", min: l.t * 6, text: l.text }));
  S.feedLog.forEach(addEvent);
  S.onFeed(addEvent);

  // ---- minds ----
  const mindsBtn = $("minds"), mstate = $("mstate");
  function renderMinds() {
    const M = S.Minds;
    const txt = { local: "local", claude: `on · ${M.calls} call${M.calls === 1 ? "" : "s"}`, unavailable: "not available here", declined: "declined", resting: "resting (rate limit)", fallback: "local for now", connecting: "connecting…", budget: `rested after ${M.calls} calls` }[M.status] || M.status;
    mstate.textContent = txt; mindsBtn.classList.toggle("on", M.enabled);
    mindsBtn.firstChild.textContent = M.enabled ? "Claude minds" : "Voice minds with Claude";
  }
  mindsBtn.addEventListener("click", async () => {
    const M = S.Minds;
    if (M.enabled) { M.disable(); renderMinds(); return; }
    M.status = "connecting"; renderMinds();
    const ok = await M.enable(); renderMinds();
    if (ok) { M.lastCall = -1e9; M.planDay(S.dayOf(S.clock.min)); } // first call asks permission
  });

  // ---- drawers on small screens ----
  const DRAWERS = ["card", "feed"], isOpen = id => $(id).classList.contains("open");
  function drawer(id) { const on = !isOpen(id); toggleCiv(false); if (small.matches) { toggleGod(false); togglePlaces(false); if (!talkBar.hidden) closeTalk(); for (const d of DRAWERS) $(d).classList.remove("open"); } $(id).classList.toggle("open", on); if (on) more(false); layout(); }
  $("openCard").addEventListener("click", () => drawer("card")); $("openFeed").addEventListener("click", () => drawer("feed"));
  const dock = $("dock"), root = document.documentElement, small = window.matchMedia("(max-width: 860px), (max-width: 960px) and (max-height: 500px)");
  function more(on) { dock.classList.toggle("open", on); $("openMore").setAttribute("aria-expanded", String(on)); }
  $("openMore").addEventListener("click", () => { const on = !dock.classList.contains("open"); if (on) { toggleGod(false); toggleCiv(false); togglePlaces(false); if (!talkBar.hidden) closeTalk(); for (const d of DRAWERS) $(d).classList.remove("open"); } more(on); layout(); }); // on a small screen there is room for one or the other
  // Escape closes what is open, one thing at a time, and gives the focus back to the button that opened it.
  function shut() {
    if (!talkBar.hidden) { closeTalk(); talkBtn.focus(); } else if (!godPanel.hidden) { toggleGod(false); $("openGod").focus(); } else if (!placePanel.hidden) { togglePlaces(false); fromPlaces(); } else if (!$("civ").hidden) { toggleCiv(false); $("openCiv").focus(); }
    else if (DRAWERS.some(isOpen)) { const d = DRAWERS.find(isOpen); drawer(d); $(d === "card" ? "openCard" : "openFeed").focus(); } else if (dock.classList.contains("open")) { more(false); $("openMore").focus(); }
    layout();
  }
  // Opened from the keyboard: go on from inside the panel. (Talk puts the focus in its own box.)
  for (const id of ["god", "places", "civ", "card", "feed"]) $(id).tabIndex = -1;
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("button[aria-controls][aria-expanded]"); if (b && e.detail === 0 && b.getAttribute("aria-expanded") === "true" && !["more", "talk"].includes(b.getAttribute("aria-controls"))) $(b.getAttribute("aria-controls")).focus({ preventScroll: true }); if (b) requestAnimationFrame(layout); });
  // Sizes that the panels and the camera need: how high the dock and the top bar are, and how much of a phone's picture a drawer covers.
  let dockH = -1, topH = -1, tucked = null, had = false;
  function layout() {
    if (tucked !== small.matches) { tucked = small.matches; const to = tucked ? $("more") : $("top"), before = tucked ? $("more").querySelector(".hint") : null; for (const id of ["sound", "theme"]) to.insertBefore($(id), before); if (!tucked) more(false); }
    const any = ["civ", "god", "places", "talk"].some(id => !$(id).hidden) || (tucked && DRAWERS.some(isOpen)); if (any && !had && tucked) more(false); had = any;
    const goal = $("goal"), side = window.matchMedia("(max-width: 960px) and (max-height: 500px)").matches; goal.style.top = `calc(${$("top").offsetHeight + (small.matches ? 14 : 18)}px + var(--st, 0px))`;
    document.body.classList.toggle("panel-open", ["civ", "god", "places", "talk"].some(id => !$(id).hidden) || DRAWERS.some(isOpen));
    const a = dock.offsetHeight, b = $("top").offsetHeight + (side || (!small.matches && window.innerWidth > 1180) ? 0 : goal.offsetHeight + 6); if (a !== dockH) root.style.setProperty("--dockH", (dockH = a) + "px"); if (b !== topH) root.style.setProperty("--topH", (topH = b) + "px");
    for (const [d, k] of [["card", "openCard"], ["feed", "openFeed"]]) $(k).setAttribute("aria-expanded", String(isOpen(d)));
    let lift = 0; if (small.matches && V.cam.mode !== "cinematic") { const H = window.innerHeight, W = window.innerWidth; let floor = dock.getBoundingClientRect().top; for (const id of ["card", "feed", "civ", "god", "places", "talk"]) { const r = $(id).getBoundingClientRect(); if (r.height > 0 && r.width > W * 0.7) floor = Math.min(floor, r.top); } lift = Math.max(0, Math.min(0.62, (H - floor - topH) / H)); } V.cam.lift = lift;
  }
  window.addEventListener("resize", layout); if (window.ResizeObserver) { const ro = new ResizeObserver(layout); ro.observe(dock); ro.observe($("top")); } layout();
  // A phone's keyboard covers the page instead of shrinking it.
  const vv = window.visualViewport; if (vv) { const keys = () => { const k = Math.max(0, window.innerHeight - vv.height - vv.offsetTop); root.style.setProperty("--kb", k + "px"); root.classList.toggle("typing", k > 120); }; vv.addEventListener("resize", keys); vv.addEventListener("scroll", keys); }
  // The big moments, read out one at a time by a screen reader. The feed itself stays quiet: it never stops.
  const news = [], ALOUD = { death: 3, god: 3, address: 2, ask: 2, life: 1, civ: 1 }; let toldAt = -1e9;
  S.onFeed(e => { const k = ALOUD[e.kind]; if (k && e.text) { news.push({ k, text: (e.who && (e.kind === "address" || e.kind === "ask") ? e.who + ": " : "") + e.text }); news.sort((p, q) => q.k - p.k); news.length = Math.min(news.length, 3); } });
  window.addEventListener("frost:select", () => { const a = V.cam.target; if (a && a.name) { news.length = 0; toldAt = performance.now(); $("say").textContent = `Following ${a.name}.`; } });
  function announce() { if (!news.length || performance.now() - toldAt < 9000) return; toldAt = performance.now(); $("say").textContent = news.shift().text; }

  // ---- loop ----
  setInterval(() => { watchSkip(); renderGoal(); eye(); renderMind(); renderCiv(); renderSave(); renderTop(); renderWho(); renderColony(); renderCard(); renderMinds(); renderGod(); renderPlaces(); renderTalk(); layout(); announce(); }, 400);
  renderGoal(); renderMind(); renderCiv(); renderSave(); renderTop(); renderColony(); renderCard(true); renderMinds(); renderTalk(); setPhase("idle"); layout();
  setTimeout(() => { $("help").style.opacity = "0"; }, 14000);
  requestAnimationFrame(() => requestAnimationFrame(() => { const l = $("loading"); l.style.transition = "opacity .6s"; l.style.opacity = "0"; setTimeout(() => l.remove(), 700); }));
})();
