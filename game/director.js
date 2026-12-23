/* The film director. In Cinema it decides what is worth watching, walks round to find a clear and well lit place for the camera, cuts
 * between a few sizes of shot, and moves on. It only watches: nothing here changes what happens on the island. (window.FrostDirector) */
(function () {
  "use strict";
  const PI = Math.PI, TAU = PI * 2, R = Math.random, rr = (a, b) => a + R() * (b - a), pick = a => a[R() * a.length | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, turn = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; }, ease = u => u * u * (3 - 2 * u);
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  // How each kind of shot is framed. fill: how much of the picture's height the subject takes. pitch: how far the camera looks down.
  const KINDS = {
    wide: { fov: 38, fill: 0.17, pitch: [0.05, 0.32], secs: [5, 8], drift: 0.035 },
    medium: { fov: 32, fill: 0.5, pitch: [0.0, 0.16], secs: [4, 6.5], push: 0.1 },
    close: { fov: 23, fill: 0.44, head: true, pitch: [-0.04, 0.12], secs: [3.4, 5.5], push: 0.05 },
    two: { fov: 32, fill: 0.42, pitch: [0.03, 0.16], secs: [4.5, 7], push: 0.07, pair: true },
    over: { fov: 27, fill: 0.36, head: true, pitch: [0.05, 0.13], secs: [3.4, 5.5], pair: true },
    side: { fov: 34, fill: 0.36, pitch: [0.03, 0.14], secs: [4.5, 7], goes: "with", from: "side" },
    front: { fov: 30, fill: 0.44, pitch: [0.02, 0.12], secs: [4, 6], goes: "with", from: "front" },
    behind: { fov: 40, fill: 0.3, pitch: [0.12, 0.3], secs: [4, 6], goes: "with", from: "back" },
    pass: { fov: 30, fill: 0.34, pitch: [0.02, 0.1], secs: [4.5, 7.5], goes: "past" },
    high: { fov: 34, fill: 0.15, pitch: [0.75, 1.05], secs: [4, 6.5], drift: 0.05, goes: "with" },
    sky: { fov: 58, fill: 0.2, pitch: [-0.02, 0.05], secs: [7, 10], drift: 0.012, up: 0.42 },
    place: { fov: 40, secs: [7, 10], drift: 0.03, crane: true },
  };
  const SCENES = { talk: ["two", "over", "over", "close", "two"], fight: ["side", "wide", "close", "medium"], hunt: ["behind", "front", "high", "side"], swim: ["side", "pass", "high", "front"], walk: ["pass", "side", "front", "wide", "behind"], slide: ["side", "pass", "front"], call: ["medium", "close", "wide"], quiet: ["wide", "medium", "close"], death: ["medium", "wide", "high"], born: ["medium", "close", "wide"], council: ["high", "wide", "medium", "wide"], place: ["place"], sky: ["sky"], stare: ["medium", "close"], inside: ["medium", "close", "wide"] };

  function build(o) {
    const { S, cam, camera, models, preds, solidAt, sea, sun, box, calm } = o, state = { on: false }; let shot = null, scene = null, look = V3(), pos = V3(), news = [], t = 0, side = 1, checked = 0, blocked = 0; const seen = new Map();
    S.onFeed(e => { if (["life", "event", "death", "civ", "world", "god"].includes(e.kind) && e.text) { news.push({ e, at: performance.now() }); if (news.length > 12) news.shift(); } });
    const tall = q => S.isChick && q.born !== undefined && S.isChick(q) || q.chick ? 0.44 : 0.62, model = q => models.get(q) || preds.get(q), inBox = (x, z) => x > box.x0 && x < box.x1 && z > box.y0 && z < box.y1;
    // Where somebody is, and where their eyes are.
    const spot = (q, v) => { const m = model(q); return m && m.root ? v.copy(m.root.position) : v.set(q.x + 0.5, 0, q.y + 0.5); }, flat = q => { const m = model(q); return q.swimming || !!(m && (m.tob || m.lay > 0.5)) || !!q.type; };
    const eyes = (q, v) => { spot(q, v); v.y += flat(q) ? 0.14 : tall(q) * 0.9 * (model(q) ? model(q).root.scale.x : 1); return v; };
    const pace = q => { const m = model(q); return m && m.v || 0; }, going = q => { const m = model(q); return m ? m.yaw : 0; };
    const doing = q => q.step && q.step.phase === "do" ? q.step.id : "";

    // ---------- what is going on ----------
    function stories() {
      const L = [], now = performance.now(), A = S.agents, fresh = n => now - n.at < 9000, add = (key, kind, score, who, title, line) => L.push({ key, kind, score, who, title, line });
      for (const n of news) if (fresh(n) && !n.used) { const e = n.e, a = e.who && A.find(b => b.name === e.who); if (e.kind === "death") { const d = [...models.keys()].find(q => q.dead && q.name === e.who); if (d) add("n" + n.at, "death", 11, [d], d.name, e.text); } else if (a) add("n" + n.at, a.swimming ? "swim" : /hatches|egg|pair/.test(e.text) ? "born" : pace(a) > 0.5 ? "walk" : "quiet", /the bell/.test(e.text) ? 10.5 : e.kind === "life" ? 8.5 : 6.5, [a], a.name, e.text); L.length && L[L.length - 1].key === "n" + n.at && (L[L.length - 1].news = n); }
      for (const p of S.predators) if (p.mode === "hunt" && p.target && !p.target.hatch) add("h" + p.id, "hunt", 9.5, [p.target, p], { seal: "Leopard seal", orca: "Orca", skua: "Skua" }[p.type], `Hunting ${p.target.name || "one of the colony"}.`);
      for (const a of A) {
        const m = models.get(a); if (!m || a.dead) continue; const id = doing(a), v = pace(a), n = a.name;
        if (a.foe || a.anim === "fight") add("f" + n, "fight", 9, [a], n, "Fighting."); else if (a.flee) add("r" + n, "hunt", 8, [a], n, "Running for its life.");
        else if (a.stareUntil > now) add("s" + n, "stare", 8, [a], n, "It has noticed you.");
        else if (a.convo && a.convo.a === n) { const b = A.find(q => q.name === a.convo.b); if (b) add("c" + n + b.name, "talk", 6, [a, b], `${n} and ${b.name}`, "Talking."); }
        else if (a.call && a.call.end > o.time() + 1) add("b" + n, "call", 5.2, [a], n, "Calling to the colony.");
        else if (a.step && a.step.id === "workSite" && window.FrostCiv && window.FrostCiv.crewed && window.FrostCiv.crewed(a)) add("o" + n, a.swimming ? "swim" : v > 0.4 ? "walk" : "quiet", a.swimming ? 6 : 5.6, [a], n, a.swimming ? "On the way to Skua Rock with a stone." : "Building the far light.");
        else if (a.swimming) add("w" + n, "swim", v > 1 ? 5 : 3, [a], n, v > 1 ? "Out at sea." : "Fishing."); else if (m.tob) add("t" + n, "slide", 5.5, [a], n, "Sliding on its belly.");
        else if (inBox(a.x + 0.5, a.y + 0.5)) add("i" + n, "inside", id === "browse" || a.anim === "type" ? 4.2 : 2, [a], n, a.anim === "type" ? "At the computer." : "In the station.");
        else if (id === "vigil" && a.step.center && a.step.center.council) continue; else if (id === "court" || a.anim === "display") add("d" + n, "born", 6.5, [a], n, "Bowing to someone it likes."); else if (a.step && a.step.id === "stock" && a.inv.fish) add("g" + n, v > 0.4 ? "walk" : "quiet", 5.4, [a], n, "Taking fish to the store.");
        else if (id === "tendLight") add("j" + n, "quiet", 8, [a], n, "Lighting the fire on Skua Rock."); else if (id === "askWall") add("j" + n, "stare", 8.5, [a], n, "Asking the dead.");
        else if (a.anim === "mirror" || a.anim === "vigil") add("m" + n, "stare", 6, [a], n, a.anim === "mirror" ? "Looking at itself in the water." : "At the Thinking Stone.");
        else if (a.anim === "build") add("u" + n, "quiet", 4.5, [a], n, "Building."); else if (a.anim === "brood") add("e" + n, "born", 4, [a], n, "Keeping an egg warm."); else if (a.relic !== null && a.relic >= 0) add("l" + n, "walk", 5, [a], n, "Carrying something home.");
        else add("q" + n, v > 0.4 ? "walk" : "quiet", v > 0.4 ? 3 : 2.2, [a], n, a.anim === "sleep" ? "Asleep." : a.goal && o.label(a.goal) ? o.label(a.goal) + "." : "");
      }
      const Y = window.FrostSociety, sit = Y && Y.council; if (sit) { const lead = A.find(q => q.name === sit.by), v = A.filter(q => doing(q) === "vigil"), sp = v.find(q => q !== lead && q.speechUntil > now); // the council in the First Circle
        if (lead && v.includes(lead) && sit.i >= 0) { const L0 = Y.LAWS.find(l => l.id === sit.law); if (sit.i > 4) add("k" + sit.from + "v", "council", 10.4, [lead], "The vote", L0.text); else if (sp && sit.i !== 4) add("k" + sit.from + sp.name, "talk", 10.2, [sp, lead], "The council", L0.text); else add("k" + sit.from + sit.i, "council", 10, [lead], "The council", L0.text); }
        else if (lead) add("k" + sit.from + "g", "walk", 6.5, [lead], "The council", `${lead.name} has called everyone to the First Circle.`); }
      const el = S.sunElevation(S.clock.min), low = Math.abs(el - 0.05) < 0.14, dull = S.weather.kind === "fog" || S.weather.kind === "blizzard"; const late = window.FrostAges, dark = el < -0.05, burning = !!late && !!late.lamp(); if (!dull || burning && dark) for (const p of o.places) if (!p.work || p.on && window.FrostCiv.built.includes(p.work)) add("p" + p.id, "place", (low ? 4.6 : 3) + (p.id === "colony" ? 0.5 : 0) + (p.id === "light" ? burning ? dark ? 3 : 1 : -1 : dull ? -3 : 0), [p], p.name || "The colony", p.id === "light" ? burning ? `${late.lit.by} is keeping it tonight.` : "Nobody has lit it." : S.weather.kind === "clear" && low ? (S.hourOf(S.clock.min) < 12 ? "Sunrise." : "Sunset.") : "");
      { const sp = window.FrostSpace, pad = o.places.find(p => p.id === "launchpad"); if (sp && pad && pad.on && sp.phase !== "none") { const hot = sp.phase === "countdown" || sp.phase === "ascent"; add("space", "place", hot ? 40 : sp.phase === "return" ? 14 : 5, [pad], hot ? "Lift-off" : sp.phase === "orbit" ? "In orbit" : sp.phase === "return" ? "Coming home" : "The rocket", hot ? "The colony is going up." : sp.phase === "orbit" ? "The pad is empty. They are up there." : sp.phase === "return" ? "Look up: the parachute." : "It stands ready on the pad."); } }
      if (o.aurora() > 0.25) { const a = A.find(q => !q.swimming && !q.dead && !inBox(q.x + 0.5, q.y + 0.5)); if (a) add("aurora", "sky", 7, [a], "Aurora", "Over the island."); }
      for (const s of L) { const last = seen.get(s.key[0] + (s.who[0].name || s.who[0].id || "")); s.score += R() * 1.6 - (last === undefined || s.key[0] === "k" ? 0 : 6 * Math.exp(-(t - last) / 45)); if (scene && scene.kind === s.kind) s.score -= 1.6; }
      return L.sort((a, b) => b.score - a.score);
    }

    // ---------- finding a place for the camera ----------
    const LOW = { grave: 0.45, campfire: 0.4, nest: 0.3, stone_wall: 0.5, wall: 0.5, cairn: 0.7 }; // what stands lower than a camera; everything else is taller than it
    const a1 = V3(), a2 = V3(), a3 = V3(), sight = V3();
    const seenTuft = new Set();
    // How much of the line from the subject to the camera is free, less what else stands in the way.
    function clear(from, x, y, z, who) {
      const dx = x - from.x, dy = y - from.y, dz = z - from.z, d = Math.hypot(dx, dy, dz), n = Math.max(4, Math.ceil(d / 0.3)), in0 = inBox(from.x, from.z); let bad = 0; seenTuft.clear();
      if (in0 !== inBox(x, z)) return 9; for (let i = 1; i <= n; i++) { const k = i / n, px = from.x + dx * k, pz = from.z + dz * k; if (!in0 && solidAt(px, pz) + 0.07 > from.y + dy * k) return 9; const c = S.tileAt(Math.floor(px), Math.floor(pz)); if (c === "H") return 9; const s = S.structs[Math.floor(px) + "," + Math.floor(pz)]; if (s && from.y + dy * k < (LOW[s.type] || 2.4) + solidAt(px, pz)) bad += LOW[s.type] ? 0.6 : 2.5;
        if (c === "M") for (const g of o.grass(Math.floor(px), Math.floor(pz))) { if (seenTuft.has(g)) continue; const u = clamp(((g.x - from.x) * dx + (g.z - from.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (from.y + dy * u < g.y + 0.5 * g.sy + (u > 0.8 ? 0.15 : 0) && Math.hypot(from.x + dx * u - g.x, from.z + dz * u - g.z) < 0.24 * g.s + (u > 0.8 ? 0.16 : 0)) { seenTuft.add(g); bad += u > 0.7 ? 1.1 : u > 0.3 ? 0.4 : 0.08; } } }
      for (const [q, m] of models) if (!who.includes(q)) { const p = m.root.position, u = clamp(((p.x - from.x) * dx + (p.z - from.z) * dz) / (dx * dx + dz * dz || 1), 0, 1.05); if (Math.hypot(from.x + dx * u - p.x, from.z + dz * u - p.z) < 0.24 && Math.abs(from.y + dy * u - p.y - 0.3) < 0.45) bad += 1.6; if (Math.hypot(x - p.x, z - p.z) < 0.75) bad += 1.1; }
      for (const b of o.beasts()) { const u = clamp(((b.x - from.x) * dx + (b.z - from.z) * dz) / (dx * dx + dz * dz || 1), 0, 1.1); if (from.y + dy * u < b.h + 0.1 && Math.hypot(from.x + dx * u - b.x, from.z + dz * u - b.z) < b.r) bad += 2.2; }
      return bad;
    }
    // The last word on a good spot: does a pipe, a mast, a crane or a wall cut the picture? Five lines to it, tested against the real shapes.
    const ray = new THREE.Raycaster(), rd = V3(), rs = V3(); ray.camera = camera;
    function open(from, p) { if (!o.solids.length) return true; for (const [sx, sy] of [[0, 0], [0, -0.3], [0.22, -0.1], [-0.22, -0.1], [0, 0.12]]) { const nx = Math.cos(p.az), nz = -Math.sin(p.az); rs.set(from.x + nx * sx, from.y + sy, from.z + nz * sx); rd.set(p.x - rs.x, p.y - rs.y, p.z - rs.z); ray.near = 0.15; ray.far = rd.length(); ray.set(rs, rd.normalize()); if (ray.intersectObjects(o.solids, true).some(h => h.object.visible && h.object.isMesh)) return false; } return true; }
    function plan(kind, sc) {
      const K = KINDS[kind], q = sc.who[0], aspect = camera.aspect, thin = aspect < 1, fov = K.fov * (thin ? 1.2 : 1), half = Math.tan(fov * PI / 360), sunX = sun.x, sunZ = sun.z, sl = Math.hypot(sunX, sunZ) || 1;
      if (kind === "place") { const p = q, d = p.dist * (thin ? 1.35 : 1.05) * rr(0.8, 1.05); let best = null, bs = -99; for (let i = 0; i < 9; i++) { const az = p.yaw + rr(-0.7, 0.7), pt = p.pitch * rr(0.45, 1.2), x = p.x + Math.sin(az) * Math.cos(pt) * d, z = p.z + Math.cos(az) * Math.cos(pt) * d, y = Math.max(p.y + Math.sin(pt) * d, solidAt(x, z) + 0.6); a1.set(p.x, p.y + 0.6, p.z); const v = clear(a1, x, y, z, []); const s = -v; if (s > bs) { bs = s; best = { az, pt, d }; } } return { kind, K, fov, q, still: V3(p.x, p.y, p.z), az: best.az, pitch: best.pt, dist: best.d, up: 0, secs: rr(...K.secs), spin: pick([-1, 1]) * K.drift, rise: rr(0.5, 1.4) * pick([-1, 1]), score: 1 }; }
      eyes(q, a1); const low = flat(q), size = K.head ? 0.24 : low ? 0.42 : tall(q), pred = q.type ? 2.6 : 1; let need = size * pred / (K.fill * (thin ? 0.72 : 1) * 2 * half); let base = null, other = K.pair && sc.who[1]; if (K.pair && !other) return null;
      if (other) { eyes(other, a2); const ax = Math.atan2(a2.x - a1.x, a2.z - a1.z), gap = Math.hypot(a2.x - a1.x, a2.z - a1.z); if (kind === "two") { need = Math.max(need, (gap * (thin ? 0.72 : 1) + 0.75) / (2 * half * aspect * 0.78)); base = thin ? [ax + 0.8, ax - 0.8] : [ax + PI / 2, ax - PI / 2]; if (thin && R() < 0.5) base = base.map(b => b + PI); a3.copy(a1).lerp(a2, 0.5); } else { const sp = other.speechUntil > performance.now() ? other : q; sc.sp = sc.sp && sc.sp !== q ? q : sp === q && sc.sp === q ? other : sp; if (sc.sp === other) { a3.copy(a1); a1.copy(a2); a2.copy(a3); } need = gap + rr(0.75, 0.95); base = [Math.atan2(a2.x - a1.x, a2.z - a1.z)]; } }
      const inside = inBox(a1.x, a1.z), yaw = going(q), moving = pace(q) > 0.35; if (inside) need = Math.min(need, 3.2); const spots = [];
      for (let i = 0; i < 26; i++) {
        let az, pitch = rr(...K.pitch); if (kind === "two") az = base[i & 1] + rr(-0.35, 0.35); else if (kind === "over") az = base[0] + (scene.axis || 1) * rr(0.24, 0.42); else if (K.from === "side") az = yaw + pick([-1, 1]) * rr(1.15, 1.75); else if (K.from === "front") az = yaw + rr(-0.55, 0.55); else if (K.from === "back") az = yaw + PI + rr(-0.6, 0.6); else if (kind === "close" || kind === "medium") az = yaw + rr(-1.25, 1.25); else if (kind === "sky") az = rr(-0.7, 0.7); else az = R() * TAU;
        if (inside) pitch = rr(0.1, 0.5); let dist = need * rr(0.92, 1.12), cx = kind === "two" ? a3.x : a1.x, cz = kind === "two" ? a3.z : a1.z; if (K.goes === "past") { const ah = clamp(pace(q) * 2.4, 0.8, 5); cx += Math.sin(yaw) * ah; cz += Math.cos(yaw) * ah; az = yaw + pick([-1, 1]) * rr(0.7, 1.5); dist *= rr(0.7, 1); }
        const x = cx + Math.sin(az) * Math.cos(pitch) * dist, z = cz + Math.cos(az) * Math.cos(pitch) * dist, floor = (inside ? 0.4 : solidAt(x, z)) + (low || q.swimming ? 0.24 : 0.2), y = Math.max(a1.y + Math.sin(pitch) * dist - (K.head ? 0.03 : 0.12), floor); let s = 3 - clear(a1, x, y, z, sc.who); if (kind === "two") s -= clear(a2, x, y, z, sc.who); if (inside && !(x > box.x0 + 0.9 && x < box.x1 - 0.9 && z > box.y0 + 0.9 && z < box.y1 - 0.9)) s -= 6; if (y > 5 && !K.goes) s -= 1;
        const from = Math.atan2(x - a1.x, z - a1.z), lit = (Math.sin(from) * sunX + Math.cos(from) * sunZ) / sl; s += 0.9 * (1 - Math.abs(lit - 0.25)); // the sun to one side, a little behind the camera
        if (shot && shot.q === q && Math.abs(turn(from - shot.now)) < 0.6 && kind !== "over") s -= 1.2; if (shot && shot.q === q && moving && K.from === "side" && Math.sign(turn(from - yaw)) !== side) s -= 0.7; if (kind === "two" && scene.axis && Math.sign(Math.sin(from - Math.atan2(a2.x - a1.x, a2.z - a1.z))) !== scene.axis) s -= 1.5;
        s += R() * 0.35; if (s > 0.6) spots.push({ s, x, y, z, az: from, dist: Math.hypot(x - a1.x, z - a1.z), h: y - a1.y });
      }
      spots.sort((a, b) => b.s - a.s); const best = spots.slice(0, 6).find(p => inside || open(a1, p) && (!K.pair || kind !== "two" || open(a2, p))); if (!best) return null; const bs = best.s; if (moving) side = Math.sign(turn(best.az - yaw)) || 1; if (kind === "two") scene.axis = Math.sign(Math.sin(best.az - Math.atan2(a2.x - a1.x, a2.z - a1.z))) || 1;
      const aim = kind === "over" && sc.sp ? sc.sp : q; return { kind, K, fov, q: aim, other: kind === "two" ? other : null, az: best.az, flatDist: best.dist, h: best.h, at: V3(best.x, best.y, best.z), fixed: K.goes === "past" || kind === "over" || kind === "two" || inside, secs: rr(...K.secs), spin: pick([-1, 1]) * (K.drift || 0), push: K.push || 0, now: best.az, score: bs, half, inside };
    }
    function cut(sc) {
      for (let k = 0; k < 4; k++) { const list = SCENES[sc.kind] || SCENES.quiet, kind = list[(sc.n + k) % list.length], s = plan(kind, sc); if (s) { sc.n += k + 1; shot = s; s.t0 = t; s.first = true; blocked = 0; return true; } } return false;
    }
    function begin() {
      const L = stories(); for (const s of L.slice(0, 9)) { const old = scene; scene = Object.assign(s, { n: 0, cuts: 0, max: s.kind === "place" || s.kind === "sky" ? 1 : s.kind === "talk" ? 5 : 2 + (R() * 2 | 0), t0: t }); if (cut(scene)) { if (s.news) s.news.used = true; seen.set(s.key[0] + (s.who[0].name || s.who[0].id || ""), t); told(s); return; } scene = old; }
      if (S.agents.length) { const q = pick(S.agents), p = eyes(q, V3()); shot = { kind: "high", K: KINDS.high, fov: 40, q, az: R() * TAU, flatDist: 2.5, h: 3.2, at: p, secs: 5, spin: 0.05, push: 0, now: 0, t0: t, first: true }; scene = { kind: "quiet", who: [q], n: 0, max: 1, t0: t, key: "z" }; told({ title: q.name, line: "" }); } // nothing else fits: from above
    }
    const told = s => { window.dispatchEvent(new CustomEvent("frost:film", { detail: { title: s.title[0].toUpperCase() + s.title.slice(1), line: s.line } })); const q = scene && scene.who[0]; if (q && q.needs) o.select(q); };

    // ---------- once a frame ----------
    function start() { state.on = true; scene = shot = null; t = 0; }
    function stop() { state.on = false; shot = scene = null; window.dispatchEvent(new CustomEvent("frost:film", { detail: null })); }
    function update(dt) {
      t += dt; const wild = S.clock.speed > 4;
      if (!shot) begin(); else {
        const age = t - shot.t0, q = shot.q; let next = age > shot.secs;
        if (!next && q.x !== undefined && !shot.still && (checked -= dt) <= 0) { checked = 0.3; eyes(q, a1); blocked = clear(a1, pos.x, pos.y, pos.z, scene.who) >= 9 ? blocked + 0.3 : 0; if (blocked > 0.8 && age > 1.2) next = true; if (shot.fixed && age > 1.5 && a1.distanceTo(pos) > (shot.K.goes === "past" ? 5 : 2.6) + shot.flatDist * 1.6) next = true; if (scene.kind === "talk" && !scene.who[0].convo && age > 2) scene.max = scene.cuts; }
        if (!next && age > 2.4 && (state.poll = (state.poll || 0) - dt) <= 0) { state.poll = 1; const L = stories(), s = L[0]; if (s && s.score > scene.score + 3.4 && s.score > 7.5) { shot = null; begin(); } }
        if (shot && next) { if (++scene.cuts >= scene.max || !models.has(scene.who[0]) && !scene.who[0].id || !cut(scene)) begin(); }
      }
      const s = shot; if (!s) return; const age = t - s.t0, u = clamp(age / s.secs, 0, 1), go = calm ? 0 : 1; let gx, gy, gz;
      if (s.still) { const az = s.az + s.spin * age * go, r = s.rise * ease(u) * go; a1.copy(s.still); gx = a1.x + Math.sin(az) * Math.cos(s.pitch) * s.dist; gz = a1.z + Math.cos(az) * Math.cos(s.pitch) * s.dist; gy = a1.y + Math.sin(s.pitch) * s.dist + r; s.now = az; sight.copy(a1); sight.y += 0.6; }
      else {
        eyes(s.q, a1); if (s.q.swimming) a1.y = sea.at(a1.x, a1.z) + 0.12; if (s.K.head !== true) a1.y -= flat(s.q) ? 0 : 0.2; if (s.other) { eyes(s.other, a2); a1.lerp(a2, 0.5); a1.y -= 0.1; }
        const d = s.flatDist * (1 - s.push * ease(u) * go), az = s.az + s.spin * age * go; if (s.fixed) { gx = s.at.x; gy = s.at.y; gz = s.at.z; if (s.push && go) { const k = s.push * ease(u); gx = mix(gx, a1.x, k); gz = mix(gz, a1.z, k); } } else { gx = a1.x + Math.sin(az) * d; gz = a1.z + Math.cos(az) * d; gy = a1.y + s.h + (s.K.head ? 0 : 0.2); }
        sight.copy(a1); s.now = Math.atan2(gx - a1.x, gz - a1.z);
        const cx = Math.cos(s.now), cz = -Math.sin(s.now), D = Math.hypot(gx - a1.x, gz - a1.z), wide = 2 * D * Math.tan(s.fov * PI / 360) * camera.aspect, yaw = going(s.q), ahead = s.other || s.K.up ? 0 : Math.sin(yaw) * cx + Math.cos(yaw) * cz, room = clamp(ahead, -1, 1) * wide * (camera.aspect < 1 ? 0.07 : 0.14); s.room = s.first ? room : mix(s.room, room, Math.min(1, dt * 1.4)); sight.x += cx * s.room; sight.z += cz * s.room; // leave space in front of whoever is looking or walking somewhere
        sight.y += D * Math.tan(s.fov * PI / 360) * (s.K.up ? s.K.up * 1.6 : s.kind === "wide" || s.kind === "pass" ? 0.22 : s.K.head ? -0.12 : 0.06);
      }
      const floor = (inBox(gx, gz) ? 0.4 : solidAt(gx, gz)) + 0.16; if (gy < floor) gy = floor; const k = s.first ? 1 : Math.min(1, dt * (wild ? 9 : 4.5)), l = s.first ? 1 : Math.min(1, dt * (wild ? 10 : s.K.goes === "past" ? 5.5 : 6));
      pos.x += (gx - pos.x) * k; pos.y += (gy - pos.y) * k * (s.first ? 1 : 0.6); pos.z += (gz - pos.z) * k; look.x += (sight.x - look.x) * l; look.y += (sight.y - look.y) * l * (s.first ? 1 : 0.55); look.z += (sight.z - look.z) * l; s.first = false;
      { const g = (inBox(pos.x, pos.z) ? 0.35 : solidAt(pos.x, pos.z)) + 0.12; if (pos.y < g) pos.y += (g - pos.y) * Math.min(1, dt * 14); }
      camera.position.copy(pos); a3.copy(look); if (!calm) { const D = pos.distanceTo(look), a = (scene.kind === "fight" || scene.kind === "hunt" ? 0.011 : 0.0028) * D; a3.x += (Math.sin(t * 1.7) + Math.sin(t * 2.9 + 1)) * a; a3.y += (Math.sin(t * 2.1 + 2) + Math.sin(t * 3.7)) * a * 0.7; } // a hand on the camera
      camera.lookAt(a3); if (camera.fov !== s.fov) { camera.fov = s.fov; camera.updateProjectionMatrix(); }
      cam.pos.copy(pos); cam.look.copy(look); cam.film = { dist: pos.distanceTo(eyes(s.q.x === undefined || s.still ? { x: s.still.x - 0.5, y: s.still.z - 0.5, swimming: true } : s.q, a2)), lens: s.K.head ? 1 : s.kind === "medium" || s.kind === "two" ? 0.75 : s.still || s.K.up ? 0 : 0.45, at: a2.clone() };
    }
    // Whoever is speaking in the picture: the ones the scene is about first, then anyone close by.
    function speaker() { if (!scene || !shot) return null; const now = performance.now(), says = a => a.speech && a.speechUntil > now && !a.dead; const w = scene.who.filter(says).sort((a, b) => b.speechUntil - a.speechUntil)[0]; if (w) return w; const q = shot.q; if (q.x === undefined) return null; return S.agents.filter(a => says(a) && Math.hypot(a.x - q.x, a.y - q.y) < 5).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0] || null; }
    // The ice wall groans a few seconds before a piece falls: be there.
    function ice(d) { const s = d.z > o.iceMid() ? -1 : 1, K = KINDS.place, at = V3(d.x, 1.5, d.z), dx = 10, dz = s * 4.6; scene = { kind: "place", who: [{ id: "ice" }], n: 0, cuts: 0, max: 1, score: 10, key: "ice", t0: t }; shot = { kind: "place", K, fov: 40, q: scene.who[0], still: at, az: Math.atan2(dx, dz), pitch: 0.03, dist: Math.hypot(dx, dz), secs: 13, spin: 0.012, rise: -0.15, t0: t, first: true }; told({ title: "Glacier Bay", line: "The ice is about to fall." }); }
    return { start, stop, update, ice, stories, speaker, get shot() { return shot; }, get scene() { return scene; }, get on() { return state.on; }, next() { if (scene) scene.cuts = 99; if (shot) shot.secs = 0; } };
  }
  window.FrostDirector = { build, KINDS };
})();
