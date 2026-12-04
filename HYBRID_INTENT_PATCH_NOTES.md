# Hybrid Conversational Intent Patch (2 December 2026)

**Scope:** local post-hackathon development copy ONLY. The submitted hackathon GitHub repository is not changed.

## Files changed

1. `server/conversation.js`: compositional high-confidence recognition for gratitude and praise; protect mixed gratitude-plus-question requests; map safe intent categories to short conversational replies.
2. `server/llm.js`: introduce `classifyConversationalIntent()` using the existing optional Gemini/OpenAI-compatible provider. It requests ONLY an intent label, not an insurance answer. It does not send policy clauses for classification and it rejects unknown classifications.
3. `server/api-core.js`: introduce intent classification for ambiguous short utterances and compliments; maintain the existing document-grounded explanation path for policy questions. Handle model failure with a neutral clarification, not an issuer referral, when the message is social and uncertain.
4. `tests/intent-hybrid.test.js`: regression tests for natural gratitude variants, mixed messages, contextual praise, keyless fallback, model errors, quote-only source safety, recap exclusion, and an intentionally mocked AI provider.

`server/recap.js`, `public/app.js`, and `cloudflare/worker.mjs` **do not need modification**. Existing frontend/recap code already uses the returned `phase` to omit conversational turns. Both Docker and Cloudflare call the same shared `server/api-core.js`.

## Routing principle

- Clear thanks, greetings, and closings: local intent detection; no Gemini call or document lookup.
- Ambiguous short responses: optionally ask the configured model for a *category* (`courtesy`, `acknowledgement`, `closing`, `policy_question`, etc.). The model never supplies the user-facing reply or a source citation in this step.
- Polite words **plus a substantive insurance question**: preserve the question and follow the existing document-evidence route.
- Named-treatment coverage: existing unsupported-treatment safeguards remain in force.
- Insufficient document evidence: no fictional coverage, payment or approval claim.
- Uncertain short social turns when AI is disabled/unavailable: a neutral clarification, not a reference to the insurer.

## Limits

This is a **hybrid heuristic + LLM classifier**, not perfect universal language understanding. New phrasing can still be ambiguous. Intent classification is an extra model request for some utterances, adding latency, quota usage and possible provider costs. It is available only when Gemini is configured for Docker or explicitly enabled for Cloudflare; it does not bypass `AI_ENABLED` or provide real insurance advice.

## Apply the patch to the previous *CourtesyFix* Cloudflare dev build

1. Keep a backup of the folder that is currently working.
2. Extract the patch ZIP into the **root** of that project folder with `server/` and `tests/` paths preserved, replacing the three matching `.js` files.
3. Retain your original private `.env` file. **Never upload it to GitHub.**
4. Run: `docker compose up -d --build`.
5. Check: `http://localhost:8080/api/status`, then the app at `http://localhost:8080`.
6. Test: `That's awesome, thank you!!`; `Great! Excellent, Thanks`; `You were really helpful today`; and `Thanks, but could you explain the waiting period?`. Finish & Recap should exclude only non-policy dialogue.
7. For Cloudflare-compatible local checks: `npm install` then `npx wrangler dev --local`. Workers AI requests require explicit `AI_ENABLED=true`; do not expose a publicly reachable AI endpoint before rate limiting and an appropriate spending limit are in place.

Run all tests from the project root with `node --test tests/*`.

## Verification performed here

- 71/71 automated tests passed (including Node HTTP and simulated Cloudflare Worker routes).
- Offline/mock AI only. The real Gemini connection, Edge voice microphone, Docker Engine and Wrangler CLI must be validated on your Windows device.
- No changes have been made to the submitted GitHub repository or the Cloudflare account.
