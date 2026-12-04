"use strict";
// Small-talk and conversation-control intents are deliberately handled before
// document retrieval or LLM calls. None creates an insurance-policy fact.
function normalize(text) {
  return String(text || '').toLowerCase().replace(/[’‘]/g,"'").replace(/[“”]/g,'"')
    .replace(/[^a-z0-9\s']/g,' ').replace(/\s+/g,' ').trim();
}
// A courtesy phrase is not a courtesy-only TURN if the user is also asking
// a substantive question. This takes precedence over local or AI classification.
function hasQuestionOrRequest(text) {
  const q=normalize(text);
  return /\b(?:but|however|although)\b/.test(q) && /\b(?:can|could|would|will|is|are|does|do|why|what|when|where|how|please|explain|tell|check|show|cover|pay)\b/.test(q)
    || /\b(?:can you|can i|could you|could i|would you|will you|will i|do i|does it|is it|are there|what if|how much|why does|please explain|please tell|tell me|explain to me)\b/.test(q)
    || /\b(?:what about|how about|tell me about|could i|can i|should i)\b/.test(q)
    || /^(?:what|how|why|where|when|which|who|is|are|can|could|will|does|do|should|would)\b/.test(q)
    || /[?]/.test(String(text||'')) && /\b(?:cover|policy|hospital|room|rent|claim|insurance|what|how|why|could|can|is|are|will|does|do)\b/.test(q);
}
// High-confidence, compositional courtesy detection, without enumerating every
// possible praise + gratitude permutation. Unknown/ambiguous turns can instead
// be classified by an optional LLM (see server/llm.js).
function naturalGratitude(text) {
  let q=normalize(text);
  if (!q || q.length>180 || hasQuestionOrRequest(text)) return false;
  // Never discard a substantive insurance question merely because it contains
  // polite words. If a policy term remains, the normal document path handles it.
  if (/\b(?:policy|premium|room|rent|bill|hospital|surgery|claim|cover|coverage|waiting|deductible|exclusion|insurer|insurance|rupees|inr)\b/.test(q)) return false;
  if (!/\b(?:thanks|thank you|thank u|thankyou|appreciate|appreciated|grateful)\b/.test(q)) return false;
  q=q.replace(/\b(?:thank you|thank u|thankyou)(?:\s+(?:so|very)\s+much)?\b/g,' ')
    .replace(/\b(?:many thanks|thanks)(?:\s+(?:a lot|so much|very much))?\b/g,' ')
    .replace(/\b(?:much appreciated|really appreciated|i appreciate it|i appreciate your help|i'm grateful|im grateful)\b/g,' ')
    .replace(/\b(?:that's|that is|this is|it is|it's|you are|you're)\s+(?:really\s+|so\s+|very\s+)?(?:awesome|amazing|fantastic|great|excellent|brilliant|wonderful|perfect|helpful|clear|good|lovely|kind)\b/g,' ')
    .replace(/\b(?:great|excellent|perfect|wonderful|awesome|amazing|fantastic|brilliant|lovely|superb|nice|good|fine|okay|ok|alright|all right|fantastic|really|very|so|much|you|too|no|that's|that is)\b/g,' ')
    .replace(/\b(?:and|well|yes|yeah|wow|oh)\b/g,' ')
    .replace(/\s+/g,' ').trim();
  return q==='';
}
// A request to rephrase the *previous* answer is not an unresolved claim question.
// Match only deictic (that/it/your answer) follow-ups, not new policy questions
// such as "Please simplify the waiting period clause".
function metaFollowupKind(text) {
  const q = normalize(text);
  if (!q || q.length > 220) return null;
  // Explicit insurance topics are fresh document questions, even when polite.
  // "Explain the waiting period" must NOT reuse the previous room-rent clause.
  const policySubject = /\b(?:rooms?|rents?|waiting|periods?|hospitals?|treatments?|surger(?:y|ies)|claims?|premiums?|coverage|covers?|exclusions?|deductibles?|knees?|bills?|rupees|insurance|polic(?:y|ies)|benefits?)\b/;
  if (policySubject.test(q)) return null;

  const previousReference = /\b(?:this|that|it|your answer|the answer|your explanation|the explanation|your response|the response|previous answer|last answer|earlier answer|what you (?:said|explained))\b/;
  const refersBack = previousReference.test(q);
  const repetition = /\b(?:repeat|say (?:that|it|this) again|say (?:that|it|this) once more|read (?:that|it|this) again)\b/;
  const simplify = /\b(?:simplif(?:y|ied)|rephrase|paraphrase|plain english|plain language|simple (?:words|terms|language)|simpler (?:words|terms|language)|in (?:an? )?easier (?:way|manner|language)|easier to understand|more simply|break (?:it|this|that) down|make (?:it|this|that) easier)\b/;
  const explanation = /\b(?:explain|clarify|elaborate|expand on|go over|what do you mean|what does that mean|i (?:didn't|don't|did not|do not) understand|i (?:didn't|don't|did not|do not) get)\b/;

  if (repetition.test(q) && (refersBack || /^(?:(?:please|can you|could you|would you)\s+)*(?:repeat|say it again|say that again)/.test(q))) return 'repeat';
  // Supports natural speech: "Can you please explain this a bit? In an easier manner?"
  // Combine a reference to the prior explanation with the user's intent.
  if ((simplify.test(q) && (refersBack || /^(?:please\s+)?(?:simplify|rephrase|paraphrase)/.test(q)))
      || (refersBack && explanation.test(q))) return 'simplify';
  return null;
}

function replyForIntent(intent) {
  switch(intent) {
    case 'courtesy': return 'You are very welcome! I am glad that helped. You can ask another question, or choose Finish & Recap when you are ready.';
    case 'acknowledgement': return 'Glad that helped. Would you like to ask another question, or choose Finish & Recap?';
    case 'closing': return 'Of course. You can choose Finish & Recap for a brief summary of the policy points we discussed.';
    case 'greeting': return 'Hello! I can help you understand this sample health insurance policy. What would you like to ask?';
    case 'help': return 'You can ask me about a condition in this sample policy. I will show the relevant clause when one applies.';
    default: return null;
  }
}
function conversationalIntent(text) {
  const q=normalize(text);
  if (!q) return null;
  // Only classify short, self-contained turns, never a substantive question
  // beginning with a greeting or polite word.
  if (q.length>180 || (hasQuestionOrRequest(text) && !/^(?:who are you|what can you do|help me|help|how does this work)$/.test(q))) return null;
  if (naturalGratitude(text)) return {phase:'courtesy',text:replyForIntent('courtesy')};
  // Gratitude for an earlier specific policy explanation is still gratitude,
  // unless the user asks another question in the same utterance.
  if (/^(?:thanks|thank you|thankyou)(?:\s+very much)?\s+for\s+(?:explaining|clarifying|helping me understand|going over|walking me through)\b/.test(q) && !/\b(?:but|however|although)\b/.test(q))
    return {phase:'courtesy',text:replyForIntent('courtesy')};
  // Short spoken replies often combine an acknowledgement with gratitude:
  // "Perfect. Thank you very much." must not become a policy-search request.
  // Match the *whole* normalized reply, never a question that merely starts
  // with a polite phrase (e.g. "Perfect, can you explain waiting periods?").
  const initialPraise = /^(?:(?:perfect|great|good|excellent|wonderful|awesome|okay|ok|all right|alright|fine|got it|i understand|understood|that helps|that helped|that was helpful|makes sense|that's great|that's clear)\s+){1,2}/;
  const afterPraise = q.replace(initialPraise, '');
  const gratitude = /^(?:no\s+)?(?:thanks|thank you|thank u|thankyou|many thanks)(?:\s+(?:very much|so much|a lot|for (?:your help|the help|clarifying|explaining|the explanation|your explanation|your clarification|the clarification|the information|everything)|that(?:'s| is) (?:helpful|clear)|i (?:understand|got it)))?(?:\s+(?:that's all|that's it|no more questions|bye|goodbye))?$/;
  if (afterPraise !== q && gratitude.test(afterPraise)) {
    return {phase:'courtesy',text:'You are very welcome! I am glad that helped. You can ask another question, or choose Finish & Recap when you are ready.'};
  }
  if (/^(?:thanks|thank you)\s+(?:that helped|that helps|that makes sense|that is clear|that's clear|i understand now)$/.test(q)) {
    return {phase:'courtesy',text:'You are very welcome! Glad it was helpful. You can ask another question, or choose Finish & Recap.'};
  }
  if (/^(?:i appreciate it|i appreciate your help|much appreciated)$/.test(q)) {
    return {phase:'courtesy',text:'You are welcome. You can ask another question, or choose Finish & Recap when you are ready.'};
  }
  if (/^(?:that's fine|that is fine|all good|all clear|it's clear|it is clear)(?:\s+thank you)?$/.test(q))
    return {phase:'acknowledgement',text:'Glad that helped. You can ask another question about the sample policy, or choose Finish & Recap.'};
  if (/^(?:thank you|thanks)(?:\s+(?:for that|for clarifying|for your explanation|for the clarification|for the information|for helping me|i got it|that is all|nothing else))?$/.test(q))
    return {phase:'courtesy',text:'You are welcome. You can ask another question, or choose Finish & Recap when you are ready.'};
  if (/^(?:no\s+)?(?:thanks|thank you|thankyou|thank u|thankyou very much|many thanks|thanks a lot|thank you so much|thank you very much)(?:\s+(?:very much|so much|a lot|for your help|for explaining|for the explanation|that was helpful|that's helpful|i understand now|i got it|that's all|no more questions|bye|goodbye|that's it))?$/.test(q) || /^(?:no thank you|no thanks)(?:\s+(?:i'm good|i am good|that's all|that is all|no more questions|bye|goodbye))?$/.test(q)) {
    return {phase:'courtesy',text:/^(?:no thanks|no thank you)/.test(q) || /\b(?:bye|goodbye|that's all|that's it|no more questions)\b/.test(q)
      ? 'You are welcome. Whenever you are ready, you can finish and hear a short recap of what we discussed.'
      : 'You are welcome. Is there anything else about this sample policy you would like to understand?'};
  }
  if (/^(?:hi|hello|hey|good morning|good afternoon|good evening|hello there|hi there)$/.test(q))
    return {phase:'greeting',text:'Hello! I can help you understand the sample health insurance policy. What would you like to ask?'};
  if (/^(?:okay|ok|alright|all right|fine|understood|got it|i understand|i understand now|that's clear|that is clear|makes sense|yes i understand|yes got it|yes thank you|great|perfect|good|sure)$/.test(q))
    return {phase:'acknowledgement',text:'Glad that helped. You can ask another question about the sample policy, or choose Finish & Recap.'};
  if (/^(?:no|nope|nothing else|not now|no more questions|that's all|that is all|that's it|that is it|i am done|i'm done|we are done|we're done|goodbye|bye|bye bye|see you|see you later|talk later|stop|end conversation)$/.test(q))
    return {phase:'closing',text:'Of course. Thank you for talking with me. You can choose Finish & Recap for a quick summary of the policy points we discussed.'};
  if (/^(?:yes|yeah|yep|please do|go ahead)$/.test(q))
    return {phase:'acknowledgement',text:'Of course. What would you like me to explain? You can ask about a policy condition, or say “explain that again”.'};
  if (/^(?:who are you|what can you do|help me|help|how does this work)$/.test(q))
    return {phase:'help',text:'I help explain this fictional health insurance policy in everyday language. You can ask a question aloud, check the source clause, and finish with a short recap.'};
  return null;
}
const NON_POLICY_PHASES=new Set(['courtesy','greeting','acknowledgement','closing','help','done','out-of-scope']);
function isNonPolicyPhase(phase){return NON_POLICY_PHASES.has(phase);}
module.exports={conversationalIntent,isNonPolicyPhase,normalize,hasQuestionOrRequest,replyForIntent,naturalGratitude,metaFollowupKind};
