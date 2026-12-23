/* node tools/webtest.mjs [api | picture.png]: the island as an ordinary website. Serves game/ and api/mind.mjs with a stand-in for the Claude API, then checks in a
 * browser that the island saves and comes back, that only one tab saves, and that Claude answers only with the passcode. Costs nothing. */
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."); let bad = 0;
const ok = (x, t) => { console.log((x ? "ok   " : "FAIL ") + t); if (!x) bad++; }, listen = f => new Promise(r => { const s = http.createServer(f).listen(0, "127.0.0.1", () => r([s, s.address().port])); }), body = async q => { let t = ""; for await (const c of q) t += c; return t; };
const asked = []; let mode = "ok";
const [claude, cp] = await listen(async (q, r) => {
  const b = JSON.parse(await body(q)); asked.push({ b, url: q.url, key: q.headers["x-api-key"] || (q.headers.authorization || "").replace(/^Bearer /, ""), beta: q.headers["anthropic-beta"] }); const p = b.messages[0].content; r.setHeader("content-type", "application/json");
  if (mode === "limit") { r.writeHead(429, { "retry-after": "0" }); return r.end(JSON.stringify({ type: "error", error: { type: "rate_limit_error", message: "slow" } })); }
  const out = /"reply"/.test(p) ? { reply: "CLAUDE SAYS HELLO", takeaway: "The sky spoke.", next_goal: "fish" } : /"agents"/.test(p) ? { agents: { Claude: { plan: ["fish"], thought: "CLAUDE PLANS", reflection: "I think." } } } : { lines: [{ speaker: (p.match(/"speaker":"([^"]+)"/) || [])[1], text: "CLAUDE TALKS" }], takeaways: {}, affinity: {}, next_goal: {} };
  r.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, stop_reason: mode === "refusal" ? "refusal" : "end_turn", content: mode === "refusal" ? [] : [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text: "```json\n" + JSON.stringify(out) + "\n```" }], usage: { input_tokens: 1, output_tokens: 1 } }));
});
Object.assign(process.env, { ANTHROPIC_BASE_URL: `http://127.0.0.1:${cp}`, NO_PROXY: "127.0.0.1,localhost" }); delete process.env.ANTHROPIC_API_KEY; delete process.env.ISLAND_CODE; delete process.env.CLAUDE_MODEL;
const { default: mind } = await import("../api/mind.mjs"), TYPES = { ".html": "text/html", ".js": "text/javascript" };
const [site, port] = await listen(async (q, r) => {
  if (q.url === "/api/mind") { r.status = c => (r.statusCode = c, r); r.json = o => { r.setHeader("content-type", "application/json"); r.end(JSON.stringify(o)); }; q.body = q.method === "POST" ? JSON.parse((await body(q)) || "null") : undefined; return mind(q, r); }
  const f = path.join(root, "game", path.normalize(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "text/plain" }); r.end(d); });
});
const U = `http://127.0.0.1:${port}`, call = (b, code) => fetch(U + "/api/mind", { method: "POST", headers: { "content-type": "application/json", ...(code ? { "x-island-code": encodeURIComponent(code) } : {}) }, body: JSON.stringify(b) }), code = "snö-pingvin";
// ---- the endpoint
ok((await call({ prompt: "hi" }, code)).status === 503, "shut until it is set up"); process.env.ANTHROPIC_API_KEY = "test-key"; ok((await call({ prompt: "hi" }, "")).status === 503, "shut without a passcode set"); process.env.ISLAND_CODE = code;
ok((await call({ prompt: "hi" })).status === 401 && (await call({ prompt: "hi" }, "nope")).status === 401 && !asked.length, "no passcode, no Claude"); ok((await fetch(U + "/api/mind")).status === 405, "POST only");
ok((await call({ prompt: "x".repeat(24001) }, code)).status === 400 && (await call(null, code)).status === 400 && !asked.length, "odd requests stop before Claude");
{ const r = await (await call({ prompt: '"reply"' }, code)).json(), q = asked[0]; ok(r.out && r.out.reply === "CLAUDE SAYS HELLO" && q.key === "test-key" && q.b.fallbacks === "default" && /server-side-fallback/.test(q.beta), "the answer comes back as JSON "); }
mode = "refusal"; ok((await call({ prompt: "x" }, code)).status === 502, "a refusal is an error, not an answer"); mode = "limit"; ok((await call({ prompt: "x" }, code)).status === 429, "a rate limit is passed on"); mode = "ok";
if (process.argv.includes("api")) { site.close(); claude.close(); process.exit(bad ? 1 : 0); }
// ---- the page
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), ctx = await b.newContext({ viewport: { width: 480, height: 320 } }), errs = [];
const open = async () => { const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.goto(U + "/index.html"); await p.waitForSelector("#loading", { state: "detached", timeout: 40000 }); return p; };
let p = await open(); ok(await p.evaluate(() => FrostSave.state) !== "off", "saving is on");
const talk = () => p.evaluate(async () => { FrostSim.Minds.backoffUntil = 0; const r = await FrostSim.Minds.talk(FrostSim.agents[0], "hello"); return [r.source, r.reply, !!document.getElementById("code")]; });
{ const [src, , box] = await talk(); ok(src !== "claude" && !box, "without the passcode the built-in mind answers, and nothing pops up"); }
const click = () => p.evaluate(() => document.getElementById("minds").click());
await click(); await p.waitForSelector("#code"); await p.fill("#code input", "wrong"); await p.keyboard.press("Enter"); await p.waitForFunction(() => /isn't right/.test(document.querySelector("#code [role=alert]").textContent)); ok(true, "a wrong passcode is refused");
if (/png$/.test(process.argv[2])) await p.screenshot({ path: process.argv[2] });
await p.click("#code .row button"); await p.waitForSelector("#code", { state: "detached" }); ok(await p.evaluate(() => !FrostSim.Minds.enabled), "Cancel leaves it off");
await click(); await p.waitForSelector("#code"); await p.fill("#code input", code); await p.keyboard.press("Enter"); await p.waitForSelector("#code", { state: "detached" }); await p.waitForFunction(() => FrostSim.Minds.enabled); ok(true, "the right one turns Claude on");
await p.waitForFunction(() => FrostSim.agents.some(a => a.memory.some(m => /CLAUDE PLANS/.test(m.text))), null, { timeout: 20000 }).then(() => ok(true, "Claude makes a morning plan"), () => ok(false, "no plan from Claude"));
{ const [src, reply] = await talk(); ok(src === "claude" && reply === "CLAUDE SAYS HELLO", "and answers when spoken to"); }
const talked = await p.evaluate(async () => { const M = FrostSim.Minds, [a, c] = FrostSim.agents; M.lastCall = -1e9; M.backoffUntil = 0; FrostSim.clock.paused = false; return M.canCall() && FrostSim.agents.length > 1 && !!a && !!c; }); ok(talked, "their own talks may go to Claude next");
const before = await p.evaluate(async () => { FrostSim.agents[0].name === "Claude"; await new Promise(r => setTimeout(r, 1200)); await FrostSave.push(true); return [FrostSave.state, FrostSave.error, FrostSim.agents.length, FrostSim.clock.min]; }); ok(before[0] === "saved", "saved: " + before.join());
await p.close(); p = await open(); await p.waitForTimeout(1500);
{ const a = await p.evaluate(() => [FrostSave.restored, FrostSim.agents.length, FrostSim.clock.min, FrostSim.Minds.enabled, FrostSim.agents.some(a => a.memory.some(m => /CLAUDE SAYS|sky spoke/.test(m.text)))]); ok(a[0] && a[1] === before[2] && Math.abs(a[2] - before[3]) < 240, "the same island comes back " + a.slice(0, 3)); ok(a[4], "they remember what was said"); ok(a[3], "Claude is on again by itself"); }
process.env.ISLAND_CODE = "changed"; await talk(); ok(await p.evaluate(() => !localStorage.getItem("frost-code") && !FrostSim.Minds.enabled), "a changed passcode turns Claude off");
await p.evaluate(async () => { await FrostSave.push(); }); await p.close(); p = await open(); await p.evaluate(() => FrostSave.push()); ok(await p.evaluate(() => FrostSave.state) === "elsewhere", "a second tab does not save over the first");
await p.evaluate(() => FrostSave.erase()); await p.close(); p = await open(); ok(await p.evaluate(() => !FrostSave.restored), "a new island starts clean");
const sizes = asked.map(a => a.b.messages[0].content.length).filter(n => n > 100); console.log("     prompt sizes, characters:", sizes.join(" ")); ok(!errs.length, "no errors " + errs.slice(0, 3).join(" | "));
await b.close(); site.close(); claude.close(); process.exit(bad ? 1 : 0);
