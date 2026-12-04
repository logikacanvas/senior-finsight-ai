"use strict";
const test=require('node:test');
const assert=require('node:assert/strict');
const {createRecap}=require('../server/recap');
const {documents,explain}=require('../server/reasoning');
test('health recap provides actionable meaning, not mere clause counts',()=>{
  const r=createRecap(documents.health,[{refs:['HI-02']},{refs:['HI-01','HI-05']}]);
  assert.equal(r.highlights.length,3);
  assert.match(r.spoken,/₹5,000 per day/);
  assert.match(r.spoken,/not every bill is automatically covered/i);
  assert.doesNotMatch(r.spoken,/HI-02|3 questions|clauses HI/);
  assert.equal(r.highlights[0].clauseId,'HI-02');
});
test('unknown conversation never invents a takeaway',()=>{
 const r=createRecap(documents.health,[{refs:[]},{refs:['OTHER']}]);
 assert.equal(r.highlights.length,0);
 assert.match(r.spoken,/did not confirm any policy terms/i);
 assert.match(r.spoken,/Some questions were not answered/);
});
test('deduplicate and ignore foreign citations',()=>{
 const r=createRecap(documents.motor,[{refs:['MI-02','HI-02']},{refs:['MI-02']}]);
 assert.equal(r.highlights.length,1);
 assert.match(r.spoken,/₹1,000/);
 assert.doesNotMatch(r.spoken,/₹5,000/);
});
test('investment recap retains loss-risk caveat',()=>{
 const r=createRecap(documents.investment,[{refs:['IN-01','IN-02']}]);
 assert.match(r.spoken,/not guaranteed/i);
 assert.match(r.spoken,/12 months/);
});
test('contextual simpler request retains source',()=>{
 const r=explain(documents.health,'Can you explain that in simpler words?',{lastAnswer:'Earlier answer',lastCitations:['HI-02']});
 assert.deepEqual(r.citations,['HI-02']);
 assert.match(r.text,/₹5,000/);
});

test('unanswered procedure appears in recap without invented coverage',()=>{
  const r=createRecap(documents.health,[
    {question:'What is the room rent limit?',refs:['HI-02']},
    {question:'Will my policy cover a knee replacement surgery?',refs:[]}
  ]);
  assert.equal(r.unanswered,1);
  assert.ok(r.unansweredQuestions[0].includes('knee replacement surgery'));
  assert.match(r.spoken,/knee replacement surgery/i);
  assert.match(r.spoken,/could not confirm/i);
  assert.doesNotMatch(r.spoken,/knee replacement surgery is covered/i);
});

test('unrelated weather and date questions stay out of recap and insurer referrals',()=>{
 const r=createRecap(documents.health,[
   {question:'What is my room rent limit?',refs:['HI-02']},
   {question:'What is the weather today in Chennai?',refs:[],phase:'out-of-scope'},
   {question:'What time is it now?',refs:[]}
 ]);
 assert.equal(r.unanswered,0);
 assert.doesNotMatch(r.spoken,/weather|time now|check with your insurer/i);
 assert.match(r.spoken,/₹5,000/);
});

test('spoken recap retains exact numerical difference when that was discussed',()=>{
 const r=createRecap(documents.health,[{refs:['HI-02'],phase:'calculation',question:'My room rent is 7000 rupees per day'}]);
 assert.match(r.spoken,/₹7,000/);assert.match(r.spoken,/₹5,000/);assert.match(r.spoken,/₹2,000/);
 assert.doesNotMatch(r.spoken,/₹3,000/);
});
test('off-topic date and time is not referred to an insurer',()=>{
 const r=createRecap(documents.health,[{refs:[],question:'What is the date and time today?',phase:'out-of-scope'},{refs:['HI-02'],question:'Room rent limit?'}]);
 assert.equal(r.unanswered,0);assert.doesNotMatch(r.spoken,/date and time/);
});
