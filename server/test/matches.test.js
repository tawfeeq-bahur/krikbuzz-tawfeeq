// Several simulated matches side by side, each one its own game.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openWs, sleep } from './helpers.js';
import { TEAMS, demoMatches } from '../src/engine/teams.js';

let s;
after(async () => { await s?.close(); });

test('24 fixtures share no team and no player', () => {
  const all = demoMatches(24);
  assert.equal(all.length, 24);
  const codes = all.flatMap((m) => [m.teamA, m.teamB]);
  assert.equal(new Set(codes).size, 48);
  const players = codes.flatMap((c) => TEAMS[c].players);
  assert.equal(new Set(players).size, players.length);
});

test('every match is live, and balls, chat and predictions stay inside their own match', async () => {
  s = await startServer({ demoMatches: 24, ballIntervalMs: 150 });
  await sleep(800);
  const { matches } = (await s.req('GET', '/api/matches')).body;
  assert.equal(matches.length, 24);
  assert.ok(matches.every((m) => m.lastSeq > 0), 'all of them are bowling');
  assert.ok(new Set(matches.map((m) => `${m.innings.length}:${m.score.overs}`)).size > 5, 'at different stages');

  const sock = openWs(s.wsUrl({ matchId: 'd05' }));
  await sock.until((_, all) => all.filter((m) => m.type === 'ball').length >= 2);
  assert.ok(sock.balls().every((b) => b.matchId === 'd05'));
  sock.close();

  const d05 = (await s.req('GET', '/api/matches/d05/balls?since=0')).body.balls;
  d05.forEach((b, i) => assert.equal(b.seq, i + 1, 'its own contiguous seq'));

  const { token } = await s.fan();
  await s.req('POST', '/api/matches/d05/chat', { token, body: { text: 'only in match five' } });
  const open = (await s.req('GET', '/api/matches/d05/predictions/open')).body;
  await s.req('POST', '/api/matches/d05/predictions', { token, body: { innings: open.innings, over: open.over, bucket: '6-10' } });
  assert.equal((await s.req('GET', '/api/matches/d06/chat')).body.messages.length, 0);
  assert.equal((await s.req('GET', '/api/matches/d06/predictions/me', { token })).body.predictions.length, 0);
});

test('only the last few games of a fixture are kept, and seq never restarts', async () => {
  const one = await startServer({ simulator: false, oversPerInnings: 1 });
  try {
    for (let i = 0; i < 90; i++) await one.kb.matches.bowl('demo', { runs: 1, extraType: null, isWicket: false });
    const balls = await one.kb.store.ballsSince('demo', 0);
    const cycles = [...new Set(balls.map((b) => b.cycle))];
    assert.ok(cycles.length <= 3 && cycles[0] > 1, `kept cycles ${cycles}`);
    assert.equal(balls.at(-1).seq, 90);
  } finally { await one.close(); }
});
