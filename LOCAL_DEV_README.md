# Senior FinSight AI . Local bug-fix development copy

**Independent development package.** The submitted public repository is unchanged. This folder is a copy of the submitted application with post-submission conversation fixes. It does not include private secrets, account information, uploaded policies or real client data.

## What changed

- Added `server/conversation.js` to handle thanks, polite refusals ("No, thank you"), greetings, acknowledgements, common closing phrases and simple help requests, without treating them as policy questions.
- Prevented those non-policy turns from invoking the LLM, replacing the last real source citation, or showing as unanswered questions in the recap.
- Preserved existing room-rent calculations, procedure uncertainty and weather/off-topic behaviour.
- Added `tests/conversation.test.js` to prevent regressions.

## Run locally (Windows 11, Docker Desktop)

1. Extract this ZIP to a **new directory**, for example `D:\\Home\\Projects\\AI\\SeniorFinSight-local-next`. Do not overwrite the published V7 directory.
2. Open PowerShell **inside the extracted directory**.
3. If the earlier app is still using port 8080, stop it from the earlier project's folder with `docker compose down`. Do not do this in the new folder.
4. Run `docker compose up --build` in the new folder. Visit `http://localhost:8080` in Microsoft Edge. It starts without any key in guided mode.
5. To test Gemini **on your own machine**, copy your locally stored `.env` into this new folder; never upload or commit it. Restart with `docker compose down` and `docker compose up --build`. Do not paste key values into chats or screenshots.
6. To run tests with Node 22: `node --test tests/*.test.js`.

## Quick acceptance check

- Ask about a `₹7,000` room charge and the policy's `₹5,000` room-rent cap. Expect a `₹2,000` excess and clause `HI-02`.
- Say **"Thank you"**, **"No thank you"**, **"Okay"**, or **"Goodbye"**. Expect a natural response. No claim that the issuer must answer a courtesy phrase.
- Ask an unrelated weather question. Expect an out-of-scope response.
- Ask whether knee replacement is covered. Expect honest uncertainty.
- Tap **Finish & Recap**. It should include the real insurance facts and unsupported coverage question, but **not** thanks, greetings, goodbye or weather.

## Scope

This is a **bug-fix build**, not a live document-upload product. Document-upload architecture and hosting plan are in `HOSTING_AND_DOCUMENT_UPLOAD.md`. No changes have been pushed to GitHub and no public service has been deployed.
