// Two-layer chat moderation:
//  1. A fast local filter (English + Hinglish + Tanglish abuse, slurs, threats, leetspeak
//     normalisation). Runs in microseconds and works with no LLM key at all.
//  2. An LLM classifier for what word lists miss (insults phrased politely, harassment,
//     hate). Strict timeout; if the model is down we fall back to layer 1 only.
import { parseJsonReply } from './llm.js';

const ABUSE = [
  // English
  'fuck', 'fck', 'fuk', 'motherfucker', 'shit', 'bitch', 'bastard', 'asshole', 'arsehole', 'dickhead', 'cunt', 'slut', 'whore', 'wanker', 'prick', 'douche',
  // slurs
  'nigger', 'nigga', 'faggot', 'fag', 'retard', 'tranny', 'chink', 'paki',
  // Hindi / Hinglish
  'chutiya', 'chutiye', 'madarchod', 'maderchod', 'mc', 'bc', 'behenchod', 'bhenchod', 'bhosdike', 'bhosdi', 'bhosda', 'gaandu', 'gandu', 'randi', 'harami', 'lauda', 'lavda', 'lodu', 'jhaatu', 'kamina', 'kutiya',
  // Tamil / Tanglish
  'thevidiya', 'thevudiya', 'punda', 'pundai', 'sunni', 'koothi', 'otha', 'ommala', 'baadu', 'loosu koothi',
];
const THREATS = [
  /\b(i\s*(will|'ll|am going to|gonna)\s*)?(kill|murder|stab|shoot|rape)\s+(you|u|him|her|them|ur)\b/,
  /\bgo\s+(and\s+)?(die|kill\s+yourself)\b/,
  /\bkys\b/,
];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '*': '' };

export function normalise(text) {
  return String(text)
    .toLowerCase()
    .replace(/[0134578@$!*]/g, (c) => LEET[c] ?? c)
    .replace(/(.)\1{2,}/g, '$1$1') // "fuuuuck" -> "fuuck"
    .replace(/[^a-z\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ABUSE_RE = new RegExp(`\\b(${ABUSE.map((w) => w.replace(/ /g, '\\s+')).join('|')})(s|es|ing|er|ers|ed|y)?\\b`);

export function localModeration(text) {
  const n = normalise(text);
  const squashed = n.replace(/(.)\1+/g, '$1'); // "fuuck" -> "fuck"
  const spaced = n.replace(/\b(\w) (?=\w\b)/g, '$1'); // "f u c k" -> "fuck"
  for (const v of [n, squashed, spaced]) {
    if (ABUSE_RE.test(v)) return { allowed: false, reason: 'abusive language', layer: 'local' };
    if (THREATS.some((re) => re.test(v))) return { allowed: false, reason: 'threats are not allowed', layer: 'local' };
  }
  return { allowed: true };
}

const SYSTEM = `You moderate a live cricket fan chat in India (English, Hindi, Tamil, Hinglish).
Block: abuse or insults aimed at people, slurs, hate against any group, threats, sexual harassment, doxxing.
Allow: banter about teams or players' performance, excitement, criticism of play, mild slang ("what a shot yaar").
Reply ONLY with JSON: {"allowed": true|false, "reason": "<3-6 words>"}`;

export function createModerator({ llm, log = console }) {
  return async function moderate(text) {
    const local = localModeration(text);
    if (!local.allowed) return local;
    const reply = await llm.chat({ system: SYSTEM, user: text, maxTokens: 40, temperature: 0, priority: 'high', timeoutMs: 2500 });
    const verdict = parseJsonReply(reply);
    if (verdict && verdict.allowed === false) {
      return { allowed: false, reason: String(verdict.reason || 'violates chat rules').slice(0, 60), layer: 'ai' };
    }
    if (!reply) log.debug?.('[moderation] llm unavailable, local filter only');
    return { allowed: true, layer: reply ? 'ai' : 'local' };
  };
}
