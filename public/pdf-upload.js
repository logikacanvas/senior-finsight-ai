"use strict";
(() => {
 const $=id=>document.getElementById(id),MAX=2*1024*1024;
 let pages=[],url="",ready=false,loading=false,seq=0;
 let selectionWarning="";
 const stop=new Set("what where how when why who which that this those these your from about with would could should explain please document policy insurance page tell show mean does can the and for you are was were but not under will have has into all any it my is".split(" "));
 const words=s=>[...new Set(String(s).toLowerCase().match(/[a-z]{3,}|\d{2,}/g)||[])].filter(w=>!stop.has(w));
 function status(t,error=false){$("upload-status").textContent=t;$("upload-status").classList.toggle("error",error);}
 function summaryRequested(q){return /\b(?:summari[sz]e|summary|overview|highlights|key points|important points)\b/i.test(String(q||""));}
 function broadSummary(q) {
  const text=String(q||"").toLowerCase();
  const entire=/\b(?:entire|whole|full|all sections|each section|every section|section.by.section)\b/.test(text);
  const summary=/\b(?:summari[sz]e|summary|overview|highlights|key points|important points)\b/.test(text);
  const specific=/\b(?:exclusions?|waiting periods?|room rent|deductible|co.pay|cataract|knee|icu|claims?)\b/.test(text);
  return entire||(summary&&!specific);
 }
 function evidence(q,previous=[]) {
  selectionWarning="";
  // Route full-document summaries separately from targeted questions.
  if(broadSummary(q)){
   if(pages.length>12){selectionWarning="This document exceeds the 12-page full-summary limit. Please ask about a specific section instead.";return [];}
   if(pages.some(p=>p.text.length>2800)){selectionWarning="This document has a page too long for a complete summary. Please ask about a specific topic instead.";return [];}
   return pages.map(p=>({id:p.id,page:p.page,heading:"Page "+p.page,text:p.text}));
  }
  const query=String(q||"").toLowerCase();
  const followup=/\b(?:simplif(?:y|ied)|make (?:that|it) easier|in simpler words|explain (?:that|it|this)|clarify (?:that|it)|what does (?:that|it) mean|break (?:that|it) down)\b/.test(query);
  if(followup&&previous.length){
   return pages.filter(p=>previous.includes(p.id)).slice(0,4).map(p=>({
    id:p.id,page:p.page,heading:"Page "+p.page,text:p.text.slice(0,1000)
   }));
  }
  const aliases={icu:["intensive care","critical care"],rent:["room rent","room charges","accommodation"],
   waiting:["waiting period","months"],surgery:["procedure","operation","treatment"],
   cover:["covered","benefit","coverage"],limit:["cap","maximum","sublimit"],
   deductible:["deductible","excess"],exception:["endorsement","override"]};
  const expanded=[...new Set(words(q).flatMap(w=>[w,...(aliases[w]||[])]))];
  const ranked=pages.map(p=>{
   const lower=p.text.toLowerCase();let score=0;
   for(const term of expanded)if(lower.includes(term))score+=term.includes(" ")?3:1;
   if(/icu|intensive care/.test(query)&&/icu|intensive care/.test(lower))score+=7;
   if(/room|rent|icu/.test(query)&&/endorsement|exception|override/.test(lower))score+=3;
   if(/cover|pay|eligible|claim/.test(query)&&/waiting period|exclusion|endorsement/.test(lower))score+=2;
   return {p,score};
  }).filter(x=>x.score>0).sort((x,y)=>y.score-x.score||x.p.page-y.p.page);
  // Reserve evidence slots for every explicitly requested topic.
  const mustHave=[];
  if(/\b(?:wait|waiting|periods?)\b/.test(query)){
    const p=pages.find(p=>/\b5\.\s*waiting periods?\b/i.test(p.text.slice(0,320))) || pages.find(p=>/^waiting periods?\b/i.test(p.text.slice(0,150)));
    if(p)mustHave.push(p);
  }
  if(/\b(?:exclusions?|excluded|not covered)\b/.test(query)){
    const p=pages.find(p=>/\b7\.\s*general exclusions\b/i.test(p.text.slice(0,320))) || pages.find(p=>/\bgeneral exclusions and non.payable items\b/i.test(p.text.slice(0,320)));
    if(p&&!mustHave.includes(p))mustHave.push(p);
  }
  if(/room|rent|icu|cover/.test(query)){
    const special=ranked.find(x=>/endorsement|override|exception/i.test(x.p.text));
    if(special&&!mustHave.includes(special.p))mustHave.push(special.p);
  }
  const selected=[...mustHave,...ranked.map(x=>x.p).filter(p=>!mustHave.includes(p))].slice(0,4);
  return selected.map(p=>{
   const lower=p.text.toLowerCase();let at=0;
   for(const term of expanded){const n=lower.indexOf(term);if(n>=0){at=Math.max(0,n-180);break;}}
   // Topic summaries retain the whole selected page or report that it will not fit.
   return {id:p.id,page:p.page,heading:"Page "+p.page,text:summaryRequested(q)?p.text:p.text.slice(at,at+1000)};
  }).filter(p=>{
   if(p.text.length>2800){selectionWarning="The selected section is too long for a complete summary. Please ask a narrower question.";return false;}
   return true;
  });
 }
 function reset(announce=true){
   seq++;pages=[];ready=false;loading=false;selectionWarning="";
   if(url)URL.revokeObjectURL(url);url="";
   $("pdf-file").value="";$("upload-drop").hidden=false;$("uploaded-file").hidden=true;
   status("PDF only · Maximum 2 MB");
   if(announce)window.dispatchEvent(new CustomEvent("finsight-document-change",{detail:{active:false}}));
 }
 async function open(file) {
   if(!file||loading)return;
   const current=++seq;loading=true;status("Reading PDF on this device…");
   try {
     if(!/\.pdf$/i.test(file.name)||file.size>MAX||file.size<8)throw Error("Choose a PDF up to 2 MB.");
     const bytes=new Uint8Array(await file.arrayBuffer());
     if(String.fromCharCode(...bytes.slice(0,5))!=="%PDF-")throw Error("File is not a valid PDF.");
     const lib=await import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs");
     lib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
     const task=lib.getDocument({data:bytes,isEvalSupported:false});
     const doc=await task.promise;
     const next=[];
     for(let n=1;n<=doc.numPages;n++) {
       if(current!==seq)return;
       const page=await doc.getPage(n);
       const text=(await page.getTextContent()).items.map(x=>x.str||"").join(" ").replace(/\s+/g," ").trim();
       if(text.length<30)throw Error("Page "+n+" is not readable. Scanned PDFs are not supported yet.");
       next.push({id:"P"+n,page:n,text});
       if(n%5===0)status("Reading page "+n+" of "+doc.numPages+"…");
     }
     if(current!==seq)return;
     if(url)URL.revokeObjectURL(url);
     url=URL.createObjectURL(file);pages=next;ready=true;
     $("file-name").textContent=file.name;
     $("file-pages").textContent=pages.length+" readable page"+(pages.length===1?"":"s")+" · Ready";
     $("upload-drop").hidden=true;$("uploaded-file").hidden=false;
     status("Document ready.");
     window.dispatchEvent(new CustomEvent("finsight-document-change",{detail:{active:true,name:file.name}}));
   }catch(e){if(current===seq)status(e?.message||"Unable to read PDF.",true);}
   finally{if(current===seq)loading=false;}
 }
 $("pdf-file").addEventListener("change",e=>open(e.target.files[0]));
 $("upload-drop").addEventListener("dragover",e=>{e.preventDefault();e.currentTarget.classList.add("drag-over");});
 $("upload-drop").addEventListener("dragleave",e=>e.currentTarget.classList.remove("drag-over"));
 $("upload-drop").addEventListener("drop",e=>{e.preventDefault();e.currentTarget.classList.remove("drag-over");open(e.dataTransfer.files[0]);});
 $("change-file").addEventListener("click",()=>reset());
 window.FinSightUpload={active:()=>ready,evidence,broadSummary,summaryRequested,
   selectionWarning:()=>selectionWarning,totalPages:()=>pages.length,
   pageUrl:p=>url?url+"#page="+p:null,reset};
})();