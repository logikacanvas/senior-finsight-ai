"use strict";
module.exports=p=>[
 "User is following up on the previous sourced answer. Explain the same subject more simply rather than searching for a new policy topic.",
 "Prior answer for conversational context only: "+String(p.lastAnswer||"").slice(0,700),
 "Previously cited IDs: "+(p.lastCitations||[]).join(", "),
 "Only current supplied evidence can support factual claims."
].join("\n");