"use strict";
// Shared policy API implementation. Called by BOTH Node/Docker and the Cloudflare Worker.
// Never accepts client-supplied evidence or a client-supplied AI configuration.
const { documents, relevantClauses, explain } = require("./reasoning");
const { handleDocumentChat,handleDocumentRecap } = require("./document-chat");
const { configured, aiExplanation, classifyConversationalIntent } = require("./llm");
const { createRecap } = require("./recap");
const { isNonPolicyPhase, hasQuestionOrRequest, replyForIntent, metaFollowupKind } = require("./conversation");

function result(status, data) { return { status, data }; }
function safeHistory(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { lastAnswer: "", lastCitations: [] };
  return {
    lastAnswer: String(value.lastAnswer || "").slice(0, 1500),
    lastCitations: Array.isArray(value.lastCitations)
      ? value.lastCitations.filter(x => typeof x === "string" && x.length <= 12).slice(0, 4) : []
  };
}
function providerConfig(env) {
  return {
    LLM_BASE_URL: String(env?.LLM_BASE_URL || ""),
    LLM_MODEL: String(env?.LLM_MODEL || ""),
    LLM_API_KEY: String(env?.LLM_API_KEY || ""),
    PROMPT_TUNING_JSON: typeof env?.PROMPT_TUNING_JSON==="string"?env.PROMPT_TUNING_JSON:""
  };
}
// env is read only from the trusted server environment / Worker secrets.
async function handleApi(method, pathname, input, env = {}, options = {}) {
  const config = providerConfig(env);
  const allowAI = options.allowAI !== false;
  if (pathname === "/api/document-chat" && method === "POST") return handleDocumentChat(input,config,allowAI);
  if (pathname === "/api/document-recap" && method === "POST") return handleDocumentRecap(input,config,allowAI);
  if (pathname === "/api/status" && method === "GET") {
    const hasAI = allowAI && configured(config);
    return result(200, {
      ready: true, mode: hasAI ? "ai-available" : "guided-sample",
      message: hasAI ? "Optional AI provider configured" : "Keyless guided sample mode. AI provider not configured."
    });
  }
  if (pathname === "/api/documents" && method === "GET") return result(200, Object.values(documents));
  if (pathname === "/api/recap" && method === "POST") {
    const data = input || {};
    const doc = documents[data.documentId];
    if (!doc) return result(400, { error: "Choose a sample document first." });
    if (!Array.isArray(data.discussion) || data.discussion.length > 20)
      return result(400, { error: "Invalid conversation history." });
    const safe = data.discussion.map(item => ({
      refs: Array.isArray(item?.refs) ? item.refs.slice(0, 5).filter(x => typeof x === "string" && x.length <= 12) : [],
      question: typeof item?.question === "string" ? item.question.slice(0, 200) : "",
      phase: typeof item?.phase === "string" ? item.phase.slice(0, 30) : ""
    }));
    return result(200, createRecap(doc, safe));
  }
  if (pathname === "/api/chat" && method === "POST") {
    const data = input || {};
    const doc = documents[data.documentId];
    if (!doc) return result(400, { error: "Choose a sample document first." });
    const question = String(data.question || "").trim();
    if (!question || question.length > 2000)
      return result(400, { error: "Please provide a shorter, nonempty question." });
    const began = Date.now();
    const timing = { intentMs: 0, explanationMs: 0, intentCalls: 0, explanationCalls: 0 };
    const history = safeHistory(data.history);
    const localFollowup = metaFollowupKind(question);
    let isContextualFollowup = Boolean(localFollowup);
    let evidence = relevantClauses(doc, question, 3);
    if (localFollowup && history.lastCitations.length) {
      evidence = history.lastCitations.map(id => doc.clauses.find(c => c.id === id)).filter(Boolean).slice(0, 3);
    }
    let answer = explain(doc, question, history);
    // Only uncertain, short conversational-looking turns reach the intent model.
    // A real policy question NEVER becomes a courtesy response just because it
    // starts with "thanks". This gate is also checked after classification.
    const looksPolicyRelated = /\b(?:policy|insurance|insurer|hospital|room|rent|bill|claim|surgery|coverage|covered|cover|waiting|exclusion|deductible|premium|medical|treatment|amount|pay|paid|payment)\b/i.test(question);
    const possibleSmallTalk = question.length <= 220 && !hasQuestionOrRequest(question)
      && !looksPolicyRelated && answer.phase === 'unknown';
    // Some expressions of appreciation mention a policy term ("Your room-rent
    // explanation was excellent"). Retrieval would find a clause, so an
    // unknown-only classifier misses them. Only route them to classification
    // when there is an explicit social signal AND no substantive question.
    const socialSignal = /\b(?:thank|thanks|appreciat(?:e|ed|ion)|helpful|awesome|fantastic|brilliant|excellent|wonderful|great|impressed|lovely)\b/i.test(question);
    const contextualCompliment = question.length <= 220 && !hasQuestionOrRequest(question)
      && socialSignal && answer.phase === 'explanation';
    // Only ambiguous questions about the earlier answer need AI intent routing.
    // Strongly recognised follow-ups go straight to ONE grounded generation call.
    const contextualQuestion = history.lastCitations.length > 0 && question.length <= 220
      && !looksPolicyRelated && !localFollowup && hasQuestionOrRequest(question)
      && answer.phase === 'unknown';
    if (possibleSmallTalk || contextualCompliment || contextualQuestion) {
      let intent = null;
      if (allowAI && configured(config)) {
        const startedIntent = Date.now();
        timing.intentCalls++;
        try { intent = await classifyConversationalIntent(question, history, {config}); }
        catch { /* Optional intent model unavailable: give a neutral clarification. */ }
        finally { timing.intentMs += Date.now() - startedIntent; }
      }
      if (intent === 'followup') {
        isContextualFollowup = true;
        if (history.lastCitations.length) {
          evidence = history.lastCitations.map(id => doc.clauses.find(c => c.id === id))
            .filter(Boolean).slice(0, 3);
          answer = explain(doc, 'Can you simplify your answer?', history);
        } else answer = {text:'I can clarify something we discussed earlier. What would you like to understand about the sample policy?',
          citations:[],phase:'help',mode:'conversation'};
      }
      const response = replyForIntent(intent);
      if (response) answer = {text:response,citations:[],phase:intent,mode:'intent-ai'};
      else if (intent === 'off_topic') answer = {
        text:'I can help with this sample policy, but not that unrelated topic. Would you like to ask about your policy?',
        citations:[],phase:'out-of-scope',mode:'intent-ai'
      };
      else if ((possibleSmallTalk || contextualQuestion) && (!intent || intent === 'uncertain')) answer = {
        text:'I did not catch a question about the sample policy. Would you like to ask another question, or choose Finish & Recap?',
        citations:[],phase:'help',mode:'conversation'
      };
      // policy_question and followup remain in the original document-safe path.
    }
    let aiError = "";
    if (allowAI && configured(config) && evidence.length && !["unknown", "out-of-scope"].includes(answer.phase) && !isNonPolicyPhase(answer.phase) && answer.phase !== "repeated") {
      const startedExplanation = Date.now();
      timing.explanationCalls++;
      try {
        const generated = await aiExplanation(doc, question, evidence, history, {
          verifiedCalculation: answer.calculation, config
        });
        if (answer.phase === "calculation") {
          const check = answer.calculation;
          const mentioned = [...String(generated.text).matchAll(/\d[\d,]*/g)].map(x => Number(x[0].replace(/,/g, "")));
          const allowed = new Set([check.charge, check.cap, check.excess]);
          const required = check.excess ? [check.charge, check.cap, check.excess] : [check.charge, check.cap];
          const valid = generated.citations.includes("HI-02")
            && mentioned.every(n => allowed.has(n))
            && required.every(n => mentioned.includes(n))
            && !/all (?:hospital )?(?:bills|charges|expenses) (?:are|will be) covered/i.test(generated.text)
            && (!check.excess || /not covered|not payable|not reimbursed|outside (?:the|room)|you must pay|you would pay/i.test(generated.text));
          answer = valid ? { ...generated, phase: "calculation" } : { ...answer, mode: "verified-calculation" };
        } else answer = isContextualFollowup && generated.citations.length
          ? { ...generated, phase: 'simplified' }
          : generated;
      } catch (err) {
        aiError = "AI is temporarily unavailable. Showing a limited, document-guided explanation instead.";
        if (answer.phase === "calculation") answer.mode = "verified-calculation";
      } finally { timing.explanationMs += Date.now() - startedExplanation; }
    } else if (answer.phase === "calculation") answer.mode = "verified-calculation";
    const refs = answer.citations.map(id => doc.clauses.find(c => c.id === id)).filter(Boolean);
    // Safe diagnostic timings for local testing. No prompts or secrets are logged.
    return result(200, { ...answer, mode: answer.mode || "guided-sample", document: doc.title, refs,
      notice: aiError, timing: { ...timing, totalMs: Date.now() - began } });
  }
  if (!pathname.startsWith("/api/")) return result(404, { error: "Not found" });
  if (method !== "GET" && method !== "HEAD" && method !== "POST") return result(405, { error: "Method not allowed" });
  return result(404, { error: "Unknown API endpoint" });
}
module.exports = { handleApi, safeHistory, providerConfig };
