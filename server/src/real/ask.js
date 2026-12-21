// "Ask" for real matches: answers come only from the scores the cricket API returned.
// Same guardrails as the demo match: deterministic answers first, then the LLM with a
// numeric-grounding check, and a refusal for anything the data does not cover.
import { isGrounded } from '../ai/guard.js';
import { parseJsonReply } from '../ai/llm.js';

export const REAL_REFUSAL = "I can only answer from this match's official score data, and it doesn't cover that.";

const fmtInnings = (s) => `${s.inning}: ${s.runs ?? '-'}/${s.wickets ?? '-'} (${s.overs ?? '-'} ov)`;

export function realFacts(m) {
  return { match: m.name, format: m.format, venue: m.venue, startsAtUtc: m.startsAt, state: m.state, status: m.status, teams: m.teams.map((t) => t.name), innings: m.score };
}

export function answerRealDeterministic(q, m) {
  const s = q.toLowerCase();
  if (/\b(who will|will .* win|predict|going to win|chances?|odds|bet)\b/.test(s)) return REAL_REFUSAL;
  if (/\b(score|scores|scorecard|how many runs|total)\b/.test(s)) {
    return m.score.length ? m.score.map(fmtInnings).join(' · ') : `No score yet. Status: ${m.status || m.state}.`;
  }
  if (/\b(result|won|win|status|winning|lead|trail|need|target)\b/.test(s)) return m.status ? `${m.status}.` : null;
  if (/\b(where|venue|ground|stadium)\b/.test(s)) return m.venue ? `It's at ${m.venue}.` : null;
  if (/\b(when|start|time|date)\b/.test(s) && m.startsAt) return `It starts at ${new Date(m.startsAt).toUTCString().replace(':00 GMT', ' GMT')}.`;
  if (/\b(format|type|odi|t20|test)\b/.test(s) && m.format) return `It's a ${m.format} match.`;
  return null;
}

const SYSTEM = `You answer fans' questions about ONE real cricket match using ONLY the JSON facts provided (official score data).
Rules:
- If the facts do not contain the answer (e.g. player stats, ball-by-ball, predictions), set "answerable" to false. Never use outside knowledge.
- Every number you write must appear in the facts.
- One or two short sentences.
Reply ONLY with JSON: {"answerable": true|false, "answer": "..."}`;

export function createRealAsker({ llm, log = console }) {
  return async function ask(question, m) {
    const det = answerRealDeterministic(question, m);
    if (det) return { answer: det, source: det === REAL_REFUSAL ? 'refusal' : 'data' };
    const facts = realFacts(m);
    const reply = await llm.chat({ system: SYSTEM, user: `FACTS:\n${JSON.stringify(facts)}\n\nQUESTION: ${question}`, maxTokens: 140, temperature: 0.2, priority: 'high', timeoutMs: 8000 });
    const p = parseJsonReply(reply);
    if (p?.answerable && typeof p.answer === 'string' && p.answer.trim()) {
      if (isGrounded(p.answer, facts)) return { answer: p.answer.trim(), source: 'ai' };
      log.warn('[real-ask] rejected ungrounded answer:', p.answer);
    }
    return { answer: REAL_REFUSAL, source: 'refusal' };
  };
}
