// My profile stats and the match / season leaderboard scopes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, sleep } from './helpers.js';

test('profile stats and leaderboard scopes', async () => {
  const s = await startServer({ ballIntervalMs: 40 });
  try {
    const a = await s.fan();
    assert.equal((await s.req('GET', '/api/me/stats')).status, 401);
    const open = (await s.req('GET', '/api/matches/demo/predictions/open')).body;
    assert.equal((await s.req('POST', '/api/matches/demo/predictions', { token: a.token, body: { innings: open.innings, over: open.over, bucket: '0-5' } })).status, 201);

    let st;
    for (let i = 0; i < 100; i++) {
      st = (await s.req('GET', '/api/me/stats', { token: a.token })).body;
      if (st.settled) break;
      await sleep(50);
    }
    assert.equal(st.predictions, 1);
    assert.equal(st.settled, 1, 'the over was scored');
    assert.equal(st.user.email, a.email);
    assert.ok([0, 3, 10].includes(st.points));
    assert.equal(st.rank, 1);
    assert.equal(st.achievements.find((x) => x.id === 'first').earned, true);
    assert.equal(st.history[0].bucket, '0-5');
    assert.equal(typeof st.history[0].actualRuns, 'number');

    const season = (await s.req('GET', '/api/matches/demo/leaderboard')).body;
    assert.equal(season.scope, 'season');
    assert.equal(season.leaderboard[0].name, a.user.name);
    const match = (await s.req('GET', '/api/matches/demo/leaderboard?scope=match', { token: a.token })).body;
    assert.equal(match.scope, 'match');
    assert.equal(typeof match.cycle, 'number');
  } finally { await s.close(); }
});
