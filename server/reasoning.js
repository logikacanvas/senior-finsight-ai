"use strict";
const { documents } = require("./documents");
const { isOffTopicQuestion,roomRentCalculation } = require("./safety");
const { conversationalIntent, metaFollowupKind, replyForIntent } = require("./conversation");
const stopwords = new Set("a an the this that my your their i me we our is are was were would could can does do did it of in on for to with what when where how why am any all about there covered policy document please you have has will from at so explain tell".split(" "));
const synonyms = {
  room: ["room", "rent", "accommodation", "ward"],
  hospital: ["hospital", "hospitalisation", "medical", "bill", "health"],
  waiting: ["waiting", "period", "preexisting", "pre-existing", "disease", "condition", "start"],
  deductible: ["deductible", "excess", "first", "pay", "out-of-pocket", "contribute"],
  exclusion: ["exclude", "exclusion", "exempt", "excluded"],
  lock: ["lock", "lock-in", "withdraw", "withdrawal", "redeem", "redemption", "money", "early"],
  guarantee: ["safe", "risk", "guarantee", "loss", "principal", "capital", "return", "assured"],
  fee: ["fee", "cost", "charges", "deduction", "management"],
};
function tokens(text) {
  return (String(text||"").toLowerCase().replace(/₹/g," inr ").match(/[a-z0-9]+/g) || [])
    .filter(w => w.length>2 && !stopwords.has(w));
}
const domainSynonyms = {health: ["room", "hospital", "waiting", "exclusion"], motor: ["deductible", "exclusion"], investment: ["lock", "guarantee", "fee"]};
function queryTokens(question, docId) {
  const words = new Set(tokens(question));
  const q = String(question).toLowerCase();
  for (const type of (domainSynonyms[docId] || [])) {
    const terms = synonyms[type];
    if (terms.some(t => q.includes(t))) terms.forEach(t => tokens(t).forEach(w=>words.add(w)));
  }
  return words;
}
function relevantClauses(document, question, limit=3) {
  const terms = queryTokens(question, document.id);
  return document.clauses.map((clause) => {
    const clauseWords = new Set(tokens(clause.heading+" "+clause.text));
    const headingWords = new Set(tokens(clause.heading));
    let score=0;
    for (const t of terms) { if(clauseWords.has(t)) score+=1; if(headingWords.has(t)) score+=2; }
    return {clause,score};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,limit).map(x=>x.clause);
}
function isMisconception(text, docId) {
  const t = String(text).toLowerCase();
  const all = /\b(all|every|everything|always|fully|entire|guaranteed|no (charge|loss|limit)|nothing to pay)\b/i.test(t);
  if (!all) return false;
  return docId === 'health' ? /hospital|bill|expense|cover|treatment|room/.test(t)
    : docId === 'motor' ? /repair|accident|pay|insurance|cover/.test(t)
    : /return|principal|money|safe|capital|withdraw/.test(t);
}
// A general hospitalisation clause does not establish coverage for a named
// operation or treatment. Abstain if the sample has no explicit statement
// about the requested procedure. Never substitute broad cover for a claim decision.
function unsupportedProcedureQuery(document, question) {
  if (document.id !== 'health') return false;
  const q = String(question || '').toLowerCase();
  const named = /\b(knee|hip|joint|bypass|cardiac|heart|cataract|dialysis|chemotherapy|radiotherapy|transplant|maternity|pregnancy|dental|implant|cancer|appendix|appendicitis|stent|physiotherapy|fertility|surgery|surgical|operation|procedure)\b/.test(q);
  if (!named) return false;
  // The fictional document *does* explicitly address appearance-only
  // cosmetic procedures. Answer from the actual exclusion in that case.
  if (/\bcosmetic\b|\bsolely for appearance\b/.test(q)) return false;
  return true;
}
function unknownProcedureAnswer(question) {
  const q = String(question || '');
  const kind = /\bknee\b/i.test(q) && /\breplacement\b/i.test(q)
    ? 'knee replacement surgery'
    : /\bhip\b/i.test(q) && /\breplacement\b/i.test(q)
    ? 'hip replacement surgery'
    : 'that specific treatment or procedure';
  return `I couldn't confirm whether ${kind} is covered by this sample policy. It does not give enough information about that procedure. Please check with your insurer before relying on this coverage.`;
}
function explain(document, question, previous={}) {
  const q=String(question||"").trim();
  if(!q) return {text:"What would you like to understand?", citations:[], phase:"question"};
  const conversational=conversationalIntent(q);
  if (conversational) return {...conversational,citations:[],mode:'conversation'};
  // "Can you simplify your answer?" refers to prior evidence, not to a new
  // missing policy clause. It must never enter the unresolved-question recap.
  const followupKind = metaFollowupKind(q);
  if (followupKind) {
    const priorRefs = (previous.lastCitations || [])
      .filter(id => document.clauses.some(c => c.id === id)).slice(0, 3);
    if (!priorRefs.length) return {
      text:'I can explain a policy condition in simpler words after we discuss it. What would you like to know?',
      citations:[],phase:'help',mode:'conversation'
    };
    if (followupKind === 'repeat' && previous.lastAnswer) return {
      text:String(previous.lastAnswer).slice(0,1500), citations:priorRefs,
      phase:'repeated', mode:'guided-sample'
    };
    const { SIMPLE_FACTS } = require('./recap');
    const facts = priorRefs.map(id => SIMPLE_FACTS[id] || document.clauses.find(c => c.id === id)?.text).filter(Boolean);
    return {text:facts.join(' ')+' Would you like me to explain another part?',
      citations:priorRefs,phase:'simplified',mode:'guided-sample'};
  }
  if(isOffTopicQuestion(q)) return {text:`I can help explain this sample ${document.category}, but not unrelated topics such as weather or today's time. Please ask about the document's conditions.`,citations:[],phase:'out-of-scope'};
  if(/^(finish|done|end|goodbye|i'm finished|im finished)\b/i.test(q)) return {text:"We can finish here. Please remember that this is a fictional example, not advice about your own documents.",citations:[],phase:"done"};
  // A specific treatment question must not receive a misleading answer from
  // generic hospitalisation, claims or room-rent provisions.
  if (unsupportedProcedureQuery(document,q))
    return {text:unknownProcedureAnswer(q),citations:[],phase:'unknown'};
  const calculation = roomRentCalculation(document,q);
  if(calculation) return calculation;
  let selected=relevantClauses(document,q,2);
  if(isMisconception(q,document.id)){
    const priority = document.id==='health'?'HI-02':document.id==='motor'?'MI-02':'IN-01';
    const important = document.clauses.find(c=>c.id===priority);
    selected=[important,...selected.filter(c=>c.id!==important.id)].slice(0,2);
    return {text:`Not necessarily. ${important.text} Would you like me to explain that more simply?`,citations:selected.map(c=>c.id),phase:"clarification"};
  }
  if(/(simpler|simple (words|terms|way)|in plain english|easier to understand|what does that mean)/i.test(q) && previous.lastCitations?.length){
    const { SIMPLE_FACTS } = require('./recap');
    const c=document.clauses.find(c=>c.id===previous.lastCitations[0]);
    if(c && SIMPLE_FACTS[c.id])return {text:SIMPLE_FACTS[c.id]+' Would you like to ask about another condition?',citations:[c.id],phase:'simplified'};
  }
  if(/^(repeat|say it again|please repeat|explain again)\b/i.test(q) && previous.lastAnswer) return {text:previous.lastAnswer,citations:previous.lastCitations||[],phase:"repeated"};
  if(/where (is|does)|what clause|source|written/i.test(q) && previous.lastCitations?.length){
    const c=document.clauses.find(c=>c.id===previous.lastCitations[0]);
    if(c)return {text:`You can find it in clause ${c.id}, ${c.heading}: ${c.text}`,citations:[c.id],phase:"source"};
  }
  if (!selected.length) return {text:"I couldn't find that information in this sample document. Please check the original issuer's documents for anything not covered here.",citations:[],phase:"unknown"};
  const first=selected[0];
  let text = `${first.heading}: ${first.text}`;
  if(selected.length>1)text+=` Another related condition is ${selected[1].heading.toLowerCase()}: ${selected[1].text}`;
  text += " Would you like to tell me what you understood, or ask another question?";
  return {text,citations:selected.map(c=>c.id),phase:"explanation"};
}
module.exports={documents, relevantClauses, explain, isMisconception, unsupportedProcedureQuery};
