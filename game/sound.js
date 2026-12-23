/* Frostholm sound: wind, surf, fire, ice and the voices of the colony, all made on the spot with WebAudio; no recordings.
 * Nothing is created until somebody presses the button. The surf is played from the same waves that are drawn. (window.FrostSound) */
(function () {
  "use strict";
  const S = window.FrostSim, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), R = Math.random, rr = (a, b) => a + R() * (b - a);
  const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return ((h >>> 0) % 1000) / 1000; };

  // Everything below works on any audio context, so the same code can be rendered to a file and measured.
  function make(ctx, V) {
    const rate = ctx.sampleRate, node = (kind, set, to) => { const n = ctx["create" + kind](); for (const k in set) { if (n[k] && n[k].setValueAtTime) n[k].value = set[k]; else n[k] = set[k]; } if (to) n.connect(to); return n; };
    // ---- noise to carve things from ----
    function noise(sec, colour) {
      const n = Math.floor(rate * sec), f = Math.floor(rate * 0.25), raw = new Float32Array(n + f); let a = 0, b = 0, c = 0, d = 0;
      for (let i = 0; i < n + f; i++) { const w = R() * 2 - 1; if (colour === "white") raw[i] = w * 0.6; else if (colour === "pink") { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; raw[i] = (a + b + c + w * 0.1848) * 0.16; } else { d = (d + 0.02 * w) / 1.02; raw[i] = d * 3.2; } }
      const buf = ctx.createBuffer(1, n, rate), o = buf.getChannelData(0); for (let i = 0; i < n; i++) o[i] = raw[i]; for (let i = 0; i < f; i++) { const k = i / f; o[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k); } return buf; // the ends meet without a click
    }
    const WHITE = noise(3, "white"), PINK = noise(7, "pink"), BROWN = noise(9, "brown");
    // ---- the way out ----
    const out = node("Gain", { gain: 0 }, ctx.destination), limit = node("DynamicsCompressor", { threshold: -4, knee: 3, ratio: 16, attack: 0.002, release: 0.12 }, out), glue = node("DynamicsCompressor", { threshold: -20, knee: 14, ratio: 3, attack: 0.012, release: 0.3 }, limit), room = node("BiquadFilter", { type: "lowpass", frequency: 19000, Q: 0.3 }, glue), bus = node("Gain", { gain: 1 }, room);
    const hall = node("Convolver", {}, node("Gain", { gain: 0.5 }, bus)); { const n = Math.floor(rate * 1.9), ir = ctx.createBuffer(2, n, rate); for (let c = 0; c < 2; c++) { const o = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, k = 0.55 - 0.45 * t; lp += ((R() * 2 - 1) - lp) * k; o[i] = lp * Math.pow(1 - t, 3.2) * (i < rate * 0.012 ? 0 : 1); } } hall.buffer = ir; }
    const loop = (buf, to, speed) => { const s = node("BufferSource", { buffer: buf, loop: true, playbackRate: speed || 1 }, to); s.start(0, R() * buf.duration); return s; };
    const to = (p, v, tc) => p.setTargetAtTime(v, ctx.currentTime, tc || 0.18);
    // ---- wind: a body, a low push, and a thin whistle that only comes with strength ----
    const wBp = node("StereoPanner", { pan: 0 }, bus), wBg = node("Gain", { gain: 0 }, wBp), wB = [-0.75, 0.75].map((pan, i) => { const f = node("BiquadFilter", { type: "bandpass", frequency: 300, Q: 0.55 }, node("StereoPanner", { pan }, wBg)); loop(PINK, f, 1 + i * 0.07); return f; });
    const wL = node("BiquadFilter", { type: "lowpass", frequency: 110, Q: 0.4 }), wLg = node("Gain", { gain: 0 }, bus); wL.connect(wLg); loop(BROWN, wL);
    const whistles = [[520, 13], [790, 17], [1130, 21]].map(([f, q], i) => { const b = node("BiquadFilter", { type: "bandpass", frequency: f, Q: q }), g = node("Gain", { gain: 0 }, node("StereoPanner", { pan: [-0.6, 0.15, 0.7][i] }, bus)); b.connect(g); loop(PINK, b, 1 + i * 0.13); return { b, g, f, ph: R() * 9 }; });
    const pat = node("BiquadFilter", { type: "highpass", frequency: 2600, Q: 0.4 }), patG = node("Gain", { gain: 0 }, bus); pat.connect(patG); loop(WHITE, pat);
    // ---- sea: a far murmur and three stretches of coast that each break in their own time ----
    const far = node("BiquadFilter", { type: "lowpass", frequency: 420, Q: 0.3 }), farG = node("Gain", { gain: 0 }, bus); far.connect(farG); loop(PINK, far, 0.8);
    const coast = [0, 1, 2].map(i => { const lp = node("BiquadFilter", { type: "lowpass", frequency: 600, Q: 0.2 }), hp = node("BiquadFilter", { type: "highpass", frequency: 90, Q: 0.3 }), g = node("Gain", { gain: 0 }), p = node("StereoPanner", { pan: 0 }, bus); hp.connect(lp); lp.connect(g); g.connect(p); g.connect(node("Gain", { gain: 0.16 }, hall)); loop(PINK, hp, 0.9 + i * 0.12); return { lp, g, p, spot: null }; });
    // ---- fire bed, and the hum of the stone ----
    const fire = node("BiquadFilter", { type: "bandpass", frequency: 260, Q: 0.5 }), fireG = node("Gain", { gain: 0 }), fireP = node("StereoPanner", { pan: 0 }, bus); fire.connect(fireG); fireG.connect(fireP); loop(BROWN, fire, 1.6);
    const humG = node("Gain", { gain: 0 }), humP = node("StereoPanner", { pan: 0 }, bus); humG.connect(humP); humG.connect(node("Gain", { gain: 0.5 }, hall)); for (const [f, a] of [[55, 0.5], [55.7, 0.4], [82.5, 0.3], [110.4, 0.16], [164.6, 0.07]]) { const o = node("Oscillator", { frequency: f, type: "sine" }, node("Gain", { gain: a }, humG)); o.start(); }

    // ---- where things are heard from ----
    const ear = { x: 0, y: 2, z: 0, rx: 1, rz: 0, inside: false }; let voices = 0;
    const place = (x, z, ref) => { const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz, ear.y * 0.8), l = Math.hypot(dx, dz) || 1; return { d, g: 1 / (1 + (d / ref) * (d / ref)), pan: clamp((dx * ear.rx + dz * ear.rz) / l * Math.min(1, l / 2) * 0.8, -0.9, 0.9) }; };
    // One sound at one place: an envelope, a position and a bit of room; it takes itself away when it is over.
    function at(x, z, ref, level, len, wet) {
      const p = place(x, z, ref); if (p.g * level < 0.0025 || voices > 22) return null; voices++; const g = node("Gain", { gain: p.g * level }), pn = node("StereoPanner", { pan: p.pan }, bus), air = node("BiquadFilter", { type: "lowpass", frequency: clamp(15000 / (1 + p.d / 9), 900, 16000), Q: 0.2 }, g), w = node("Gain", { gain: (wet || 0.25) * clamp(p.d / 14, 0.25, 1.4) }, hall); g.connect(pn); g.connect(w);
      const done = node("BufferSource", { buffer: ctx.createBuffer(1, 1, rate) }); done.onended = () => { voices--; pn.disconnect(); w.disconnect(); g.disconnect(); }; done.start(ctx.currentTime + len + 0.3); return air;
    }
    const env = (g, t, pts) => { g.gain.setValueAtTime(0.0001, t); for (const [dt, v] of pts) g.gain.linearRampToValueAtTime(Math.max(0.0001, v), t + dt); };
    const burst = (dst, buf, t, len, f, q, type, amp, rise) => { const b = node("BiquadFilter", { type: type || "bandpass", frequency: f, Q: q || 1 }), g = node("Gain", { gain: 0 }, dst); b.connect(g); const s = node("BufferSource", { buffer: buf, loop: true }, b); s.start(t, R() * (buf.duration - 0.1)); s.stop(t + len + 0.05); env(g, t, [[rise || 0.004, amp], [len, 0]]); return b; };

    // ---- voices ----
    // One note of a penguin's throat: a buzzing source, a rough flutter, and three resonances.
    function throat(dst, t, len, f0, f1, o) {
      const src = node("Oscillator", { type: "sawtooth", frequency: f0 }), mid = node("Gain", { gain: 1 - o.rough * 0.5 }), fl = node("Oscillator", { type: "sine", frequency: o.flutter }), flG = node("Gain", { gain: o.rough * 0.5 }, mid.gain), g = node("Gain", { gain: 0 }, dst);
      src.frequency.setValueAtTime(f0 * 0.86, t); src.frequency.linearRampToValueAtTime(f1, t + len * 0.4); src.frequency.linearRampToValueAtTime(f0 * 0.8, t + len); src.connect(mid); fl.connect(flG);
      for (const [f, q, a] of o.form) { const b = node("BiquadFilter", { type: "bandpass", frequency: f, Q: q }, node("Gain", { gain: a }, g)); mid.connect(b); } if (o.breath) burst(g, PINK, t, len, 1500, 0.7, "bandpass", o.breath, len * 0.3);
      env(g, t, [[len * 0.12, o.amp], [len * 0.7, o.amp * 0.85], [len, 0]]); src.start(t); fl.start(t); src.stop(t + len + 0.03); fl.stop(t + len + 0.03);
    }
    const GENTOO = [[640, 3.5, 1], [1420, 5, 0.75], [2650, 6, 0.38]], MACARONI = [[980, 4, 1], [2050, 5, 0.8], [3400, 6, 0.4]];
    // Awake ones are calmer: less rasp in the voice, and longer notes.
    function who(o) { const h = hash(o.name || o.id || "x" + o.phase); return { pitch: 0.88 + h * 0.27, calm: clamp(((o.stage || 0) - 1) / 4, 0, 1), mac: o.kind === "macaroni", chick: !!(o.chick || (o.born !== undefined && S.isChick && S.isChick(o))) }; }
    function peep(x, z, w, n, level) { const len = n * 0.17, d = at(x, z, 7, level, len, 0.2); if (!d) return; let t = ctx.currentTime + 0.02; for (let i = 0; i < n; i++) { const o = node("Oscillator", { type: "triangle" }), g = node("Gain", { gain: 0 }, d), f = rr(2300, 2700) * w.pitch, l = rr(0.06, 0.1); o.connect(g); o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.28, t + l * 0.45); o.frequency.linearRampToValueAtTime(f * 0.92, t + l); env(g, t, [[0.012, 0.32], [l, 0]]); o.start(t); o.stop(t + l + 0.02); t += l + rr(0.04, 0.11); } }
    function bray(o, x, z, level, notes, pace) { // the long call, breathed out and in
      const w = who(o); if (w.chick) return peep(x, z, w, 2 + (R() * 3 | 0), level); const n = notes || (w.mac ? 7 : 3 + (R() * 3 | 0)), step = pace || (w.mac ? 0.13 : 0.56 + w.calm * 0.16), d = at(x, z, 11, level, n * step + 0.2, 0.4); if (!d) return; let t = ctx.currentTime + 0.02;
      for (let i = 0; i < n; i++) { const up = Math.sin((i + 1) / (n + 1) * Math.PI), f = (w.mac ? 330 : 250 + up * 60) * w.pitch; if (w.mac) throat(d, t, 0.1, f, f * 1.15, { rough: 0.8, flutter: 52, form: MACARONI, amp: 0.5 + up * 0.4 }); else { throat(d, t, 0.34 + w.calm * 0.14, f, f * 1.22, { rough: 0.75 - w.calm * 0.5, flutter: 36, form: GENTOO, amp: 0.75 + up * 0.25, breath: 0.12 }); if (w.calm < 0.8) throat(d, t + 0.37, 0.13, f * 1.7, f * 1.9, { rough: 0.4, flutter: 44, form: GENTOO, amp: 0.24, breath: 0.3 }); } t += pace ? step : step * rr(0.95, 1.05); }
    }
    function chatter(o, x, z, text) { // the sound under the words: one short note for each, up at the end of a question
      const w = who(o), ws = text.split(/\s+/).filter(Boolean), n = clamp(Math.round(ws.length * 0.8), 2, 9), step = 0.17 + w.calm * 0.09, d = at(x, z, 6, 0.5, n * step + 0.2, 0.2); if (!d) return; let t = ctx.currentTime + 0.03; const ask = /\?/.test(text);
      for (let i = 0; i < n; i++) { const l = rr(0.07, 0.12) + w.calm * 0.07, k = i / (n - 1 || 1), f = (w.chick ? 720 : w.mac ? 330 : 265) * w.pitch * (1 + 0.16 * Math.sin(i * 2.1 + ws.length) + (ask ? k * k * 0.35 : -k * 0.12)); throat(d, t, l, f, f * rr(1.02, 1.18), { rough: 0.5 - w.calm * 0.4, flutter: 40, form: w.mac ? MACARONI : GENTOO, amp: 0.55 }); t += step * rr(0.85, 1.2); }
    }
    function skua(x, z, hunt) { const n = hunt ? 5 : 3, d = at(x, z, 15, 0.42, n * 0.24, 0.5); if (!d) return; let t = ctx.currentTime; for (let i = 0; i < n; i++) { throat(d, t, 0.17, 1150, 1290, { rough: 0.35, flutter: 70, form: [[1300, 3, 1], [2700, 4, 0.6], [4100, 5, 0.25]], amp: 0.6 }); t += hunt ? 0.2 : 0.27; } }
    function roar(q) { const big = q.kind !== "fur", len = big ? rr(1.4, 2.2) : rr(0.5, 0.9), d = at(q.x + 0.5, q.y + 0.5, 11, big ? 0.8 : 0.45, len + 0.2, 0.5); if (!d) return; const f = big ? rr(62, 80) : rr(170, 230); throat(d, ctx.currentTime, len, f, f * 1.25, { rough: 0.95, flutter: big ? 13 : 24, form: big ? [[210, 2, 1.5], [480, 3, 1], [950, 4, 0.35]] : [[520, 3, 1], [1250, 4, 0.6], [2300, 5, 0.2]], amp: 1, breath: 0.3 }); }
    const on = {
      blow(x, z) { const d = at(x, z, 16, 0.75, 1.3, 0.5); if (!d) return; const t = ctx.currentTime, b = burst(d, WHITE, t, 1.05, 1500, 0.6, "bandpass", 0.8, 0.05); b.frequency.setValueAtTime(1800, t); b.frequency.exponentialRampToValueAtTime(420, t + 1); },
      step(x, z, k) { const snow = "NIA".includes(k), d = at(x, z, 3.2, snow ? 0.2 : 0.16, 0.2, 0.08); if (!d) return; const t = ctx.currentTime; if (snow) for (let i = 0; i < 4; i++) burst(d, WHITE, t + i * 0.018 + R() * 0.012, 0.035, rr(1400, 3300), 1.6, "bandpass", rr(0.3, 0.75)); else if (k === "B" || k === "G" || k === "R") for (let i = 0; i < 3; i++) burst(d, WHITE, t + R() * 0.07, 0.018, rr(1900, 4600), 7, "bandpass", rr(0.6, 1.4)); else burst(d, PINK, t, 0.07, 520, 0.8, "lowpass", 0.7); },
      // A ship's bell, swung by a beak: the parts of its tone fade at their own speed, and each stroke is softer than the last.
      bell(x, z, a) { const d = at(x, z, 26, 0.6 * (a || 1), 9, 0.9); if (!d) return; for (let k = 0; k < 6; k++) { const t = ctx.currentTime + 0.05 + k * 0.683, v = Math.exp(-k * 0.42) * rr(0.8, 1); burst(d, WHITE, t, 0.03, 3100, 1, "bandpass", 0.25 * v, 0.001); for (const [r, g, l] of [[0.5, 0.3, 4.4], [1, 0.5, 3.2], [1.19, 0.4, 2.6], [1.506, 0.2, 2], [2.01, 0.42, 1.7], [2.66, 0.22, 1], [3.01, 0.17, 0.8], [4.17, 0.13, 0.45], [5.43, 0.08, 0.3]]) { const o = node("Oscillator", { type: "sine", frequency: 612 * r * (1 + (r > 1 ? 0.0012 * k : 0)) }), e = node("Gain", { gain: 0 }, d); o.connect(e); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g * v * 0.42, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0001, t + l); o.start(t); o.stop(t + l + 0.02); } } },
      // A loose roof sheet: it hits, rattles and lies still.
      iron(x, z, a) { const d = at(x, z, 17, 0.6 * (a || 1), 2.6, 0.6); if (!d) return; let t = ctx.currentTime + 0.45, v = 1; for (let k = 0; k < 7; k++) { burst(d, WHITE, t, 0.05, rr(900, 2400), 0.8, "bandpass", 0.7 * v, 0.001); for (const f of [173, 291, 467, 733, 1130, 1710]) { const o = node("Oscillator", { type: "triangle", frequency: f * rr(0.97, 1.03) }), e = node("Gain", { gain: 0 }, d), l = rr(0.16, 0.5) * (0.5 + v * 0.7); o.connect(e); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(0.13 * v, t + 0.002); e.gain.exponentialRampToValueAtTime(0.0001, t + l); o.start(t); o.stop(t + l + 0.02); } t += 0.24 * Math.pow(0.78, k) * rr(0.8, 1.2); v *= 0.68; } },
      call(x, z, c) { bray(c.q, x, z, c.level, c.n, c.step); },
      // A body going into the water, or out of it: a slap, then the hole filling up, then drops.
      splash(x, z, a) { const d = at(x, z, 7, 0.5 * (0.5 + a * 0.6), 1, 0.25); if (!d) return; const t = ctx.currentTime, b = burst(d, WHITE, t, 0.42 + a * 0.2, 1700, 0.5, "bandpass", 0.55, 0.012); b.frequency.setValueAtTime(2400, t); b.frequency.exponentialRampToValueAtTime(520, t + 0.4); burst(d, PINK, t + 0.02, 0.2, 260, 0.9, "lowpass", 0.9 * a, 0.02); for (let i = 0; i < 6; i++) burst(d, WHITE, t + rr(0.25, 0.75), 0.02, rr(1600, 4200), 5, "bandpass", rr(0.15, 0.5), 0.002); },
      // Rust under load when the wind leans on it.
      creak(x, z, a) { const l = rr(0.5, 1.3), d = at(x, z, 15, 0.3 * a, l + 0.2, 0.7); if (!d) return; const t = ctx.currentTime, f = rr(150, 340), o = node("Oscillator", { type: "sawtooth", frequency: f }), b = node("BiquadFilter", { type: "bandpass", frequency: f * 3.1, Q: 7 }), b2 = node("BiquadFilter", { type: "bandpass", frequency: f * 6.3, Q: 9 }), g = node("Gain", { gain: 0 }, d); o.connect(b); o.connect(b2); b.connect(g); b2.connect(g); let u = 0; while (u < l) { const s = rr(0.03, 0.1); o.frequency.setValueAtTime(f * rr(0.92, 1.12) * (1 + u * 0.25), t + u); u += s; } env(g, t, [[l * 0.25, 0.7], [l * 0.7, 0.4], [l, 0]]); o.start(t); o.stop(t + l + 0.05); },
      // Stone turning on stone: the Great Ear.
      grind(x, z, a) { const d = at(x, z, 9, 0.5 * (0.4 + a * 0.6), 2.2, 0.5); if (!d) return; const t = ctx.currentTime; burst(d, BROWN, t, 1.9, 150, 0.9, "lowpass", 1.1, 0.35); for (let i = 0; i < 9; i++) burst(d, PINK, t + rr(0.1, 1.7), rr(0.04, 0.14), rr(260, 700), 3, "bandpass", rr(0.3, 0.8), 0.02); },
      count(x, z) { const d = at(x, z, 30, 0.6, 0.4, 0.3); if (!d) return; burst(d, WHITE, ctx.currentTime, 0.14, 880, 30, "bandpass", 2.2, 0.01); },
      liftoff(x, z) { const d = at(x, z, 90, 1, 16, 0.8); if (!d) return; const t = ctx.currentTime; for (let i = 0; i < 9; i++) { burst(d, BROWN, t + i * 1.3, 2.6, 160 - i * 9, 0.5, "lowpass", 2.4 / (1 + i * 0.25), 0.3); burst(d, WHITE, t + i * 1.3 + rr(0, 0.6), 1.2, 1400 - i * 90, 0.6, "bandpass", 0.5 / (1 + i * 0.4), 0.2); } },
      orbit() { const t = ctx.currentTime, d = limit; for (const [f, w] of [[220, 0], [330, 0.7], [440, 1.5]]) burst(d, WHITE, t + w, 4, f, 60, "bandpass", 1.4, 1.2); },
      chute(x, z) { const d = at(x, z, 40, 0.8, 1.6, 0.5); if (!d) return; burst(d, WHITE, ctx.currentTime, 0.9, 500, 0.7, "bandpass", 1, 0.03); },
      bolt(x, z) { const d = at(x, z, 60, 1, 5.5, 0.9); if (!d) return; const t = ctx.currentTime; burst(d, WHITE, t, 0.11, 2400, 0.4, "highpass", 1.1, 0.002); burst(d, WHITE, t + 0.05, 0.5, 900, 0.4, "bandpass", 0.9); for (let i = 0; i < 6; i++) burst(d, BROWN, t + 0.1 + i * rr(0.25, 0.5), rr(1.1, 2.1), rr(90, 210), 0.5, "lowpass", 1.6 / (1 + i * 0.5), 0.08); },
      groan(x, z, size) { const d = at(x, z, 32, 0.8, 4, 0.8); if (!d) return; const t = ctx.currentTime; for (let i = 0; i < 3; i++) { const o = node("Oscillator", { type: "sawtooth" }), b = node("BiquadFilter", { type: "lowpass", frequency: 240, Q: 5 }), g = node("Gain", { gain: 0 }, d), u = t + i * 0.7, f = 46 + i * 9; o.connect(b); b.connect(g); o.frequency.setValueAtTime(f * 1.3, u); o.frequency.exponentialRampToValueAtTime(f * 0.72, u + 1.5); env(g, u, [[0.35, 0.34], [1.6, 0]]); o.start(u); o.stop(u + 1.7); } for (let i = 0; i < 7; i++) burst(d, WHITE, t + rr(0.1, 3), rr(0.01, 0.05), rr(900, 3600), 3, "bandpass", rr(0.3, 1.1), 0.001); },
      fall(x, z, size) { const d = at(x, z, 45, 1, 6.5, 1); if (!d) return; const t = ctx.currentTime, k = 0.6 + size * 0.5; burst(d, WHITE, t, 0.07, 1500, 0.5, "highpass", 1.2 * k, 0.001); burst(d, WHITE, t + 0.06, 0.22, 750, 0.8, "bandpass", 0.9 * k); burst(d, BROWN, t + 0.04, 3, 105, 0.6, "lowpass", 2.1 * k, 0.05); const u = t + 1.05; burst(d, BROWN, u, 2.4, 150, 0.5, "lowpass", 1.8 * k, 0.06); const s = burst(d, WHITE, u, 3.6, 1500, 0.35, "bandpass", 0.62 * k, 0.12); s.frequency.setValueAtTime(1900, u); s.frequency.exponentialRampToValueAtTime(380, u + 3.4); },
    };

    // ---- ten times a second: listen to where the camera is and what the world does there ----
    let acc = 0, spotT = 0, seen = new Map(), skuaIn = 6, creakIn = 3, crack = 0, level = 1, muffled = 0, fires = [], stones = []; const roared = new WeakMap(), fwd = new THREE.Vector3();
    function tick(dt) {
      acc += dt; if (acc < 0.08) return; const st = acc; acc = 0; const cam = V.camera, air = V.air, t = ctx.currentTime, over = V.cam.mode === "overview", U = window.FrostSnow.U.uDry.value, still = S.clock.paused || S.clock.hush;
      cam.getWorldDirection(fwd); { const l = Math.hypot(fwd.x, fwd.z) || 1; ear.rx = -fwd.z / l; ear.rz = fwd.x / l; } ear.x = cam.position.x; ear.y = Math.max(0, cam.position.y); ear.z = cam.position.z; ear.inside = ear.x > U.x && ear.x < U.z && ear.z > U.y && ear.z < U.w && ear.y < 3;
      muffled += ((ear.inside ? 1 : 0) - muffled) * Math.min(1, st * 4); to(room.frequency, 19000 * Math.pow(0.03, muffled), 0.1); to(bus.gain, 1 - 0.5 * muffled, 0.1);
      const hush = S.clock.hush ? 0.12 : 1, w = Math.max(0, air.wind * air.gust) * (over ? 1.15 : 1) + 0.25, soft = 1 - 0.4 * clamp(air.snow, 0, 1); // falling snow swallows the high notes
      wB.forEach((f, i) => to(f.frequency, 170 + w * (78 + 9 * Math.sin(V.time * 0.7 + i * 2.4)), 0.35)); to(wBg.gain, hush * clamp(0.03 + w * w * 0.021, 0, 0.62), 0.3); to(wBp.pan, clamp((Math.cos(air.dir) * -ear.rx + Math.sin(air.dir) * -ear.rz) * 0.45, -0.5, 0.5), 0.6); to(wLg.gain, hush * clamp((w - 1.5) * 0.11, 0, 0.6), 0.4);
      for (const q of whistles) { q.ph += st * (0.35 + w * 0.09); to(q.b.frequency, q.f * (0.82 + w * 0.05 + 0.13 * Math.sin(q.ph) + 0.05 * Math.sin(q.ph * 2.7)), 0.2); to(q.g.gain, hush * clamp((w - 2.4) * 0.16, 0, 0.75) * Math.pow(Math.max(0, Math.sin(q.ph * 0.61 + q.f)), 2), 0.25); }
      to(patG.gain, hush * air.sleet * (over ? 0.02 : 0.075) * (0.8 + 0.2 * air.gust), 0.3); to(pat.frequency, ear.inside ? 900 : 2600, 0.2);
      // the sea
      const sw = V.sea.u.uSwell.value, here = V.sea.shore(ear.x, ear.z).d, near = Math.abs(here) > 7.9 ? 9 : Math.abs(here); to(farG.gain, hush * (0.05 + sw.w * 0.4) / (1 + ear.y * 0.06) * (0.45 + 0.55 / (1 + near * 0.25)) * soft, 0.4);
      spotT -= st; if (spotT <= 0) { spotT = 1.2; const best = [null, null, null], bd = [1e9, 1e9, 1e9]; for (const s of V.sea.spots) { const dx = s[0] - ear.x, dz = s[1] - ear.z, d = Math.hypot(dx, dz) / (0.35 + s[4]), k = ((Math.atan2(dz, dx) / 6.2832 + 1) * 3 | 0) % 3; if (d < bd[k]) { bd[k] = d; best[k] = s; } } coast.forEach((c, i) => { c.spot = best[i]; });
        fires = []; stones = []; for (const k in S.structs) { const y = S.structs[k].type; if (y === "campfire" || y === "thinking_stone") { const [a, b] = k.split(",").map(Number); (y === "campfire" ? fires : stones).push({ x: a, y: b }); } } }
      for (const c of coast) { if (!c.spot) continue; const q = V.sea.shore(c.spot[0], c.spot[1]), p = place(c.spot[0], c.spot[1], 9), u = q.u, e = u < 0.05 ? u / 0.05 : Math.exp(-(u - 0.05) * 3.6), a = clamp(q.A * 2.3, 0, 1.1); to(c.g.gain, hush * p.g * (0.05 + a * (0.16 + e * 0.95)) * 0.95, u < 0.08 ? 0.05 : 0.16); to(c.lp.frequency, (320 + 3600 * e * clamp(q.A * 3, 0.25, 1)) * soft / (1 + p.d * 0.03), u < 0.08 ? 0.05 : 0.2); to(c.p.pan, p.pan, 0.3); }
      // fires crackle one spark at a time
      let fx = null, fd = 1e9; for (const s of fires) { const d = Math.hypot(s.x + 0.5 - ear.x, s.y + 0.5 - ear.z); if (d < fd) { fd = d; fx = s; } } if (fx) { const p = place(fx.x + 0.5, fx.y + 0.5, 3.4); to(fireG.gain, p.g * 0.5, 0.2); to(fireP.pan, p.pan, 0.2); crack -= st; if (crack <= 0 && p.g > 0.02) { crack = rr(0.02, 0.32); const d = at(fx.x + 0.5, fx.y + 0.5, 3.4, 0.55, 0.1, 0.05); if (d) for (let i = 0, n = R() < 0.2 ? 5 : 1; i < n; i++) burst(d, WHITE, t + 0.01 + i * 0.014, rr(0.004, 0.02), rr(1300, 5200), 2.5, "bandpass", rr(0.25, 1.3), 0.001); } }
      // the stone
      let hum = 0, hp = 0; for (const s of stones) { const p = place(s.x + 0.5, s.y + 0.5, 7); if (p.g > hum) { hum = p.g; hp = p.pan; } } const C = window.FrostCiv, pulse = C && C.stonePulse || 0; hum = hum * (0.1 + pulse * 0.5) + (S.clock.hush ? 0.075 : 0); to(humG.gain, hum * (0.75 + 0.25 * Math.sin(V.time * 0.9)), 0.4); to(humP.pan, hp, 0.4); // it swells as they sway
      if (still) return;
      // words, calls and beasts
      const now = performance.now(); for (const a of S.agents) { const s = a.speech && now < a.speechUntil ? a.speech : ""; if (s && seen.get(a) !== s) chatter(a, a.x + 0.5, a.y + 0.5, s); if (s || seen.has(a)) seen.set(a, s); } if (seen.size > 80) seen = new Map();
      if (S.harbour && (creakIn -= st) <= 0) { creakIn = rr(2.5, 9) / (0.5 + w * 0.3); const [x, z] = [[73, 83], [52.8, 78.4], [78.5, 84.5], [55, 84.2]][R() * 4 | 0]; if (w > 1.2) on.creak(x, z, clamp(w * 0.28, 0.2, 1)); }
      skuaIn -= st; for (const p of S.predators) if (p.type === "skua" && skuaIn <= 0) { skuaIn = rr(5, 14); skua(p.x + 0.5, p.y + 0.5, p.mode === "hunt"); }
      for (const q of (S.seals || []).concat(S.furSeals || [])) if (q.mode === "call" && roared.get(q) !== q.until) { roared.set(q, q.until); roar(q); }
    }
    return { tick, on, bray, ear, volume(v, tc) { level = v; to(out.gain, v, tc || 0.25); }, get voices() { return voices; } };
  }

  // ---------- the switch ----------
  let ctx = null, eng = null, wanted = false, duck = 1;
  const api = {
    make, on: false, supported: !!(window.AudioContext || window.webkitAudioContext),
    async set(yes) { // must be called from a click or a key press; returns whether sound is now on
      wanted = yes;
      if (!yes) { api.on = false; if (eng) { eng.volume(0, 0.08); const c = ctx; setTimeout(() => { if (!api.on && c.state === "running") c.suspend().catch(() => {}); }, 450); } return false; }
      if (!api.supported) return false;
      try { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "balanced" }); eng = make(ctx, window.FrostView); } await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 1500))]); } catch (e) { ctx = eng = null; return false; }
      if (!wanted) return false; if (ctx.state !== "running") return false; api.on = true; eng.volume(0.85 * duck, 0.5); return true;
    },
    // Quiet while somebody is talking with a penguin: silent while the microphone listens, low under a voice.
    talk(phase) { duck = phase === "listening" || phase === "starting" || phase === "finishing" ? 0 : phase === "speaking" || phase === "thinking" ? 0.35 : 1; if (api.on) eng.volume(0.85 * duck, 0.12); },
    tick(dt) { if (api.on) try { eng.tick(dt); } catch (e) { if (!api.err) { api.err = 1; console.error("sound", e); } } },
    event(kind, x, z, a) { if (api.on && duck > 0) try { eng.on[kind](x, z, a); } catch (e) { if (!api.err) { api.err = 1; console.error("sound", e); } } },
  };
  document.addEventListener("visibilitychange", () => { if (!ctx || !api.on) return; if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });
  window.FrostSound = api;
})();
