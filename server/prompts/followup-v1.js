"use strict";
const {getTuning}=require("./config");
module.exports=(previous,env={})=>{
 const {followup}=getTuning(env);
 return [
 followup.style,
 "Keep the new explanation generally under "+followup.length_words+" words.",
 "Previous answer is context only, not an authoritative source: "+String(previous?.lastAnswer||"").slice(0,700),
 "Previous source IDs: "+(Array.isArray(previous?.lastCitations)?previous.lastCitations:[]).join(", "),
 "Only currently supplied ALLOWED EVIDENCE may support factual claims. Do not invent new facts."
 ].join("\n");
};