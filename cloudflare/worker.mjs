// Cloudflare Workers entry point, using the SAME policy business logic as Docker.
// Static assets are uploaded by Wrangler and served via the ASSETS binding.
import core from "../server/api-core.js";
const { handleApi } = core;
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};
function json(status, data) { return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS }); }
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const method = request.method;
    // Allow the browser on this application's own origin; don't enable cross-origin calls.
    const origin = request.headers.get("Origin");
    if (method === "POST" && origin && origin !== url.origin)
      return json(403, { error: "Cross-origin requests are not allowed." });
    let data = {};
    if (method === "POST") {
      if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json"))
        return json(415, { error: "Only JSON requests are supported." });
      const length = Number(request.headers.get("Content-Length") || 0);
      if (length > 16000) return json(413, { error: "Request too large." });
      const content = await request.text();
      if (content.length > 16000) return json(413, { error: "Request too large." });
      try { data = JSON.parse(content || "{}"); }
      catch { return json(400, { error: "Invalid JSON." }); }
      if (data === null || typeof data !== "object" || Array.isArray(data))
        return json(400, { error: "Invalid JSON object." });
    }
    try {
      // Safe default: Cloudflare public preview remains keyless, even if someone
      // accidentally configures a provider. AI access is explicitly opt-in.
      const allowAI = env.AI_ENABLED === "true";
      const output = await handleApi(method, url.pathname, data, env, { allowAI });
      return json(output.status, output.data);
    } catch {
      return json(400, { error: "Unable to process the request. Please try again." });
    }
  }
};
