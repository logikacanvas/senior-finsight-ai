"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {validate,fallbackRecap,handleDocumentRecap}=require("../server/document-chat");
const passage={id:"P12",page:12,heading:"Page 12",text:"Clinically necessary ICU accommodation is not subject to the ordinary room-rent limit under this endorsement."};
test("V1.1 reads bounded previous context",()=>{
 const data=validate({question:"Explain that in simpler words",evidence:[passage],history:{lastAnswer:"ICU has an exception",lastCitations:["P12"]}});
 assert.equal(data.history.lastAnswer,"ICU has an exception");assert.deepEqual(data.history.lastCitations,["P12"]);
});
test("V1.1 recap speaks verified actual answer",()=>{
 const entry={question:"ICU cap?",response:"The usual room cap may not apply to medically necessary ICU care.",refs:["P12"],phase:"explanation"};
 const result=fallbackRecap([entry]);
 assert.match(result.spoken,/usual room cap/);assert.equal(result.highlights.length,1);
});
test("V1.1 recap consolidates repeats",()=>{
 const d={question:"ICU cap?",response:"ICU exception.",refs:["P12"],phase:"explanation"};
 assert.equal(fallbackRecap([d,d]).highlights.length,1);
});
test("V1.1 recap rejects made-up source identifiers",async()=>{
 const r=await handleDocumentRecap({discussion:[{question:"ICU?",response:"Maybe.",refs:["HI-12"],phase:"explanation"}]},{},false);
 assert.equal(r.status,400);
});
test("V1.1 explanation prompt is not inline",()=>{
 const prompt=require("../server/prompts/explanation-v2")("P12: ICU exception");
 const {defaults}=require("../server/prompts/config");
 assert.ok(prompt.includes(defaults.explanation.style),"prompt should load editable style from tuning.json");
 assert.match(prompt,/P12: ICU exception/);
 assert.match(prompt,/Only ALLOWED EVIDENCE/);
});