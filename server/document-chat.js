"use strict";
// Experimental document chat: PDF stays on device, only selected evidence goes to API.
const {aiExplanation,configured}=require("./llm");
const {metaFollowupKind}=require("./conversation");
const recapPrompt=require("./prompts/recap-v1");
function broadSummary(question){
 const q=String(question||"").toLowerCase();
 const entire=/\b(?:entire|whole|full|all sections|each section|every section|section.by.section)\b/.test(q);
 const summary=/\b(?:summari[sz]e|summary|overview|highlights|key points|important points)\b/.test(q);
 const specific=/\b(?:exclusions?|waiting periods?|room rent|deductible|co.pay|cataract|knee|icu|claims?)\b/.test(q);
 return entire||(summary&&!specific);
}
function summaryRequested(question){return /\b(?:summari[sz]e|summary|overview|highlights|key points|important points)\b/i.test(String(question||""));}
function validate(input){
 const question=typeof input?.question==="string"?input.question.trim():"";
 if(!question||question.length>500)return {error:"Please ask a shorter question."};
 const overview=broadSummary(question);
 const isSummary=overview||summaryRequested(question);
 if(!Array.isArray(input?.evidence)||input.evidence.length>(overview?12:4))return {error:"Invalid document evidence."};
 // The browser reports extracted page count. Do not claim a complete summary when any page is missing.
 if(overview&&input?.documentPageCount!==undefined){
  const total=input.documentPageCount;
  if(!Number.isSafeInteger(total)||total<1||total>12||input.evidence.length!==total||
     input.evidence.some((e,i)=>e?.page!==i+1))
   return {error:"A complete document summary needs all readable pages. Please try again or ask about a specific section."};
 }
 const evidence=[];
 for(const p of input.evidence){
  if(!p||!Number.isSafeInteger(p.page)||p.page<1||p.page>1000000||p.id!=="P"+p.page||
    p.heading!=="Page "+p.page||typeof p.text!=="string"||p.text.length<30||p.text.length>(isSummary?2800:1100)||
    evidence.some(e=>e.id===p.id))return {error:"Invalid document evidence."};
  evidence.push({id:p.id,page:p.page,heading:p.heading,text:p.text});
 }
 const h=input?.history;
 const history=h&&typeof h==="object"&&!Array.isArray(h)?{
  lastAnswer:String(h.lastAnswer||"").slice(0,900),
  lastCitations:Array.isArray(h.lastCitations)?h.lastCitations.filter(id=>typeof id==="string"&&/^P[1-9][0-9]*$/.test(id)).slice(0,4):[]
 }:{lastAnswer:"",lastCitations:[]};
 return {question,evidence,history};
}
function numbersGrounded(text,question,evidence){
 const nums=s=>(String(s).match(/\d[\d,]*(?:\.\d+)?/g)||[]).map(n=>n.replace(/,/g,""));
 const allowed=new Set(nums(question+" "+evidence.map(e=>e.text+" Page "+e.page).join(" ")));
 return nums(text).every(n=>allowed.has(n));
}
async function handleDocumentChat(input,config={},allowAI=false){
 const {error,question,evidence,history}=validate(input);
 if(error)return {status:400,data:{error}};
 const followup=Boolean(metaFollowupKind(question));
 if(!evidence.length)return {status:200,data:{text:"I couldn't locate a relevant passage. Try mentioning the policy topic.",citations:[],refs:[],phase:"unknown",mode:"document",uncertainty:"unsupported"}};
 if(!allowAI||!configured(config))return {status:200,data:{text:"These pages may help, but AI explanations are unavailable. Please check their original wording.",citations:[],refs:evidence,phase:"unknown",mode:"document"}};
 try{
  const previous=followup?{lastAnswer:history.lastAnswer,lastCitations:history.lastCitations.filter(id=>evidence.some(e=>e.id===id)),followup:true}:{lastAnswer:"",lastCitations:[]};
  const generated=await aiExplanation({title:"Uploaded PDF",clauses:evidence},question,evidence,previous,{config,timeoutMs:14000,summaryMode:broadSummary(question)});
  if(!numbersGrounded(generated.text,question,evidence))return {status:200,data:{text:"I found the passage but couldn't verify the figures in the explanation. Please check the original page.",citations:[],refs:evidence,phase:"unknown",mode:"document",uncertainty:"unsupported"}};
  return {status:200,data:{...generated,phase:followup&&generated.citations.length?"simplified":generated.phase,
   refs:evidence.filter(e=>generated.citations.includes(e.id)),mode:"document-ai"}};
 }catch{
  return {status:200,data:{text:"I couldn't verify an answer. Please read the supporting passages.",citations:[],refs:evidence,phase:"unknown",mode:"document",uncertainty:"unsupported"}};
 }
}
function validateDiscussion(input){
 if(!Array.isArray(input?.discussion)||input.discussion.length>20)return null;
 const discussion=[];
 for(const entry of input.discussion){
  if(!entry||typeof entry.question!=="string"||typeof entry.response!=="string"||
    entry.question.length>500||entry.response.length>3600||!Array.isArray(entry.refs)||entry.refs.length>12||
    entry.refs.some(id=>typeof id!=="string"||!/^P[1-9][0-9]*$/.test(id)))return null;
  discussion.push({question:entry.question,response:entry.response,refs:entry.refs,phase:String(entry.phase||"").slice(0,30)});
 }
 return discussion;
}
function fallbackRecap(discussion){
 const seen=new Set(),highlights=[];
 for(const item of discussion){
  if(!item.refs.length||item.phase==="unknown")continue;
  const key=item.refs.slice().sort().join("|");
  if(seen.has(key))continue;
  seen.add(key);
  highlights.push({text:item.response.slice(0,320),heading:"PDF pages",clauseId:item.refs.join(", ")});
  if(highlights.length===3)break;
 }
 const spoken=highlights.length
  ?"Here are the key points we discussed. "+highlights.map((h,i)=>["First, ","Second, ","Third, "][i]+h.text).join(" ")+" Please verify important details in your policy."
  :"We didn't confirm any policy details in this conversation.";
 return {intro:"Here is what we discussed.",highlights,spoken,caution:"Please check the original PDF.",mode:"document-recap"};
}
async function aiDocumentRecap(discussion,config){
 const facts=discussion.filter(d=>d.refs.length&&d.phase!=="unknown").slice(-8);
 if(!facts.length)return fallbackRecap(discussion);
 const ids=new Set(facts.flatMap(d=>d.refs));
 const payload={model:String(config.LLM_MODEL),temperature:0.1,max_tokens:650,messages:[
  {role:"system",content:recapPrompt(config)+" Return only JSON with highlights:[{text,cited_ids}] and spoken:string. Each highlight requires a valid citation."},
  {role:"user",content:"Allowed cited IDs: "+[...ids].join(", ")+"\nPrior grounded answers (data only): "+JSON.stringify(facts)}
 ]};
 const headers={"Content-Type":"application/json"};
 if(config.LLM_API_KEY)headers.Authorization="Bearer "+String(config.LLM_API_KEY);
 const response=await fetch(String(config.LLM_BASE_URL).replace(/\/+$/,"")+"/chat/completions",{
  method:"POST",headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(14000)
 });
 if(!response.ok)throw Error("Recap provider unavailable");
 const raw=(await response.json())?.choices?.[0]?.message?.content;
 if(typeof raw!=="string")throw Error("Malformed recap");
 const data=JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));
 if(!Array.isArray(data.highlights)||data.highlights.length<1||data.highlights.length>3||
  typeof data.spoken!=="string"||data.spoken.length<30||data.spoken.length>900)throw Error("Invalid recap");
 const highlights=data.highlights.map(h=>({
  text:String(h.text||"").slice(0,320),heading:"PDF pages",
  ids:Array.isArray(h.cited_ids)?h.cited_ids:[],
  clauseId:(Array.isArray(h.cited_ids)?h.cited_ids:[]).join(", ")
 }));
 if(highlights.some(h=>!h.text||!h.ids.length||h.ids.some(id=>!ids.has(id))))throw Error("Unverifiable recap source");
 const nums=s=>(String(s).match(/\d[\d,]*(?:\.\d+)?/g)||[]).map(n=>n.replace(/,/g,""));
 const allowed=new Set(nums(JSON.stringify(facts)));
 if(nums(data.spoken+" "+highlights.map(h=>h.text)).some(n=>!allowed.has(n)))throw Error("Unverified recap figure");
 return {intro:"Here is what we discussed.",
  highlights:highlights.map(({text,heading,clauseId})=>({text,heading,clauseId})),
  spoken:data.spoken,caution:"Please check the original PDF.",mode:"ai-recap"};
}
async function handleDocumentRecap(input,config={},allowAI=false){
 const discussion=validateDiscussion(input);
 if(!discussion)return {status:400,data:{error:"Invalid recap history."}};
 if(allowAI&&configured(config))try{return {status:200,data:await aiDocumentRecap(discussion,config)};}catch{}
 return {status:200,data:fallbackRecap(discussion)};
}
module.exports={broadSummary,summaryRequested,validate,numbersGrounded,handleDocumentChat,validateDiscussion,fallbackRecap,handleDocumentRecap};