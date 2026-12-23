import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyDelivery, newMatchState } from '../src/engine/cricket.js';
import { TEAMS, DEMO_MATCH } from '../src/engine/teams.js';
import { resultRecord, buildStats } from '../src/stats.js';

// Play a full one-over-a-side match from a fixed list of outcomes.
function play(cycle, runsA, runsB) {
  const meta = { ...DEMO_MATCH, oversPerInnings: 1 };
  const st = newMatchState(meta, cycle, 1);
  for (const r of runsA) applyDelivery(st, { runs: r, extraType: null, isWicket: false });
  for (const r of runsB) { if (st.status === 'complete') break; applyDelivery(st, r === 'W' ? { runs: 0, isWicket: true, wicketKind: 'bowled' } : { runs: r, extraType: null, isWicket: false }); }
  return { matchId: 'demo', cycle, ts: cycle * 1000, ...resultRecord(meta, st) };
}

test('standings, players and records come from finished matches', () => {
  const r1 = play(1, [6, 6, 1, 0, 4, 1], [1, 1, 'W', 0, 2, 1]); // first side wins by 13
  const r2 = play(2, [1, 1, 1, 1, 1, 1], [4, 4]); // chasing side wins in 2 balls
  const fixtures = [{ id: 'demo', title: DEMO_MATCH.title, venue: DEMO_MATCH.venue, teamA: 'CHN', teamB: 'MUM', oversPerInnings: 1 }];
  const s = buildStats({ fixtures, teams: TEAMS, results: [r2, r1] });

  assert.equal(s.matches, 2);
  const table = s.leagues[0].table;
  assert.equal(table.length, 2);
  // Cycle 1: CHN batted first and won. Cycle 2: CHN batted second and won the chase.
  const chn = s.teams.find((t) => t.code === 'CHN');
  assert.equal(r1.winner, 'CHN');
  assert.equal(r2.winner, 'CHN');
  assert.deepEqual([chn.played, chn.won, chn.points], [2, 2, 4]);
  assert.deepEqual(chn.form, ['W', 'W']);
  assert.equal(table[0].code, 'CHN');
  assert.ok(chn.nrr > 0);

  assert.equal(s.records.highestTotal.runs, 18);
  assert.equal(s.records.biggestRunsWin.margin, 13);
  assert.equal(s.records.bestOver.runs, 18);
  const top = [...s.players].sort((a, b) => b.bat.runs - a.bat.runs)[0];
  assert.ok(top.bat.runs > 0);
  assert.ok(s.players.some((p) => p.bowl.wickets === 1));
  assert.equal(s.recent[0].cycle, 2);
});
