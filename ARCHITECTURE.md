# Senior FinSight AI: Prototype Architecture

**Scope:** Scaler × Wispr Flow Build for Bharat, Round 2 prototype. This document describes the code as submitted, not the intended production platform.

## Purpose and current experience

Senior FinSight AI helps an older adult ask spoken questions about a **fictional health-insurance sample** and understand individual policy conditions. The browser displays the supporting clause alongside each answer. Users can ask follow-up questions and end with a spoken, source-referenced recap.

The interface preselects the health-insurance example. Fictional motor-insurance and investment examples remain in the backend but are intentionally not selectable in this Round 2 UI. There is **no PDF upload, OCR, real policy analysis, account management, payment execution, or claim approval**.

## System diagram

```text
User in supported browser (Edge/Chrome)
  |  microphone -> browser SpeechRecognition*
  |  answers <- browser speechSynthesis*
  |
  |  HTTPS or http://localhost:8080 (JSON)
  v
Browser UI: public/index.html, app.js, styles.css
  |
  +-- GET  /api/status
  +-- GET  /api/documents
  +-- POST /api/chat
  +-- POST /api/recap
            |
            v
      Node.js HTTP server: server/server.js
            |
            +--> server/documents.js (fictional clauses)
            +--> server/reasoning.js (clause matching and guided answers)
            +--> server/safety.js (scope checks and source-based arithmetic)
            +--> server/recap.js (deterministic source-referenced recap)
            |
            +--> server/llm.js (optional)
                     |
                     | HTTPS; model endpoint and bearer token on server
                     v
               Gemini or other compatible
               chat-completions provider

*Speech recognition and speech synthesis are browser capabilities,
 not server-hosted speech services. Recognition may depend on browser
 services, browser permissions, and network availability.
```

## How one question is handled

1. The browser obtains spoken words through its speech-recognition API. Typing is available as a fallback.
2. The frontend submits the question, selected sample ID and limited previous-answer context to `POST /api/chat`.
3. The server selects matching clauses from the fictional document and applies deterministic reasoning and safety checks.
4. Unrelated questions are kept out of the insurance recap. Questions about specific medical procedures without supporting evidence are not presented as confirmed coverage.
5. For room-rent amount examples, the backend derives the stated daily limit from source clause **HI-02**, calculates the difference, and validates any model-generated amounts against that arithmetic.
6. When an LLM endpoint is configured and the question is eligible, the server sends only selected sample clauses and the question to a compatible chat-completions API. Its returned JSON and cited clause IDs are checked. An error or unsuitable answer falls back to clearly labelled guided/sample calculation output.
7. The user sees the answer and its cited source and can hear it via browser speech synthesis. `POST /api/recap` builds a deterministic recap of relevant discussed clauses plus unresolved questions.

**Demonstration example:** A fictional policy states a room-rent limit of INR 5,000/day (HI-02). For a hypothetical INR 7,000/day room charge, the difference of INR 2,000/day exceeds the room-rent limit. This does **not** establish whether any claim, other hospital costs, or an actual insurance policy will pay.

## Running and reproducibility

```bash
docker compose up --build
```

Open **http://localhost:8080**. Docker Compose binds port 8080 to localhost. The container uses Node.js 22 Alpine and has a health check at `GET /api/status`.

**No secrets are required to start the app.** Without an LLM configuration, it runs in clearly identified **Guided Sample Mode** with limited deterministic explanations. This is intentionally functional without the judges supplying API keys.

For optional real model explanations, copy `.env.example` to a **local, untracked** `.env`, set the following, and restart Docker Compose:

- `LLM_BASE_URL`: base URL of a compatible chat-completions endpoint (backend appends `/chat/completions`).
- `LLM_MODEL`: the provider's exact supported model ID.
- `LLM_API_KEY`: optional bearer API key, depending on the provider.

The tested AI-enabled demonstration used Google's Gemini API through an OpenAI-compatible endpoint. **No model, account, paid plan, or secret is bundled with the public repository.** `.env` and similar secret files are excluded by both `.gitignore` and `.dockerignore`; `.env.example` intentionally contains no credentials.

Run automated tests from the repository root with:

```bash
node --test tests/*.test.js
```

## Safety boundaries and implementation limitations

- Source clauses are explicitly fictional. Source references are shown, but retrieval and citation validation do **not** guarantee that generated prose is correct.
- Room-rent arithmetic uses the sample document's stated limit, not a medical or claims decision. The response avoids promising reimbursement.
- The LLM is **optional**. Its failure must not prevent the main keyless demonstration from functioning.
- There is no database or user-account store; the browser maintains the active discussion for the session and sends structured recap inputs to the backend. This is not a claim of end-to-end privacy or zero third-party processing.
- Browser speech recognition can use browser-provider infrastructure; optional LLM requests send relevant sample text and the question to the configured provider. Do **not** use real personal policies or sensitive financial information with this demo.
- The HTTP endpoints are not designed for anonymous public internet traffic. There is currently no production authentication, per-user rate limiting, billing control, document privacy workflow, or abuse-monitoring service.
- Any public deployment would require secrets management, rate limits, usage monitoring, privacy review, security testing, accessibility testing and realistic user validation.

## Next-phase architecture (not implemented in Round 2)

After validating the senior-friendly voice experience: controlled PDF uploads; text extraction and OCR with confidence checks; chunk-level retrieval and attribution across actual policy documents; secure document lifecycle and deletion; stronger model evaluations and human escalation; language accessibility such as Tamil/Hindi; and production hosting with quotas, monitoring and access controls. These are future capabilities, **not** claims about the current prototype.

## Relevant files

| File | Role |
| --- | --- |
| `public/index.html`, `public/styles.css` | Accessible, focused single-document UI and styling |
| `public/app.js` | Browser speech input/output, interaction flow, API calls and state |
| `server/server.js` | Node HTTP routes and static file serving |
| `server/documents.js` | Fictional demonstration clauses |
| `server/reasoning.js`, `server/safety.js` | Retrieval, guided explanation, scope and arithmetic checks |
| `server/llm.js` | Optional compatible LLM adapter |
| `server/recap.js` | Deterministic conversation recap |
| `Dockerfile`, `docker-compose.yml` | Reproducible local startup |
| `tests/` | Automated checks |

See [README.md](README.md) for the user's quick-start instructions.
