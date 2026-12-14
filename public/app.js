"use strict";
// Senior FinSight AI V7: health-insurance-focused, one-button conversation.
// One tap starts speech; another stops capture and submits immediately.
// Speech recognition may stop on its own. In that case, retain all captured words
// and allow the user to continue. Never silently submit a truncated question.
const el = id => document.getElementById(id);
const primary = el('primary-voice'), sendCaptured = el('send-captured');
const status = el('status'), selection = el('selection');
const question = el('question'), answer = el('answer');
const indicator = el('voice-indicator'), indicatorLabel = el('voice-label');
const sourcePanel = el('source-panel'), responseMode = el('response-mode');
const modeLabel = el('mode-label'), recap = el('recap');
const finish = el('finish');
const simplifyAction=el('simplify-answer'),replayAction=el('replay-answer'),replayRecap=el('replay-recap');
let spokenRecap='';
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const documents = {
  health: 'Health insurance',
  motor: 'Motor insurance',
  investment: 'Investment disclosure'
};
let selected = 'health';
let lastAnswer = '';
let lastCitations = [];
let discussion = [];
let lastSpeech = '';
let recognition = null;
let listening = false;
let starting = false;
let processing = false;
let submittingAfterStop = false;
let unexpectedEnd = false;
let speechError = '';
let sessionBaseText = '';
let finalText = '';
let interimText = '';
let sessionFinished = false;
let speakingSerial = 0;
let welcomePlayed = false;
let welcoming = false;

function tidy(text) { return String(text || '').replace(/\s+/g, ' ').trim(); }
function combineText(...parts) { return tidy(parts.filter(Boolean).join(' ')); }
function setStatus(text) { status.textContent = text; }

function showMic(isOn, isHearing = false) {
  indicator.hidden = !isOn;
  indicator.classList.toggle('is-hearing-speech', isOn && isHearing);
  indicatorLabel.textContent = isHearing
    ? 'Microphone on · Hearing your words'
    : 'Microphone on · Listening';
  question.readOnly = isOn;
}

function renderControls() {
  primary.classList.toggle('is-listening', listening || starting);
  primary.classList.toggle('is-busy', processing);
  primary.setAttribute('aria-pressed', String(listening || starting));
  sendCaptured.hidden = !(unexpectedEnd && question.value.trim() && !processing && !sessionFinished);
  finish.hidden = !discussion.length || sessionFinished;
  finish.disabled = !discussion.length || processing || listening || starting;
  simplifyAction.hidden = !lastAnswer || sessionFinished;
  replayAction.hidden = !lastAnswer || sessionFinished;
  simplifyAction.disabled = processing || listening || starting;
  replayAction.disabled = processing || listening || starting;
  if (sessionFinished) {
    primary.textContent = '🎙 Start a new conversation';
    primary.disabled = false;
    return;
  }
  if (processing || welcoming) {
    primary.textContent = welcoming ? 'Welcoming you…' : 'Checking your document…';
    primary.disabled = true;
  } else if (listening || starting) {
    primary.textContent = '■ Stop & Ask';
    primary.disabled = false;
  } else if (!selected) {
    primary.textContent = '🎙 Speak';
    primary.disabled = true;
  } else if (unexpectedEnd) {
    primary.textContent = '🎙 Continue speaking';
    primary.disabled = !Recognition;
  } else if (question.value.trim()) {
    primary.textContent = 'Ask question';
    primary.disabled = false;
  } else if (!Recognition) {
    primary.textContent = 'Type your question above';
    primary.disabled = true;
  } else {
    primary.textContent = '🎙 Speak';
    primary.disabled = false;
  }
}

function cancelAudio() {
  speakingSerial++;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
function speak(text, onDone = null) {
  if (!('speechSynthesis' in window)) {
    setStatus('You can read the response on screen.');
    if (onDone) onDone();
    return;
  }
  if (listening || starting) stopListening(false);
  cancelAudio();
  const serial = speakingSerial;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-IN';
  utterance.rate = 0.87;
  let finished = false;
  let watchdog = null;
  const finishSpeaking = () => {
    if (finished || serial !== speakingSerial) return;
    finished = true;
    if (watchdog) clearTimeout(watchdog);
    if (onDone) onDone();
  };
  utterance.onstart = () => { if (serial === speakingSerial) setStatus('Speaking'); };
  utterance.onend = () => { if (serial === speakingSerial) { setStatus('Ready for your next question'); finishSpeaking(); } };
  utterance.onerror = () => { if (serial === speakingSerial) { setStatus('Please read the explanation on screen'); finishSpeaking(); } };
  // Some mobile browsers fail to raise onend. Avoid trapping the user on Welcoming.
  if (onDone) watchdog = setTimeout(() => {
    if (!finished && serial === speakingSerial) {
      window.speechSynthesis.cancel();
      setStatus('Ready to listen');
      finishSpeaking();
    }
  }, 16000);
  lastSpeech = text;
  try { window.speechSynthesis.speak(utterance); }
  catch { setStatus('Audio unavailable. Continue by speaking or typing.'); finishSpeaking(); }
}

async function selectDocument(id, {announce = false} = {}) {
  if (listening || starting) stopListening(false);
  cancelAudio();
  selected = id;
  sessionFinished = false;
  lastAnswer = '';
  lastCitations = [];
  discussion = [];
  question.value = '';
  unexpectedEnd = false;
  sourcePanel.replaceChildren();
  responseMode.textContent = '';
  recap.textContent = '';
  answer.textContent = 'Opening your fictional sample policy…';
  selection.textContent = 'Selected: ' + documents[id];
  el('voice-help').textContent = 'Tap Speak to hear a short welcome. The microphone will open when it finishes.';
  setStatus('Loading document');
  renderControls();
  try {
    const r = await fetch('/api/documents');
    if (!r.ok) throw Error('Unable to load examples');
    const all = await r.json();
    const doc = all.find(item => item.id === id);
    if (!doc) throw Error('Document unavailable');
    answer.textContent = 'Your ' + doc.title + ' sample is ready. What would you like to understand?';
    responseMode.textContent = 'Answers will show supporting clauses from this fictional sample.';
    setStatus('Ready to speak');
    if (announce) speak('Your ' + documents[id] + ' sample is ready. What would you like to know?');
  } catch {
    answer.textContent = 'The sample could not be loaded. Please check the application server.';
    setStatus('Unable to load sample');
  }
}

async function submitQuestion() {
  if (processing || sessionFinished) return;
  const text = question.value.trim();
  if (!selected) { answer.textContent = 'Please choose a document first.'; return; }
  if (!text) {
    el('voice-help').textContent = "I didn't understand. Could you please repeat it?";
    setStatus('No words captured');
    renderControls();
    return;
  }
  unexpectedEnd = false;
  renderControls();
  // Allow a spoken command to replay an answer without a backend call.
  if (/^(please )?(repeat|say that again|say it again|repeat that|can you repeat)( please)?[.!?]?$/i.test(text) && lastAnswer) {
    question.value = '';
    speak(lastAnswer);
    renderControls();
    return;
  }
  if (/^(i('| a)?m finished|finish|finish and recap|let'?s finish)[.!?]?$/i.test(text) && discussion.length) {
    question.value = '';
    finishAndRecap();
    return;
  }
  processing = true;
  cancelAudio();
  setStatus('Checking your document');
  answer.textContent = 'Looking at the relevant policy clauses…';
  sourcePanel.replaceChildren();
  renderControls();
  // The model may take several seconds. Reassure the user that it is still working.
  const slowNotice = setTimeout(() => {
    if (processing) {
      setStatus('Still checking your document');
      answer.textContent = 'I am still checking the policy wording. Please bear with me.';
    }
  }, 6500);
  try {
    const uploadMode=Boolean(window.FinSightUpload?.active());
    const requestBody=uploadMode
      ? {question:text,evidence:window.FinSightUpload.evidence(text,lastCitations),history:{lastAnswer,lastCitations},documentPageCount:window.FinSightUpload.totalPages()}
      : {documentId:selected,question:text,history:{lastAnswer,lastCitations}};
    if(uploadMode){
      const issue=window.FinSightUpload.selectionWarning();
      if(issue){answer.textContent=issue;setStatus('Document summary limit');return;}
      if(new TextEncoder().encode(JSON.stringify(requestBody)).length>48000){
        answer.textContent='The complete document is too large for one summary request. Please ask about a specific section.';
        setStatus('Document summary limit');return;
      }
    }
    const r = await fetch(uploadMode?'/api/document-chat':'/api/chat', {
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(requestBody)
    });
    const result = await r.json();
    if (!r.ok) {
      if (r.status === 429 || r.status === 503) {
        answer.textContent = result.error || 'AI assistance is temporarily unavailable. Please try again later.';
        responseMode.textContent = 'AI assistance is temporarily limited';
        setStatus('AI usage limit reached');
        return;
      }
      throw Error(result.error || 'Could not answer the question');
    }
    answer.textContent = result.text;
    responseMode.textContent = ['courtesy','greeting','acknowledgement','closing','help','done'].includes(result.phase)
      || ['conversation','intent-ai'].includes(result.mode)
      ? 'Conversational reply · No policy lookup needed'
      : result.phase === 'out-of-scope'
      ? 'Outside this sample policy · Not included in the recap'
      : uploadMode ? 'Explanation from your PDF · Verify the cited pages' : result.mode === 'ai'
      ? 'AI-assisted explanation · Please check the supporting clause'
      : result.mode === 'verified-calculation'
      ? 'Verified sample-policy calculation · Check the supporting clause'
      : 'Guided sample explanation · Limited scripted reasoning';
    if (result.notice) responseMode.textContent += ' · ' + result.notice;
    if (Array.isArray(result.refs)) result.refs.forEach(clause => {
      const card = document.createElement('div');
      card.className = 'source-evidence';
      const heading = document.createElement('b');
      heading.textContent = clause.id + ' · ' + clause.heading;
      const passage = document.createElement('p');
      passage.textContent = clause.text;
      card.append(heading);
      if(uploadMode&&clause.page){
        const details=document.createElement('details');
        const summary=document.createElement('summary');summary.textContent='Read supporting passage';
        details.append(summary,passage);card.append(details);
        const link=document.createElement('a');link.href=window.FinSightUpload.pageUrl(clause.page);
        link.target='_blank';link.rel='noopener noreferrer';link.textContent='View page '+clause.page+' in PDF';
        card.append(link);
      }else card.append(passage);
      sourcePanel.append(card);
    });
    // Courtesy, greetings, and out-of-scope turns should not replace the last
    // sourced policy explanation or become recap entries.
    const informational = !['courtesy','greeting','acknowledgement','closing','help','done','out-of-scope'].includes(result.phase);
    if (informational) {
      const cited = Array.isArray(result.citations) ? result.citations : [];
      // Keep the last VERIFIED answer even if a later question is unsupported.
      // This matters when the user then says "Could you explain that again?".
      if (cited.length && !['unknown', 'repeated'].includes(result.phase)) {
        lastAnswer = result.text;
        lastCitations = cited.slice(0,4);
      }
      if(uploadMode&&result.phase==='simplified'&&discussion.length&&discussion[discussion.length-1].refs.length){
        discussion[discussion.length-1].response=result.text;
        if(cited.length)discussion[discussion.length-1].refs=cited;
      }else discussion.push({question:text,response:result.text.slice(0,3600),refs:cited.slice(0,12),phase:result.phase});
    }
    if (discussion.length > 20) discussion.shift();
    question.value = '';
    if (result.timing && result.timing.totalMs >= 0) {
      // Diagnostics remain in the Network response; don't show technical timings to seniors.
      console.debug('FinSight response timing (ms)', result.timing);
    }
    setStatus('Explanation ready');
    speak(result.text);
  } catch (e) {
    answer.textContent = 'I could not process that question. Please try again.';
    setStatus('Unable to explain');
  } finally {
    clearTimeout(slowNotice);
    processing = false;
    el('voice-help').textContent = 'Tap Speak for another question, or Finish & Recap when you are done.';
    renderControls();
  }
}

simplifyAction.addEventListener('click',()=>{
 if(!lastAnswer||processing||sessionFinished)return;
 question.value='Can you explain that more simply?';submitQuestion();
});
replayAction.addEventListener('click',()=>{if(lastAnswer&&!processing&&!listening&&!starting)speak(lastAnswer);});
replayRecap.addEventListener('click',()=>{if(spokenRecap)speak(spokenRecap);});
question.addEventListener('input', () => {
  if (listening || starting) return;
  unexpectedEnd = false;
  renderControls();
});
question.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    if (!listening && !starting) submitQuestion();
  }
});
sendCaptured.addEventListener('click', () => {
  unexpectedEnd = false;
  submitQuestion();
});

if (Recognition) {
  recognition = new Recognition();
  recognition.lang = 'en-IN';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  recognition.onstart = () => {
    starting = false;
    listening = true;
    showMic(true);
    setStatus('Listening');
    el('voice-help').textContent = 'Speak naturally. Tap Stop & Ask when you have finished.';
    renderControls();
  };
  recognition.onspeechstart = () => { if (listening) showMic(true,true); };
  recognition.onspeechend = () => { if (listening) showMic(true,false); };
  recognition.onresult = event => {
    const finals = [], interims = [];
    for (const item of event.results) {
      const text = item[0].transcript;
      (item.isFinal ? finals : interims).push(text);
    }
    finalText = combineText(...finals);
    interimText = combineText(...interims);
    question.value = combineText(sessionBaseText,finalText,interimText);
    question.scrollTop = question.scrollHeight;
    if (listening) showMic(true,Boolean(interimText));
    setStatus('Hearing your words');
  };
  recognition.onerror = event => {
    speechError = event.error || 'unknown';
    if (speechError === 'not-allowed' || speechError === 'service-not-allowed') {
      setStatus('Microphone unavailable');
      el('voice-help').textContent = 'Please allow microphone access or type your question.';
    } else if (speechError === 'no-speech') {
      setStatus('No speech detected');
      el('voice-help').textContent = "I didn't understand. Could you please repeat it?";
    } else {
      setStatus('Microphone interrupted');
      el('voice-help').textContent = 'Your words are kept. You can continue speaking.';
    }
  };
  recognition.onend = () => {
    const shouldSubmit = submittingAfterStop;
    submittingAfterStop = false;
    starting = false;
    listening = false;
    question.value = combineText(sessionBaseText,finalText,interimText);
    showMic(false);
    unexpectedEnd = !shouldSubmit && Boolean(question.value.trim());
    if (shouldSubmit) {
      setStatus('Question captured');
      submitQuestion();
    } else if (unexpectedEnd) {
      setStatus('Listening paused');
      el('voice-help').textContent = 'The browser paused your microphone. Tap Continue speaking to add more, or use the words captured so far.';
    } else if (speechError === 'not-allowed') {
      setStatus('Microphone permission needed');
    } else {
      setStatus('Ready');
    }
    renderControls();
  };
}

function startListening() {
  if (!recognition || !selected || listening || starting || processing || welcoming || sessionFinished) return;
  cancelAudio();
  speechError = '';
  submittingAfterStop = false;
  sessionBaseText = tidy(question.value);
  finalText = '';
  interimText = '';
  unexpectedEnd = false;
  starting = true;
  setStatus('Starting microphone');
  renderControls();
  try { recognition.start(); }
  catch {
    starting = false;
    setStatus('Unable to start microphone');
    el('voice-help').textContent = 'Please try again, or type your question.';
    renderControls();
  }
}
function stopListening(shouldSubmit) {
  if (!recognition || (!listening && !starting)) return;
  submittingAfterStop = Boolean(shouldSubmit);
  try { recognition.stop(); }
  catch {
    listening = false;
    starting = false;
    question.value = combineText(sessionBaseText,finalText,interimText);
    showMic(false);
    renderControls();
    if (shouldSubmit) submitQuestion();
  }
}
primary.addEventListener('click', () => {
  if (sessionFinished) { resetSession(); return; }
  if (processing || welcoming) return;
  if (listening || starting) { stopListening(true); return; }
  if (unexpectedEnd) { startListening(); return; }
  if (question.value.trim()) { submitQuestion(); return; }
  if (!welcomePlayed) {
    welcomePlayed = true;
    welcoming = true;
    setStatus('Welcome to Senior FinSight AI');
    renderControls();
    const done = () => { welcoming = false; renderControls(); startListening(); };
    // On the first tap, let the greeting finish BEFORE microphone activation.
    speak(window.FinSightUpload?.active()?'Hello. Ask me about your PDF. I am ready to listen.':'Hello! Welcome to Senior FinSight AI. Let us discuss the sample health insurance policy. I am ready to listen.',done);
    return;
  }
  startListening();
});

async function finishAndRecap() {
  if (sessionFinished || !discussion.length || processing || listening || starting) return;
  cancelAudio();
  processing = true;
  setStatus('Preparing your recap');
  recap.textContent = 'Preparing a simple recap of what we actually discussed…';
  renderControls();
  try {
    const uploadMode=Boolean(window.FinSightUpload?.active());
    const r=await fetch(uploadMode?'/api/document-recap':'/api/recap',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(uploadMode?{discussion}:{documentId:selected,discussion})
    });
    if(!r.ok)throw Error('Recap service unavailable');
    const result=await r.json();
    if ((r&&!r.ok) || !Array.isArray(result.highlights)) throw Error('Recap could not be prepared');
    recap.replaceChildren();
    const title = document.createElement('h3');
    title.textContent = 'What we discussed';
    recap.append(title);
    if (result.highlights.length) {
      const list = document.createElement('ol');
      result.highlights.forEach(item=>{
        const point = document.createElement('li');
        point.textContent = item.text;
        const source = document.createElement('small');
        source.textContent = 'Source: ' + item.heading + ' (' + item.clauseId + ')';
        source.className = 'recap-source';
        point.append(source);
        list.append(point);
      });
      recap.append(list);
    } else {
      const empty = document.createElement('p');
      empty.textContent = result.intro;
      recap.append(empty);
    }
    for (const field of ['remainder','missing','caution']) {
      if (!result[field]) continue;
      const p = document.createElement('p');
      p.textContent = result[field];
      recap.append(p);
    }
    sessionFinished = true;
    finish.hidden = true;
    question.readOnly = true;
    setStatus('Conversation completed');
    spokenRecap=result.spoken||[result.intro,...result.highlights.map(h=>h.text)].join(' ');
    replayRecap.hidden=false;
    speak(spokenRecap);
  } catch {
    recap.textContent = 'I could not prepare your recap. Your earlier explanations and their supporting clauses are still visible above. Please check the source document with its issuer.';
    setStatus('Recap unavailable');
  } finally {
    processing = false;
    renderControls();
  }
}
finish.addEventListener('click', finishAndRecap);

function resetSession() {
  cancelAudio();
  selected = window.FinSightUpload?.active()?'uploaded':'health';
  welcomePlayed = false;
  welcoming = false;
  sessionFinished = false;
  lastAnswer = '';
  lastCitations = [];
  lastSpeech = '';
  discussion = [];
  spokenRecap='';replayRecap.hidden=true;
  question.value = '';
  question.readOnly = false;
  recap.textContent = '';
  answer.textContent = 'Welcome back! Your fictional health insurance sample is ready. Tap Speak to begin.';
  responseMode.textContent = '';
  sourcePanel.replaceChildren();
  selection.textContent = selected==='uploaded'?'Your uploaded PDF':'Health insurance sample';
  finish.hidden = false;
  finish.disabled = true;
  unexpectedEnd = false;
  el('voice-help').textContent = 'Tap Speak. After the welcome, the microphone will open for your question.';
  setStatus('Ready for a new conversation');
  renderControls();
}
async function checkMode() {
  try {
    const r = await fetch('/api/status');
    const data = await r.json();
    modeLabel.textContent = data.mode === 'ai-available'
      ? 'AI explanations available'
      : 'Guided Sample Mode · No LLM connected';
  } catch { modeLabel.textContent = 'Explanation service unavailable'; }
}
checkMode();
el('sample-link').addEventListener('click',()=>{window.FinSightUpload?.reset(false);selectDocument('health',{announce:false});});
window.addEventListener('finsight-document-change',event=>{
  if(event.detail.active){
    cancelAudio();selected='uploaded';welcomePlayed=false;sessionFinished=false;lastAnswer='';lastCitations=[];discussion=[];
    question.value='';question.readOnly=false;recap.textContent='';sourcePanel.replaceChildren();responseMode.textContent='';
    answer.textContent='Your document is ready. What would you like to understand?';selection.textContent=event.detail.name;
    finish.hidden=true;spokenRecap='';replayRecap.hidden=true;setStatus('PDF ready');renderControls();
  }else selectDocument('health',{announce:false});
});
selectDocument('health', {announce: false});
renderControls();
