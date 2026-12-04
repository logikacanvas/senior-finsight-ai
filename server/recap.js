"use strict";
// Source-limited, deterministic recap: no fabricated takeaways or unsupported claims.
// The spoken recap intentionally omits technical clause identifiers. The on-screen
// version retains traceable references for users who want to check the documents.
const {isOffTopicQuestion,roomRentCalculation} = require('./safety');
const {isNonPolicyPhase,conversationalIntent,metaFollowupKind} = require('./conversation');
const SIMPLE_FACTS = Object.freeze({
  "HI-01": "Hospital expenses are subject to the policy's limits, waiting periods, deductibles and exclusions. Not every bill is automatically covered.",
  "HI-02": "This sample covers room rent up to ₹5,000 per day. Room rent above that amount is not covered as room rent.",
  "HI-03": "The sample has a 24-month waiting period for certain pre-existing diseases. Claims for those conditions during the waiting period are not covered.",
  "HI-04": "Cosmetic treatment solely for appearance is excluded unless another policy provision specifically covers it.",
  "HI-05": "Claims need supporting records and assessment. This document cannot guarantee that a claim will be approved.",
  "MI-01": "Accidental damage may be covered, subject to the policy terms, exclusions and deductions.",
  "MI-02": "For an eligible vehicle damage claim, you must pay the first ₹1,000 as a compulsory deductible.",
  "MI-03": "Normal wear and tear and mechanical breakdown unrelated to an accident are not covered.",
  "MI-04": "The final repair claim payment may be less than the workshop's invoice, following assessment.",
  "IN-01": "Your investment amount is not guaranteed. Its value can fall below what you originally invested.",
  "IN-02": "You cannot redeem the investment during the first 12 months. This sample does not describe any exceptions.",
  "IN-03": "Past performance does not guarantee future returns, and there is no fixed promised return.",
  "IN-04": "The sample charges a 1% annual management fee, and other transaction costs may apply."
});
function createRecap(document, discussion) {
  if (!document || !Array.isArray(discussion)) throw new Error('Invalid recap input');
  const clauseById = new Map(document.clauses.map(c => [c.id,c]));
  const seen = new Set();
  const items = [];
  let unanswered = 0;
  const unansweredQuestions = [];
  for (const entry of discussion.slice(0,20)) {
    if (isNonPolicyPhase(entry?.phase) || ['simplified', 'repeated'].includes(entry?.phase)
        || conversationalIntent(entry?.question) || metaFollowupKind(entry?.question)
        || isOffTopicQuestion(entry?.question)) continue;
    const ids = Array.isArray(entry?.refs) ? entry.refs : [];
    const supportedIds = ids.filter(id => clauseById.has(id));
    if (!supportedIds.length) {
      unanswered++;
      const question=String(entry?.question || '').replace(/\s+/g,' ').trim().slice(0,160);
      if (question && !unansweredQuestions.some(q=>q.toLowerCase()===question.toLowerCase()))
        unansweredQuestions.push(question);
    }
    for (const id of supportedIds) {
      // Recap a verified example difference, not merely the static policy limit.
      const calculation = id === 'HI-02' ? roomRentCalculation(document,entry?.question) : null;
      if (seen.has(id)) {
        if (calculation) {
          const existing=items.find(item=>item.clauseId===id);
          if(existing) existing.text=calculation.text;
        }
        continue;
      }
      seen.add(id);
      const clause = clauseById.get(id);
      items.push({clauseId:id,heading:clause.heading,text:calculation?.text || SIMPLE_FACTS[id] || clause.text});
    }
  }
  // The recap is short enough for an older adult to follow aloud.
  const highlights = items.slice(0,3);
  const omitted = Math.max(0,items.length - highlights.length);
  const intro = highlights.length ? 'Here is what we talked about.' : 'We did not confirm any policy terms in this conversation.';
  const firstUnanswered = unansweredQuestions.slice(0,2);
  const missing = unanswered
    ? firstUnanswered.length
      ? `We could not confirm ${firstUnanswered.length === 1 ? 'this question' : 'these questions'} from the sample document: ${firstUnanswered.map(q=>'“'+q+'”').join(' and ')}. Please check with your insurer or document issuer.`
      : 'Some questions were not answered by this sample document.'
    : '';
  const remainder = omitted ? `We also discussed ${omitted} other condition${omitted===1?'':'s'}, available in the conversation above.` : '';
  const caution = 'These are fictional examples. Please check your own document with its issuer before deciding.';
  const spoken = [intro,...highlights.map((p,i)=>`${['First','Second','Third'][i]}, ${p.text}`),remainder,missing,caution].filter(Boolean).join(' ');
  return {intro,highlights,missing,remainder,caution,spoken,unanswered,unansweredQuestions:firstUnanswered};
}
module.exports={createRecap,SIMPLE_FACTS};
