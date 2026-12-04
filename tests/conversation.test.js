'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {conversationalIntent}=require('../server/conversation');
const {documents,explain}=require('../server/reasoning');
const {createRecap}=require('../server/recap');
const greetings=['Hello','Hi','Good morning','what can you do?'];
const courtesies=['Thank you','Thanks!','No, thank you.','No thanks','Thank you for your help','Thank you so much','No thanks, I am good'];
const acknowledgements=['Okay','Got it','I understand','Great','Yes'];
const closings=['No','No more questions','That is all','Goodbye','Bye','I am done'];
for (const [label,inputs,phase] of [['greeting',greetings,null],['thanks',courtesies,'courtesy'],['ack',acknowledgements,'acknowledgement'],['close',closings,'closing']]) {
  test(`${label} is conversational, not an unknown policy fact`,()=>{
    for(const q of inputs) {
      const r=explain(documents.health,q);
      assert.deepEqual(r.citations,[],q);
      assert.ok(!['unknown','explanation','calculation'].includes(r.phase),q);
      assert.doesNotMatch(r.text,/issuer|can't find|couldn't find|check with your insurer/i,q);
      if(phase) assert.equal(r.phase,phase,q);
    }
  });
}
test('isolated courtesy does not consume the last source citation',()=>{
  const r=explain(documents.health,'No thank you',{lastCitations:['HI-02']});
  assert.equal(r.phase,'courtesy');assert.deepEqual(r.citations,[]);
});
test('politeness within a substantive question is not mistaken for courtesy',()=>{
  for(const q of ['Thanks, what is the room rent limit?', 'Hello, does my hospital room rent have a limit?', 'Please explain the hospital bill waiting period']){
    assert.equal(conversationalIntent(q),null,q);
  }
});
test('recap excludes small talk even when old clients omit the phase',()=>{
  const discussion=[
    {question:'What is the room rent limit?',refs:['HI-02']},
    {question:'Thank you',refs:[]},
    {question:'No thanks',refs:[]},
    {question:'Goodbye',refs:[]},
    {question:'Yes',refs:[]},
    {question:'Will knee replacement surgery be covered?',refs:[],phase:'unknown'},
  ];
  const r=createRecap(documents.health,discussion);
  assert.equal(r.unanswered,1);assert.equal(r.highlights.length,1);
  assert.match(r.spoken,/knee replacement/i);
  assert.doesNotMatch(r.spoken,/Thank you|No thanks|Goodbye|“Yes”/i);
});
test('no policy discussion yields no erroneous insurer referral after small talk',()=>{
  const r=createRecap(documents.health,[{question:'Hello',refs:[]},{question:'Thank you',refs:[]},{question:'Goodbye',refs:[]}]);
  assert.equal(r.unanswered,0);assert.equal(r.highlights.length,0);
  assert.doesNotMatch(r.spoken,/check with your insurer/i);
});
