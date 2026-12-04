# Hosting and document-upload plan

This is an engineering plan for a separate, post-hackathon development copy. **It is not a statement that uploads already work.** The application's current policy material is fictional, built into `server/documents.js`.

## Hosting the existing app

Recommended first public demo: a Docker-compatible Node.js web host (Render or Railway) with HTTPS and a temporary provider domain. Keep the submitted hackathon repository unchanged. Use a **separate private GitHub repository**, or deploy from a local copy with the provider's CLI, with this package as the source. Never commit `.env`.

- The backend listens on `process.env.PORT || 8080` on `0.0.0.0`; it also serves the static HTML/JS front end. The `Dockerfile` already starts it. No database is required for the fictional sample.
- Configure provider secrets in the host's dashboard: `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` (not in the repo). The service must also work in keyless guided mode.
- Use HTTPS to support microphone permission; supported browsers still vary in speech-recognition availability and network requirements.
- Check `/api/status` for startup status and manually verify voice/microphone operation on phones. The status endpoint indicating an AI provider is configured **does not** establish the provider is responding.
- Begin with a temporary provider URL (`*.onrender.com` or `*.up.railway.app`). Later connect a subdomain such as `finsight.logikacanvas.com` through the Cloudflare-managed DNS. The existing LOGIKA Canvas website can link to the demo.
- Prevent uncontrolled public API usage: rate limits, bot protection, server-side usage caps, request budgets and alerts. Do not treat a public LLM endpoint as free. Provide a keyless demo mode for unauthenticated users if feasible.
- For a private pilot, add an access gate and privacy notice, although this app currently uses **fictional** policy text only.

Render documentation: https://render.com/docs/web-services and https://render.com/docs/free. Free services may spin down after inactivity. Railway documentation: https://docs.railway.com/builds/dockerfiles and https://docs.railway.com/variables. Both support host-managed environment variables and Dockerfiles. The exact provider pricing/limits must be checked before deployment.

## Uploading real documents: staged implementation

**Product principle:** uploading a file is not the same as understanding it. Real documents may contain PII, medical details, insurer-specific conditions, cross-references, scans, and inconsistent clause numbering. These need explicit safeguards.

1. **Stage A: private text-PDF proof of concept**: `Choose document` browser control accepting `.pdf` only (max ~5 MB and modest page cap); HTTPS POST multipart upload to a *new* backend endpoint. Process in memory only; validate actual file format, size and page count. Reject encrypted, corrupted or scanned-only PDFs clearly. Use a well-maintained server-side PDF text extractor (not a browser filename parser). Do not log document text. Show extracted page count and let users review it before querying.
2. **Source indexing and retrieval**: split extracted text with page numbers, section headers, offsets and source references. Store chunks in a temporary per-session in-memory cache (or a short-lived encrypted store only when essential), not globally. Retrieve multiple potentially relevant chunks, and show the original paragraph/page next to explanations. Discard on session end or short expiry. Avoid arbitrary document titles used as instructions (prompt injection); do not trust the document as application instructions.
3. **Question answering**: answer **only** from relevant extracted text, cite page and section, explicitly abstain when evidence is missing, and distinguish arithmetic from policy eligibility. Evaluate cross-section conditions, exclusions, riders and contradictory amounts. Explicitly state when extraction confidence is insufficient.
4. **Scanned PDF/OCR**: separate phase requiring an OCR provider or local OCR pipeline, confidence thresholds, visual text verification and the ability to correct extraction mistakes. Avoid automatically sending sensitive PDFs to external OCR/model services without informed consent, vendor review and a retention/deletion plan.
5. **Privacy, abuse and security**: authentication for real files; malware scanning/file-type checks, per-user size and request limits, CSRF/CORS design as needed, audit logs without document contents, rate limiting, secure temporary storage, automatic deletion, no exposing upload tokens in URLs, and consent notices. Review the Gemini provider's data processing terms for the selected API tier and region before permitting genuine personal policies.
6. **User validation**: test with synthetic and suitably redacted policies. Check literal clause fidelity, cross-references and correct rejection of unsupported surgery/claim questions. Bring in insurance-domain expertise before describing the app as suitable for real decisions.

**Recommendation:** keep the tested fictional-document demo stable. Build an opt-in experimental upload feature in a separate development branch or package after hosting the current prototype. Start with text-based PDFs and page-grounded answers, not scans or broad financial advice.

## Roadmap acceptance criteria for document upload

- Users see which document was loaded and a preview of extracted text.
- Replies include the exact page/section citation and never pretend unsupported claims are confirmed.
- Uploaded content remains isolated per session and is deleted according to an explicit policy.
- Out-of-scope conversational replies and the recap still behave correctly.
- Keyless startup remains possible without allowing public upload or forwarding documents to an external provider.
