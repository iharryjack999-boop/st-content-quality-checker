// Sign-in check, per-person daily limits and result cache (Netlify Blobs).
// If GOOGLE_CLIENT_ID and ADDON_KEY are not set, the gate is open (nothing is checked or limited).
const crypto = require("crypto");
const env = k => String(process.env[k] || "").trim();
const num = (k, d) => { const n = parseInt(env(k), 10); return Number.isFinite(n) ? n : d; };
const list = k => env(k).toLowerCase().split(",").map(s => s.trim()).filter(Boolean);
const limits = () => { const c = num("DAILY_CHECKS", 6); return { check: c, uniq: c * 2, fix: num("DAILY_FIXES", 25), gcheck: num("GLOBAL_DAILY_CHECKS", 40), gfix: num("GLOBAL_DAILY_FIXES", 150) }; };
let makeStore = async (name, event) => {
  const m = await import("@netlify/blobs");
  if (event && event.blobs && m.connectLambda) m.connectLambda(event);
  return m.getStore(name);
};
exports.setStoreFactory = f => { makeStore = f; };
const hdr = (ev, n) => { const h = ev && ev.headers; if (!h) return ""; if (typeof h.get === "function") return h.get(n) || ""; return h[n] || h[n.toLowerCase()] || ""; };
const stop = (statusCode, body) => ({ stop: { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } });
const hashOf = (...p) => crypto.createHash("sha256").update(JSON.stringify(p)).digest("hex").slice(0, 40);
exports.hashOf = hashOf;
const tokenCache = new Map();
async function who(event) {
  const key = env("ADDON_KEY"), ak = hdr(event, "x-api-key");
  if (key && ak && ak === key) return { id: "addon", email: "addon", unlimited: true };
  const m = /^Bearer\s+(.+)$/i.exec(hdr(event, "authorization") || "");
  if (!m) return null;
  const t = m[1], c = tokenCache.get(t);
  if (c && c.exp > Date.now()) return c.user;
  const r = await fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(t));
  if (!r.ok) return null;
  const j = await r.json(), cid = env("GOOGLE_CLIENT_ID");
  if (cid && (j.aud || j.azp) !== cid) return null; // a token that was issued to a different app
  const user = { id: String(j.sub || j.user_id || ""), email: String(j.email || "").toLowerCase() };
  if (!user.id) return null;
  tokenCache.set(t, { user, exp: Date.now() + Math.min(300, +j.expires_in || 0) * 1000 });
  return user;
}
const quotaOf = (u, L, unlimited) => unlimited ? { unlimited: true } : { checks: Math.max(0, L.check - (u.check || 0)), fixes: Math.max(0, L.fix - (u.fix || 0)) };
// kind: "check" (main analysis), "uniq" (uniqueness), "fix" (Do it for me), "free" (sign-in only, no limit)
// parts: values that identify the same request, so a repeat is answered from the cache at no cost
exports.begin = async function (event, o) {
  const kind = (o && o.kind) || "free", parts = o && o.parts;
  if (!env("GOOGLE_CLIENT_ID") && !env("ADDON_KEY")) return { commit: async () => null };
  let user = null;
  try { user = await who(event); } catch (e) { console.error("token check failed", e.message); }
  if (!user) return stop(401, { error: "Please sign in with Google to use the checker.", code: "signin", retryable: false });
  const doms = list("ALLOWED_DOMAINS");
  if (doms.length && !user.unlimited && !doms.includes(user.email.split("@")[1] || ""))
    return stop(403, { error: "This Google account is not allowed to use the checker. Please use your work account.", code: "domain", retryable: false });
  if (kind === "free") return { user, commit: async () => null };
  const unlimited = !!user.unlimited || list("UNLIMITED_EMAILS").includes(user.email);
  const L = limits(), day = new Date().toISOString().slice(0, 10), uk = user.id + "-" + day, gk = "g-" + day, ck = parts ? kind + "-" + hashOf(...parts) : null;
  let us, cs = null, usage, glob;
  try {
    us = await makeStore("usage", event);
    usage = (await us.get(uk, { type: "json" })) || {};
    glob = (await us.get(gk, { type: "json" })) || {};
    if (ck) {
      cs = await makeStore("results", event);
      const hit = await cs.get(ck, { type: "json" });
      if (hit && Date.now() - hit.ts < 864e5) return stop(200, Object.assign({}, hit.data, { cached: true, quota: quotaOf(usage, L, unlimited) }));
    }
  } catch (e) { console.error("usage store problem", e.message); return { user, commit: async () => null }; } // never block people because of a storage problem
  if (!unlimited) {
    if ((usage[kind] || 0) >= L[kind]) {
      const what = kind === "fix" ? "free corrections" : "free checks";
      return stop(429, { error: "You have used your " + L[kind] + " " + what + " for today. They reset at midnight (UTC).", code: "quota", retryable: false, quota: quotaOf(usage, L, false) });
    }
    const gcap = kind === "check" ? L.gcheck : kind === "fix" ? L.gfix : null;
    if (gcap != null && (glob[kind] || 0) >= gcap)
      return stop(429, { error: "The free daily capacity of the checker has been reached. Please try again tomorrow.", code: "capacity", retryable: false });
  }
  return {
    user,
    commit: async result => {
      try {
        usage[kind] = (usage[kind] || 0) + 1; glob[kind] = (glob[kind] || 0) + 1;
        await us.setJSON(uk, usage); await us.setJSON(gk, glob);
        if (cs && ck && result) await cs.setJSON(ck, { ts: Date.now(), data: result });
      } catch (e) { console.error("could not save usage", e.message); }
      return quotaOf(usage, L, unlimited);
    }
  };
};
