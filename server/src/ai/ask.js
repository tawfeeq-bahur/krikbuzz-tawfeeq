// "Ask the match".
// Grounding strategy (in order):
//   1. Build a fact sheet from the stored balls (the same reducer that drives the scoreboard).
//   2. Common questions (top scorer, score, run rate, who's batting, a player's figures...)
//      are answered by code straight from the fact sheet - exact, instant, no model needed.
//   3. Anything else goes to the LLM with ONLY the fact sheet and an instruction to refuse
//      when the facts don't contain the answer.
//   4. Guardrail: if the model's answer contains any number that isn't in the fact sheet,
//      it is discarded and we refuse instead of risking an invented stat.
import { TEAMS } from '../engine/teams.js';
import { isGrounded } from './guard.js';
import { parseJsonReply } from './llm.js';

export const REFUSAL = "I can only answer from this match's live data, and it doesn't cover that.";

const teamName = (code) => TEAMS[code]?.name || code;

export function buildFacts(match, card, recentBalls = []) {
  const innings = card.innings.map((i) => ({
    innings: i.number,
    battingTeam: teamName(i.battingTeam),
    bowlingTeam: teamName(i.bowlingTeam),
    score: `${i.runs}/${i.wickets}`,
    runs: i.runs,
    wickets: i.wickets,
    overs: i.overs,
    runRate: i.runRate,
    target: i.target,
    runsNeeded: i.runsNeeded,
    ballsLeft: i.ballsLeft,
    requiredRunRate: i.requiredRunRate,
    extras: i.extras,
    fours: i.fours,
    sixes: i.sixes,
    complete: i.complete,
    atCrease: i.complete ? null : { striker: i.striker, nonStriker: i.nonStriker },
    currentBowler: i.currentBowler,
    partnership: i.complete ? null : i.partnership,
    runsPerOver: i.overRuns,
    fallOfWickets: i.fallOfWickets,
    batting: i.batting.map((b) => ({ name: b.name, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, strikeRate: b.strikeRate, status: b.out || 'not out' })),
    bowling: i.bowling.map((b) => ({ name: b.name, overs: b.overs, runs: b.runs, wickets: b.wickets, economy: b.economy, wides: b.wides, noballs: b.noballs })),
  }));
  return {
    match: {
      title: match.title,
      venue: match.venue,
      format: `${card.oversPerInnings} overs per side`,
      teams: [teamName(match.teamA), teamName(match.teamB)],
      matchNumber: card.cycle,
      status: card.status === 'complete' ? 'completed' : 'live',
      result: card.result,
      currentInnings: card.currentInnings,
    },
    innings,
    lastBalls: recentBalls.slice(-6).map((b) => ({ over: b.label, bowler: b.bowler, batter: b.batter, runs: b.totalRuns, wicket: b.isWicket ? b.dismissed : null, extra: b.extraType })),
  };
}

// ---------- deterministic answers ----------
const allBatters = (f) => f.innings.flatMap((i) => i.batting.map((b) => ({ ...b, team: i.battingTeam })));
const allBowlers = (f) => f.innings.flatMap((i) => i.bowling.map((b) => ({ ...b, team: i.bowlingTeam })));
const cur = (f) => f.innings[f.innings.length - 1];
const fmtBat = (b) => `${b.name} (${b.team}) ${b.runs} off ${b.balls} ball${b.balls === 1 ? '' : 's'}${b.fours || b.sixes ? `, ${b.fours} four${b.fours === 1 ? '' : 's'} and ${b.sixes} six${b.sixes === 1 ? '' : 'es'}` : ''}, ${b.status === 'not out' ? 'not out' : `out (${b.status})`}`;
const fmtBowl = (b) => `${b.name} (${b.team}) ${b.wickets}/${b.runs} in ${b.overs} over${b.overs === '1.0' ? '' : 's'}`;

function findPlayer(q, f) {
  const names = [...new Set([...allBatters(f).map((b) => b.name), ...allBowlers(f).map((b) => b.name), ...Object.values(TEAMS).flatMap((t) => t.players)])];
  const ql = q.toLowerCase();
  return names.find((n) => ql.includes(n.toLowerCase()))
    || names.find((n) => n.split(' ').some((part) => part.length > 3 && new RegExp(`\\b${part.toLowerCase()}\\b`).test(ql)));
}

const RULES = [
  {
    // Questions about the future, other matches or real-world players: refuse up front.
    re: /\b(will|gonna|going to)\b.*\b(win|score|lose|happen)\b|\bpredict|\bcareer\b|\baverage\b(?!.*\bthis match)|\bworld cup\b|\bipl\b|\blast (year|season|match)\b|\bweather\b|\bkohli\b|\bdhoni\b|\brohit\b|\bsachin\b|\bbabar\b/,
    answer: () => REFUSAL,
  },
  {
    re: /top[\s-]*(run[\s-]*)?scorer|highest (individual )?score|most runs|leading run|scored the most|best bat/,
    answer: (f) => {
      const bs = allBatters(f).sort((a, b) => b.runs - a.runs || a.balls - b.balls);
      if (!bs.length || bs[0].runs === 0) return 'Nobody has scored a run yet in this match.';
      const ties = bs.filter((b) => b.runs === bs[0].runs);
      if (ties.length > 1) return `It's a tie at the top: ${ties.map(fmtBat).join('; ')}.`;
      return `The top scorer is ${fmtBat(bs[0])}.`;
    },
  },
  {
    re: /best bowl|most wickets|top wicket|leading wicket|best figures|bowled (the )?best/,
    answer: (f) => {
      const bw = allBowlers(f).sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);
      if (!bw.length) return 'No overs have been bowled yet.';
      if (bw[0].wickets === 0) return `No bowler has taken a wicket yet. The most economical so far is ${fmtBowl(bw[0])}.`;
      return `The best bowler is ${fmtBowl(bw[0])}.`;
    },
  },
  {
    re: /how many sixes|number of sixes|most sixes|sixes/,
    answer: (f) => {
      const total = f.innings.reduce((s, i) => s + i.sixes, 0);
      const top = allBatters(f).sort((a, b) => b.sixes - a.sixes)[0];
      return `There have been ${total} six${total === 1 ? '' : 'es'} in this match${top && top.sixes ? `; ${top.name} has hit the most with ${top.sixes}` : ''}.`;
    },
  },
  {
    re: /how many fours|number of fours|most fours|boundaries|fours/,
    answer: (f) => {
      const total = f.innings.reduce((s, i) => s + i.fours, 0);
      const top = allBatters(f).sort((a, b) => b.fours - a.fours)[0];
      return `There have been ${total} four${total === 1 ? '' : 's'} in this match${top && top.fours ? `; ${top.name} leads with ${top.fours}` : ''}.`;
    },
  },
  {
    re: /required (run )?rate|rrr|how many (runs )?(are )?(needed|required)|need to win|target/,
    answer: (f) => {
      const i = cur(f);
      if (i.target === null || i.target === undefined) return `${i.battingTeam} are batting first, so there is no target yet. They are ${i.score} after ${i.overs} overs.`;
      if (i.complete) return `${f.match.result || `The chase is over: ${i.battingTeam} finished on ${i.score}`}.`;
      return `${i.battingTeam} need ${i.runsNeeded} run${i.runsNeeded === 1 ? '' : 's'} from ${i.ballsLeft} ball${i.ballsLeft === 1 ? '' : 's'} to reach the target of ${i.target}; required rate ${i.requiredRunRate}.`;
    },
  },
  {
    re: /run rate|crr|scoring rate/,
    answer: (f) => { const i = cur(f); return `${i.battingTeam} are scoring at ${i.runRate} runs per over (${i.score} in ${i.overs} overs).`; },
  },
  {
    re: /who (won|is winning)|result|who('s| is) ahead/,
    answer: (f) => {
      if (f.match.result) return `${f.match.result}.`;
      const i = cur(f);
      if (i.target) return `The match is live: ${i.battingTeam} are ${i.score} chasing ${i.target}, needing ${i.runsNeeded} from ${i.ballsLeft} balls.`;
      return `No result yet - ${i.battingTeam} are batting first on ${i.score} after ${i.overs} overs.`;
    },
  },
  {
    re: /partnership/,
    answer: (f) => { const i = cur(f); return i.partnership ? `The current partnership is ${i.partnership.runs} run${i.partnership.runs === 1 ? '' : 's'} off ${i.partnership.balls} ball${i.partnership.balls === 1 ? '' : 's'}.` : 'There is no partnership in progress right now.'; },
  },
  {
    re: /extras|wides|no[\s-]?balls/,
    answer: (f) => f.innings.map((i) => `${i.bowlingTeam} have conceded ${i.extras.total} extra${i.extras.total === 1 ? '' : 's'} (${i.extras.wides} wides, ${i.extras.noballs} no-balls)`).join('; ') + '.',
  },
  {
    re: /last wicket|fall of wicket|who (got )?out|wickets? (fell|fallen)|dismiss/,
    answer: (f) => {
      const fow = f.innings.flatMap((i) => i.fallOfWickets.map((w) => ({ ...w, team: i.battingTeam })));
      if (!fow.length) return 'No wickets have fallen yet.';
      const w = fow[fow.length - 1];
      const how = allBatters(f).find((b) => b.name === w.batter)?.status;
      return `The last wicket was ${w.batter} (${how}), with ${w.team} on ${w.runs}/${w.wicket} after ${w.overs} overs.`;
    },
  },
  {
    re: /who('s| is)? (batting|at the crease|on strike)|batters? (now|in)|striker/,
    answer: (f) => {
      const i = cur(f);
      if (!i.atCrease) return 'No one is batting right now.';
      const b = (n) => i.batting.find((x) => x.name === n);
      const s = b(i.atCrease.striker); const ns = b(i.atCrease.nonStriker);
      return `${s.name} is on strike with ${s.runs} off ${s.balls}${ns ? `, ${ns.name} has ${ns.runs} off ${ns.balls}` : ''}.`;
    },
  },
  {
    re: /who('s| is)? bowling|current bowler|bowler now/,
    answer: (f) => {
      const i = cur(f);
      if (!i.currentBowler) return 'Nobody is bowling right now - the next over is about to start.';
      const b = i.bowling.find((x) => x.name === i.currentBowler);
      return `${b.name} is bowling: ${b.wickets}/${b.runs} in ${b.overs} overs.`;
    },
  },
  {
    re: /how many wickets|wickets (down|lost|fallen)/,
    answer: (f) => { const i = cur(f); return `${i.battingTeam} have lost ${i.wickets} wicket${i.wickets === 1 ? '' : 's'} (${i.score} in ${i.overs} overs).`; },
  },
  {
    re: /score|how (are|is) .* doing|what'?s the (situation|state)|summary|status/,
    answer: (f) => {
      const parts = f.innings.map((i) => `${i.battingTeam} ${i.score} (${i.overs} ov)`);
      const i = cur(f);
      let tail = '';
      if (f.match.result) tail = ` ${f.match.result}.`;
      else if (i.target) tail = ` ${i.battingTeam} need ${i.runsNeeded} from ${i.ballsLeft} balls.`;
      else tail = ` Run rate ${i.runRate}.`;
      return `${parts.join(' vs ')}.${tail}`;
    },
  },
];

function playerAnswer(q, f) {
  const name = findPlayer(q, f);
  if (!name) return null;
  const bat = allBatters(f).filter((b) => b.name === name);
  const bowl = allBowlers(f).filter((b) => b.name === name);
  if (!bat.length && !bowl.length) return `${name} hasn't batted or bowled in this match yet.`;
  const parts = [];
  if (bat.length) parts.push(`with the bat ${bat.map((b) => `${b.runs} off ${b.balls} (${b.fours} fours, ${b.sixes} sixes, strike rate ${b.strikeRate}), ${b.status === 'not out' ? 'not out' : `out (${b.status})`}`).join('; ')}`);
  if (bowl.length) parts.push(`with the ball ${bowl.map((b) => `${b.wickets}/${b.runs} in ${b.overs} overs, economy ${b.economy}`).join('; ')}`);
  return `${name} - ${parts.join('. ')}.`;
}

export function answerDeterministic(question, facts) {
  const q = question.toLowerCase();
  const rule = RULES.find((r) => r.re.test(q));
  // A named player beats generic patterns ("how many sixes has Kabir Shah hit?").
  const player = findPlayer(q, facts);
  if (player && rule !== RULES[0]) return { answer: playerAnswer(q, facts), kind: 'data' };
  if (rule) return { answer: rule.answer(facts), kind: rule === RULES[0] ? 'refusal' : 'data' };
  return null;
}

const SYSTEM = `You answer fans' questions about ONE live cricket match using ONLY the JSON facts provided.
Rules:
- If the facts do not contain the answer, set "answerable" to false. Never guess, never use outside knowledge, never predict the future.
- Every number you write must appear in the facts. Do not compute new statistics unless it is a simple count you can read directly.
- One or two short sentences, friendly tone.
Reply ONLY with JSON: {"answerable": true|false, "answer": "..."}`;

export function createAsker({ llm, log = console }) {
  return async function ask(question, facts) {
    const det = answerDeterministic(question, facts);
    if (det) return { answer: det.answer, grounded: true, source: det.kind === 'refusal' ? 'refusal' : 'data' };
    const reply = await llm.chat({
      system: SYSTEM,
      user: `FACTS:\n${JSON.stringify(facts)}\n\nQUESTION: ${question}`,
      maxTokens: 160,
      temperature: 0.2,
      priority: 'high',
      timeoutMs: 8000,
    });
    const parsed = parseJsonReply(reply);
    if (parsed && parsed.answerable && typeof parsed.answer === 'string' && parsed.answer.trim()) {
      if (isGrounded(parsed.answer, facts)) return { answer: parsed.answer.trim(), grounded: true, source: 'ai' };
      log.warn('[ask] rejected ungrounded answer:', parsed.answer);
    }
    return { answer: REFUSAL, grounded: true, source: 'refusal' };
  };
}
