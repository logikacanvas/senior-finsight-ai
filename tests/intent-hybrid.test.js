'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {conversationalIntent,hasQuestionOrRequest}=require('../server/conversation');
const {handleApi}=require('../server/api-core');
const {classifyConversationalIntent}=require('../server/llm');
const {createRecap}=require('../server/recap');
const {documents}=require('../server/reasoning');

const examples=[
  "That's awesome, thank you!!",
  'Great! Excellent, Thanks',
  "That's brilliant, much appreciated.",
  'Amazing, thanks so much!',
  'Thank you for explaining the room rent limit.',
  'Thanks for clarifying the waiting period.'
];
test('compositional gratitude responds locally without AI or policy source lookup',()=>{
  for(const q of examples) {
    const r=conversationalIntent(q);
    assert.equal(r?.phase,'courtesy',q);
    assert.doesNotMatch(r.text,/issuer|not found|cannot confirm/i,q);
  }
});
test('substantive questions always bypass courtesy-only routing',()=>{
  for(const q of [
    'Great! Can you explain waiting periods?',
    'Thanks, but could you explain the room-rent exclusion?',
    "That's awesome, but what about my hospital bills?",
    'Thanks for explaining room rent, can I ask about surgery?',
    'Thanks what about waiting periods',
    'Great, will I be covered for surgery?'
  ]) {
    assert.equal(conversationalIntent(q),null,q);
    assert.equal(hasQuestionOrRequest(q),true,q);
  }
});
function makeProvider(reply){
  let count=0;let captured=[];
  const server=http.createServer(async(req,res)=>{
    count++;
    let body='';for await(const c of req)body+=c;
    captured.push(JSON.parse(body));
    res.writeHead(typeof reply==='number'?reply:200,{'Content-Type':'application/json'});
    res.end(typeof reply==='number'?'{}':JSON.stringify({choices:[{message:{content:reply}}]}));
  });
  return {server,get count(){return count;},get captured(){return captured;}};
}
async function withProvider(reply,fn){
  const mock=makeProvider(reply);
  await new Promise(resolve=>mock.server.listen(0,'127.0.0.1',resolve));
  try {
    const config={LLM_BASE_URL:`http://127.0.0.1:${mock.server.address().port}/v1`,LLM_MODEL:'fake',LLM_API_KEY:'not-a-real-key'};
    await fn(config,mock);
  } finally {await new Promise(resolve=>mock.server.close(resolve));}
}
test('ambiguous compliment uses intent-only Gemini call, not a document explanation',async()=>{
  await withProvider('{"intent":"courtesy"}',async(config,mock)=>{
    const r=await handleApi('POST','/api/chat',{documentId:'health',question:'You were really helpful today'},config);
    assert.equal(r.status,200);
    assert.equal(r.data.phase,'courtesy');
    assert.equal(r.data.mode,'intent-ai');
    assert.deepEqual(r.data.citations,[]);assert.deepEqual(r.data.refs,[]);
    assert.equal(mock.count,1);
    const messages=mock.captured[0].messages;
    assert.match(messages[0].content,/Classify the INTENT/);
    assert.doesNotMatch(messages[0].content,/HI-02|Room rent is covered/);
    assert.doesNotMatch(r.data.text,/insurer|not found/i);
    const recap=createRecap(documents.health,[{question:'You were really helpful today',phase:r.data.phase,refs:[]}]);
    assert.equal(recap.unanswered,0);
  });
});
test('hybrid model can classify acknowledgements, without inventing clauses',async()=>{
  await withProvider('```json\n{"intent":"acknowledgement"}\n```',async(config,mock)=>{
    const r=await handleApi('POST','/api/chat',{documentId:'health',question:'This really put my mind at ease'},config);
    assert.equal(r.data.phase,'acknowledgement');assert.deepEqual(r.data.refs,[]);
    assert.equal(mock.count,1);
  });
});
test('LLM classifier rejects unsupported intent and safely falls back',async()=>{
  await withProvider('{"intent":"issue_refund_and_approve_claim"}',async(config)=>{
    const r=await handleApi('POST','/api/chat',{documentId:'health',question:'You were really helpful today'},config);
    assert.equal(r.data.phase,'help');assert.deepEqual(r.data.refs,[]);
    assert.doesNotMatch(r.data.text,/issuer|check with your insurer/i);
  });
});
test('provider 500 does not generate insurer referral from social turns',async()=>{
  await withProvider(500,async(config)=>{
    const r=await handleApi('POST','/api/chat',{documentId:'health',question:'You were really helpful today'},config);
    assert.equal(r.data.phase,'help');assert.deepEqual(r.data.refs,[]);
  });
});
test('without AI an unrecognized short compliment gets neutral clarification',async()=>{
  const r=await handleApi('POST','/api/chat',{documentId:'health',question:'You were really helpful today'}, {},{allowAI:false});
  assert.equal(r.data.phase,'help');assert.deepEqual(r.data.refs,[]);
});
test('mixed gratitude and question is never sent to the intent classifier',async()=>{
  await withProvider('{"intent":"courtesy"}',async(config,mock)=>{
    const q='Thanks, but could you explain the room rent limit?';
    const r=await handleApi('POST','/api/chat',{documentId:'health',question:q},config);
    assert.notEqual(r.data.phase,'courtesy');
    assert.ok(r.data.citations.includes('HI-02'),JSON.stringify(r.data));
    assert.equal(mock.count,1); // The call is for policy explanation, not intent classification.
    assert.match(mock.captured[0].messages[0].content,/HI-02/);
  });
});
test('a named medical procedure still abstains without an AI intent call',async()=>{
  await withProvider('{"intent":"courtesy"}',async(config,mock)=>{
    const r=await handleApi('POST','/api/chat',{documentId:'health',question:'Is knee replacement surgery covered?'},config);
    assert.equal(r.data.phase,'unknown');assert.deepEqual(r.data.citations,[]);
    assert.equal(mock.count,0);
  });
});
test('no unnecessary provider call for obvious gratitude',async()=>{
  await withProvider('{"intent":"courtesy"}',async(config,mock)=>{
    const r=await handleApi('POST','/api/chat',{documentId:'health',question:"That's awesome, thank you!!"},config);
    assert.equal(r.data.phase,'courtesy');assert.equal(mock.count,0);
  });
});
test('contextual praise mentioning the policy is not treated as a new policy question',async()=>{
  await withProvider('{"intent":"courtesy"}',async(config,mock)=>{
    const r=await handleApi('POST','/api/chat',{
      documentId:'health',question:'Your explanation of the waiting period was excellent'
    },config);
    assert.equal(r.data.phase,'courtesy');assert.deepEqual(r.data.refs,[]);
    assert.equal(mock.count,1);
    assert.match(mock.captured[0].messages[0].content,/Classify the INTENT/);
  });
});
test('an ambiguous classifier failure does not erase a policy-grounded reply',async()=>{
  await withProvider(500,async(config)=>{
    const r=await handleApi('POST','/api/chat',{
      documentId:'health',question:'Your explanation of the waiting period was excellent'
    },config);
    assert.notEqual(r.data.phase,'courtesy');
    assert.ok(r.data.citations.length>0);
  });
});
