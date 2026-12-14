import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.mjs';

const base='https://senior-finsight-dev.example.workers.dev';
const allowAllLimiter={limit:async()=>({success:true})};
const env={AI_ENABLED:'false',ASSETS:{fetch:async request=>new Response('asset '+new URL(request.url).pathname,{status:200})}};
async function get(route,environment=env){return worker.fetch(new Request(base+route),environment);}
async function post(route,data,{origin=base,environment=env}={}){
 const request=new Request(base+route,{method:'POST',headers:{'Content-Type':'application/json','Origin':origin},body:JSON.stringify(data)});
 return worker.fetch(request,environment);
}
test('Worker frontend requests use Cloudflare static assets binding',async()=>{
 const r=await get('/');assert.equal(r.status,200);assert.equal(await r.text(),'asset /');
});
test('Worker keyless status returns ready with AI off',async()=>{
 const r=await get('/api/status');const d=await r.json();assert.equal(r.status,200);assert.equal(d.mode,'guided-sample');
});
test('Worker keyless is safe even with configured provider secrets',async()=>{
 const r=await get('/api/status',{...env,LLM_BASE_URL:'https://example.org/v1',LLM_MODEL:'safe-example',LLM_API_KEY:'test-not-a-key'});
 assert.equal((await r.json()).mode,'guided-sample');
});
test('Worker returns doc list from shared source',async()=>{
 const r=await get('/api/documents');const d=await r.json();assert.equal(r.status,200);assert.equal(d.length,3);
 assert.ok(d.find(x=>x.id==='health').clauses.some(c=>c.id==='HI-02'));
});
test('Worker correction for courtesy and off-topic questions',async()=>{
 for(const [question,phase] of [['No, thank you','courtesy'],['What is the weather in Chennai?','out-of-scope']]){
  const r=await post('/api/chat',{documentId:'health',question});const d=await r.json();
  assert.equal(r.status,200);assert.equal(d.phase,phase);assert.deepEqual(d.refs,[]);
 }
});
test('Worker returns audited room-rent example',async()=>{
 const r=await post('/api/chat',{documentId:'health',question:'My room costs ₹7,000 a day. What is the difference?'});
 const d=await r.json();assert.equal(r.status,200);assert.equal(d.mode,'verified-calculation');assert.match(d.text,/₹2,000/);
});
test('Worker recap excludes polite acknowledgments and weather',async()=>{
 const r=await post('/api/recap',{documentId:'health',discussion:[
  {question:'My room costs 7000 a day',refs:['HI-02'],phase:'calculation'},
  {question:'No thank you',refs:[],phase:'courtesy'},
  {question:'What is weather in Chennai',refs:[],phase:'out-of-scope'}
 ]});const d=await r.json();assert.equal(r.status,200);assert.equal(d.unanswered,0);assert.match(d.spoken,/₹2,000/);
});
test('Worker rejects cross-origin JSON posts',async()=>{
 const r=await post('/api/chat',{documentId:'health',question:'room rent?'},{origin:'https://malicious.example'});
 assert.equal(r.status,403);
});
test('Worker rejects malformed JSON and non-JSON uploads',async()=>{
 let r=await worker.fetch(new Request(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:'{bad json'}),env);
 assert.equal(r.status,400);
 r=await worker.fetch(new Request(base+'/api/chat',{method:'POST',headers:{'Content-Type':'text/plain'},body:'hello'}),env);
 assert.equal(r.status,415);
});
test('Worker rejects requests that exceed the JSON body ceiling',async()=>{
 const r=await post('/api/chat',{documentId:'health',question:'x'.repeat(16100)});
 assert.equal(r.status,413);
});
test('Unknown Worker API endpoint returns 404',async()=>{
 const r=await get('/api/unknown');assert.equal(r.status,404);
});

test('Worker can use a configured AI provider when explicitly enabled',async()=>{
  const http=await import('node:http');
  let requests=0;
  const server=http.createServer(async (request,response)=>{
    requests++;
    assert.equal(request.url,'/v1/chat/completions');
    response.writeHead(200,{'Content-Type':'application/json'});
    response.end(JSON.stringify({choices:[{message:{content:JSON.stringify({
      explanation:'Room rent is limited to ₹5,000 daily under this sample policy.',cited_ids:['HI-02']
    })}}]}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const modelEnv={...env,AI_VISITOR_LIMITER:allowAllLimiter,AI_GLOBAL_LIMITER:allowAllLimiter,AI_ENABLED:'true',LLM_BASE_URL:`http://127.0.0.1:${server.address().port}/v1`,LLM_MODEL:'mock',LLM_API_KEY:'fake-for-test'};
    const r=await post('/api/chat',{documentId:'health',question:'Explain the daily room rent limit in simple words'},{environment:modelEnv});
    const answer=await r.json();assert.equal(r.status,200);assert.equal(answer.mode,'ai');assert.deepEqual(answer.citations,['HI-02']);
    assert.equal(requests,1);
  } finally {await new Promise(resolve=>server.close(resolve));}
});

test('Worker simplification uses last cited policy clause and recap excludes generic followup',async()=>{
 const history={lastAnswer:'Room rent has a limit of ₹5,000.',lastCitations:['HI-02']};
 const r=await post('/api/chat',{documentId:'health',question:'Can you simplify your answer?',history});
 const ans=await r.json();
 assert.equal(ans.phase,'simplified');
 assert.deepEqual(ans.refs.map(x=>x.id),['HI-02']);
 assert.match(ans.text,/5,000/);
 const final=await post('/api/recap',{documentId:'health',discussion:[
   {question:'What is the room-rent limit?',refs:['HI-02'],phase:'explanation'},
   {question:'Can you simplify your answer?',refs:[],phase:'unknown'}
 ]});
 const recap=await final.json();
 assert.equal(recap.unanswered,0);
 assert.doesNotMatch(recap.spoken,/simplify your answer/i);
});


test('Worker natural spoken clarification uses source and does not create a missing question',async()=>{
 const history={lastAnswer:'Room rent is limited to ₹5,000 per day.',lastCitations:['HI-02']};
 const question='Can you please explain this a bit? In an easier manner?';
 const r=await post('/api/chat',{documentId:'health',question,history});
 const d=await r.json();
 assert.equal(r.status,200);
 assert.equal(d.phase,'simplified');
 assert.deepEqual(d.citations,['HI-02']);
 assert.equal(d.timing.intentCalls,0);
 const recap=await post('/api/recap',{documentId:'health',discussion:[
  {question:'What is the room rent limit?',refs:['HI-02'],phase:'explanation'},
  {question,refs:[],phase:'unknown'}
 ]});
 const data=await recap.json();
 assert.equal(data.unanswered,0);
 assert.doesNotMatch(data.spoken,/easier manner/i);
});


test('AI enabled without both rate limit bindings fails closed',async()=>{
  const r=await post('/api/chat',{documentId:'health',question:'Explain room rent'}, {environment:{...env,AI_ENABLED:'true',LLM_BASE_URL:'https://example.com/v1',LLM_MODEL:'sample'}});
  assert.equal(r.status,503);
});
test('AI blocked by visitor throttle never calls upstream',async()=>{
  let globalCalls=0;
  const guarded={...env,AI_ENABLED:'true',AI_VISITOR_LIMITER:{limit:async()=>({success:false})},AI_GLOBAL_LIMITER:{limit:async()=>{globalCalls++;return {success:true};}}};
  const r=await post('/api/chat',{documentId:'health',question:'Explain room rent'}, {environment:guarded});
  assert.equal(r.status,429);assert.equal(globalCalls,0);
});
test('AI blocked by overall throttle yields polite 429',async()=>{
  const guarded={...env,AI_ENABLED:'true',AI_VISITOR_LIMITER:allowAllLimiter,AI_GLOBAL_LIMITER:{limit:async()=>({success:false})}};
  const r=await post('/api/chat',{documentId:'health',question:'Explain room rent'}, {environment:guarded});
  assert.equal(r.status,429);assert.match((await r.json()).error,/busy/i);
});
test('Limiter errors fail closed, while keyless sample remains usable',async()=>{
  const guarded={...env,AI_ENABLED:'true',AI_VISITOR_LIMITER:{limit:async()=>{throw Error('unavailable')}},AI_GLOBAL_LIMITER:allowAllLimiter};
  const blocked=await post('/api/chat',{documentId:'health',question:'Explain room rent'}, {environment:guarded});
  assert.equal(blocked.status,503);
  const safe=await post('/api/chat',{documentId:'health',question:'Explain room rent'});
  assert.equal(safe.status,200);
});

test('Worker accepts bounded multi-page document summaries above normal 16 KB ceiling',async()=>{
 const ten=Array.from({length:10},(_,i)=>({id:'P'+(i+1),page:i+1,heading:'Page '+(i+1),
  text:'Real policy wording with exclusion and waiting period conditions. '+('Inpatient expense criteria and supporting evidence. ').repeat(30)}));
 const body={question:'Summarise the entire document',evidence:ten};
 assert.ok(JSON.stringify(body).length>16000);
 const r=await post('/api/document-chat',body);
 assert.equal(r.status,200);
 const d=await r.json();
 assert.equal(d.mode,'document');
});
test('Worker still rejects oversized non-document requests',async()=>{
 const r=await post('/api/recap',{documentId:'health',discussion:[{question:'x'.repeat(17000),refs:[]}]});
 assert.equal(r.status,413);
});
