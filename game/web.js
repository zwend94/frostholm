/* The island on an ordinary website. Inside Claude the page is given window.claude; anywhere else this stands in for the parts the game needs:
 * db and user keep the island in this browser (IndexedDB), and sample asks Claude through /api/mind with the island's passcode. */
(function () {
  "use strict";
  if (window.claude) return;
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };

  // ---------- saving ----------
  const opened = new Promise(done => {
    try {
      const r = indexedDB.open("frostholm", 1); r.onupgradeneeded = () => r.result.createObjectStore("docs");
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); done(r.result); }; r.onerror = r.onblocked = () => done(null);
    } catch (e) { done(null); }
  });
  // One transaction; work(store, answer) may call answer with what to give back.
  const tx = (mode, work) => opened.then(d => new Promise((ok, no) => {
    let out; const t = d.transaction("docs", mode); work(t.objectStore("docs"), v => { out = v; });
    t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no({ code: t.error && t.error.name === "QuotaExceededError" ? "quota_exceeded" : "storage" });
  }));
  const snap = (id, v) => ({ id, exists: v !== undefined, data: () => v, metadata: { fromCache: false } });
  const doc = id => ({
    id,
    get: () => tx("readonly", (s, give) => { const r = s.get(id); r.onsuccess = () => give(r.result); }).then(v => snap(id, v)),
    set: v => tx("readwrite", s => { s.put(v, id); }), delete: () => tx("readwrite", s => { s.delete(id); }),
    // Only one tab saves at a time.
    acquire: ({ holder, ttlMs }) => tx("readwrite", (s, give) => { const r = s.get(id); r.onsuccess = () => { const l = r.result, free = !l || l.holder === holder || l.until < Date.now(); if (free) s.put({ holder, until: Date.now() + ttlMs }, id); give({ acquired: free }); }; }),
  });
  const db = { collection: () => ({ doc, get: () => tx("readonly", (s, give) => { const docs = [], r = s.openCursor(); give(docs); r.onsuccess = () => { const c = r.result; if (c) { docs.push(snap(c.key, c.value)); c.continue(); } }; }).then(docs => ({ docs, metadata: { fromCache: false } })) }) };
  const user = { id: async () => "me" };

  // ---------- Claude ----------
  const CODE = "frost-code", ON = "frost-minds"; let clicked = false;
  async function post(body, code) {
    let r; try { r = await fetch("/api/mind", { method: "POST", headers: { "content-type": "application/json", "x-island-code": encodeURIComponent(code) }, body: JSON.stringify(body), signal: AbortSignal.timeout ? AbortSignal.timeout(65000) : undefined }); } catch (e) { throw { code: "network" }; }
    const j = await r.json().catch(() => ({})); if (r.ok) return j;
    throw { code: r.status === 401 ? "wrong_code" : r.status === 429 ? "rate_limited" : j.error === "not_set_up" || r.status === 404 || r.status === 405 ? "not_set_up" : j.error || "unavailable" };
  }
  const sample = { json: async prompt => {
    try { return (await post({ prompt }, get(CODE) || "")).out; }
    catch (e) { if (e.code === "wrong_code") { put(CODE, null); put(ON, null); throw { code: "not_granted" }; } throw e; }
  } };
  function askCode() {
    return new Promise(done => {
      const d = document.createElement("dialog"); d.className = "glass"; d.id = "code"; d.setAttribute("aria-labelledby", "code-h");
      d.innerHTML = `<style>#code { color: var(--text); background: var(--ink-solid); padding: 18px; width: min(340px, calc(100vw - 32px)); } #code::backdrop { background: rgba(0, 0, 0, 0.45); }
#code h2 { margin: 0 0 6px; font-size: 17px; } #code p { margin: 0 0 12px; font-size: 14px; line-height: 1.45; color: var(--muted); } #code input { width: 100%; box-sizing: border-box; min-height: 44px; padding: 8px 10px; font: inherit; color: var(--text); background: rgba(127, 140, 150, 0.16); border: 1px solid var(--line); border-radius: 8px; }
#code .row { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; } #code .row button { min-height: 44px; } #code [role=alert]:empty { display: none; } #code [role=alert] { margin: 10px 0 0; color: var(--text); }</style>
<form><h2 id="code-h">Let Claude think for them</h2><p>Enter the island's passcode. Each thought uses the owner's Claude credit.</p><input type="password" autocomplete="current-password" aria-label="Passcode" required><p role="alert"></p><div class="row"><button type="button" class="btn">Cancel</button><button class="btn">Turn on</button></div></form>`;
      const input = d.querySelector("input"), note = d.querySelector("[role=alert]"), [no, yes] = d.querySelectorAll(".row button"); let ok = false;
      no.onclick = () => d.close(); d.addEventListener("close", () => { d.remove(); done(ok); }); d.addEventListener("keydown", e => e.stopPropagation());
      d.querySelector("form").onsubmit = async e => {
        e.preventDefault(); yes.disabled = true; note.textContent = "";
        try { await post({ check: true }, input.value); put(CODE, input.value); ok = true; d.close(); }
        catch (x) { note.textContent = x.code === "wrong_code" ? "That passcode isn't right." : x.code === "not_set_up" ? "Claude isn't set up on this site yet." : x.code === "rate_limited" ? "Too many tries. Wait ten minutes." : "Couldn't reach the island's server. Try again."; }
        yes.disabled = false;
      };
      document.body.append(d); d.showModal(); input.focus();
    });
  }
  // Only the minds button may ask for the passcode; talking just uses it if it is there.
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("#minds")) { clicked = true; setTimeout(() => { clicked = false; }, 0); } }, true);
  const wantSample = () => get(CODE) ? sample : clicked ? askCode().then(ok => ok ? sample : null) : null;

  window.claude = { use: async n => n === "sample" ? wantSample() : n === "db" ? ((await opened) ? db : null) : n === "user" ? user : null };

  // Remember whether Claude was on, and turn it on again next time.
  window.addEventListener("load", () => {
    const M = window.FrostSim && FrostSim.Minds; if (!M) return; if (get(ON) && get(CODE)) M.enable();
    let was = M.enabled; setInterval(() => { if (M.enabled !== was) { was = M.enabled; put(ON, was ? "1" : null); if (was && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } }, 1000);
  });
})();
