# Senior FinSight AI: Cloudflare hosting setup

**Scope:** Separate development copy built from the December 1 local bug-fix release. **The hackathon-submitted GitHub repository and existing LOGIKA Canvas Pages site must stay untouched.** No deployment is performed by this package.

## What is included

- `public/`: existing HTML, CSS, JS. Still communicates with relative `/api/*` endpoints.
- `server/api-core.js`: **shared business API** for Node/Docker and Cloudflare Workers. Same policy rules, citations, AI verification and recap behaviour.
- `server/server.js`: existing local Node HTTP server, now delegating API requests to the shared core.
- `cloudflare/worker.mjs`: Cloudflare Worker request handler, same-origin JSON guard, basic request-size ceiling and safe keyless defaults.
- `wrangler.jsonc`: **separate** Worker `senior-finsight-dev`, uploads existing static assets; API routes invoke Worker code.
- `Dockerfile` and `docker-compose.yml`: unchanged for localhost.
- `.dev.vars.example`: optional local Wrangler AI configuration template. **Not an actual secret**.
- `tests/`: local Node tests plus Worker handler tests. The tests do not require Gemini credentials.

## Prerequisites on your Windows computer

- Docker Desktop (already installed) for local Node tests.
- Node.js 22 or newer and npm. Check `node --version` and `npm --version`.
- A Cloudflare account containing the `logikaaicanvas.com` DNS zone, already verified.
- When deploying, a browser login to Cloudflare from your computer. Never share tokens or API keys with ChatGPT.

## A. Continue using Docker unchanged

In the **new extracted directory**, use PowerShell:

```powershell
docker compose up --build
```

Open <http://localhost:8080>. Without a local `.env`, the app runs in the limited Guided Sample Mode. If port 8080 is already occupied, stop the other container first. To use Gemini locally in Docker, copy your existing private `.env` file into the new extracted folder. **Never include `.env` in any ZIP, repository or screenshot.**

## B. Test the Cloudflare Worker on localhost

Run from the same extracted folder:

```powershell
npm install
npm test
npx wrangler dev --local
```

Open <http://localhost:8787> in Edge. This is the **Worker runtime**, not Docker. By default it runs keyless: the Worker has `AI_ENABLED=false` in `wrangler.jsonc`.

To test Gemini **locally only**, copy `.dev.vars.example` to `.dev.vars`, replace placeholders privately, and restart Wrangler. Do **not** include `.dev.vars` in any ZIP or commit. Wrangler uses `.dev.vars` for local Worker bindings; Docker continues using `.env`.

**Acceptance checks:** homepage opens; `/api/status` shows ready; Speak/Stop & Ask works; `₹7,000` vs `₹5,000` gives a `₹2,000` excess; “No thank you” responds courteously; weather is out of scope; knee surgery is not guessed; Finish & Recap excludes small talk/weather; microphone works in Edge. A browser voice test is still required in the Cloudflare runtime.

## C. Deploy a separate KEYLESS preview

Only after the Worker runtime works locally:

```powershell
npx wrangler login
npx wrangler deploy
```

The `wrangler.jsonc` `name` is `senior-finsight-dev`; no custom domain or DNS record is defined. Wrangler will report the actual `*.workers.dev` URL. **Do not assume or invent the link before the tool reports it.** Leave `AI_ENABLED=false` for a safe demo while access controls are absent. This keeps the prototype working without a Gemini API key or paid external hosting.

**Never deploy this package to the existing `logika-ai-canvas` Pages project.** This is a new independent Worker.

## D. Enabling public Gemini calls requires protection first

- Put the Gemini key in a Cloudflare Worker secret: `npx wrangler secret put LLM_API_KEY` (interactive, paste the key only into your own terminal).
- Add `LLM_BASE_URL` and `LLM_MODEL` as ordinary Worker environment variables in `wrangler.jsonc` or the Cloudflare dashboard, verifying the exact available model. **Do not place a real key in `vars`.**
- Set `AI_ENABLED` to `true` only after implementing adequate user access controls and/or rate limits, monitoring and provider-side quota/billing restrictions. The current example does not provide effective server-side public rate limiting or user authentication. The browser Origin check does not protect against scripted use.
- Redeploy and check the actual response mode and Gemini costs. The free Worker allowance does not mean Gemini calls are free.

## E. Later, connect the brand URL

After the independent Worker and voice tests pass, attach **`finsight.logikaaicanvas.com`** as a **Cloudflare Worker Custom Domain**. Cloudflare can create the required DNS configuration. Do not manually change existing apex or `www` DNS records; leave the existing Pages site untouched. Use the Cloudflare dashboard or add a `routes` Custom Domain entry after confirming the Worker name and route. This package intentionally has **no domain route**.

Official docs:
- <https://developers.cloudflare.com/workers/static-assets/>
- <https://developers.cloudflare.com/workers/static-assets/binding/>
- <https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>
- <https://developers.cloudflare.com/workers/configuration/secrets/>
- <https://developers.cloudflare.com/workers/platform/limits/>

## Next product feature: user-provided PDF documents (not yet implemented)

Do not enable arbitrary document upload in this build. Start with **fictional digital/text PDFs only**, bounded file size and page count. Extract page text, chunk it with page numbers, retrieve source passages for each question, and reject unsupported claims. Enforce document isolation, do not log sensitive content, define deletion/retention and test prompt-injection resistance. Scan/OCR and real personal insurance documents require a separate privacy/security review. On Workers Free, PDF processing may exceed the 10 ms CPU budget; measure and design a different processing route if necessary.

## Current verification boundary

The Worker handler and API contract are covered by tests runnable directly under Node. The official Wrangler/workerd runtime **was not available in the build environment**, so an actual `npx wrangler dev` run, deploy and real-device mic test must be completed on your Windows computer before we call the Cloudflare migration verified.

## Release management update (2026-12-05)

The earlier sections document the initial development migration and should be read as historical setup instructions. The verified current arrangement is:

- The tested V1 code was promoted from `develop` to the official GitHub `main` branch.
- The previous `main` state is retained in `archive/build-for-bharat-submission-2026` for rollback/reference.
- Cloudflare Worker: `senior-finsight-dev`, URL: https://senior-finsight-dev.logikacanvas.workers.dev . The independent LOGIKA Canvas Pages site is not part of this deployment.
- Wrangler configuration: `wrangler.jsonc` with `AI_ENABLED="false"`. Gemini remains disabled for public deployment pending access controls, rate limiting, key rotation, monitoring and provider quota verification.
- Cloudflare Workers Builds Git integration is connected to `logikacanvas/senior-finsight-ai` on production branch `main`.
- Build command: `npm ci && npm test`. Deploy command: `npx wrangler deploy --config wrangler.jsonc`. Repository root: `/`.
- This documentation change is the first test commit for the GitHub-to-Cloudflare automated release workflow. Verify the build and deployment status in Cloudflare; a successful GitHub commit alone does not prove automated deployment succeeded.
- The planned 8–10-page document-upload feature is not yet implemented. Use fictional/test documents only until isolation, data retention/deletion, security and resource limits are tested.
