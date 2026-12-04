# Development branch changelog (NOT the competition submission)

- Based on the December 1 local bug-fix release; all original policy samples, frontend and Docker setup retained.
- Introduced `server/api-core.js` to share business logic between Docker/Node and Cloudflare Workers.
- Local Node HTTP server delegates `/api/*` requests to the shared core.
- LLM adapter accepts server-injected Cloudflare environment bindings without exposing keys to the browser.
- Added isolated Cloudflare Worker entry point, static assets binding, API JSON and Origin checks, and separate `wrangler.jsonc` project name.
- Worker defaults to **AI disabled** for the public preview, so unknown visitors cannot trigger Gemini costs accidentally.
- Added `.dev.vars.example` for local Worker model testing, with ignore rules for the real `.dev.vars` file.
- Added API parity and safety tests for Worker routes.
- No document upload or OCR was included. The existing fictional health insurance demo remains the scope.
- Nothing was pushed or deployed to GitHub or Cloudflare during the preparation of this package.
