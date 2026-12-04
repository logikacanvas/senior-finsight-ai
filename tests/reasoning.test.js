"use strict";
const assert=require('node:assert/strict');
const test=require('node:test');
const {documents,relevantClauses,explain,isMisconception}=require('../server/reasoning');
test('all three fictional documents available',()=>assert.deepEqual(Object.keys(documents),['health','motor','investment']));
test('room-rent question retrieves the cap',()=>{const result=explain(documents.health,'What is the room rent per day?');assert.ok(result.citations.includes('HI-02'));assert.match(result.text,/5,000/);});
test('motor deductible question cites MI-02',()=>{const result=explain(documents.motor,'How much is the compulsory deductible?');assert.ok(result.citations.includes('MI-02'));});
test('lock-in question cites IN-02',()=>{const result=explain(documents.investment,'When can I withdraw my money after the lock in period?');assert.ok(result.citations.includes('IN-02'));});
test('misconception is gently corrected',()=>{const result=explain(documents.health,'So every hospital bill is covered');assert.equal(result.phase,'clarification');assert.ok(result.citations.includes('HI-02'));});
test('unknown question abstains',()=>{const result=explain(documents.health,'What is the capital of Greece?');assert.equal(result.phase,'out-of-scope');assert.equal(result.citations.length,0);});
test('document-only citations',()=>{for(const doc of Object.values(documents)){for(const query of ['fees and charges','room rent','is everything covered','can I withdraw','claim limitations']){const a=explain(doc,query);for(const id of a.citations) assert.ok(doc.clauses.find(c=>c.id===id));}}});

test('named surgery is not explained from generic hospital cover',()=>{
  const r=explain(documents.health,'Will my policy cover a knee replacement surgery?');
  assert.equal(r.phase,'unknown');
  assert.deepEqual(r.citations,[]);
  assert.match(r.text,/couldn't confirm.*knee replacement surgery/i);
});
test('named surgery with health and hospital terms still abstains',()=>{
  const r=explain(documents.health,'Does my health insurance cover hospital bills for knee replacement surgery?');
  assert.equal(r.phase,'unknown');
  assert.deepEqual(r.citations,[]);
});
test('specific cataract operation also abstains',()=>{
  const r=explain(documents.health,'Is cataract surgery covered?');
  assert.equal(r.phase,'unknown');
});
test('generic hospital question can still cite the actual policy',()=>{
  const r=explain(documents.health,'What are the general limits for hospitalisation?');
  assert.ok(r.citations.includes('HI-01'));
});
test('explicit cosmetic procedure exclusion remains answerable',()=>{
  const r=explain(documents.health,'Does the policy cover cosmetic procedures solely for appearance?');
  assert.ok(r.citations.includes('HI-04'));
});

test('health room charge above policy limit shows exact uncovered difference',()=>{
 const r=explain(documents.health,'The hospital charges ₹7,000 per day for room rent. What happens?');
 assert.equal(r.phase,'calculation');
 assert.deepEqual(r.citations,['HI-02']);
 assert.match(r.text,/₹7,000/);
 assert.match(r.text,/₹5,000/);
 assert.match(r.text,/₹2,000/);
 assert.match(r.text,/other hospital charges/i);
});
test('spoken amount seven thousand is understood',()=>{
 const r=explain(documents.health,'My room rent is seven thousand rupees per day');
 assert.equal(r.phase,'calculation');assert.match(r.text,/₹2,000/);
});
test('room rent below limit is not promised as an approved claim',()=>{
 const r=explain(documents.health,'Our room charge is 3,500 rupees per day');
 assert.equal(r.phase,'calculation');assert.match(r.text,/within/);assert.match(r.text,/other policy conditions/);
});
test('no new numbers are invented for a general rent limit question',()=>{
 const r=explain(documents.health,'What is the room rent limit?');
 assert.notEqual(r.phase,'calculation');assert.ok(r.citations.includes('HI-02'));
});
test('off-topic weather question is politely declined',()=>{
 const r=explain(documents.health,'How is the weather today in Chennai?');
 assert.equal(r.phase,'out-of-scope');assert.deepEqual(r.citations,[]);
});
test('date question is outside the insurance document',()=>{
 const r=explain(documents.health,'What is the time now?');
 assert.equal(r.phase,'out-of-scope');
});
