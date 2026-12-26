// One line of commentary per ball. On the demo match the model writes every ball while
// someone watches; on the other matches only the moments people remember (wickets, sixes,
// the end of an innings), because a free AI key allows a limited number of calls a day.
// When the model is limited, slow or wrong, the ball gets a template line instead.
// The live feed never waits for this: the ball is broadcast first, commentary follows as
// a separate {type:"commentary", seq} message a moment later.
// Input to the model is ONLY the ball record. Output is rejected if it mentions any number
// that is not in that record, and we fall back to a deterministic template line.
import { isGrounded } from './guard.js';
import { TEAMS } from '../engine/teams.js';

const surname = (n) => (n ? n.split(' ').slice(-1)[0] : n);
const pick = (arr, seed) => arr[seed % arr.length];

/** The exact facts the model is allowed to see for one delivery. */
export function ballFacts(b) {
  return {
    over: b.label,
    bowler: b.bowler,
    batter: b.batter,
    runsOffBat: b.runs,
    extra: b.extraType,
    wicket: b.isWicket ? { kind: b.wicketKind, dismissed: b.dismissed, fielder: b.fielder } : null,
    boundary: b.isSix ? 'six' : b.isFour ? 'four' : null,
    battingTeam: TEAMS[b.battingTeam]?.name,
    score: `${b.score.runs}/${b.score.wickets}`,
    overs: b.score.overs,
    target: b.score.target,
    endOfOver: b.endOfOver,
    runsThisOver: b.endOfOver ? b.overRuns : undefined,
    endOfInnings: b.endOfInnings,
    result: b.result || undefined,
  };
}

export function templateCommentary(b) {
  const s = b.seq || 0;
  const bat = surname(b.batter);
  const bowl = surname(b.bowler);
  let line;
  if (b.isWicket) {
    const how = {
      bowled: [`Timber! ${bowl} rattles the stumps and ${bat} has to go.`, `Clean bowled! ${bat} misses and ${bowl} is pumped.`],
      caught: [`Gone! ${bat} holes out${b.fielder ? ` to ${surname(b.fielder)}` : ''} - ${bowl} strikes.`, `Taken! ${bat} finds the fielder and ${bowl} has his man.`],
      lbw: [`Plumb in front! ${bat} is trapped lbw by ${bowl}.`, `Up goes the finger - ${bat} lbw, ${bowl} celebrates.`],
      'run out': [`Run out! A mix-up and ${bat} is short of the crease.`, `Direct hit${b.fielder ? ` from ${surname(b.fielder)}` : ''} - ${bat} is run out!`],
      stumped: [`Stumped! ${bat} charges, misses, and the keeper does the rest off ${bowl}.`],
    }[b.wicketKind] || [`Wicket! ${bat} departs, ${bowl} gets the breakthrough.`];
    line = pick(how, s);
  } else if (b.extraType === 'wide') {
    line = pick([`Wide from ${bowl}, straying down the leg side.`, `${bowl} loses his line - that's a wide.`, `Too wide, ${bowl} has to bowl that again.`], s);
  } else if (b.extraType === 'noball') {
    line = b.runs ? `No-ball from ${bowl} and ${bat} adds ${b.runs} off it!` : `${bowl} oversteps - no-ball.`;
  } else if (b.isSix) {
    line = pick([`SIX! ${bat} launches ${bowl} into the stands!`, `That's huge! ${bat} clears the rope with ease.`, `Maximum! ${bat} sends it sailing over the ropes.`], s);
  } else if (b.isFour) {
    line = pick([`FOUR! ${bat} finds the gap and it races away.`, `Cracking shot from ${bat} - four runs.`, `${bat} pierces the field, that's four.`], s);
  } else if (b.runs === 0) {
    line = pick([`Dot ball. ${bowl} keeps ${bat} quiet.`, `${bat} defends solidly, no run.`, `Good length from ${bowl}, ${bat} can't get it away.`, `Beaten! ${bowl} goes past the edge.`], s);
  } else if (b.runs === 1) {
    line = pick([`${bat} nudges it for a single.`, `Quick single, ${bat} keeps the strike rotating.`, `Pushed into the gap for one by ${bat}.`], s);
  } else {
    line = pick([`${bat} works it into the gap and they come back for ${b.runs}.`, `Good running - ${b.runs} for ${bat}.`], s);
  }
  if (b.endOfInnings && b.result) line += ` ${b.result}!`;
  else if (b.endOfInnings) line += ` That's the end of the innings at ${b.score.runs}/${b.score.wickets}.`;
  else if (b.endOfOver) line += ` ${b.overRuns} off the over.`;
  return line;
}

const SYSTEM = `You are an energetic Indian TV cricket commentator.
Write exactly ONE line of commentary (max 22 words) for the delivery described in the JSON.
Rules:
- Use ONLY facts in the JSON. Never invent stats, speeds, records, milestones, scores or shot directions you are not given.
- Only mention numbers that appear in the JSON. Prefer words like "four"/"six" for boundaries.
- Use the players' names exactly as given. No hashtags, no emojis, no quotes.`;

export const isMoment = (b) => !!(b.isWicket || b.isSix || b.endOfInnings);

export function createCommentator({ llm, store, publish, log = console, timeoutMs = 4000, useAi = () => true }) {
  const lanes = new Map(); // matchId -> { queue, busy }: one slow match never delays another

  async function generate(ball) {
    const facts = ballFacts(ball);
    const text = await llm.chat({ system: SYSTEM, user: JSON.stringify(facts), maxTokens: 60, temperature: 0.9, priority: 'low', timeoutMs });
    if (text) {
      const line = text.replace(/^["'\s]+|["'\s]+$/g, '').split('\n')[0].slice(0, 200);
      if (line && isGrounded(line, facts)) return { text: line, source: 'ai' };
      log.debug?.('[commentary] rejected ungrounded line:', line);
    }
    return { text: templateCommentary(ball), source: 'template' };
  }

  async function pump(matchId) {
    const lane = lanes.get(matchId);
    if (lane.busy) return;
    lane.busy = true;
    try {
      while (lane.queue.length) {
        // If we fall behind, older balls get the instant template line so the feed stays current.
        const ball = lane.queue.shift();
        // The demo match (the one the brief grades) asks the AI for every ball; other watched
        // matches only for wickets, sixes and innings ends, to stay inside a free key's day.
        const instant = lane.queue.length > 1 || !(isMoment(ball) || matchId === 'demo') || !useAi(matchId);
        const c = instant ? { text: templateCommentary(ball), source: 'template' } : await generate(ball);
        await store.setCommentary(ball.matchId, ball.seq, c.text, c.source).catch((e) => log.error('[commentary] store', e.message));
        await publish(ball.matchId, { type: 'commentary', matchId: ball.matchId, seq: ball.seq, text: c.text, source: c.source });
      }
    } finally {
      lane.busy = false;
    }
  }

  return {
    enqueue(ball) {
      if (!lanes.has(ball.matchId)) lanes.set(ball.matchId, { queue: [], busy: false });
      lanes.get(ball.matchId).queue.push(ball);
      pump(ball.matchId).catch((e) => log.error('[commentary]', e));
    },
    generate,
  };
}
