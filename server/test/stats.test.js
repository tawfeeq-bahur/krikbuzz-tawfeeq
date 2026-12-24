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
  const fixtures = [{ id: 'demo', title: DEMO_MATCH.title, venue: DEMO_MATCH.venue, teamA: 'CSK', teamB: 'MI', oversPerInnings: 1 }];
  const s = buildStats({ fixtures, teams: TEAMS, results: [r2, r1] });

  assert.equal(s.matches, 2);
  const table = s.leagues[0].table;
  assert.equal(table.length, 2);
  // Cycle 1: CSK batted first and won. Cycle 2: CSK batted second and won the chase.
  const chn = s.teams.find((t) => t.code === 'CSK');
  assert.equal(r1.winner, 'CSK');
  assert.equal(r2.winner, 'CSK');
  assert.deepEqual([chn.played, chn.won, chn.points], [2, 2, 4]);
  assert.deepEqual(chn.form, ['W', 'W']);
  assert.equal(table[0].code, 'CSK');
  assert.ok(chn.nrr > 0);

  assert.equal(s.records.highestTotal.runs, 18);
  assert.equal(s.records.biggestRunsWin.margin, 13);
  assert.equal(s.records.bestOver.runs, 18);
  const top = [...s.players].sort((a, b) => b.bat.runs - a.bat.runs)[0];
  assert.ok(top.bat.runs > 0);
  assert.ok(s.players.some((p) => p.bowl.wickets === 1));
  assert.equal(s.recent[0].cycle, 2);
});

test('a match that finishes while the server runs reaches the season tables', async () => {
  const { startServer } = await import('./helpers.js');
  const s = await startServer({ oversPerInnings: 1, ballIntervalMs: 20 });
  try {
    let stats;
    for (let i = 0; i < 60; i++) {
      stats = await (await fetch(`${s.base}/api/sim/stats`)).json();
      if (stats.matches) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(stats.matches >= 1);
    assert.equal(stats.recent[0].matchId, 'demo');
    assert.equal(stats.leagues[0].table.reduce((n, t) => n + t.played, 0), stats.matches * 2);
  } finally { await s.close(); }
});
