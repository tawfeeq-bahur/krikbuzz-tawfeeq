// "Ask" for real matches: answers come only from the data the cricket API returned
// (scores, status, and the full scorecard when we have it cached).
// Same guardrails as the demo match: deterministic answers first, then the LLM with a
// numeric-grounding check, and a refusal for anything the data does not cover.
import { isGrounded } from '../ai/guard.js';
import { parseJsonReply } from '../ai/llm.js';

export const REAL_REFUSAL = "I can only answer from this match's official score data, and it doesn't cover that.";

const fmtInnings = (s) => `${s.inning}: ${s.runs ?? '-'}${s.wickets !== null && s.wickets < 10 ? `/${s.wickets}` : ''}${s.overs !== null ? ` (${s.overs} ov)` : ''}`;

export function realFacts(m, sc) {
  const facts = { match: m.name, series: m.series, format: m.format, venue: m.venue, startsAtUtc: m.startsAt, state: m.state, status: m.status, teams: m.teams.map((t) => t.name), innings: m.score };
  if (sc) {
    facts.toss = sc.toss;
    facts.winner = sc.winner;
    facts.scorecard = sc.innings.map((i) => ({
      team: i.team,
      batting: i.batting.map((b) => ({ name: b.name, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, how: b.dismissal })),
      bowling: i.bowling.map((b) => ({ name: b.name, overs: b.overs, runs: b.runs, wickets: b.wickets, economy: b.economy })),
    }));
  }
  return facts;
}

function topScorer(sc) {
  const all = sc.innings.flatMap((i) => i.batting.map((b) => ({ ...b, team: i.team })));
  const best = all.filter((b) => b.runs !== null).sort((a, b) => b.runs - a.runs || (a.balls ?? 0) - (b.balls ?? 0))[0];
  return best ? `${best.name} (${best.team}) top-scored with ${best.runs} off ${best.balls} balls.` : null;
}
function bestBowler(sc) {
  const all = sc.innings.flatMap((i) => i.bowling);
  const best = all.filter((b) => b.wickets !== null).sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  return best ? `${best.name} has the best figures: ${best.wickets}/${best.runs} in ${best.overs} overs.` : null;
}

export function answerRealDeterministic(q, m, sc) {
  const s = q.toLowerCase();
  if (/\b(who will|will .* win|predict|going to win|chances?|odds|bet)\b/.test(s)) return REAL_REFUSAL;
  if (sc && /\b(top|highest|most runs|best bat)/.test(s) && /\b(scor|run|bat)/.test(s)) return topScorer(sc);
  if (sc && /\b(best|top|most|leading)\b.*\b(bowl|wicket)/.test(s)) return bestBowler(sc);
  if (sc?.toss && /\btoss\b/.test(s)) return `${sc.toss.winner} won the toss and chose to ${sc.toss.choice}.`;
  if (/\b(score|scores|scorecard|how many runs|total)\b/.test(s)) {
    return m.score.length ? m.score.map(fmtInnings).join(' · ') : `No score yet. Status: ${m.status || m.state}.`;
  }
  if (/\b(result|won|win|status|winning|lead|trail|need|target)\b/.test(s)) return m.status ? `${m.status}.` : null;
  if (/\b(where|venue|ground|stadium)\b/.test(s)) return m.venue ? `It's at ${m.venue}.` : null;
  if (/\b(when|start|time|date)\b/.test(s) && m.startsAt) return `It starts at ${new Date(m.startsAt).toUTCString().replace(':00 GMT', ' GMT')}.`;
  if (/\b(series|tournament|league)\b/.test(s) && m.series) return `It's part of ${m.series}.`;
  if (/\b(format|type|odi|t20|test)\b/.test(s) && m.format) return `It's a ${m.format} match.`;
  return null;
}

const SYSTEM = `You answer fans' questions about ONE real cricket match using ONLY the JSON facts provided (official score data).
Rules:
- If the facts do not contain the answer (e.g. career stats, predictions, anything not listed), set "answerable" to false. Never use outside knowledge.
- Every number you write must appear in the facts.
- One or two short sentences.
Reply ONLY with JSON: {"answerable": true|false, "answer": "..."}`;

export function createRealAsker({ llm, log = console }) {
  return async function ask(question, m, sc = null) {
    const det = answerRealDeterministic(question, m, sc);
    if (det) return { answer: det, source: det === REAL_REFUSAL ? 'refusal' : 'data' };
    const facts = realFacts(m, sc);
    const reply = await llm.chat({ system: SYSTEM, user: `FACTS:\n${JSON.stringify(facts)}\n\nQUESTION: ${question}`, maxTokens: 160, temperature: 0.2, priority: 'high', timeoutMs: 8000 });
    const p = parseJsonReply(reply);
    if (p?.answerable && typeof p.answer === 'string' && p.answer.trim()) {
      if (isGrounded(p.answer, facts)) return { answer: p.answer.trim(), source: 'ai' };
      log.warn('[real-ask] rejected ungrounded answer:', p.answer);
    }
    return { answer: REAL_REFUSAL, source: 'refusal' };
  };
}
