'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { metaFollowupKind }=require('../server/conversation');
const { documents, explain }=require('../server/reasoning');
const { handleApi }=require('../server/api-core');
const { createRecap }=require('../server/recap');
const prior = {lastAnswer:'The limit is INR 5,000 per day, with other conditions.',lastCitations:['HI-02']};

test('recognises natural deictic requests to simplify an earlier explanation',()=>{
  for (const q of ['Can you simplify your answer?', 'Please explain that in simpler words.',
    'What does that mean?', 'I didn’t understand; can you explain that again?',
    'Can you rephrase your answer?'])
    assert.equal(metaFollowupKind(q),'simplify',q);
});

test('repetition is distinguished from rephrasing',()=>{
  for (const q of ['Can you repeat that?','Could you say that again?','Repeat your answer please'])
    assert.equal(metaFollowupKind(q),'repeat',q);
});

test('a substantive policy question is NOT mistaken for generic followup',()=>{
  for (const q of ['Can you explain the waiting period?',
     'Please simplify the waiting period clause.',
     'What about knee replacement surgery?',
     'Thanks, but could you explain the exclusion?'])
    assert.equal(metaFollowupKind(q),null,q);
});

test('simplify reuses source clause HI-02 and never invents coverage',()=>{
  const ans=explain(documents.health,'Can you simplify your answer?',prior);
  assert.equal(ans.phase,'simplified');
  assert.deepEqual(ans.citations,['HI-02']);
  assert.match(ans.text,/5,000/);
  assert.doesNotMatch(ans.text,/all hospital bills are covered/);
});

test('simplify without prior explanation offers help rather than insurer referral',()=>{
  const ans=explain(documents.health,'Can you simplify your answer?',{});
  assert.equal(ans.phase,'help');assert.deepEqual(ans.citations,[]);
  assert.doesNotMatch(ans.text,/issuer|insurer|couldn.t find/i);
});

test('repeat uses previous response and source without another model call',async()=>{
  const r=await handleApi('POST','/api/chat',{documentId:'health',question:'Could you say that again?',history:prior},{LLM_BASE_URL:'',LLM_MODEL:''});
  assert.equal(r.status,200);assert.equal(r.data.phase,'repeated');
  assert.equal(r.data.text,prior.lastAnswer);assert.deepEqual(r.data.citations,['HI-02']);
});

test('keyless HTTP core maps simplified question to previous evidence',async()=>{
  const r=await handleApi('POST','/api/chat',{documentId:'health',question:'Could you simplify your answer please?',history:prior},{LLM_BASE_URL:'',LLM_MODEL:''});
  assert.equal(r.status,200);assert.equal(r.data.phase,'simplified');
  assert.deepEqual(r.data.refs.map(x=>x.id),['HI-02']);
  assert.match(r.data.text,/5,000/);
});

test('recap ignores generic followup even if previous client incorrectly marked unknown',()=>{
  const recap=createRecap(documents.health,[
    {question:'What is my room rent limit?',refs:['HI-02'],phase:'explanation'},
    {question:'Can you simplify your answer?',refs:[],phase:'unknown'},
    {question:'Will knee replacement surgery be covered?',refs:[],phase:'unknown'},
    {question:'Thank you very much',refs:[],phase:'courtesy'}
  ]);
  assert.equal(recap.highlights.length,1);
  assert.equal(recap.unanswered,1);
  assert.match(recap.missing,/knee replacement/);
  assert.doesNotMatch(JSON.stringify(recap),/simplify your answer|thank you very much/i);
});

test('recap ignores repeat even if previous client incorrectly marked unknown',()=>{
  const recap=createRecap(documents.health,[
    {question:'Could you say that again?',refs:[],phase:'unknown'}
  ]);
  assert.equal(recap.unanswered,0);
});

test('frontend label recognises local and AI conversation modes',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
  assert.match(source,/\['conversation','intent-ai'\]\.includes\(result\.mode\)/);
  assert.match(source,/Conversational reply · No policy lookup needed/);
});
