import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { applyDelivery, newMatchState, replay, scorecard, nextPredictableOver, scorePrediction, bucketFor, oversString } from '../src/engine/cricket.js';
import { DEMO_MATCH } from '../src/engine/teams.js';
import { randomOutcome, makeRng } from '../src/engine/outcomes.js';
import { ungroundedNumbers, isGrounded, numbersIn } from '../src/ai/guard.js';
import { localModeration } from '../src/ai/moderation.js';
import { answerDeterministic, buildFacts, REFUSAL } from '../src/ai/ask.js';
import { templateCommentary, ballFacts } from '../src/ai/commentary.js';
import { deterministicSummary } from '../src/ai/summary.js';

const meta = { ...DEMO_MATCH, oversPerInnings: 5 };
const dot = { runs: 0 };
const run = (r) => ({ runs: r });
const W = { runs: 0, isWicket: true, wicketKind: 'bowled' };

describe('prediction scoring', () => {
  test('buckets', () => {
    assert.equal(bucketFor(0), '0-5');
    assert.equal(bucketFor(5), '0-5');
    assert.equal(bucketFor(6), '6-10');
    assert.equal(bucketFor(10), '6-10');
    assert.equal(bucketFor(11), '11+');
    assert.equal(bucketFor(36), '11+');
  });
  test('10 for the right bucket, 3 for the next one, 0 otherwise', () => {
    assert.equal(scorePrediction('6-10', 8), 10);
    assert.equal(scorePrediction('0-5', 8), 3);
    assert.equal(scorePrediction('11+', 8), 3);
    assert.equal(scorePrediction('0-5', 14), 0);
    assert.equal(scorePrediction('11+', 2), 0);
  });
});

describe('cricket engine', () => {
  test('overs count legal balls only; wides and no-balls add a run and are re-bowled', () => {
    const s = newMatchState(meta, 1, 5);
    applyDelivery(s, { runs: 0, extraType: 'wide' });
    applyDelivery(s, { runs: 4, extraType: 'noball' });
    for (let i = 0; i < 5; i++) applyDelivery(s, dot);
    const b = applyDelivery(s, run(1));
    const inn = scorecard(s).innings[0];
    assert.equal(inn.legalBalls, 6);
    assert.equal(inn.overs, '1.0');
    assert.equal(inn.runs, 1 + 5 + 1);
    assert.equal(inn.extras.total, 2);
    assert.equal(b.endOfOver, true);
    assert.equal(b.overRuns, 7);
    assert.equal(oversString(13), '2.1');
  });

  test('strike rotates on odd runs and at the end of the over', () => {
    const s = newMatchState(meta, 1, 5);
    const [p1, p2] = [s.innings[0].striker, s.innings[0].nonStriker];
    applyDelivery(s, run(1));
    assert.equal(s.innings[0].striker, p2);
    for (let i = 0; i < 5; i++) applyDelivery(s, dot); // end of over: swap back to p1? p2 faced 5 dots, then swap
    assert.equal(s.innings[0].striker, p1);
  });

  test('ten wickets end the innings and set the target', () => {
    const s = newMatchState(meta, 1, 5);
    applyDelivery(s, run(6));
    let last;
    for (let i = 0; i < 10; i++) last = applyDelivery(s, W);
    assert.equal(last.endOfInnings, true);
    assert.equal(s.current, 2);
    assert.equal(s.innings[1].target, 7);
    assert.equal(scorecard(s).innings[0].wickets, 10);
  });

  test('a successful chase ends the match with the right result', () => {
    const s = newMatchState(meta, 1, 5);
    applyDelivery(s, run(4));
    for (let i = 0; i < 10; i++) applyDelivery(s, W);
    applyDelivery(s, run(4));
    const b = applyDelivery(s, run(1));
    assert.equal(b.endOfMatch, true);
    assert.match(b.result, /won by 10 wickets/);
    assert.equal(s.status, 'complete');
  });

  test('replaying stored balls rebuilds exactly the same state', () => {
    const rng = makeRng('replay');
    const s = newMatchState(meta, 1, 5);
    const balls = [];
    for (let i = 0; i < 40 && s.status !== 'complete'; i++) balls.push({ ...applyDelivery(s, randomOutcome(s, rng, ['F']), { seq: i + 1 }) });
    const r = replay(meta, 1, 5, balls);
    assert.deepEqual(scorecard(r), scorecard(s));
  });

  test('next predictable over: the one after the over in progress; locks on the first delivery', () => {
    const s = newMatchState(meta, 1, 5);
    assert.deepEqual(nextPredictableOver(s), { cycle: 1, innings: 1, over: 0 });
    applyDelivery(s, { runs: 0, extraType: 'wide' }); // even a wide starts the over
    assert.deepEqual(nextPredictableOver(s), { cycle: 1, innings: 1, over: 1 });
    for (let i = 0; i < 6; i++) applyDelivery(s, dot);
    assert.deepEqual(nextPredictableOver(s), { cycle: 1, innings: 1, over: 1 }, 'between overs, the next over is still open');
    for (let i = 0; i < 6 * 3 + 1; i++) applyDelivery(s, dot); // into the last over
    assert.deepEqual(nextPredictableOver(s), { cycle: 1, innings: 2, over: 0 });
  });

  test('simulated innings always produce sane numbers', () => {
    const rng = makeRng('sanity');
    for (let m = 1; m <= 20; m++) {
      const s = newMatchState(meta, m, 5);
      let guard = 0;
      while (s.status !== 'complete' && guard++ < 500) applyDelivery(s, randomOutcome(s, rng, []));
      assert.equal(s.status, 'complete');
      const card = scorecard(s);
      for (const inn of card.innings) {
        assert.ok(inn.legalBalls <= 30);
        assert.ok(inn.wickets <= 10);
        assert.equal(inn.batting.reduce((x, b) => x + b.runs, 0) + inn.extras.total, inn.runs, 'batters + extras = total');
        assert.equal(inn.bowling.reduce((x, b) => x + b.runs, 0), inn.runs, 'bowlers conceded = total');
        assert.equal(inn.overRuns.reduce((x, r) => x + r, 0), inn.runs);
      }
    }
  });
});

describe('AI guardrails', () => {
  const facts = { score: '45/2', overs: '4.3', batting: [{ name: 'Dev Malhotra', runs: 23, balls: 14, strikeRate: 164.29 }] };

  test('numbers are extracted and normalised', () => {
    assert.deepEqual(numbersIn('Malhotra 23 off 14 at 08.50, 45/2'), ['23', '14', '8.5', '45', '2']);
  });
  test('answers that only use numbers from the facts pass', () => {
    assert.ok(isGrounded('Dev Malhotra has 23 off 14 balls, strike rate 164.29. Score 45/2 after 4.3 overs.', facts));
    assert.ok(isGrounded('Strike rate about 164.3', facts), 'one-decimal rounding of a fact is allowed');
  });
  test('an invented number is caught', () => {
    assert.deepEqual(ungroundedNumbers('Dev Malhotra has 23 runs and averages 41.5 this season', facts), ['41.5']);
    assert.ok(!isGrounded('He hit 3 sixes', facts));
  });
});

describe('moderation (local layer)', () => {
  for (const t of ['you are a chutiya', 'f u c k you', 'FUUUUCK this', 'b1tch', 'go die', 'i will kill you', 'thevidiya payya', 'madarchod umpire']) {
    test(`blocks: ${t}`, () => assert.equal(localModeration(t).allowed, false));
  }
  for (const t of ['What a shot yaar!', 'Malhotra is killing it today', 'that bowling was criminal lol', 'Scunthorpe fans assemble', 'class innings', 'Dickson takes a catch']) {
    test(`allows: ${t}`, () => assert.equal(localModeration(t).allowed, true));
  }
});

describe('ask the match (deterministic layer)', () => {
  const s = newMatchState(meta, 1, 5);
  [run(4), run(6), dot, run(1), W, run(2), run(4)].forEach((o) => applyDelivery(s, o));
  const facts = buildFacts(meta, scorecard(s), []);

  test('top scorer comes straight from the data', () => {
    const r = answerDeterministic('Who is the top scorer?', facts);
    const top = facts.innings[0].batting.slice().sort((a, b) => b.runs - a.runs)[0];
    assert.match(r.answer, new RegExp(`${top.name}.* ${top.runs} off ${top.balls}`));
    assert.ok(isGrounded(r.answer, facts));
  });
  test('every deterministic answer is grounded', () => {
    for (const q of ["what's the score", 'run rate?', 'who is batting', 'who is bowling', 'how many sixes', 'how many fours', 'last wicket', 'extras', 'best bowler', 'partnership', 'how many wickets down']) {
      const r = answerDeterministic(q, facts);
      assert.ok(r, q);
      assert.ok(isGrounded(r.answer, facts, [1, 2]), `${q} -> ${r.answer}`);
    }
  });
  test('player questions use that player\'s figures', () => {
    const name = facts.innings[0].batting[0].name;
    const r = answerDeterministic(`How many runs has ${name} scored?`, facts);
    assert.match(r.answer, new RegExp(name));
  });
  test('refuses predictions and outside knowledge', () => {
    assert.equal(answerDeterministic('Who will win?', facts).answer, REFUSAL);
    assert.equal(answerDeterministic('What is Virat Kohli\'s average?', facts).answer, REFUSAL);
  });
  test('unknown questions are not answered by the deterministic layer', () => {
    assert.equal(answerDeterministic('what colour are the stumps', facts), null);
  });
});

describe('commentary + summaries', () => {
  test('template commentary uses only the ball\'s own numbers', () => {
    const s = newMatchState(meta, 1, 5);
    const rng = makeRng('commentary');
    for (let i = 0; i < 60 && s.status !== 'complete'; i++) {
      const b = applyDelivery(s, randomOutcome(s, rng, ['Sub Fielder']), { seq: i + 1 });
      const line = templateCommentary(b);
      const facts = { ...ballFacts(b), runsThisOver: b.overRuns, score: `${b.score.runs}/${b.score.wickets}`, result: b.result };
      assert.ok(isGrounded(line, facts), line);
    }
  });
  test('innings summary has 3 highlights', () => {
    const s = newMatchState(meta, 1, 5);
    const rng = makeRng('summary');
    while (s.current === 1) applyDelivery(s, randomOutcome(s, rng, []));
    const inn = buildFacts(meta, scorecard(s), []).innings[0];
    const sum = deterministicSummary(inn, null);
    assert.equal(sum.highlights.length, 3);
    assert.ok(sum.headline.includes(inn.score));
  });
});
