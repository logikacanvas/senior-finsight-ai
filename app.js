"use strict";
// Senior FinSight AI: browser speech capture with explicit user control.
// This milestone does not simulate financial or document reasoning.
const get = id => document.getElementById(id);
const start = get('start'), ask = get('ask'), listen = get('listen');
const repeat = get('repeat'), stop = get('stop'), clear = get('clear-question');
const status = get('status'), selection = get('selection');
const question = get('question'), answer = get('answer');
const indicator = get('voice-indicator'), indicatorLabel = get('voice-label');
const speechBars = get('voice-bars'), voiceHelp = get('voice-help');
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const documents = {
  health: 'Health insurance',
  motor: 'Motor insurance',
  investment: 'Investment disclosure'
};

let selected = null;
let lastSpeech = '';
let recognition = null;
let listening = false;
let starting = false;
let userFinished = false;
let speechError = '';
let sessionBaseText = '';
let finalText = '';
let interimText = '';

function updateStatus(message) { status.textContent = message; }
function tidy(text) { return text.replace(/\s+/g, ' ').trim(); }
function combineText(...parts) { return tidy(parts.filter(Boolean).join(' ')); }

function showVoiceIndicator(active, detectingSpeech = false) {
  indicator.hidden = !active;
  indicator.classList.toggle('is-hearing-speech', detectingSpeech && active);
  indicatorLabel.textContent = detectingSpeech
    ? 'Microphone on · Hearing your words'
    : 'Microphone on · Listening';
  speechBars.setAttribute('aria-hidden', 'true');
  listen.textContent = active ? 'Finish speaking' : (question.value.trim() ? 'Continue speaking' : 'Speak');
  listen.setAttribute('aria-pressed', String(active));
  question.readOnly = active;
  start.disabled = active;
  listen.disabled = !Recognition || !selected;
  ask.disabled = active || !selected;
  clear.disabled = active;
}

function speak(message) {
  if (!('speechSynthesis' in window)) {
    updateStatus('Speech playback unavailable; you can still read the text.');
    return;
  }
  if (listening || starting) stopListening(true);
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.lang = 'en-IN';
  utterance.rate = 0.87;
  utterance.onstart = () => updateStatus('Speaking');
  utterance.onend = () => updateStatus('Ready');
  utterance.onerror = () => updateStatus('Audio unavailable. Please read the screen.');
  lastSpeech = message;
  window.speechSynthesis.speak(utterance);
  repeat.disabled = false;
}

start.addEventListener('click', () => {
  speak("Hello! Welcome to Senior FinSight AI. I'm here to help you understand your financial documents. Shall we get started?");
});

document.querySelectorAll('.choice').forEach(button => {
  button.addEventListener('click', () => {
    if (listening || starting) stopListening(true);
    selected = button.dataset.document;
    document.querySelectorAll('.choice').forEach(other => {
      other.setAttribute('aria-pressed', String(button === other));
    });
    selection.textContent = 'Selected: ' + documents[selected];
    answer.textContent = 'Sample selected. The document understanding engine will be connected in the next milestone.';
    ask.disabled = false;
    listen.disabled = !Recognition;
    updateStatus('Document selected');
    voiceHelp.textContent = Recognition
      ? 'Tap Speak, talk at your own pace, then tap Finish speaking. Words appear as you talk.'
      : 'Speech input is unavailable in this browser. Please type your question.';
  });
});

function handleQuestion() {
  const text = question.value.trim();
  if (!selected) { answer.textContent = 'Choose a document first.'; return; }
  if (!text) { answer.textContent = 'Please enter or speak a question.'; return; }
  if (listening || starting) { answer.textContent = 'Please finish speaking before asking.'; return; }
  answer.textContent = 'Your question: ' + text + '\n\nThe document reasoning engine is not enabled yet. No explanation is being invented.';
  updateStatus('Question received');
}
ask.addEventListener('click', handleQuestion);
question.addEventListener('keydown', event => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) handleQuestion();
});
clear.addEventListener('click', () => {
  question.value = '';
  listen.textContent = 'Speak';
  voiceHelp.textContent = 'Your question has been cleared. Tap Speak to begin.';
  question.focus();
});

if (Recognition) {
  recognition = new Recognition();
  recognition.lang = 'en-IN';
  recognition.continuous = true; // Receive multiple final phrases where supported.
  recognition.interimResults = true; // Show provisional words as they are heard.
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    starting = false;
    listening = true;
    showVoiceIndicator(true, false);
    updateStatus('Listening');
    voiceHelp.textContent = 'Microphone is on. Speak naturally. You can pause or tap Finish speaking.';
  };

  recognition.onspeechstart = () => {
    if (listening) showVoiceIndicator(true, true);
  };

  recognition.onspeechend = () => {
    if (listening) showVoiceIndicator(true, false);
  };

  recognition.onresult = event => {
    const finals = [], interims = [];
    // Results are cumulative within a recognition session; rebuild instead of appending
    // every event, otherwise final phrases may be duplicated.
    for (let i = 0; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) finals.push(transcript);
      else interims.push(transcript);
    }
    finalText = combineText(...finals);
    interimText = combineText(...interims);
    question.value = combineText(sessionBaseText, finalText, interimText);
    question.scrollTop = question.scrollHeight;
    if (listening) showVoiceIndicator(true, Boolean(interimText));
    updateStatus(interimText ? 'Hearing your words' : 'Words captured');
    voiceHelp.textContent = 'Your words are appearing in the question box. Tap Finish speaking when ready.';
  };

  recognition.onerror = event => {
    speechError = event.error || 'unknown';
    if (speechError === 'not-allowed' || speechError === 'service-not-allowed') {
      updateStatus('Microphone access blocked');
      voiceHelp.textContent = 'Please allow microphone access in your browser, or type your question.';
    } else if (speechError === 'no-speech') {
      updateStatus('No speech detected');
      voiceHelp.textContent = "I didn't understand. Could you please repeat it?";
    } else {
      updateStatus('Speech input unavailable');
      voiceHelp.textContent = 'Your captured words are kept. Tap Continue speaking or type the rest.';
    }
  };

  recognition.onend = () => {
    const wasManuallyFinished = userFinished;
    const hadError = speechError;
    starting = false;
    listening = false;
    // Preserve the visible words, including a final partial phrase, in case
    // the browser ends recognition unexpectedly.
    question.value = combineText(sessionBaseText, finalText, interimText);
    showVoiceIndicator(false);
    userFinished = false;
    if (hadError) return;
    if (wasManuallyFinished) {
      updateStatus('Speech captured');
      voiceHelp.textContent = 'Please check your words. Choose Ask, or Continue speaking to add more.';
    } else if (question.value.trim()) {
      updateStatus('Listening paused');
      voiceHelp.textContent = 'The browser stopped listening. Your words are saved. Tap Continue speaking to add more.';
    } else {
      updateStatus('Listening ended');
      voiceHelp.textContent = "I didn't understand. Could you please repeat it?";
    }
  };
} else {
  updateStatus('Voice input unavailable. You can type your question.');
  voiceHelp.textContent = 'This browser does not offer speech recognition. Please type your question.';
}

function startListening() {
  if (!recognition || !selected || listening || starting) return;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  sessionBaseText = tidy(question.value);
  finalText = '';
  interimText = '';
  speechError = '';
  userFinished = false;
  starting = true;
  updateStatus('Starting microphone');
  listen.disabled = true;
  try {
    recognition.start();
  } catch (error) {
    starting = false;
    listen.disabled = false;
    updateStatus('Could not start microphone');
    voiceHelp.textContent = 'Please try Speak again or type your question.';
  }
}

function stopListening(manually) {
  if (!recognition || (!listening && !starting)) return;
  userFinished = Boolean(manually);
  try { recognition.stop(); } catch (error) {
    starting = false;
    listening = false;
    showVoiceIndicator(false);
    updateStatus('Stopped');
  }
}

listen.addEventListener('click', () => {
  if (listening) stopListening(true);
  else startListening();
});
repeat.addEventListener('click', () => { if (lastSpeech) speak(lastSpeech); });
stop.addEventListener('click', () => {
  if (listening || starting) stopListening(true);
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  updateStatus('Stopped');
});
