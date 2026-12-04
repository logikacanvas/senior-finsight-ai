'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { metaFollowupKind } = require('../server/conversation');
const { handleApi } = require('../server/api-core');
const { createRecap } = require('../server/recap');
const { documents } = require('../server/documents');
const history = {lastAnswer:'This example allows INR 5,000 per day for room rent.',lastCitations:['HI-02']};
const sayMore = 'Can you please explain this a bit? In an easier manner?';

const naturalFollowups = [
  'Can you please explain this a bit? In an easier manner?',
  'Could you explain this in plain language?',
  'Explain this a little more, please.',
  'Can you simplify the answer?',
  'Could you make that easier to understand?',
  'Please break that down for me',
  "I didn't understand that. Could you clarify it?",
  'Can you rephrase what you said?',
  'Can you explain it again?',
  'Please say that in simpler terms'
];
test('spoken natural follow-ups route back to previous evidence instead of an unknown question', async () => {
  for (const question of naturalFollowups) {
    assert.equal(metaFollowupKind(question),'simplify',question);
    const r=await handleApi('POST','/api/chat',{documentId:'health',question,history},{}, {allowAI:false});
    assert.equal(r.status,200,question);
    assert.equal(r.data.phase,'simplified',question);
    assert.deepEqual(r.data.citations,['HI-02'],question);
    assert.match(r.data.text,/5,000/,question);
    assert.deepEqual(r.data.refs.map(c=>c.id),['HI-02'],question);
    assert.deepEqual(r.data.timing.intentCalls,0,question);
    assert.deepEqual(r.data.timing.explanationCalls,0,question);
  }
});

test('document-specific question is never transformed into a previous-room-rent clarification', async () => {
  for (const q of ['Could you explain the waiting period?', 'Please simplify the exclusions.', 'Is surgery covered?']) {
    assert.equal(metaFollowupKind(q),null,q);
    const r=await handleApi('POST','/api/chat',{documentId:'health',question:q,history},{}, {allowAI:false});
    assert.notEqual(r.data.phase,'simplified',q);
  }
});

test('natural follow-ups without earlier evidence offer help and stay out of recap', async () => {
  const r=await handleApi('POST','/api/chat',{documentId:'health',question:sayMore},{}, {allowAI:false});
  assert.equal(r.data.phase,'help');
  assert.deepEqual(r.data.citations,[]);
  const recap=createRecap(documents.health,[
    {question:'What is the room-rent limit?',refs:['HI-02'],phase:'explanation'},
    {question:sayMore,refs:[],phase:'unknown'},
    {question:'Can you rephrase what you said?',refs:['HI-02'],phase:'simplified'},
    {question:'Is knee replacement surgery covered?',refs:[],phase:'unknown'}
  ]);
  assert.equal(recap.unanswered,1);
  assert.match(recap.missing,/knee replacement/i);
  assert.doesNotMatch(recap.missing,/explain this|rephrase/i);
});

async function withMock(fn) {
  let calls=[];
  const srv=http.createServer(async(req,res)=>{
    let raw='';for await(const chunk of req)raw+=chunk;
    const body=JSON.parse(raw);calls.push(body);
    const isIntent=body.messages[0].content.includes('Classify the INTENT');
    const content=isIntent ? '{"intent":"followup"}' : JSON.stringify({explanation:'For room rent, the example covers up to INR 5,000 per day. You would pay rent above this limit.', cited_ids:['HI-02']});
    res.writeHead(200, {'Content-Type':'application/json'});
    res.end(JSON.stringify({choices:[{message:{content}}]}));
  });
  await new Promise(resolve=>srv.listen(0,'127.0.0.1',resolve));
  try {
    const config={LLM_BASE_URL:`http://127.0.0.1:${srv.address().port}/v1`,LLM_MODEL:'mock-model',LLM_API_KEY:'dummy-test-not-a-secret'};
    await fn(config,()=>calls);
  } finally {await new Promise(resolve=>srv.close(resolve));}
}

test('obvious rephrasing invokes one grounded AI call and no intent-classification call',async()=>{
  await withMock(async(config,getCalls)=>{
    const result=await handleApi('POST','/api/chat',{documentId:'health',question:sayMore,history},config);
    assert.equal(result.data.phase,'simplified');
    assert.equal(result.data.mode,'ai');
    assert.deepEqual(result.data.citations,['HI-02']);
    assert.equal(result.data.timing.intentCalls,0);
    assert.equal(result.data.timing.explanationCalls,1);
    assert.equal(getCalls().length,1);
    assert.match(getCalls()[0].messages[0].content,/HI-02/);
    assert.match(getCalls()[0].messages[1].content,/Previous answer for context only/);
  });
});

test('ambiguous referential question uses model intent and same verified prior evidence',async()=>{
  await withMock(async(config,getCalls)=>{
    const result=await handleApi('POST','/api/chat',{documentId:'health',question:'Why is that important?',history},config);
    assert.equal(result.data.phase,'simplified');
    assert.deepEqual(result.data.citations,['HI-02']);
    assert.equal(result.data.timing.intentCalls,1);
    assert.equal(result.data.timing.explanationCalls,1);
    assert.equal(getCalls().length,2);
    assert.match(getCalls()[0].messages[0].content,/Classify the INTENT/);
    assert.match(getCalls()[1].messages[0].content,/HI-02/);
    assert.ok(result.data.timing.totalMs>=0);
  });
});

test('client preserves last sourced explanation across unsupported questions',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
 assert.match(source,/if \(cited\.length && !\['unknown', 'repeated'\]\.includes\(result\.phase\)\)/);
 assert.match(source,/console\.debug\('FinSight response timing \(ms\)'/);
});
