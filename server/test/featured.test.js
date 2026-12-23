import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { featuredMatches, TEAMS } from '../src/engine/teams.js';

test('featured matches have full squads and no player shared with anyone', () => {
  const all = Object.values(TEAMS).flatMap((t) => t.players);
  assert.equal(new Set(all).size, all.length);
  for (const f of featuredMatches()) for (const c of [f.teamA, f.teamB]) assert.equal(TEAMS[c].players.length, 11);
});

test('featured matches run beside the leagues and stay out of season tables', async () => {
  const s = await startServer({ demoMatches: 1, featuredMatches: true });
  try {
    const { matches } = await (await fetch(`${s.base}/api/matches`)).json();
    assert.deepEqual(matches.map((m) => m.id), ['demo', 'f01', 'f02', 'f03', 'f04', 'f05']);
    assert.equal(matches.find((m) => m.id === 'f02').teams.map((t) => t.name).join(' v '), 'India v Sri Lanka');
    const stats = await (await fetch(`${s.base}/api/sim/stats`)).json();
    assert.ok(stats.leagues.every((l) => !/Big Bash|ILT20|India|Australia/.test(l.name)));
    assert.ok(stats.teams.every((t) => !['IN', 'SL', 'THU'].includes(t.code)));
  } finally { await s.close(); }
});
