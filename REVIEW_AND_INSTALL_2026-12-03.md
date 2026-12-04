# Senior FinSight AI — source review and conversation fix (3 December 2026)

This package was built from the actual development ZIP supplied on 3 December, not from an earlier prototype. It is for the **separate development environment only**. Do not overwrite the hackathon submission repository while judging is ongoing.

## What was wrong

1. `server/api-core.js` only sent some *non-question* utterances to Gemini's intent classifier. Natural spoken follow-ups such as “Can you please explain this a bit? In an easier manner?” looked like questions, so they went through ordinary policy retrieval and sometimes became `unknown`.
2. `metaFollowupKind` recognized a narrow range of sentence patterns, missing natural paraphrases.
3. The browser cleared `lastAnswer` and `lastCitations` after an unsupported policy question, even though the previous sourced explanation remained valid.
4. Generic clarification requests could appear in the unresolved-question recap.
5. The app measured only the request duration in Edge, making it difficult to distinguish intent-classification time from AI answer-generation time.

## Changes

- `server/conversation.js`: improved contextual follow-up detection using referents and conversational cues; explicit policy subjects stay in the normal evidence path.
- `server/api-core.js`: sends only ambiguous contextual questions to Gemini for intent classification. Recognized follow-ups reuse previous validated clause IDs, skip intent classification, and make at most one generation call. Adds `timing` (milliseconds and model call counts) to `/api/chat` response. A previously sourced answer is not replaced by a nonpolicy interaction.
- `server/llm.js`: prompt explicitly rephrases the previous answer using *allowed evidence*, never unverified context. Intent timeout now 6 s (was 10 s); explanation timeout now 15 s (was 22 s), with the existing guided fallback when unavailable. These bounds can cause earlier fallback on a slow provider; they do not guarantee faster successful AI responses.
- `server/recap.js`: excludes repeat/rephrase turns even if clients include them as discussion entries.
- `public/app.js`: retains the last cited explanation across unanswered questions, writes safe timing information to the browser console, and shows a friendly 'still checking' notice after 6.5 seconds.
- `tests/natural-followup-performance.test.js`: new regression tests for natural utterances, citations, recap and model call counts.
- `tests/cloudflare.worker.test.mjs`: added a Worker route regression test.
- `package.json`: `npm test` now discovers both Node and Worker tests.

## Test results

- `npm test`: **88 passed / 88 total** (local tests and mocked AI provider, not a real Gemini integration test).
- Includes Cloudflare Worker adapter test using simulated assets/env; no live Cloudflare deployment was performed.
- No live Gemini timing benchmark is possible here. The existing observed Edge API times varied from ~0.4 s to ~11.2 s. Inspect the new `timing` object from the Network tab for a more precise breakdown.

## Install the complete clean source in a NEW folder (recommended)

1. Stop Wrangler with `Ctrl+C`. Optionally keep Docker Desktop open, but you don't need to start Docker for Worker testing.
2. Extract the complete ZIP next to your existing folder, not *inside* it. It creates a new directory named `Senior_FinSight_AI_Cloudflare_Dev_2026-12-03_Reviewed`.
3. Only on your own computer, restore your private `.env` file into this NEW directory. **Use a fresh key after rotating the one accidentally included in the original upload.** Never paste the key into ChatGPT or upload `.env` again.
4. From the NEW directory in normal PowerShell:

   ```powershell
   npm ci
   npm test
   npx.cmd wrangler dev --local
   ```

5. Open `http://127.0.0.1:8787` and ask:
   - “What is the room-rent limit?”
   - “Can you please explain this a bit? In an easier manner?”
   - “Is knee replacement surgery covered?”
   - “Could you repeat the room-rent explanation?” (named-topic requests may be handled as new questions rather than pure repeats)
   - Finish & Recap.
6. The generic rephrasing request should cite HI-02 and NOT become an unresolved question. The knee replacement request must NOT promise coverage.
7. To inspect performance, open Edge F12 > Network > Fetch/XHR > `chat` > Response. Look at `timing.totalMs`, `timing.intentMs`, `timing.explanationMs`, and the two call counts. The console also shows the safe timing object.

**Notes:** `npm ci` downloads the development dependencies. No `node_modules`, `.env`, `.dev.vars`, local SQLite files, or `.wrangler` state are included. If you test using Docker, stop any older container using host port 8080 before starting a second one. This package does not implement PDF upload yet, and is not a production-security audit. Dependency advisories should be reviewed before hosting publicly.

## Optional small patch

If you prefer updating the existing dev directory rather than extracting the full clean version, use the separate patch ZIP. It preserves relative paths. Stop Wrangler, extract the patch to a temporary directory, then copy the included file/folder structure directly into the **existing dev root** and replace matching files. Never delete entire `server` or `public` folders. Your `.env` remains untouched. Run `npm test`, then restart Wrangler.
