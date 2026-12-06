"use strict";
(() => {
 const $=id=>document.getElementById(id),MAX=2*1024*1024;
 let pages=[],url="",ready=false,loading=false,seq=0;
 const stop=new Set("what where how when why who which that this those these your from about with would could should explain please document policy insurance page tell show mean does can the and for you are was were but not under will have has into all any it my is".split(" "));
 const words=s=>[...new Set(String(s).toLowerCase().match(/[a-z]{3,}|\d{2,}/g)||[])].filter(w=>!stop.has(w));
 function status(t,error=false){$("upload-status").textContent=t;$("upload-status").classList.toggle("error",error);}
 function evidence(q,previous=[]) {
   const terms=words(q);
   let found=pages.map(p=>({p,score:terms.reduce((n,w)=>n+(p.text.toLowerCase().includes(w)?1:0),0)})).filter(x=>x.score).sort((a,b)=>b.score-a.score||a.p.page-b.p.page).slice(0,4).map(x=>x.p);
   if(!found.length&&terms.length===0) found=pages.filter(p=>previous.includes(p.id)).slice(0,4);
   return found.map(p=>{
     const lower=p.text.toLowerCase();let at=0;
     for(const word of terms){const i=lower.indexOf(word);if(i>=0){at=Math.max(0,i-180);break;}}
     return {id:p.id,page:p.page,heading:"Page "+p.page,text:p.text.slice(at,at+1000)};
   });
 }
 function reset(announce=true){
   seq++;pages=[];ready=false;loading=false;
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
 window.FinSightUpload={active:()=>ready,evidence,pageUrl:p=>url?url+"#page="+p:null,reset};
})();