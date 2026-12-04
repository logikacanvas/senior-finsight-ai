"use strict";
// Narrow, explicit guardrails for the Round 2 sample policy.
// These are NOT medical-coverage decisions; they prevent irrelevant or
// unsupported queries from being presented as insurance explanations.
function isOffTopicQuestion(question) {
  const q = String(question || '').toLowerCase();
  return /\b(weather|forecast|temperature|rainfall|cricket scores?|football scores?|sports scores?|recipe|capital of|tell me a joke|date and time|what day is it|day of the week)\b/.test(q)
    || /\b(what(?:'s| is) (?:today'?s|the|current) (?:date|time)|what time is it|time now|date today|today'?s date|today'?s time)\b/.test(q);
}

const wordNumber = {one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20};
function normalizeAmounts(question) {
  return String(question || '').toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+thousand\b/g,
    (_,word) => String(wordNumber[word]*1000));
}
function indianMoney(amount) { return '₹' + Number(amount).toLocaleString('en-IN'); }
function roomRentCalculation(document, question) {
  if (document?.id !== 'health') return null;
  const q = normalizeAmounts(question);
  if (!/\b(room|rent|ward|accommodation)\b/.test(q)) return null;
  // Every numerical limit comes from the fictional source, never from a hardcoded assumption.
  const clause = document.clauses.find(c => c.id === 'HI-02');
  if (!clause) return null;
  const cap = Number((clause.text.match(/INR\s*([\d,]+)/i)||[])[1]?.replace(/,/g,''));
  if (!Number.isFinite(cap) || cap <= 0) return null;
  // A numeric charge must be explicit. Do not mistake durations for rupee amounts.
  const matches = [...q.matchAll(/(?:₹|\brs\.?\s*|\binr\s*)(\d[\d,]*)|\b(\d{1,3}(?:,\d{3})+|\d{3,6})\b/g)];
  const amounts = [...new Set(matches.map(m => Number((m[1]||m[2]).replace(/,/g,''))).filter(n => n>=100 && n<1000000))];
  const others=amounts.filter(n=>n!==cap);
  if (others.length>1 || (!others.length && amounts.length!==1)) return null; // multiple unexplained amounts
  const charge = others.length===1 ? others[0] : amounts[0];
  if (!Number.isFinite(charge)) return null;
  const eligible = Math.min(cap, charge);
  const excess = Math.max(0, charge-cap);
  const text = excess
    ? `For a room charge of ${indianMoney(charge)} per day, this sample limits room-rent cover to ${indianMoney(cap)} per day. The difference of ${indianMoney(excess)} per day is not covered as room rent. This does not confirm payment of any other hospital charges, which have separate conditions.`
    : `For a room charge of ${indianMoney(charge)} per day, the charge is within this sample's ${indianMoney(cap)} daily room-rent limit. Whether any claim is paid still depends on the other policy conditions.`;
  return {text,citations:['HI-02'],phase:'calculation',calculation:{charge,cap,eligible,excess}};
}
module.exports = {isOffTopicQuestion,roomRentCalculation,indianMoney};
