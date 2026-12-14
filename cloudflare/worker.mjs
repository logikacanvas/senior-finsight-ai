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
    // Guard the costly AI route before parsing or calling Gemini. The built-in
    // Cloudflare counters are approximate and local to a Cloudflare location.
    // When AI is off, the existing guided sample remains available.
    if (method === "POST" && ["/api/chat","/api/document-chat","/api/document-recap"].includes(url.pathname) && env.AI_ENABLED === "true") {
      const visitorLimiter = env.AI_VISITOR_LIMITER;
      const totalLimiter = env.AI_GLOBAL_LIMITER;
      if (typeof visitorLimiter?.limit !== "function" || typeof totalLimiter?.limit !== "function")
        return json(503, {error:"AI assistance is not available yet. Please try again later."});
      // Use Cloudflare's trusted client-IP header (never an arbitrary client header).
      // Shared network addresses may cause some legitimate visitors to share a limit.
      const visitor = request.headers.get("CF-Connecting-IP") || "local-preview";
      try {
        const perVisitor = await visitorLimiter.limit({key:visitor});
        if (!perVisitor.success) return json(429, {error:"Too many AI questions from this connection. Please try again shortly."});
        const overall = await totalLimiter.limit({key:"senior-finsight-ai"});
        if (!overall.success) return json(429, {error:"AI assistance is busy. Please try again shortly."});
      } catch {
        // Fail closed: a broken rate limiter must never trigger unmetered AI calls.
        return json(503, {error:"AI assistance is temporarily unavailable."});
      }
    }
    // Allow the browser on this application's own origin; don't enable cross-origin calls.
    const origin = request.headers.get("Origin");
    if (method === "POST" && origin && origin !== url.origin)
      return json(403, { error: "Cross-origin requests are not allowed." });
    let data = {};
    if (method === "POST") {
      if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json"))
        return json(415, { error: "Only JSON requests are supported." });
      const length = Number(request.headers.get("Content-Length") || 0);
      // Only the uploaded-document route accepts a larger body for bounded multi-page evidence.
      // Other API routes retain the original 16 KB ceiling.
      const maxBody = url.pathname === "/api/document-chat" ? 48000 : 16000;
      if (length > maxBody) return json(413, { error: "Request too large." });
      const content = await request.text();
      if (content.length > maxBody) return json(413, { error: "Request too large." });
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
