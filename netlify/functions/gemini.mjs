// Codeezy AI proxy: keeps the Gemini key on the server. Only signed-in Codeezy users may call it.
const H = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MODELS = ["gemini-3-flash-preview", "gemini-2.5-flash"];
const json = (o, s) => new Response(JSON.stringify(o), { status: s, headers: { ...H, "content-type": "application/json" } });

export default async (req) => {
  const plain = new URL(req.url).searchParams.get("mode") === "generate";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = "https://ofrxahuwqvjbygvfigsd.supabase.co", key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9mcnhhaHV3cXZqYnlndmZpZ3NkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3NTg5NzMsImV4cCI6MjExMTMzNDk3M30.NI6Jv-4XyPFl9pZmBiVdQfRKYqbFbldARQivffoQ4Oo";
  const u = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, authorization: req.headers.get("authorization") || "" } }).catch(() => null);
  if (!u || !u.ok) return json({ error: "auth" }, 401);
  const body = await req.text();
  if (body.length > 4_000_000) return json({ error: "too_large" }, 413);
  let last = 500, dbg = "";
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:${plain ? "generateContent" : "streamGenerateContent?alt=sse"}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body,
    }).catch(() => null);
    if (!r) continue;
    if (r.ok) return new Response(r.body, { status: 200, headers: { ...H, "content-type": plain ? "application/json" : "text/event-stream", "cache-control": "no-cache" } });
    last = r.status;
    if (plain) dbg = model + " " + r.status + " " + (await r.text()).slice(0, 300);
    else await r.body?.cancel().catch(() => {});
    if (![404, 429].includes(r.status) && r.status < 500) break;
  }
  return json({ error: "upstream", status: last, dbg }, last === 429 ? 429 : 502);
};
export const config = { path: "/api/gemini" };
