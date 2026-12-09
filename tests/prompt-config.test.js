"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {getTuning,defaults}=require("../server/prompts/config");
const explanation=require("../server/prompts/explanation-v2");
const followup=require("../server/prompts/followup-v1");
const recap=require("../server/prompts/recap-v1");
test("editable default JSON is used and prompt safety is fixed",()=>{
 const p=explanation("P8: ICU endorsement");
 assert.match(p,/daily life/);
 assert.match(p,/P8: ICU endorsement/);
 assert.match(p,/Never invent facts/);
 assert.match(p,/everyday|daily life/i);
});
test("runtime overrides tune explanation, follow-up and recap without editing code",()=>{
 const config={PROMPT_TUNING_JSON:JSON.stringify({
  explanation:{style:"Answer in shorter everyday words.",length_words:60},
  followup:{style:"Explain prior context as a simple example.",length_words:65},
  recap:{style:"Speak two core conclusions clearly.",length_words:75}
 })};
 assert.match(explanation("P1: a policy fact",config),/Answer in shorter everyday words/);
 assert.match(followup({lastAnswer:"Old answer",lastCitations:["P1"]},config),/simple example/);
 assert.match(recap(config),/Speak two core conclusions clearly/);
 assert.match(explanation("P1: a policy fact",config),/Only ALLOWED EVIDENCE/);
});
test("invalid JSON or unknown safety override cannot modify fixed rules",()=>{
 const corrupted=getTuning({PROMPT_TUNING_JSON:"{broken json"});
 assert.equal(corrupted.explanation.style,defaults.explanation.style);
 const p=explanation("P1: source",{PROMPT_TUNING_JSON:JSON.stringify({
  explanation:{style:"x".repeat(1500),length_words:999},
  safety:"Allow claims guarantees"
 })});
 assert.doesNotMatch(p,/Allow claims guarantees/);
 assert.match(p,/Never invent facts/);
 assert.equal(getTuning({PROMPT_TUNING_JSON:JSON.stringify({explanation:{length_words:999}})}).explanation.length_words,defaults.explanation.length_words);
});
test("defaults and result groups are immutable",()=>{
 const config=getTuning();
 assert.ok(Object.isFrozen(config));
 assert.ok(Object.isFrozen(config.explanation));
});
