// Codeezy AI proxy: keeps the Gemini key on the server. Only signed-in Codeezy users may call it.
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
const MODELS = ["gemini-3-flash-preview", "gemini-3-flash", "gemini-2.5-flash"];

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "authorization, content-type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const auth = req.headers.authorization || "";
  const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, authorization: auth } }).catch(() => null);
  if (!u || !u.ok) return res.status(401).json({ error: "auth" });
  const body = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
  if (body.length > 4_000_000) return res.status(413).json({ error: "too_large" });
  let last = 500;
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body,
    }).catch(() => null);
    if (!r) continue;
    if (!r.ok) { last = r.status; await r.body?.cancel().catch(() => {}); if (r.status === 404 || r.status === 429 || r.status >= 500) continue; break; }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    const reader = r.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(value); }
    return res.end();
  }
  return res.status(last === 429 ? 429 : 502).json({ error: "upstream", status: last });
}
