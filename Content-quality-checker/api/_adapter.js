// Lets the Netlify-style handlers run as Vercel functions.
module.exports = handler => async (req, res) => {
  try {
    const headers = {};
    for (const [k, v] of Object.entries(req.headers || {})) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(",") : v;
    let body = req.body;
    if (Buffer.isBuffer(body)) body = body.toString("utf8");
    else if (body && typeof body !== "string") body = JSON.stringify(body);
    const url = new URL(req.url || "/", "http://local");
    const r = await handler({ httpMethod: req.method, headers, body: body || "", queryStringParameters: Object.fromEntries(url.searchParams) });
    res.status(r.statusCode || 200);
    for (const [k, v] of Object.entries(r.headers || {})) res.setHeader(k, v);
    res.send(r.body == null ? "" : r.body);
  } catch (e) {
    res.status(500).json({ error: "Server error: " + e.message, retryable: true });
  }
};
