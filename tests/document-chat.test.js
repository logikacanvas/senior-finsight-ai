"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {validate,numbersGrounded,handleDocumentChat}=require("../server/document-chat");
const e=[{id:"P12",page:12,heading:"Page 12",text:"Room rent is capped at INR 5000 per day for eligible hospitalization only."}];
test("page labels preserved without 10-page cap",()=>assert.equal(validate({question:"room rent",evidence:e}).evidence[0].page,12));
test("reject client-side citation forgery and oversized evidence",()=>{
 assert.ok(validate({question:"room",evidence:[{...e[0],id:"P9"}]}).error);
 assert.ok(validate({question:"room",evidence:[{...e[0],text:"x".repeat(1200)}]}).error);
});
test("no unsupported invented numerical figures",()=>{
 assert.equal(numbersGrounded("INR 5000","room",e),true);
 assert.equal(numbersGrounded("INR 9000","room",e),false);
});
test("document asks do not reach LLM without evidence",async()=>{
 const r=await handleDocumentChat({question:"knee surgery",evidence:[]},{LLM_BASE_URL:"https://example.test",LLM_MODEL:"fake"},true);
 assert.equal(r.status,200);assert.deepEqual(r.data.citations,[]);
});
test("keyless evidence mode provides source passages only",async()=>{
 const r=await handleDocumentChat({question:"room rent",evidence:e},{},false);
 assert.equal(r.status,200);assert.equal(r.data.refs[0].page,12);
});
