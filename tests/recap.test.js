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
