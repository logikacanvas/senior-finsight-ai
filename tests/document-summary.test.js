"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {broadSummary,validate,numbersGrounded,handleDocumentChat}=require("../server/document-chat");
const sample=Array.from({length:10},(_,i)=>({id:"P"+(i+1),page:i+1,heading:"Page "+(i+1),
 text:("Section "+(i+1)+": This policy explains coverage, waiting periods, exclusions and specific conditions. ").repeat(3)}));
const config={LLM_BASE_URL:"https://example.test/v1",LLM_MODEL:"test-model"};
test("recognises broad summaries while retaining targeted questions",()=>{
 for(const q of ["Summarise the entire document in simple language","Give me the five most important points from this policy","Provide a one line summary for each of the sections mentioned in this insurance document"])
  assert.equal(broadSummary(q),true,q);
 for(const q of ["Summarise the exclusions and waiting periods","What is the room rent limit?","Explain the deductible"])
  assert.equal(broadSummary(q),false,q);
});
test("summary request accepts ten distinct pages and rejects invalid or excessive passages",()=>{
 const v=validate({question:"Explain this entire document",evidence:sample});
 assert.equal(v.evidence.length,10);
 assert.ok(validate({question:"What is covered?",evidence:sample}).error);
 assert.ok(validate({question:"Explain the entire document",evidence:[...sample,...sample.slice(0,3)]}).error);
 assert.ok(validate({question:"Explain the entire document",evidence:[...sample.slice(0,9),{...sample[9],id:"P99"}]}).error);
});
test("source numbers can mention cited PDF pages but cannot invent monetary amounts",()=>{
 assert.equal(numbersGrounded("Page 8", "summarise", [sample[7]]),true);
 assert.equal(numbersGrounded("INR 987654", "summarise", [sample[7]]),false);
});
test("whole-document summary reaches the model with all page evidence and longer output limit",async()=>{
 const original=global.fetch;
 let sent;
 global.fetch=async(url,options)=>{
  sent=JSON.parse(options.body);
  return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({explanation:"Policy overview: "+sample.map(x=>x.id).join(", "),cited_ids:sample.map(x=>x.id),uncertainty:"none"})}}]})};
 };
 try{
  const response=await handleDocumentChat({question:"Explain this entire document",evidence:sample},config,true);
  assert.equal(response.status,200);
  assert.equal(response.data.mode,"document-ai");
  assert.equal(response.data.citations.length,10);
  assert.equal(sent.max_tokens,1800);
  assert.match(sent.messages[0].content,/DOCUMENT SUMMARY/);
  assert.match(sent.messages[0].content,/P10/);
 } finally {global.fetch=original;}
});
test("keyless mode never claims to have generated a summary",async()=>{
 const response=await handleDocumentChat({question:"Summarise this entire document",evidence:sample},{},false);
 assert.equal(response.status,200);
 assert.equal(response.data.mode,"document");
 assert.match(response.data.text,/AI explanations are unavailable/);
});
