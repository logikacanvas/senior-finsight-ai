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
test("long summary pages accepted but ordinary question passages remain capped",()=>{
 const long=sample.map((p,i)=>({...p,text:("Policy coverage details "+i+" ").repeat(65)+" Final exclusion and qualification."}));
 assert.ok(long.every(p=>p.text.length>1100));
 assert.equal(validate({question:"Summarise the entire document",evidence:long}).evidence.length,10);
 assert.equal(validate({question:"Summarise exclusions and waiting periods",evidence:long.slice(0,4)}).evidence.length,4);
 assert.ok(validate({question:"What is the room-rent limit?",evidence:long.slice(0,1)}).error);
});
test("keyless mode never claims to have generated a summary",async()=>{
 const response=await handleDocumentChat({question:"Summarise this entire document",evidence:sample},{},false);
 assert.equal(response.status,200);
 assert.equal(response.data.mode,"document");
 assert.match(response.data.text,/AI explanations are unavailable/);
});

test("browser evidence keeps the end of each policy page for whole-document summaries",()=>{
 const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
 const script=fs.readFileSync(path.join(__dirname,"../public/pdf-upload.js"),"utf8");
 const policyPages=Array.from({length:10},(_,i)=>({
  id:"P"+(i+1),page:i+1,
  text:"LOGIKA TEST HEALTH SHIELD Page "+(i+1)+" "+(i===4?"5. Waiting periods. ":i===6?"7. General exclusions. ":"")+("Policy detail, benefit condition and document wording. ").repeat(25)+
   (i===7?" Enhanced ICU Accommodation Endorsement: actual reasonable ICU charges, not ordinary room-rent cap.":" End-of-page exclusion and qualification.")
 }));
 const ctx={window:{},document:{getElementById:()=>({addEventListener(){}})},__TEST_PAGES__:policyPages};
 const patched=script.replace("let pages=[],url=\"\",ready=false","let pages=globalThis.__TEST_PAGES__,url=\"\",ready=false");
 assert.notEqual(patched,script,"test must inject pages into exact current source");
 vm.runInNewContext(patched,ctx);
 for(const question of [
  "Give me the five most important points from this policy",
  "Summarise the entire document in simple language",
  "Provide a one line summary for each of the sections mentioned in this insurance document"
 ]){
  const evidence=ctx.window.FinSightUpload.evidence(question);
  assert.equal(evidence.length,10);
  for(const passage of evidence)assert.match(passage.text,/End-of-page exclusion|Enhanced ICU Accommodation Endorsement/);
  assert.match(evidence[7].text,/Enhanced ICU Accommodation Endorsement/);
 }
 const targeted=ctx.window.FinSightUpload.evidence("Summarise the exclusions and waiting periods");
 assert.ok(targeted.length>=2);
 assert.ok(targeted.every(p=>p.text.length>900));
});

test("full summaries reject incomplete declared page coverage",()=>{
 const all=Array.from({length:10},(_,i)=>({id:"P"+(i+1),page:i+1,heading:"Page "+(i+1),
 text:"Coverage page with benefit terms and conditions. ".repeat(3)}));
 assert.ok(validate({question:"Summarise the entire document",evidence:all.slice(0,9),documentPageCount:10}).error);
 assert.equal(validate({question:"Summarise the entire document",evidence:all,documentPageCount:10}).error,undefined);
});
test("browser summaries do not silently truncate a long page",()=>{
 const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
 const js=fs.readFileSync(path.join(__dirname,"../public/pdf-upload.js"),"utf8");
 const ctx={window:{},document:{getElementById:()=>({addEventListener(){}})},__TEST_PAGES__:[
  {id:"P1",page:1,text:"Policy section wording ".repeat(150)}
 ]};
 const modified=js.replace('let pages=[],url="",ready=false','let pages=globalThis.__TEST_PAGES__,url="",ready=false');
 vm.runInNewContext(modified,ctx);
 assert.equal(ctx.window.FinSightUpload.evidence("Summarise the entire document").length,0);
 assert.match(ctx.window.FinSightUpload.selectionWarning(),/too long/);
});
