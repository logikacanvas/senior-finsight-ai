"use strict";
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {documents}=require('../server/documents');

// Isolated OpenAI-compatible test server. No external API calls, no real keys.
test('real-model adapter receives policy evidence, safe arithmetic, and follow-up context',async()=>{
  let captured;
  const mock=http.createServer(async(req,res)=>{
    let body='';for await(const chunk of req)body+=chunk;
    captured={path:req.url,body:JSON.parse(body)};
    res.writeHead(200,{'content-type':'application/json'});
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({
      explanation:'At ₹7,000 per day, the room-rent limit is ₹5,000 per day; the excess ₹2,000 is not covered as room rent.',
      cited_ids:['HI-02']
    })}}]}));
  });
  await new Promise(resolve=>mock.listen(0,'127.0.0.1',resolve));
  process.env.LLM_BASE_URL=`http://127.0.0.1:${mock.address().port}/v1`;
  process.env.LLM_MODEL='sample-test-model';
  process.env.LLM_API_KEY='not-a-real-key';
  try {
    const {aiExplanation}=require('../server/llm');
    const r=await aiExplanation(documents.health,'Room rent ₹7,000?', [documents.health.clauses[1]],{lastAnswer:'Earlier room rent discussion',lastCitations:['HI-02']},{verifiedCalculation:{charge:7000,cap:5000,eligible:5000,excess:2000}});
    assert.equal(r.mode,'ai');
    assert.deepEqual(r.citations,['HI-02']);
    assert.equal(captured.path,'/v1/chat/completions');
    assert.ok(captured.body.max_tokens>=500);
    assert.match(captured.body.messages[0].content,/HI-02/);
    assert.match(captured.body.messages[1].content,/excess not covered as room rent INR 2000/);
    assert.match(captured.body.messages[1].content,/Earlier room rent discussion/);
  } finally {
    await new Promise(resolve=>mock.close(resolve));
  }
});
