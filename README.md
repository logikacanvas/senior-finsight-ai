# Senior FinSight AI. Local Docker + Cloudflare Worker development build

**This is NOT the hackathon-submitted GitHub repository.** It is a separate post-submission development copy. The existing Docker app remains available and the new Cloudflare Worker adapter shares its policy, Gemini and recap logic.

- **Docker:** `docker compose up --build`, then <http://localhost:8080>.
- **Workers locally:** `npm install`, `npx wrangler dev --local`, then <http://localhost:8787>.
- **Automated tests:** `node --test tests/*.test.js tests/*.test.mjs`.
- **Safe default:** Cloudflare Worker starts with no Gemini key and `AI_ENABLED=false`. Never commit `.env` or `.dev.vars`.
- **Deployment guide:** see [`CLOUDFLARE_DEPLOYMENT.md`](CLOUDFLARE_DEPLOYMENT.md).
- **Change log:** see [`CHANGES_AFTER_HACKATHON.md`](CHANGES_AFTER_HACKATHON.md).

---

## Original local bug-fix README (preserved below)

# Senior FinSight AI

**Understand before you agree.** Mobile-first, voice-first prototype, now focused on one fictional **health-insurance** policy for the Round 2 demonstration.

## Run with Docker (no keys required)

```bash
docker compose up --build
```

Open http://localhost:8080. Docker Compose binds port 8080 to localhost only. The Round 2 interface preselects the fictional health insurance sample. The two other example documents remain in the backend for future development. The application works in a transparent **Guided Sample Mode** without any AI credentials. It does NOT pretend the deterministic explanations are LLM-generated.

## Optional real LLM mode

Connect an OpenAI-compatible chat-completions endpoint using environment variables (never commit the keys):

- `LLM_BASE_URL` e.g., `http://host.docker.internal:11434/v1` for Ollama (when installed and a compatible local model is running).
- `LLM_MODEL` e.g. the exact Ollama model tag.
- `LLM_API_KEY` if your chosen provider requires a bearer token.

Then restart `docker compose up --build`. The app starts without these settings; if the model fails, it explicitly labels fallback to guided sample mode. Document clauses are supplied as limited evidence, the returned clause identifiers are checked, but model explanations still require human review for correctness. Provider compatibility with chat/completions JSON response is required. Do not upload private financial documents to untrusted endpoints.

## Voice/browser requirements

Microsoft Edge or Google Chrome with speech recognition enabled. Mic requires localhost or HTTPS. Browser speech recognition may be network dependent. Type your question if unavailable. Tap **Speak**, then **Stop & Ask** to submit and hear the answer automatically. If the browser ends recognition unexpectedly, tap **Continue speaking** to keep dictating. Only if the browser unexpectedly stops recognising speech, a small fallback action lets you submit the words already captured. Press **Finish & Recap** to end; **Start a new conversation** clears the previous session from memory.

## Current limitations

This version does not accept arbitrary uploaded documents, access personal phone files, search email, provide financial advice, or guarantee claims. It explains only the built-in fictional sample clauses; the optional LLM extends how it phrases and interprets answers but cannot replace independent verification. No user accounts, database, payment access or hidden API keys. Speech input may stop when the browser decides, with previously recognised text preserved.

## Test

```bash
node --test tests/*.test.js
```

## Review the example

1. Open the app. Health insurance is already selected. The first **Speak** tap plays a brief welcome, then opens the microphone when speech playback finishes.
2. Speak: "Does every hospital bill get covered?"
3. Review cited clause HI-02 (INR 5,000/day).
4. Tap Speak, ask: "So every hospital expense is covered?", then tap Stop & Ask.
5. Observe the misconception clarification and source citation.
6. Ask "Where is that written?" and verify clause reference.

This is an independently authored hackathon demonstration with explicit capability boundaries.

## Simplified senior-friendly controls (V4)

There is no separate Start Conversation button. Selecting a sample document opens the conversation. The one large conversation button changes between **Speak**, **Stop & Ask**, **Checking your document**, and **Speak** again (or **Continue speaking** if interrupted). There are no routine Ask, Repeat, Stop audio, Clear question, or Clear Session buttons. A fallback text action appears only if the browser stops recognising speech unexpectedly. The user can type a question as an accessibility fallback; the primary button becomes **Ask question**. The assistant automatically speaks each answer. A single **Finish & Recap** button is shown after an answer. Starting another conversation clears the in-memory transcript and recap. No conversation is stored in a database or browser storage.

## V5: useful, evidence-grounded recaps

Finish & Recap now creates a brief human-language recap of the **specific source clauses discussed**, with the clause title/ID available on screen but not spoken. Unknown questions are acknowledged as unresolved, and unrelated source IDs are ignored. The keyless guided sample mode uses transparent, deterministic takeaways tied to the fictional policy documents. This is **not** a generative summary of arbitrary uploaded documents. A small follow-up improvement also handles “Explain that in simpler words” for the last cited clause.

## V6: coverage uncertainty and honest unanswered questions

A generic hospitalisation clause does not establish whether a named surgery is covered. Questions about knee replacement, cataract surgery and other specific treatments receive an explicit *cannot confirm* answer, with no unrelated policy citations. This abstention is enforced even when optional LLM mode is configured. Finish & Recap now includes the actual unanswered question(s) alongside verified takeaways.

## V7 . Focused Round 2 demo

- The health-insurance sample is preselected. The motor and investment selection controls are hidden in this demonstration (their sample data remains available in the code).
- The same large button handles the first spoken welcome, microphone capture, **Stop & Ask**, thinking, and subsequent questions. **Finish & Recap** remains the only routine secondary action. If speech synthesis is unavailable or stops responding, the app still permits microphone input.
- For a documented ₹5,000/day room-rent cap, the application calculates a ₹2,000/day uncovered room-rent difference when given an example charge of ₹7,000/day. It distinguishes **within the stated limit** from **guaranteed claim payment** and does not infer coverage of other hospital expenses. Source-derived arithmetic is validated independently of LLM-generated prose.
- Unrelated weather/time queries receive a polite scope reminder and are omitted from the insurance recap. Unknown surgical cover is still explicitly not confirmed.
- An OpenAI-compatible LLM may provide a conversational explanation when configured; otherwise the keyless guided sample mode continues to work. AI responses and source-calculated figures are distinctly labelled.
- This prototype does not verify real policies, determine eligibility, or predict claim approval.

### Recommended demo script

1. Tap **Speak** and hear the welcome. When listening begins, ask: “My room rent is seven thousand rupees a day. What is the extra amount?” Then tap **Stop & Ask**.
2. Ask: “So all my hospital bills are covered?” and confirm the correction.
3. Ask: “Will my policy cover knee replacement surgery?” and confirm the answer is not determined by the sample.
4. Tap **Finish & Recap**. Verify it includes grounded points and the unanswered treatment question, but no unrelated weather questions.

### Run and verify

From the project folder: `docker compose up --build`. The app must show a main screen without an API key. To test the real hosted LLM locally, create an ignored `.env` file with `LLM_BASE_URL`, `LLM_MODEL`, and `LLM_API_KEY`. Never publish the real `.env` file. Run `node --test tests/*.test.js` for automated checks.

## Upload-first document UX

The development interface accepts manually chosen or drag-and-dropped text-selectable PDFs up to **2 MiB**, with **no fixed page-count restriction**. PDF.js extracts pages in the browser. For each question, up to four selected source excerpts (up to 1000 characters each) are sent to the existing Gemini-backed Worker endpoint, with the existing rate limits. Original PDF bytes are not uploaded or stored on our backend. There is no application database storing the conversation, but the provider processes submitted excerpts according to its terms. Scanned and password-protected PDFs are not supported. Page citations must be checked against the original document. Complex cross references, endorsements and tables may not be resolved reliably. This is a development prototype, not a claim or eligibility determination.


## V1.1 conversational understanding
Versioned prompts live in `server/prompts/`. Uploaded-PDF requests reuse cited evidence for simple follow-ups. The browser provides "Explain more simply", "Hear again" and recap playback. Page retrieval boosts policy exceptions and endorsements but is not exhaustive contract reasoning. The PDF stays on the user's device; selected excerpts go to the provider, and no document database was added. Prompt changes deploy through the existing `develop` Cloudflare build pipeline.


### Prompt tuning (V1.1.1)
Edit `server/prompts/tuning.json` for default plain-language style, follow-up wording and recap voice. Changes to the file follow the normal GitHub-to-Cloudflare deployment process.
For **dashboard-managed tuning without editing GitHub source**, optionally set a Cloudflare Worker environment **text variable** named `PROMPT_TUNING_JSON` with JSON containing only the keys `explanation.style`, `explanation.examples`, `explanation.length_words`, `followup.style`, `followup.length_words`, `recap.style`, and `recap.length_words`. Example:
```json
{"explanation":{"style":"Use short, friendly everyday English.","length_words":75},"followup":{"style":"Explain the earlier cited answer in simpler words."},"recap":{"style":"Speak three clear takeaways.","length_words":90}}
```
The runtime rejects overlong or out-of-range values and ignores unknown fields. Immutable safety requirements, page grounding and JSON output requirements are kept separately in source code. A Cloudflare dashboard variable change can create a new Worker deployment/version; no GitHub code change is necessary for such edits. Do not put secrets or personal document content into prompt tuning. Check the Cloudflare deployed version after changes. One override does not require a new database or a public prompt editor.
