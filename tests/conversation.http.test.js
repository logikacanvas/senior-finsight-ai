'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {server}=require('../server/server');
async function withServer(fn){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try {return await fn(`http://127.0.0.1:${server.address().port}`);}
 finally {await new Promise(resolve=>server.close(resolve));}
}
async function post(origin,path,data){
 const r=await fetch(origin+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
 assert.equal(r.status,200);
 return r.json();
}
test('API courtesy does not call AI or add an evidence clause',async()=>withServer(async origin=>{
 const q=await post(origin,'/api/chat',{documentId:'health',question:'No, thank you',history:{lastCitations:['HI-02'],lastAnswer:'Room rent up to 5000'}});
 assert.equal(q.phase,'courtesy');assert.deepEqual(q.citations,[]);assert.deepEqual(q.refs,[]);
 assert.doesNotMatch(q.text,/issuer|couldn't find|unknown/i);
}));
test('HTTP end-to-end recap excludes courtesy and off topic',async()=>withServer(async origin=>{
 const question=await post(origin,'/api/chat',{documentId:'health',question:'My room rent is 7000 rupees a day'});
 assert.equal(question.phase,'calculation');assert.match(question.text,/₹2,000/);
 const off=await post(origin,'/api/chat',{documentId:'health',question:'What is the weather in Chennai?'});
 assert.equal(off.phase,'out-of-scope');
 const r=await post(origin,'/api/recap',{documentId:'health',discussion:[
   {question:'My room rent is 7000 rupees a day',refs:question.citations,phase:question.phase},
   {question:'Thank you',refs:[],phase:'courtesy'},
   {question:'What is the weather in Chennai?',refs:[],phase:off.phase},
   {question:'Will my knee replacement surgery be covered?',refs:[],phase:'unknown'}
 ]});
 assert.match(r.spoken,/₹2,000/);assert.match(r.spoken,/knee replacement/i);
 assert.doesNotMatch(r.spoken,/Thank you|weather in Chennai/i);
 assert.equal(r.unanswered,1);
}));
