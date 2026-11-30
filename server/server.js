"use strict";
const http=require("node:http");
const fs=require("node:fs/promises");
const path=require("node:path");
const { documents,relevantClauses,explain }=require("./reasoning");
const { configured,aiExplanation }=require("./llm");
const { createRecap }=require("./recap");
const root=path.join(__dirname,"..","public");
const PORT=Number(process.env.PORT||8080);
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".png":"image/png",".ico":"image/x-icon"};
function json(res,status,data){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(JSON.stringify(data));}
function safeHistory(value){if(!value||typeof value!=="object"||Array.isArray(value))return {};return {lastAnswer:String(value.lastAnswer||"").slice(0,1500),lastCitations:Array.isArray(value.lastCitations)?value.lastCitations.slice(0,4):[]};}
async function readJson(req){let body="";for await(const chunk of req){body+=chunk;if(body.length>16000)throw new Error("Request too long");}return JSON.parse(body||"{}");}
const server=http.createServer(async (req,res)=>{
  try {
    const url=new URL(req.url,"http://localhost");
    if(req.method==="GET" && url.pathname==="/api/status")return json(res,200,{ready:true,mode:configured()?"ai-available":"guided-sample",message:configured()?"Optional AI provider configured":"Keyless guided sample mode. AI provider not configured."});
    if(req.method==="GET" && url.pathname==="/api/documents")return json(res,200,Object.values(documents));
    if(req.method==="POST" && url.pathname==="/api/recap"){
      const data=await readJson(req);
      const doc=documents[data.documentId];
      if(!doc)return json(res,400,{error:"Choose a sample document first."});
      if(!Array.isArray(data.discussion) || data.discussion.length>20)return json(res,400,{error:"Invalid conversation history."});
      const safe=data.discussion.map(item=>({
        refs:Array.isArray(item?.refs)?item.refs.slice(0,5).filter(x=>typeof x==="string" && x.length<=12):[],
        question:typeof item?.question==='string' ? item.question.slice(0,200) : '',
        phase:typeof item?.phase==='string'?item.phase.slice(0,30):''
      }));
      return json(res,200,createRecap(doc,safe));
    }
    if(req.method==="POST" && url.pathname==="/api/chat"){
      const data=await readJson(req);
      const doc=documents[data.documentId];
      if(!doc)return json(res,400,{error:"Choose a sample document first."});
      const question=String(data.question||"").trim();
      if(!question || question.length>2000)return json(res,400,{error:"Please provide a shorter, nonempty question."});
      const history=safeHistory(data.history);
      let evidence=relevantClauses(doc,question,3);
      // Conversational follow-ups need the previously verified clause, not a fresh
      // keyword-only match. Never add previous evidence to unrelated questions.
      if (/\b(simpler|explain that|what does that mean|say that again|in plain english)\b/i.test(question) && history.lastCitations.length) {
        evidence=history.lastCitations.map(id=>doc.clauses.find(c=>c.id===id)).filter(Boolean).slice(0,3);
      }
      let answer=explain(doc,question,history);let aiError="";
      // Never send a named-treatment query to the LLM when the sample lacks
      // procedure-specific evidence. Generic clauses are not coverage proof.
      if(configured() && evidence.length && !['unknown','out-of-scope'].includes(answer.phase)){
        try {
          const generated=await aiExplanation(doc,question,evidence,history,{verifiedCalculation:answer.calculation});
          if (answer.phase === 'calculation') {
            // Numerical facts are checked against the original sample clause.
            // Use the AI phrasing ONLY when it includes the verified amounts.
            const check=answer.calculation;
            const mentioned = [...String(generated.text).matchAll(/\d[\d,]*/g)].map(x=>Number(x[0].replace(/,/g,'')));
            const allowed = new Set([check.charge,check.cap,check.excess]);
            const required = check.excess ? [check.charge,check.cap,check.excess] : [check.charge,check.cap];
            const valid = generated.citations.includes('HI-02') && mentioned.every(n=>allowed.has(n)) && required.every(n=>mentioned.includes(n)) && !/all (?:hospital )?(?:bills|charges|expenses) (?:are|will be) covered/i.test(generated.text) && (!check.excess || /not covered|not payable|not reimbursed|outside (?:the|room)|you must pay|you would pay/i.test(generated.text));
            answer = valid ? {...generated,phase:'calculation'} : {...answer,mode:'verified-calculation'};
          } else answer=generated;
        } catch(e) {
          aiError="AI is temporarily unavailable. Showing a limited, document-guided explanation instead.";
          if(answer.phase==='calculation') answer.mode='verified-calculation';
        }
      } else if(answer.phase==='calculation') answer.mode='verified-calculation';
      const refs=answer.citations.map(id=>doc.clauses.find(c=>c.id===id)).filter(Boolean);
      return json(res,200,{...answer,mode:answer.mode||"guided-sample",document:doc.title,refs,notice:aiError});
    }
    if(req.method!=="GET" && req.method!=="HEAD")return json(res,405,{error:"Method not allowed"});
    const resource=url.pathname==="/"?"/index.html":url.pathname;
    const file=path.resolve(root,"."+resource);
    if(!file.startsWith(root+path.sep))return json(res,404,{error:"Not found"});
    try {
      const stat=await fs.stat(file);if(!stat.isFile())throw new Error("Not a file");
      res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream","Content-Length":stat.size,"X-Content-Type-Options":"nosniff"});
      if(req.method==="HEAD")return res.end();
      res.end(await fs.readFile(file));
    }catch{return json(res,404,{error:"Not found"});}
  }catch(e){return json(res,400,{error:"Unable to process the request. Please try again."});}
});
if(require.main===module)server.listen(PORT,"0.0.0.0",()=>console.log(`Senior FinSight AI listening on ${PORT}`));
module.exports={server};