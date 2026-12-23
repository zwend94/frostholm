/* POST /api/mind: Claude thinks for the penguins. The browser sends { prompt } with the island's passcode in "x-island-code"; the reply is the JSON the prompt asked for.
 * Set in the Vercel project: ANTHROPIC_API_KEY, ISLAND_CODE (the passcode; without it this stays shut) and, if you like, CLAUDE_MODEL.
 * The page is public and every call costs money, so nothing reaches Claude without the passcode. The limits below are per server
 * instance, which slows misuse but is no hard ceiling: set a spend limit in the Claude Console for that. */
import Anthropic from "@anthropic-ai/sdk";
import { createHash, timingSafeEqual } from "node:crypto";

const MAX_PROMPT = 24000, WINDOW = 10 * 60 * 1000, MAX_CALLS = 60, MAX_WRONG = 20;
let client = null, calls = [], wrong = [];
const recent = list => { const from = Date.now() - WINDOW; while (list.length && list[0] < from) list.shift(); return list.length; };
const digest = s => createHash("sha256").update(String(s)).digest();
const decode = s => { try { return decodeURIComponent(s || ""); } catch { return ""; } };
const parse = t => { const s = t.indexOf("{"), e = t.lastIndexOf("}"); if (s < 0 || e < s) return null; try { return JSON.parse(t.slice(s, e + 1)); } catch { return null; } };

export default async function handler(req, res) {
  const say = (status, body) => { res.setHeader("Cache-Control", "no-store"); res.status(status).json(body); };
  if (req.method !== "POST") return say(405, { error: "method" });
  if (!process.env.ANTHROPIC_API_KEY || !process.env.ISLAND_CODE) return say(503, { error: "not_set_up" });
  if (recent(wrong) >= MAX_WRONG) return say(429, { error: "rate_limited" });
  if (!timingSafeEqual(digest(decode(req.headers["x-island-code"])), digest(process.env.ISLAND_CODE))) { wrong.push(Date.now()); return say(401, { error: "wrong_code" }); }
  let body; try { body = typeof req.body === "string" ? JSON.parse(req.body) : req.body; } catch { body = null; }
  if (body && body.check === true) return say(200, { ok: true });
  const prompt = body && body.prompt;
  if (typeof prompt !== "string" || !prompt || prompt.length > MAX_PROMPT) return say(400, { error: "bad_prompt" });
  if (recent(calls) >= MAX_CALLS) return say(429, { error: "rate_limited" });
  calls.push(Date.now()); const model = process.env.CLAUDE_MODEL || "claude-opus-5-6";
  try {
    client = client || new Anthropic({ timeout: 27000, maxRetries: 1 });
    const r = await client.beta.messages.create({
      model, max_tokens: 6000, output_config: { effort: "low" },
      ...(model.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }), // Haiku has no server-side fallback
      messages: [{ role: "user", content: prompt }],
    });
    if (r.stop_reason !== "end_turn") return say(502, { error: r.stop_reason });
    const out = parse(r.content.filter(b => b.type === "text").map(b => b.text).join(""));
    return out ? say(200, { out }) : say(502, { error: "bad_json" });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return say(429, { error: "rate_limited" });
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { console.error("mind: Claude refused the key", e.status); return say(503, { error: "not_set_up" }); }
    if (e instanceof Anthropic.APIError) { console.error("mind:", e.status, e.message); return say(502, { error: "upstream" }); }
    console.error("mind:", e && e.message); return say(500, { error: "failed" });
  }
}
