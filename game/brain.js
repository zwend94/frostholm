/* A tiny neural language model, one per penguin (window.FrostBrain).
 *   Kind      word-level neural probabilistic language model: the last CTX words -> embeddings -> one tanh layer -> next word.
 *   Size      about 62,000 weights each. (A large language model has hundreds of billions. These are the same idea, very small.)
 *   Birth     founders start from base weights trained on penguin talk (tools/train_brain.js -> brain_base.js); chicks start
 *             from the average of their parents' weights with a little noise.
 *   Learning  plain gradient descent, live in the page, on everything the penguin remembers, hears and is told.
 *   Use       its own thoughts, part of what it says, a lean on which goal it picks, and how surprised it is by events. */
(function (root) {
  "use strict";
  const PAD = 0, END = 1, UNK = 2, NUM = 3, SLOTS = 120; // SLOTS: spare words, filled by what the Watcher teaches them
  let B = null, V = 0, d = 0, h = 0, C = 0, off = null, vocab = [], index = new Map(), base = null, taught = [], replay = [];
  const x = { emb: null, hid: null, gh: null, out: null, ctx: null };
  const tokens = s => (String(s).toLowerCase().replace(/[’‘]/g, "'").match(/[a-z]+(?:'[a-z]+)?|\d+|[.,?!]/g) || []);
  function b64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); }
  function unb64(s) { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new Int8Array(u.buffer); }
  function layout(cfg) {
    V = cfg.V; d = cfg.d; h = cfg.h; C = cfg.ctx;
    off = { E: 0, W: V * d }; off.b = off.W + C * d * h; off.U = off.b + h; off.c = off.U + V * h; off.n = off.c + V;
    x.emb = new Float32Array(C * d); x.hid = new Float32Array(h); x.gh = new Float32Array(h); x.out = new Float32Array(V); x.ctx = new Int32Array(C);
  }
  const segs = () => [[0, off.W], [off.W, off.U], [off.U, off.n]];
  function pack(w, ref) { const q = new Int8Array(off.n), sc = []; for (const [a, b] of segs()) { let m = 1e-9; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(w[i] - (ref ? ref[i] : 0))); sc.push(m / 127); for (let i = a; i < b; i++) q[i] = Math.round((w[i] - (ref ? ref[i] : 0)) / m * 127); } return { s: sc, q: b64(new Uint8Array(q.buffer)) }; }
  function unpack(p, ref) { const q = unb64(p.q), w = new Float32Array(off.n); segs().forEach(([a, b], k) => { for (let i = a; i < b; i++) w[i] = q[i] * p.s[k] + (ref ? ref[i] : 0); }); return w; }
  function load(b) {
    B = b; layout(b); vocab = b.vocab.slice(); index = new Map(vocab.map((w, i) => [w, i])); taught = [];
    base = unpack(b.w); replay = b.replay || [];
  }
  function restore(list) { load(B); for (const t of list) if (!index.has(t) && vocab.length < V) { index.set(t, vocab.length); vocab.push(t); taught.push(t); } }
  const id = t => { if (/^\d/.test(t)) return NUM; const i = index.get(t); return i === undefined ? UNK : i; };
  // A word nobody on the island has heard before takes one of the spare slots.
  function teachWords(text) {
    const fresh = []; for (const t of tokens(text)) if (/^[a-z]/.test(t) && t.length > 2 && t.length < 20 && !index.has(t) && vocab.length < V) { index.set(t, vocab.length); vocab.push(t); taught.push(t); fresh.push(t); }
    return fresh;
  }
  function dot(w, o, q, n) { let a = 0, b = 0, c = 0, e = 0, i = 0; for (; i + 3 < n; i += 4, o += 4) { a += w[o] * q[i]; b += w[o + 1] * q[i + 1]; c += w[o + 2] * q[i + 2]; e += w[o + 3] * q[i + 3]; } for (; i < n; i++, o++) a += w[o] * q[i]; return a + b + c + e; } // four sums side by side: twice as fast as one
  function forward(w) {
    const { emb, hid, out, ctx } = x;
    for (let c = 0; c < C; c++) { const e = ctx[c] * d; for (let i = 0; i < d; i++) emb[c * d + i] = w[e + i]; }
    const n = C * d; for (let j = 0; j < h; j++) hid[j] = Math.tanh(w[off.b + j] + dot(w, off.W + j * n, emb, n));
    const L = vocab.length || V; let mx = -1e9; for (let v = 0; v < L; v++) { const s = w[off.c + v] + dot(w, off.U + v * h, hid, h); out[v] = s; if (s > mx) mx = s; }
    return [L, mx];
  }
  function softmax(L, mx, temp) { const o = x.out; let z = 0; for (let v = 0; v < L; v++) { o[v] = Math.exp((o[v] - mx) / temp); z += o[v]; } for (let v = 0; v < L; v++) o[v] /= z; }
  // One gradient step on "after these words comes y". Returns the surprise (cross-entropy, in nats).
  function step(w, y, lr) {
    const { emb, hid, gh, out, ctx } = x, [L, mx] = forward(w); softmax(L, mx, 1);
    const loss = -Math.log(Math.max(1e-9, out[y])); if (!lr) return loss;
    gh.fill(0); out[y] -= 1;
    for (let v = 0; v < L; v++) { const g = out[v]; if (g < 1e-4 && g > -1e-4) continue; const o = off.U + v * h, k = lr * g; for (let j = 0; j < h; j++) { gh[j] += g * w[o + j]; w[o + j] -= k * hid[j]; } w[off.c + v] -= k; }
    const n = C * d, ge = new Float32Array(n);
    for (let j = 0; j < h; j++) { const g = gh[j] * (1 - hid[j] * hid[j]); if (!g) continue; const o = off.W + j * n; for (let i = 0; i < n; i++) { ge[i] += g * w[o + i]; w[o + i] -= lr * g * emb[i]; } w[off.b + j] -= lr * g; }
    for (let c = 0; c < C; c++) if (ctx[c]) { const e = ctx[c] * d; for (let i = 0; i < d; i++) w[e + i] -= lr * ge[c * d + i]; }
    return loss;
  }
  const PROPER = new Set();
  function words(ids) {
    let s = ""; ids.forEach(i => { const t = i === NUM ? "many" : vocab[i]; if (/[.,?!]/.test(t)) s += t; else s += (s ? " " : "") + (t === "i" || /^i'/.test(t) ? "I" + t.slice(1) : PROPER.has(t) ? t[0].toUpperCase() + t.slice(1) : t); });
    s = s.replace(/,+([.?!,])/g, "$1");
    return s.replace(/(^|[.?!] )([a-z])/g, (m, a, b) => a + b.toUpperCase());
  }
  const said = []; // what anyone said lately, so they do not all repeat it
  class Brain {
    constructor(w) { this.w = w || new Float32Array(base); this.met = new Set(); this.surprise = 4; this.seen = 0; this.queue = []; this.leanAt = -1e9; this.leans = {}; }
    // Being told something: learned later, a little at a time, so the page never stutters.
    // What a visitor says goes to the front, and chatter never pushes it out.
    hear(text, weight, first) { if (first) { this.queue.unshift([text, weight || 1]); this.queue.length = Math.min(24, this.queue.length); return; } if (this.queue.length < 24) this.queue.push([text, weight || 1]); else if (weight > 1) this.queue[8 + Math.floor(Math.random() * 16)] = [text, weight]; }
    digest() { const q = this.queue.shift(); if (!q) return 0; const n = Math.max(1, Math.min(3, Math.round(q[1]))); let l = 0; for (let k = 0; k < n; k++) { const s = this.learn(q[0], 0.016); if (!k) l = s; } if (replay.length) { const u = this.surprise; this.learn(replay[Math.floor(Math.random() * replay.length)], 0.016); this.surprise = u; } return l; } // old sentences are rehearsed, or it forgets how to talk
    learn(text, lr) {
      const t = tokens(text).slice(0, 40).map(id); if (t.length < 2) return 0; t.push(END);
      x.ctx.fill(PAD); let l = 0, n = 0;
      for (const y of t) { if (y !== UNK) { l += step(this.w, y, lr); n++; if (lr) this.met.add(y); } x.ctx.copyWithin(0, 1); x.ctx[C - 1] = y; if (y !== UNK && /[.?!]/.test(vocab[y])) { x.ctx.fill(PAD); } }
      l /= n || 1; if (lr) { this.seen += n; this.surprise += (l - this.surprise) * 0.04; }
      return l;
    }
    // Speak: draft a few sentences and keep the one that sounds most like how it talks.
    // What its 48 hidden units do while it reads a line, one word further on every call. Only for the brain view.
    look(text) { const ids = tokens(text).map(id); if (!ids.length) return null; this.at = ((this.at || 0) + 1) % ids.length; x.ctx.fill(0); for (let c = 0; c < C; c++) { const k = this.at - c; if (k >= 0) x.ctx[C - 1 - c] = ids[k]; } forward(this.w); return Array.from(x.hid); }
    say(prompt, opt) {
      const n = (opt && opt.drafts) || 5; let best = "", bs = 1e9;
      for (let k = 0; k < n; k++) { const s = this.draft(prompt, opt), t = tokens(s), w = t.filter(x => /[a-z]/.test(x)); if (!w.length) continue;
        let sc = this.learn(s, 0); if (w.length < 3) sc += 1.2; if (new Set(w).size < w.length - 1) sc += 0.6; if (said.includes(s)) sc += 1.5; if (sc < bs) { bs = sc; best = s; } }
      said.push(best); if (said.length > 60) said.shift(); return best;
    }
    // Sample the network word by word.
    draft(prompt, opt) {
      const o = Object.assign({ temp: 0.72, max: 16, min: 3 }, opt), ids = tokens(prompt || "").map(id).filter(i => i !== UNK), out = ids.slice(), rnd = o.rnd || Math.random; x.ctx.fill(PAD);
      for (const y of ids) { x.ctx.copyWithin(0, 1); x.ctx[C - 1] = y; }
      for (let k = 0; k < o.max; k++) {
        const [L, mx] = forward(this.w); softmax(L, mx, o.temp); const p = x.out; p[PAD] = p[UNK] = 0; if (k < o.min) { p[END] = 0; for (const s of [".", "?", "!"]) p[index.get(s)] *= 0.05; }
        for (const y of out.slice(-4)) if (y > 7) p[y] *= 0.15;
        const top = []; for (let v = 0; v < L; v++) if (p[v] > 0.004) top.push(v); top.sort((a, b) => p[b] - p[a]); top.length = Math.min(top.length, 14); if (!top.length) break;
        let z = 0; for (const v of top) z += p[v]; let r = rnd() * z, y = top[0]; for (const v of top) { r -= p[v]; if (r <= 0) { y = v; break; } }
        if (y === END) break; out.push(y); if (/[.?!]/.test(vocab[y])) break; x.ctx.copyWithin(0, 1); x.ctx[C - 1] = y;
      }
      while (out.length && vocab[out[out.length - 1]] === ",") out.pop();
      let s = words(out); if (s && !/[.?!]$/.test(s)) s += "."; return s;
    }
    // How much does this brain expect each of these words next? 1 = no more than the others.
    lean(prompt, groups) {
      x.ctx.fill(PAD); for (const t of tokens(prompt)) { x.ctx.copyWithin(0, 1); x.ctx[C - 1] = id(t); }
      const [L, mx] = forward(this.w); softmax(L, mx, 1.3); const r = {}; let sum = 0, n = 0;
      for (const g in groups) { let s = 0; for (const t of groups[g]) { const i = index.get(t); if (i !== undefined) s += x.out[i]; } r[g] = s; sum += s; n++; }
      for (const g in r) r[g] = sum ? r[g] / (sum / n) : 1; return r;
    }
    pack() { return Object.assign(pack(this.w, base), { m: [...this.met], u: +this.surprise.toFixed(3), n: this.seen }); }
    static unpack(p) { const b = new Brain(unpack(p, base)); b.met = new Set(p.m || []); b.surprise = p.u || 4; b.seen = p.n || 0; return b; }
    static breed(a, b, rnd) { const w = new Float32Array(off.n), r = rnd || Math.random; for (let i = 0; i < w.length; i++) w[i] = (a.w[i] + b.w[i]) / 2 + (r() - 0.5) * 0.02; const c = new Brain(w); for (const i of new Set([...a.met, ...b.met])) if (r() < 0.35) c.met.add(i); c.surprise = (a.surprise + b.surprise) / 2 + 0.4; return c; }
    // The Thinking Stone: every linked brain moves towards the average of all of them.
    static link(list, k) { if (list.length < 2) return; const m = new Float32Array(off.n); for (const b of list) for (let i = 0; i < m.length; i++) m[i] += b.w[i] / list.length; const all = new Set(); list.forEach(b => b.met.forEach(i => all.add(i))); for (const b of list) { for (let i = 0; i < m.length; i++) b.w[i] += (m[i] - b.w[i]) * k; all.forEach(i => { if (Math.random() < k) b.met.add(i); }); } }
  }
  const api = { load, restore, get sig() { return vocab.length - taught.length + ":" + off.n + ":" + B.w.q.slice(400, 424); }, Brain, tokens, teachWords, pack, unpack, layout, step, names: l => l.forEach(n => PROPER.add(n.toLowerCase())), get ctx() { return x.ctx; }, get params() { return off.n; }, get vocab() { return vocab; }, get taught() { return taught.slice(); }, SLOTS, PAD, END, UNK, NUM, wordCount: () => vocab.length };
  root.FrostBrain = api; if (root.FROST_BRAIN) load(root.FROST_BRAIN);
})(typeof window !== "undefined" ? window : globalThis);
