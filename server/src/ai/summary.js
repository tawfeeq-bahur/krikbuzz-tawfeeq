// G2: when an innings ends, produce a headline + exactly 3 highlights.
// The deterministic version is always computed; the AI version is used only if it passes
// the same numeric grounding guard.
import { isGrounded } from './guard.js';
import { parseJsonReply } from './llm.js';

export function deterministicSummary(inn, result) {
  const top = [...inn.batting].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const bowl = [...inn.bowling].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const overs = inn.runsPerOver.map((r, i) => ({ r, i })).sort((a, b) => b.r - a.r);
  const big = overs[0];
  const headline = result
    ? `${result}. ${inn.battingTeam} finished on ${inn.score} in ${inn.overs} overs.`
    : `${inn.battingTeam} post ${inn.score} in ${inn.overs} overs.`;
  const highlights = [
    top ? `${top.name} top-scored with ${top.runs} off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes).` : null,
    bowl ? `${bowl.name} led the attack for ${inn.bowlingTeam} with ${bowl.wickets}/${bowl.runs} in ${bowl.overs} overs.` : null,
    big ? `The biggest over was over ${big.i + 1}, which went for ${big.r} runs; ${inn.fours} fours and ${inn.sixes} sixes in the innings.` : null,
  ].filter(Boolean);
  return { headline, highlights };
}

const SYSTEM = `You write a short innings summary for cricket fans using ONLY the JSON facts.
Reply ONLY with JSON: {"headline": "<one sentence>", "highlights": ["<sentence>", "<sentence>", "<sentence>"]}
Exactly 3 highlights. Every number you write must appear in the facts. No outside knowledge.`;

export function createSummariser({ llm, log = console }) {
  return async function summarise(inn, result, { useAi = true } = {}) {
    const base = deterministicSummary(inn, result);
    const facts = { innings: inn, result };
    // Over numbers are shown 1-based to fans, so allow those too.
    const extra = inn.runsPerOver.map((_, i) => i + 1);
    const reply = useAi && await llm.chat({ system: SYSTEM, user: JSON.stringify(facts), maxTokens: 260, temperature: 0.5, priority: 'high', timeoutMs: 10_000 });
    const p = parseJsonReply(reply);
    if (p && typeof p.headline === 'string' && Array.isArray(p.highlights) && p.highlights.length >= 3) {
      const ai = { headline: p.headline, highlights: p.highlights.slice(0, 3).map(String) };
      if (isGrounded([ai.headline, ...ai.highlights].join(' '), facts, extra)) return { ...ai, source: 'ai' };
      log.warn('[summary] rejected ungrounded AI summary');
    }
    return { ...base, source: 'template' };
  };
}
