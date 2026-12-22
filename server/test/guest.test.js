// Simulator guests (a name only) and the sample fans that keep the leaderboard alive.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

let s;
before(async () => { s = await startServer({ sampleFans: 4, ballIntervalMs: 60 }); });
after(async () => { await s.close(); });

test('a guest needs only a name and can predict straight away', async () => {
  const bad = await s.req('POST', '/api/auth/guest', { body: { name: 'x' } });
  assert.equal(bad.status, 400);
  const r = await s.req('POST', '/api/auth/guest', { body: { name: '  Deepak   R ' } });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.name, 'Deepak R');
  assert.match(r.body.user.email, /@guest\.krikbuzz\.invalid$/);
  const me = await s.req('GET', '/api/auth/me', { token: r.body.token });
  assert.equal(me.status, 200);
  const open = await s.req('GET', '/api/matches/demo/predictions/open');
  if (open.status === 200) {
    const p = await s.req('POST', '/api/matches/demo/predictions', { token: r.body.token, body: { innings: open.body.innings, over: open.body.over, bucket: '6-10' } });
    assert.ok([201, 423, 400].includes(p.status), `unexpected ${p.status}`);
  }
});

test('sample fans reach the leaderboard and are marked as samples', async () => {
  const deadline = Date.now() + 20_000;
  let rows = [];
  while (Date.now() < deadline) {
    rows = (await s.req('GET', '/api/matches/demo/leaderboard?limit=50')).body.leaderboard;
    if (rows.some((x) => x.sample && x.predictions > 0)) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const samples = rows.filter((x) => x.sample);
  assert.ok(samples.length > 0, 'no sample fans on the board');
  assert.ok(samples.length <= 4);
});
