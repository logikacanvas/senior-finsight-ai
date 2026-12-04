"use strict";
const assert=require('node:assert/strict');
const test=require('node:test');
const {server}=require('../server/server');
let address;
test.before(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));address='http://127.0.0.1:'+server.address().port;});
test.after(async()=>{await new Promise(resolve=>server.close(resolve));});
test('service starts with no keys',async()=>{const r=await fetch(address+'/api/status');const x=await r.json();assert.equal(r.status,200);assert.equal(x.mode,'guided-sample');});
test('real document evidence is returned',async()=>{const r=await fetch(address+'/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({documentId:'health',question:'Does every hospital bill get covered?'})});const x=await r.json();assert.equal(r.status,200);assert.equal(x.phase,'clarification');assert.ok(x.refs.some(v=>v.id==='HI-02' && v.text.includes('5,000')));});
test('invalid document refused',async()=>{const r=await fetch(address+'/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({documentId:'nonexistent',question:'Policy?'})});assert.equal(r.status,400);});

test('recap endpoint returns supported spoken conclusions',async()=>{
 const r=await fetch(address+'/api/recap',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({documentId:'health',discussion:[{refs:['HI-02']},{refs:[]}]})});
 const x=await r.json();
 assert.equal(r.status,200);
 assert.match(x.spoken,/₹5,000/);
 assert.equal(x.highlights[0].clauseId,'HI-02');
 assert.equal(x.unanswered,1);
});

test('specific surgical question abstains in real chat endpoint',async()=>{
 const r=await fetch(address+'/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({documentId:'health',question:'Will my policy cover a knee replacement surgery?'})});
 const x=await r.json();
 assert.equal(r.status,200);assert.equal(x.phase,'unknown');
 assert.deepEqual(x.refs,[]);assert.match(x.text,/knee replacement surgery/i);
});
test('recap returns unconfirmed procedure question',async()=>{
 const r=await fetch(address+'/api/recap',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({documentId:'health',discussion:[{question:'What is the room rent limit?',refs:['HI-02']},{question:'Will my policy cover a knee replacement surgery?',refs:[]}]})});
 const x=await r.json();assert.equal(r.status,200);
 assert.match(x.spoken,/knee replacement surgery/i);
 assert.equal(x.unanswered,1);
});

test('room rent numerical comparison returns audited figures with correct citation',async()=>{
 const r=await fetch(address+'/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({documentId:'health',question:'Room rent is 7000 rupees per day. How much more than the limit?'})});
 const x=await r.json();assert.equal(r.status,200);assert.equal(x.mode,'verified-calculation');
 assert.match(x.text,/₹2,000/);assert.ok(x.refs.some(v=>v.id==='HI-02'));
});
test('unrelated weather never becomes policy clause evidence',async()=>{
 const r=await fetch(address+'/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({documentId:'health',question:'What is the weather today in Chennai?'})});
 const x=await r.json();assert.equal(x.phase,'out-of-scope');assert.deepEqual(x.refs,[]);
});
