"use strict";
// Local Node/Docker server. Policy API logic is shared with the Cloudflare Worker.
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { handleApi } = require("./api-core");
const root = path.join(__dirname, "..", "public");
const PORT = Number(process.env.PORT || 8080);
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".ico": "image/x-icon" };
function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(data));
}
async function readJson(req,pathname) {
  const maxBody=pathname==="/api/document-chat"?48000:16000;
  let body = "";
  for await (const chunk of req) { body += chunk; if (body.length > maxBody) throw new Error("Request too long"); }
  const value = JSON.parse(body || "{}");
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("Bad JSON body");
  return value;
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/")) {
      const data = req.method === "POST" ? await readJson(req,url.pathname) : {};
      const result = await handleApi(req.method, url.pathname, data, process.env);
      return json(res, result.status, result.data);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "Method not allowed" });
    const resource = url.pathname === "/" ? "/index.html" : url.pathname;
    const file = path.resolve(root, "." + resource);
    if (!file.startsWith(root + path.sep)) return json(res, 404, { error: "Not found" });
    try {
      const stat = await fs.stat(file); if (!stat.isFile()) throw new Error("Not a file");
      res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream", "Content-Length": stat.size, "X-Content-Type-Options": "nosniff" });
      if (req.method === "HEAD") return res.end();
      res.end(await fs.readFile(file));
    } catch { return json(res, 404, { error: "Not found" }); }
  } catch { return json(res, 400, { error: "Unable to process the request. Please try again." }); }
});
if (require.main === module) server.listen(PORT, "0.0.0.0", () => console.log(`Senior FinSight AI listening on ${PORT}`));
module.exports = { server };
