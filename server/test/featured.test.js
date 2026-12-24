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
    const featuredTitles = new Set(featuredMatches().map((f) => f.title));
    assert.ok(stats.leagues.every((l) => !featuredTitles.has(l.name)));
    assert.ok(stats.teams.every((t) => !['IN', 'SL', 'THU'].includes(t.code)));
  } finally { await s.close(); }
});

test('a fixture whose overs change starts a fresh match on the next boot', async () => {
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const file = join(mkdtempSync(join(tmpdir(), 'kb-')), 'db.sqlite');
  const get = async (s) => (await (await fetch(`${s.base}/api/matches`)).json()).matches.find((m) => m.id === 'demo');
  let s = await startServer({ sqlitePath: file, oversPerInnings: 5 });
  await new Promise((r) => setTimeout(r, 1500));
  const before = await get(s);
  await s.close();
  s = await startServer({ fresh: false, sqlitePath: file, oversPerInnings: 20 });
  try {
    const after = await get(s);
    assert.equal(after.oversPerInnings, 20);
    assert.equal(after.cycle, before.cycle + 1);
  } finally { await s.close(); }
});
