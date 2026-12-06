"use strict";
// Source excerpts are supplied by the browser. The server cannot certify the completeness of an uploaded PDF.
const {aiExplanation,configured}=require("./llm");
function validate(input) {
 const question=typeof input?.question==="string"?input.question.trim():"";
 if(!question||question.length>500)return {error:"Please ask a shorter question."};
 if(!Array.isArray(input?.evidence)||input.evidence.length>4)return {error:"Invalid document evidence."};
 const evidence=[];
 for(const p of input.evidence) {
   if(!p||!Number.isSafeInteger(p.page)||p.page<1||p.page>1000000||
      p.id!=="P"+p.page||p.heading!=="Page "+p.page||
      typeof p.text!=="string"||p.text.length<30||p.text.length>1100||
      evidence.some(x=>x.id===p.id))return {error:"Invalid document evidence."};
   evidence.push({id:p.id,page:p.page,heading:p.heading,text:p.text});
 }
 return {question,evidence};
}
function numbersGrounded(text,q,evidence){
 const nums=s=>(String(s).match(/\d[\d,]*(?:\.\d+)?/g)||[]).map(x=>x.replace(/,/g,""));
 const allowed=new Set(nums(q+" "+evidence.map(x=>x.text).join(" ")));
 return nums(text).every(n=>allowed.has(n));
}
async function handleDocumentChat(input,config={},allowAI=false) {
 const {error,question,evidence}=validate(input);
 if(error)return {status:400,data:{error}};
 if(!evidence.length)return {status:200,data:{text:"I could not find matching wording. Try mentioning a specific section or term.",citations:[],refs:[],phase:"unknown",mode:"document"}};
 if(!allowAI||!configured(config))return {status:200,data:{text:"These pages may help, but AI assistance is not available. Please check the original wording.",citations:[],refs:evidence,phase:"unknown",mode:"document"}};
 try {
   const generated=await aiExplanation({title:"Uploaded PDF",clauses:evidence},question,evidence,{}, {config,timeoutMs:14000});
   if(!numbersGrounded(generated.text,question,evidence))return {status:200,data:{text:"The source was found, but the generated figures could not be verified. Please check the original page.",citations:[],refs:evidence,phase:"unknown",mode:"document"}};
   return {status:200,data:{...generated,refs:evidence.filter(x=>generated.citations.includes(x.id)),mode:"document-ai"}};
 }catch {
   return {status:200,data:{text:"I could not verify an answer. Please check these passages from your PDF.",citations:[],refs:evidence,phase:"unknown",mode:"document"}};
 }
}
module.exports={validate,numbersGrounded,handleDocumentChat};