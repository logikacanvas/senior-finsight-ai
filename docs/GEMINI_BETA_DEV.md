# Gemini beta implementation on `develop`

## Status

This branch introduces Gemini API throttling but does **not** enable Gemini on the public Worker.
The public Worker still uses `AI_ENABLED="false"` in `wrangler.jsonc`. The official Cloudflare deployment is connected to GitHub `main`, not `develop`.

## What is implemented

- The existing OpenAI-compatible Gemini adapter remains in `server/llm.js`, with source-evidence validation and guided fallbacks.
- When `AI_ENABLED="true"`, `POST /api/chat` checks two Cloudflare Rate Limiting bindings before entering the application code.
- The visitor limiter permits approximately **3 requests per minute per observed IP**, and the overall limiter approximately **8 requests per minute per Cloudflare location**. These are **NOT** precise per-person caps or a globally enforced daily Gemini budget. IP addresses can be shared by legitimate visitors.
- If the limiter binding is absent or fails, AI chat returns HTTP 503 rather than allowing unbounded calls.
- When the limiter rejects a request, AI chat returns HTTP 429. The frontend displays a concise message rather than a generic error.
- The default keyless guided sample mode remains unchanged.

## Important limits and risks

Cloudflare's Rate Limiting binding is **approximate** and **location-specific**, and it cannot ensure a strict 50-calls-per-day Gemini budget. Gemini Free-tier request quotas remain the last line of protection against excessive usage and can result in `429` responses. See https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ .

This beta uses the trusted `CF-Connecting-IP` network address for anonymous throttling, which may affect multiple people behind the same network. Before offering unrestricted public AI access, add a strict shared daily budget or authenticated testing access, and verify privacy and billing settings.

## Local checks (do not commit private keys)

1. Use a `.dev.vars` file beside `wrangler.jsonc` containing the private Gemini key and the correct supported model ID. Keep it out of source control.
2. Run `npm ci`, `npm test`, and `npx wrangler dev --local`.
3. Verify `/api/status` reports `ai-available`, then use a source-grounded question and inspect the response `mode`.
4. Ask repeated questions and verify HTTP 429 responses and a friendly UI message. Local rate-limiting bindings use simulated counters and may not mirror production traffic.

## Future deployment to Cloudflare

1. Review CI and tests on `develop`. Verify dependency vulnerabilities, in particular any high-severity findings in development dependencies.
2. Store the rotated Gemini key in the **target Worker secret**, e.g. `LLM_API_KEY`. Never put it under `vars` or GitHub. Configure `LLM_BASE_URL` and the verified `LLM_MODEL` separately.
3. Add an explicit beta access-control policy or a strict global budget for public use.
4. Only after security and acceptance checks, update `AI_ENABLED` to `"true"` and promote the reviewed changes to `main`. Cloudflare's `main` integration then deploys automatically.
5. Verify the live `/api/status`, source citations, quota-fallback experience, analytics and the ability to revert to the previous version.

## Excluded

No PDF upload support, new external data storage, Gemini key, Cloudflare secret, production domain change, or change to the current public application is included in this commit.
## Cloudflare-hosted integration test (development Worker)

On 2026-12-05, the Cloudflare Workers Builds production branch for the **independent** `senior-finsight-dev` Worker was changed to `develop` for hosted testing. The LOGIKA Canvas Pages site and this repository's `main` branch are intentionally not part of this test.

This documentation-only commit triggers a new build from `develop` so Cloudflare can run all automated tests and deploy the rate-limited Worker. Keep `AI_ENABLED="false"` until successful deployment and Gemini secret / access controls have been checked. Verify the new commit under the Worker's Deployments tab. After testing, restore the production branch to `main` when choosing the formal release workflow.
