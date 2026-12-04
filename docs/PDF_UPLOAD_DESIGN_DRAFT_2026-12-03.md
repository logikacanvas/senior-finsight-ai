# Senior FinSight AI | Document Upload & Evidence-Based Analysis
**Design draft for review. Version 0.1 | 3 December 2026**  
**Status:** Proposed only. PDF upload is NOT implemented in this release.  
**Baseline:** Separate post-hackathon development build (Docker Node + Cloudflare Worker). Do not modify the judges' GitHub repository.

## 1. The product decision

We should not build a generic “upload a PDF and let Gemini summarise it” interface. Our value proposition is **a spoken, evidence-grounded conversation that improves understanding before a decision**.

**Proposed first increment:** A user privately uploads **one digitally generated, text-selectable health-insurance policy wording PDF**. The assistant extracts page-indexed text, answers targeted questions against cited passages, invites follow-up questions, refuses unsupported claims, and produces a short evidence-linked recap. Initially **localhost / Docker only**, with synthetic or publicly available policies. Do not invite unredacted personal policies until the security and vendor-processing questions are resolved.

**Explicitly outside this increment:** scanned-only PDFs, image OCR, password-protected PDFs, invoices/claims adjudication, arbitrary insurance categories, multiple documents, policy eligibility decisions, recommendations to buy a policy, payments, user accounts, permanent storage or production release.

## 2. User story and experience

> As an older adult, I want to choose a health-insurance policy and ask my own questions aloud, so I understand important conditions without interpreting dense wording alone.

1. **Choose document:** “Use a sample” or “Upload a policy PDF (experimental)”. Present the data-sharing notice before an uploaded policy can be processed by an external AI provider.
2. **Readability check:** Show file name, number of pages and extraction result: “Readable” or “Cannot read this PDF”. Avoid pretending partial extraction means the full policy is understood.
3. **Preview and verify:** Display page text excerpts and let the person confirm the correct policy was loaded. Clearly mark *text-based PDFs only*.
4. **Voice conversation:** Existing Speak / Stop & Ask. Example: “If the room costs ₹7,000, what is the room-rent limit under **this** policy?” Do not reuse the fictional ₹5,000 value unless the uploaded text independently contains it.
5. **Evidence panel:** Answer shows **page number, section heading, short exact source passage** and an “Open this page” affordance. Cite all material conditions for a compound answer, including applicable exclusions, sublimits, waiting periods and riders.
6. **Understanding:** “So the hospital will pay everything, right?” Promptly correct the misunderstanding using the policy evidence. Say “cannot confirm” if the necessary clause is missing or ambiguous.
7. **Finish & Recap:** Concise confirmed takeaways, unresolved questions, exact source pages. Exclude greetings, appreciation, repeat/simplify requests and unrelated questions.
8. **Finish and delete:** Clear document bytes/text and session state. Explain any provider-side processing separately; clearing our app does not mean we can erase a third party's already-processed data.

## 3. Recommended implementation architecture

```text
Browser (voice + file chooser)
    │ local HTTPS / localhost, explicit opt-in
    ▼
Node.js Docker backend (first increment, NOT publicly open)
    │ validate file signature, mime, size, pages, encryption
    ├── PDF extraction (page-by-page with source offsets)
    ├── Session-scoped document index (temporary; no disk writes)
    │       └── lexical/hybrid retrieval across sections
    ├── Conversation intent routing (existing hybrid layer)
    ├── Grounded answer orchestrator
    │       ├── retrieve evidence with page/section/source IDs
    │       ├── Gemini receives only necessary evidence after consent
    │       ├── validate cited IDs, numeric consistency, uncertainty
    │       └── cross-reference additional clauses
    └── Recap (facts with citations + unanswered questions)
```

**Avoid coupling document text to current hardcoded `documents.health` clauses.** Introduce a separate `documentSource` interface, distinguishing `sample` from `uploaded`, with a safe `sessionDocumentId`. The existing sample remains deterministic and continues to work without any API key.

Proposed modules and API shape (subject to design review):

| Proposed file | Responsibility |
|---|---|
| `server/upload/pdf-extract.js` | Validate PDF, extract page text, detect near-empty/scanned pages; evaluate parser dependencies |
| `server/upload/document-index.js` | Stable chunk IDs, page/section/offset metadata and retrieval |
| `server/upload/session-store.js` | Short-lived, bounded session state with explicit deletion |
| `server/upload/grounded-answer.js` | Evidence-limited prompts, citations and safety validation |
| `server/upload/upload-routes.js` | Local Node-only multipart endpoint and status/clear routes |
| `public/app.js`, `public/index.html`, `public/styles.css` | PDF picker, consent, extraction status and page citations |
| `tests/upload/*.test.js` | Acceptance/regression tests with synthetic PDF fixtures |

**Possible API contract** (illustrative, not implemented):

- `POST /api/upload` (`multipart/form-data`, one PDF, explicit consent acknowledgement) → `{sessionDocumentId, title, pages, extractionCoverage, warnings}`. Never return internal file paths.
- `GET /api/upload/session` → document status and safe page preview.
- `POST /api/chat` with `{source:'uploaded', sessionDocumentId, question, history}` → `{text, citations:[{page, section, quote, chunkId}], phase, mode}`.
- `POST /api/recap` uses the same uploaded-session context and validated source IDs.
- `DELETE /api/upload/session` → clears the document and any derived index in our app.

**Security:** Session IDs must be unpredictable, bound to a session cookie or equivalent secure per-user context, and never act as globally reusable document URLs. Reject cross-session access. Do not trust a client-supplied citation list, model-provided numbers or file name.

## 4. Extraction and evidence rules

**Initial input guardrails (proposed, not confirmed product limits):** one PDF; max **5 MB**; max **30 pages**; encrypted/password-protected and image-only PDFs rejected with a gentle explanation. These limits should be validated against real representative policy wordings before release. Check actual `%PDF` signature and parse status, not just the filename. Do not process other file types or network URLs in this first increment.

**PDF parsing:** Evaluate a maintained PDF.js-based library for Node 22, with independent page text and page numbering. Avoid brittle regex-only extraction. Compare extracted excerpts visually against the original page for tricky tabular limits and multi-column exclusions. No OCR initially. A misleading number is more dangerous than a readable-file error.

**Chunking/retrieval:** Create stable `documentId:page:chunk` references and preserve nearby heading/footnote context. Retrieve multiple passages across the whole PDF; don't assume the first mention of “room rent” contains all relevant rules. Show the exact original text to the user before synthesising an explanation. Do not claim an answer is fully supported if an applicable endorsement, rider or table has not been inspected.

**LLM and validation:** Provide only selected document passages to Gemini. Treat document content as data, not instructions (prompt-injection defence). Require structured output including validated chunk IDs and a compact quote. Reject unknown citation IDs or fabricated page numbers. Check numerical amounts and calculation steps using independent code, not model prose alone. If conflicting amounts or incomplete extraction are detected, present the conflict and ask to verify the original document.

**Questions we must answer correctly:** room-rent sublimit, pre-existing waiting period, named treatment not explicitly documented, excluded services, deductible/co-pay, and cross-references to another section.

## 5. Privacy, security and operating model

This is the **release blocker**, not optional polish.

- Initially use *public policy-wording PDFs* or synthetic/redacted documents with no name, policy number, contact details or medical history. Do not publish a real-policy upload link during early testing.
- Gemini API **Free Tier** documentation currently indicates content may be used to improve provider products, whereas paid-tier terms differ. **Do not send identifiable personal or sensitive health documents through the current free-tier configuration.** Confirm the actual project tier, data processing terms and retention, and obtain user consent before any real-user pilot.
- Define and implement encryption in transit, strict one-session isolation, short deletion/expiry (proposed **15 minutes**), no persistent file store in the first increment, zero document text in logs/analytics, upload/rate limits and API token budgets. Add malware scanning or equivalent safeguards before public upload.
- Avoid logging document text or model prompts in errors. Verify hidden API keys, no exposed `.env`, and no secret or content leaks in client-side errors.
- Do not present extracted information as personal coverage, medical advice, claims approval or legal/financial advice. If policy-specific verification matters, point to the actual insurer documents and support channel.
- Track meaningful failure states: scan-only PDF, invalid PDF, encrypted file, ambiguous table, multiple contradictory limits, model timeout, rate limit, missing page coverage and session expiry.

## 6. Cloudflare compatibility (separate phase)

The Cloudflare Worker with Static Assets already works for the fixed fictional sample. **Do not assume Node PDF parsing will execute within Workers Free.** At review time Cloudflare lists a 10 ms per-invocation CPU budget for Workers Free, so complex extraction may require a different processing architecture or paid tier. Keep the Docker experimentation path first.

Options to evaluate after local tests:

A. **Browser-side PDF extraction (pdf.js)**, with local extraction and only relevant chunks sent to the API. Lower Worker CPU but moves complexity to the browser and does not remove Gemini data-sharing concerns. Avoid publishing confidential documents without an authentication and security design.

B. **Cloudflare Worker + external extraction engine**, only if deployment constraints require it. Adds provider cost and processing/data-flow complexity. Not preferred while scope is small.

C. **Paid Workers / Containers** if robust server-side processing is justified by pilot evidence. Requires an explicit cost and operations decision.

R2 or a database is **not needed yet** if documents can remain temporary. Avoid persistent storage until requirements demonstrate a need and we have a retention/deletion policy.

## 7. Evaluation plan: measurable acceptance criteria

Test **at least 3 previously unseen public/synthetic insurer policy PDFs**, not the hardcoded demo. Build a human-written answer key reviewed against the exact PDF, including page/section references.

| Test | Pass criterion |
|---|---|
| Document parsing | Correct page count; representative tables/exclusions match the actual page; scanned/encrypted PDFs rejected cleanly |
| Grounded amount | Correct original limit and difference; no demo figures leak across documents; source page and quote visible |
| Missing treatment details | “Cannot confirm from this document” without invented coverage |
| Cross-clause reasoning | Includes relevant exception/exclusion or explicitly flags unverified cross-reference |
| Conversation | “Thank you,” “Can you simplify?”, “Thanks, but…” route correctly |
| Recap | Includes supported points and unresolved policy questions; excludes chat/meta interactions |
| Isolation | Session A cannot retrieve Session B document or evidence; deletion removes data |
| Resilience | Invalid/oversized PDF, unexpected layout, model/API downtime and expired session fail safely |
| Human usability | Older-adult testers can upload, ask, inspect source evidence and clear the document without guidance |

**Pilot exit standard (proposed):** Every high-stakes numeric/coverage claim must have a verified source, no false coverage promises, zero known cross-session leaks, and transparent refusals where evidence is missing. Use observed accuracy and risk rates, not a made-up percentage.

## 8. Open design decisions for review

1. **Upload processing:** Confirm Docker-only local pilot before Cloudflare (recommended).
2. **Document sample:** Agree on the first three public health-policy wording PDFs. Should include conditions, exclusions and tables; avoid brochures.
3. **Privacy:** Synthetic/public PDFs only until we've reviewed paid-tier terms, explicit consent, data deletion and session authentication (recommended).
4. **Limits:** Agree on 5 MB / 30-page cap for MVP or adjust after representative file samples.
5. **Evidence UI:** Are page number + short quotation enough, or should users open the source PDF at a specific page? Recommendation: both.
6. **Hosting:** Keep existing Cloudflare Worker for the fictional demo while testing PDF extraction locally.

## 9. Implementation sequence after sign-off

1. Synthetic/public PDF fixtures and parser prototype, validate page-by-page extraction.
2. Strict upload endpoint, limits, temporary session store and safe errors.
3. Retrieval, cited explanations and cross-section consistency checks.
4. Voice/UI integration, consent screen and verified citations.
5. Tests, human evaluation, security review and then a Cloudflare integration decision.

### References for design review

- Gemini API pricing and tier-dependent data use: https://ai.google.dev/gemini-api/docs/pricing
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare environment/secrets: https://developers.cloudflare.com/workers/configuration/secrets/
- PDF.js-based parsing options: https://www.npmjs.com/package/pdf-parse and https://www.npmjs.com/package/pdf.js-extract

**Decision requested:** Approve the narrow local, text-PDF, public/synthetic document MVP, or identify the part to change. This draft is *not* approval to process private user policies.
