# Senior FinSight AI

**Understand before you agree.** Mobile-first, voice-first prototype for fictional health, motor and investment documents.

## Run with Docker (no keys required)

```bash
docker compose up --build
```

Open http://localhost:8080. Docker Compose binds port 8080 to localhost only. Three fictional documents are included. The application works in a transparent **Guided Sample Mode** without any AI credentials. It does NOT pretend the deterministic explanations are LLM-generated.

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

1. Choose **Health insurance**.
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
