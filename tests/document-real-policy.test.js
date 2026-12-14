"use strict";
// Integration test uses text extracted from the ACTUAL 10-page MrXYZ-InsurancePolicy.pdf.
// All Gemini responses below are controlled MOCKS. They are NOT live provider validation.
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const pages=require("./fixtures/mrxyz-policy-pages.json");
const {validate,numbersGrounded,handleDocumentChat}=require("../server/document-chat");
const questions=[
 "Give me the five most important points from this policy.",
 "Summarise the exclusions and waiting periods.",
 "Explain this entire document in simple language.",
 "Provide a one-line summary of each section."
];
function selection(question,history=[]){
 const script=fs.readFileSync(path.join(__dirname,"../public/pdf-upload.js"),"utf8");
 const marker='let pages=[],url="",ready=false';
 assert.ok(script.includes(marker));
 const modified=script.replace(marker,'let pages=globalThis.__POLICY_PAGES__,url="",ready=false');
 const ctx={window:{},document:{getElementById:()=>({addEventListener(){}})},__POLICY_PAGES__:pages};
 vm.runInNewContext(modified,ctx);
 return JSON.parse(JSON.stringify(ctx.window.FinSightUpload.evidence(question,history)));
}
test("actual policy text has ten fully extractable pages with sections 1 through 10",()=>{
 assert.equal(pages.length,10);
 for(let i=0;i<10;i++){
  assert.ok(pages[i].text.length>1200,"page "+(i+1)+" should contain substantive text");
  assert.ok(pages[i].text.length<=2800,"page "+(i+1)+" should fit current evidence limit");
 }
 assert.match(pages[7].text,/Endorsement E-ICU-01: Enhanced ICU Accommodation/);
 assert.match(pages[9].text,/Illustrative insurer share/);
});
test("all four summary scenarios retain needed source clauses from real PDF text",()=>{
 const selected=questions.map(q=>selection(q));
 for(const i of [0,2,3]){
  assert.equal(selected[i].length,10);
  assert.ok(selected[i].every(p=>p.text.length>900));
  assert.equal(selected[i][9].text,pages[9].text);
 }
 assert.ok(selected[1].length>=2&&selected[1].length<=4);
 assert.ok(selected[1].some(p=>p.page===5),"waiting-period source page 5");
 assert.ok(selected[1].some(p=>p.page===7),"exclusion source page 7");
 assert.match(selected[1].find(p=>p.page===5).text,/24.month/);
 assert.match(selected[1].find(p=>p.page===7).text,/General exclusions/);
 for(let i=0;i<questions.length;i++)assert.equal(validate({question:questions[i],evidence:selected[i]}).error,undefined);
});
test("ICU exception and numerical settlement are preserved near bottom of policy pages",()=>{
 const full=selection(questions[2]);
 assert.match(full[7].text,/does not waive the deductible, co.payment, waiting periods or exclusions/);
 assert.match(full[9].text,/21,700/);
 assert.equal(numbersGrounded("INR 1234567",questions[2],full),false);
 assert.equal(numbersGrounded("₹21,700",questions[2],full),true);
});
test("all four scenarios reach model with correct evidence and produce validated citations, using MOCK replies",async()=>{
 const original=global.fetch;
 const mockReplies=[
  {explanation:"The policy has a ₹10,00,000 annual limit, a ₹5,000 ordinary room cap, cost sharing, waiting periods and exclusions. ICU accommodation has a separate benefit.",cited_ids:["P1","P4","P5","P7","P8"],uncertainty:"partial"},
  {explanation:"Ordinary illnesses generally have a 30-day waiting period, with longer periods for specified conditions. Some services are excluded, as described in the exclusions section.",cited_ids:["P5","P7"],uncertainty:"partial"},
  {explanation:"This policy describes hospital benefits, deductible and co-payment, waiting periods, treatment limits, exclusions, ICU endorsement, claims and settlement.",cited_ids:["P1","P3","P4","P5","P6","P7","P8","P9","P10"],uncertainty:"partial"},
  {explanation:"It starts with the policy schedule and definitions, then covers hospitalization benefits, your share of costs, waiting periods, treatments, exclusions, endorsements, claims, and an illustrative settlement.",cited_ids:pages.map(p=>p.id),uncertainty:"partial"}
 ];
 const observed=[];
 let next=0;
 global.fetch=async(url,options)=>{
  const body=JSON.parse(options.body);observed.push(body);
  const reply=mockReplies[next++];
  return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(reply)}}]})};
 };
 try{
  for(let i=0;i<questions.length;i++){
   const evidence=selection(questions[i]);
   const answer=await handleDocumentChat({question:questions[i],evidence},{LLM_BASE_URL:"https://example.test/v1",LLM_MODEL:"mock"},true);
   assert.equal(answer.status,200);
   assert.equal(answer.data.mode,"document-ai","scenario "+(i+1));
   assert.deepEqual(answer.data.citations,mockReplies[i].cited_ids);
   assert.ok(answer.data.refs.every(ref=>answer.data.citations.includes(ref.id)));
   assert.equal(observed[i].max_tokens,i===1?640:1800);
   assert.ok(observed[i].messages[0].content.includes("P10") || i===1);
  }
  assert.equal(next,4);
 }finally{global.fetch=original;}
});
test("unsupported model citations fail closed on actual PDF passages",async()=>{
 const original=global.fetch;
 global.fetch=async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({explanation:"Not supported",cited_ids:["P99"]})}}]})});
 try{
  const output=await handleDocumentChat({question:questions[2],evidence:selection(questions[2])},{LLM_BASE_URL:"https://example.test",LLM_MODEL:"mock"},true);
  assert.equal(output.data.phase,"unknown");
  assert.deepEqual(output.data.citations,[]);
 }finally{global.fetch=original;}
});
