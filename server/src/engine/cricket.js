// Pure cricket engine. `applyDelivery(state, outcome)` is the single reducer used by
//  - the live simulator (to create a ball),
//  - boot-time recovery (replaying stored balls rebuilds the exact same state),
//  - the scorecard / "Ask the match" fact sheet.
// No I/O here, which keeps it trivially unit-testable.
import { TEAMS, bowlersOf } from './teams.js';

export const BUCKETS = ['0-5', '6-10', '11+'];
export const bucketFor = (runs) => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');
// 10 points for the right bucket, 3 for an adjacent one, 0 otherwise.
export function scorePrediction(bucket, runs) {
  const d = Math.abs(BUCKETS.indexOf(bucket) - BUCKETS.indexOf(bucketFor(runs)));
  return d === 0 ? 10 : d === 1 ? 3 : 0;
}

export const oversString = (legalBalls) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
export const runRate = (runs, legalBalls) => (legalBalls ? Math.round((runs * 6 * 100) / legalBalls) / 100 : 0);

function newInnings(number, battingCode, bowlingCode, target = null) {
  const batting = TEAMS[battingCode];
  const batters = {};
  const inn = {
    number,
    batting: battingCode,
    bowling: bowlingCode,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wides: 0, noballs: 0 },
    fours: 0,
    sixes: 0,
    striker: batting.players[0],
    nonStriker: batting.players[1],
    nextBatter: 2,
    batters,
    battingOrder: [],
    bowlers: {},
    bowlingOrder: [],
    overRuns: [],
    fallOfWickets: [],
    partnership: { runs: 0, balls: 0 },
    currentBowler: null,
    target,
    complete: false,
  };
  arrive(inn, inn.striker);
  arrive(inn, inn.nonStriker);
  return inn;
}

function arrive(inn, name) {
  if (!inn.batters[name]) {
    inn.batters[name] = { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: null };
    inn.battingOrder.push(name);
  }
}

export function newMatchState(match, cycle, oversPerInnings) {
  // Alternate who bats first every cycle so the demo stays fresh.
  const [first, second] = cycle % 2 === 1 ? [match.teamA, match.teamB] : [match.teamB, match.teamA];
  return {
    matchId: match.id,
    cycle,
    oversPerInnings,
    teams: [first, second],
    innings: [newInnings(1, first, second)],
    current: 1,
    status: 'live',
    result: null,
    lastSeq: 0,
  };
}

export const currentInnings = (s) => s.innings[s.current - 1];

export function bowlerForOver(state, inn, overNo) {
  const bowlers = bowlersOf(TEAMS[inn.bowling]);
  return bowlers[overNo % bowlers.length];
}

/**
 * Apply one delivery outcome. Mutates `state` and returns the full ball record.
 * outcome: { runs, extraType: null|'wide'|'noball', isWicket, wicketKind }
 */
export function applyDelivery(state, outcome, meta = {}) {
  if (state.status === 'complete') throw new Error('match complete');
  const inn = currentInnings(state);
  const overNo = Math.floor(inn.legalBalls / 6);
  const bowler = bowlerForOver(state, inn, overNo);
  if (!inn.bowlers[bowler]) {
    inn.bowlers[bowler] = { name: bowler, legalBalls: 0, runs: 0, wickets: 0, wides: 0, noballs: 0, dots: 0 };
    inn.bowlingOrder.push(bowler);
  }
  inn.currentBowler = bowler;
  const bw = inn.bowlers[bowler];
  const batter = inn.striker;
  const nonStriker = inn.nonStriker;
  const bt = inn.batters[batter];

  const extraType = outcome.extraType || null;
  const legal = !extraType;
  const runsBat = extraType === 'wide' ? 0 : outcome.runs || 0;
  const extras = extraType ? 1 : 0; // one-run penalty for a wide / no-ball
  const total = runsBat + extras;
  const isWicket = !!outcome.isWicket && legal;

  inn.runs += total;
  inn.partnership.runs += total;
  if (inn.overRuns[overNo] === undefined) inn.overRuns[overNo] = 0;
  inn.overRuns[overNo] += total;
  bw.runs += total;
  if (extraType === 'wide') { inn.extras.wides += extras; bw.wides += 1; }
  if (extraType === 'noball') { inn.extras.noballs += 1; bw.noballs += 1; }
  if (extraType !== 'wide') { bt.balls += 1; bt.runs += runsBat; }
  const isFour = runsBat === 4;
  const isSix = runsBat === 6;
  if (isFour) { bt.fours += 1; inn.fours += 1; }
  if (isSix) { bt.sixes += 1; inn.sixes += 1; }
  if (legal) {
    inn.legalBalls += 1;
    bw.legalBalls += 1;
    inn.partnership.balls += 1;
    if (total === 0) bw.dots += 1;
  }

  let dismissed = null;
  if (isWicket) {
    dismissed = batter;
    inn.wickets += 1;
    if (outcome.wicketKind !== 'run out') bw.wickets += 1;
    bt.out = describeDismissal(outcome.wicketKind, bowler, outcome.fielder);
    inn.fallOfWickets.push({ wicket: inn.wickets, runs: inn.runs, overs: oversString(inn.legalBalls), batter });
    inn.partnership = { runs: 0, balls: 0 };
    if (inn.nextBatter < TEAMS[inn.batting].players.length && inn.wickets < 10) {
      const next = TEAMS[inn.batting].players[inn.nextBatter++];
      arrive(inn, next);
      inn.striker = next;
    } else {
      inn.striker = null;
    }
  } else if (runsBat % 2 === 1) {
    [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
  }

  const ballInOver = inn.legalBalls - overNo * 6; // legal balls bowled in this over so far
  const endOfOver = legal && ballInOver === 6;
  if (endOfOver && inn.striker) [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];

  const maxBalls = state.oversPerInnings * 6;
  const chased = inn.target !== null && inn.runs >= inn.target;
  const endOfInnings = inn.wickets >= 10 || inn.legalBalls >= maxBalls || chased;
  let endOfMatch = false;

  const score = {
    runs: inn.runs,
    wickets: inn.wickets,
    legalBalls: inn.legalBalls,
    overs: oversString(inn.legalBalls),
    runRate: runRate(inn.runs, inn.legalBalls),
    target: inn.target,
    requiredRunRate: inn.target !== null && inn.legalBalls < maxBalls
      ? runRate(Math.max(0, inn.target - inn.runs), maxBalls - inn.legalBalls) : null,
  };

  if (endOfInnings) {
    inn.complete = true;
    if (state.current === 1) {
      state.innings.push(newInnings(2, inn.bowling, inn.batting, inn.runs + 1));
      state.current = 2;
    } else {
      endOfMatch = true;
      state.status = 'complete';
      state.result = resultText(state);
    }
  }

  return {
    type: 'ball',
    matchId: state.matchId,
    seq: meta.seq ?? null,
    cycle: state.cycle,
    innings: inn.number,
    battingTeam: inn.batting,
    bowlingTeam: inn.bowling,
    over: overNo,
    ball: ballInOver,
    label: `${overNo}.${ballInOver}`,
    legal,
    batter,
    nonStriker,
    bowler,
    runs: runsBat,
    extras,
    extraType,
    totalRuns: total,
    isFour,
    isSix,
    isWicket,
    wicketKind: isWicket ? outcome.wicketKind : null,
    fielder: isWicket ? outcome.fielder || null : null,
    dismissed,
    score,
    overRuns: inn.overRuns[overNo],
    // Figures after this delivery, so a fan's scoreboard is fully live from the socket alone.
    crease: {
      striker: inn.striker && !inn.complete ? pickBat(inn.batters[inn.striker]) : null,
      nonStriker: inn.nonStriker && !inn.complete ? pickBat(inn.batters[inn.nonStriker]) : null,
      bowler: { name: bw.name, overs: oversString(bw.legalBalls), runs: bw.runs, wickets: bw.wickets },
    },
    endOfOver,
    endOfInnings,
    endOfMatch,
    result: endOfMatch ? state.result : null,
    ts: meta.ts ?? Date.now(),
  };
}

const pickBat = (b) => ({ name: b.name, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes });

function describeDismissal(kind, bowler, fielder) {
  switch (kind) {
    case 'bowled': return `b ${bowler}`;
    case 'lbw': return `lbw b ${bowler}`;
    case 'caught': return `c ${fielder || 'sub'} b ${bowler}`;
    case 'stumped': return `st ${fielder || 'keeper'} b ${bowler}`;
    case 'run out': return `run out (${fielder || 'sub'})`;
    default: return kind;
  }
}

function resultText(state) {
  const [i1, i2] = state.innings;
  const t1 = TEAMS[i1.batting].name;
  const t2 = TEAMS[i2.batting].name;
  if (i2.runs >= i2.target) return `${t2} won by ${10 - i2.wickets} wicket${10 - i2.wickets === 1 ? '' : 's'}`;
  if (i2.runs === i1.runs) return 'Match tied';
  const margin = i1.runs - i2.runs;
  return `${t1} won by ${margin} run${margin === 1 ? '' : 's'}`;
}

/** Rebuild state from stored balls (same reducer, so it is exact). */
export function replay(match, cycle, oversPerInnings, balls) {
  const state = newMatchState(match, cycle, oversPerInnings);
  for (const b of balls) {
    applyDelivery(state, b, { seq: b.seq, ts: b.ts });
    state.lastSeq = b.seq;
  }
  return state;
}

/** The (innings, over) fans can currently predict, or null when no over is open. */
export function nextPredictableOver(state) {
  if (state.status === 'complete') return { cycle: state.cycle + 1, innings: 1, over: 0 };
  const inn = currentInnings(state);
  const overNo = Math.floor(inn.legalBalls / 6);
  const started = inn.overRuns[overNo] !== undefined; // any delivery (even a wide) starts the over
  const next = started ? overNo + 1 : overNo;
  if (next >= state.oversPerInnings) {
    // Last over of the innings is running: the next predictable over is innings 2, over 0.
    if (inn.number === 1) return { cycle: state.cycle, innings: 2, over: 0 };
    return { cycle: state.cycle + 1, innings: 1, over: 0 };
  }
  return { cycle: state.cycle, innings: inn.number, over: next };
}

/** Public scorecard view for the API / UI / AI fact sheet. */
export function scorecard(state) {
  const maxBalls = state.oversPerInnings * 6;
  return {
    cycle: state.cycle,
    status: state.status,
    result: state.result,
    oversPerInnings: state.oversPerInnings,
    currentInnings: state.current,
    innings: state.innings.map((inn) => ({
      number: inn.number,
      battingTeam: inn.batting,
      bowlingTeam: inn.bowling,
      runs: inn.runs,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      overs: oversString(inn.legalBalls),
      runRate: runRate(inn.runs, inn.legalBalls),
      target: inn.target,
      requiredRunRate: inn.target !== null && !inn.complete && inn.legalBalls < maxBalls
        ? runRate(Math.max(0, inn.target - inn.runs), maxBalls - inn.legalBalls) : null,
      runsNeeded: inn.target !== null ? Math.max(0, inn.target - inn.runs) : null,
      ballsLeft: maxBalls - inn.legalBalls,
      extras: { ...inn.extras, total: inn.extras.wides + inn.extras.noballs },
      fours: inn.fours,
      sixes: inn.sixes,
      complete: inn.complete,
      striker: inn.complete ? null : inn.striker,
      nonStriker: inn.complete ? null : inn.nonStriker,
      currentBowler: inn.complete ? null : inn.currentBowler,
      partnership: { ...inn.partnership },
      overRuns: inn.overRuns.map((r) => r ?? 0),
      fallOfWickets: inn.fallOfWickets,
      batting: inn.battingOrder.map((n) => {
        const b = inn.batters[n];
        return { ...b, strikeRate: b.balls ? Math.round((b.runs * 10000) / b.balls) / 100 : 0, notOut: !b.out };
      }),
      bowling: inn.bowlingOrder.map((n) => {
        const b = inn.bowlers[n];
        return { ...b, overs: oversString(b.legalBalls), economy: runRate(b.runs, b.legalBalls) };
      }),
    })),
  };
}
