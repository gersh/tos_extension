// A browser holds a random receipt for each petition. The public store keeps
// only its digest, so another visitor cannot withdraw that signature.
const campaigns = new Set(["clarity-refunds", "github-export", "cedar-privacy", "cedar-export", "relay-renewal", "forma-arbitration"]);
const site = "https://gersh.github.io";

async function count(bucket, prefix) {
  let cursor;
  let total = 0;
  do {
    const page = await bucket.list({ prefix, cursor });
    total += page.objects.length;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return total;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const headers = { "Content-Type": "application/json", "Cache-Control": "no-store", Vary: "Origin" };
    const reply = (body, status = 200) => Response.json(body, { status, headers });
    if (origin && origin !== site && origin !== url.origin) return reply({ error: "Unrecognized site." }, 403);
    if (origin) headers["Access-Control-Allow-Origin"] = origin;
    if (request.method === "OPTIONS") {
      return new Response(null, {status: 204, headers: {...headers,
        "Access-Control-Allow-Methods":"GET, POST, OPTIONS", "Access-Control-Allow-Headers":"Content-Type"}});
    }
    const campaign = url.pathname.replace(/^\/petitions\//, "");
    if (!campaigns.has(campaign)) return reply({ error: "Unknown petition." }, 404);
    const prefix = "signatures/" + campaign + "/";
    if (request.method === "GET") return reply({ count: await count(env.BUCKET, prefix) });
    if (request.method !== "POST") return reply({ error: "Method unavailable." }, 405);
    if (!origin || !request.headers.get("Content-Type")?.startsWith("application/json")) return reply({ error: "Invalid request." }, 400);
    const data = await request.json().catch(() => null);
    if (!/^[a-f0-9]{64}$/.test(data?.receipt ?? "") || !["status","sign","withdraw"].includes(data?.action)) return reply({ error: "Invalid signature receipt." }, 400);
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(campaign + ":" + data.receipt));
    const key = prefix + Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
    if (data.action === "sign") await env.BUCKET.put(key, "");
    if (data.action === "withdraw") await env.BUCKET.delete(key);
    const [record, total] = await Promise.all([env.BUCKET.head(key), count(env.BUCKET, prefix)]);
    return reply({ signed: Boolean(record), count: total });
  }
};
