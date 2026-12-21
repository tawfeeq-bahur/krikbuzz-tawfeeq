// Real cricket feed: normalising the CricketData.org payload, caching against the
// 100-calls-a-day quota, serving the last good copy on errors, and grounded Ask.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { normaliseMatch, sortMatches } from '../src/real/feed.js';

const SAMPLE = {
  status: 'success',
  info: { hitsToday: 7, hitsLimit: 100 },
  data: [
    { id: 'a1', name: 'Canada vs Uganda, 28th Match', matchType: 'odi', status: 'Canada won by 96 runs', venue: 'Harare Sports Club', dateTimeGMT: '2026-12-21T08:00:00', teams: ['Canada', 'Uganda'], teamInfo: [{ name: 'Canada', shortname: 'CAN', img: 'https://h.cricapi.com/img/can.png' }, { name: 'Uganda', shortname: 'UGA', img: 'javascript:alert(1)' }], score: [{ r: 264, w: 9, o: 50, inning: 'Canada Inning 1' }, { r: 168, w: 10, o: 32.1, inning: 'Uganda Inning 1' }], matchStarted: true, matchEnded: true },
    { id: 'b2', name: 'Nepal vs Kuwait', matchType: 't20', status: 'Nepal need 40 runs in 30 balls', venue: 'Kirtipur', dateTimeGMT: '2026-12-21T10:00:00', teams: ['Nepal', 'Kuwait'], score: [{ r: 150, w: 4, o: 20, inning: 'Kuwait Inning 1' }, { r: 111, w: 2, o: 15, inning: 'Nepal Inning 1' }], matchStarted: true, matchEnded: false },
    { id: 'c3', name: 'UAE vs Namibia', matchType: 'odi', status: 'Match starts at Dec 22, 05:30 GMT', venue: 'Dubai', dateTimeGMT: '2026-12-22T05:30:00', teams: ['United Arab Emirates', 'Namibia'], matchStarted: false, matchEnded: false },
  ],
};

describe('real cricket: normalising', () => {
  test('maps the API shape, drops unsafe image urls, orders live > results > upcoming', () => {
    const list = sortMatches(SAMPLE.data.map(normaliseMatch));
    assert.deepEqual(list.map((m) => m.state), ['live', 'result', 'upcoming']);
    const can = list.find((m) => m.id === 'a1');
    assert.equal(can.format, 'ODI');
    assert.deepEqual(can.score[1], { inning: 'Uganda innings', team: 'Uganda', runs: 168, wickets: 10, overs: 32.1 });
    assert.equal(can.teams[0].img, 'https://h.cricapi.com/img/can.png');
    assert.equal(can.teams[1].img, null, 'non-https images are dropped');
    assert.equal(can.startsAt, '2026-12-21T08:00:00.000Z');
    assert.equal(list[2].teams[0].short, 'UAE');
  });
});

test('fixes the API\'s messy innings labels', async () => {
  const { assignInnings } = await import('../src/real/feed.js');
  const teams = ['Jammu and Kashmir', 'Hyderabad'];
  const r = assignInnings([{ inning: 'jammu and kashmir Inning 1', runs: 321 }, { inning: 'Jammu and Kashmir,Hyderabad Inning 1', runs: 322 }], teams, 'odi');
  assert.deepEqual(r.map((x) => x.team), ['Jammu and Kashmir', 'Hyderabad']);
  const t = assignInnings([{ inning: 'India Inning 1' }, { inning: 'England Inning 1' }, { inning: 'India Inning 2' }], ['India', 'England'], 'test');
  assert.deepEqual(t.map((x) => x.inning), ['India innings 1', 'England innings 1', 'India innings 2']);
});

describe('real cricket: API', () => {
  test('without a key the endpoint says it is not configured', async () => {
    const s = await startServer({ cricket: { apiKey: '', baseUrl: 'http://x', refreshMs: 60_000 } });
    try {
      const r = await s.req('GET', '/api/real/matches');
      assert.equal(r.status, 200);
      assert.equal(r.body.configured, false);
      assert.deepEqual(r.body.matches, []);
    } finally { await s.close(); }
  });

  test('caches inside the refresh window, serves stale on errors, answers only from data', async () => {
    let calls = 0; let fail = false;
    const cricketFetch = async (url) => {
      calls++;
      assert.match(String(url), /currentMatches\?apikey=k123/);
      if (fail) return new Response('boom', { status: 503 });
      return Response.json(SAMPLE);
    };
    const s = await startServer({ cricket: { apiKey: 'k123', baseUrl: 'https://api.test/v1', refreshMs: 60_000, timeoutMs: 1000 }, cricketFetch });
    try {
      const [a, b] = await Promise.all([s.req('GET', '/api/real/matches'), s.req('GET', '/api/real/matches')]);
      assert.equal(calls, 1, 'concurrent requests share one API call');
      assert.equal(a.body.configured, true);
      assert.equal(a.body.matches.length, 3);
      assert.deepEqual(a.body.quota, { used: 7, limit: 100 });
      assert.deepEqual(b.body.matches, a.body.matches);
      await s.req('GET', '/api/real/matches');
      assert.equal(calls, 1, 'cached within the refresh window');

      fail = true;
      const { token } = await s.admin();
      const forced = await s.req('POST', '/api/real/refresh', { token });
      assert.equal(calls, 2);
      assert.equal(forced.body.stale, true, 'API down: last good copy, marked stale');
      assert.equal(forced.body.matches.length, 3);

      const fan = await s.fan();
      assert.equal((await s.req('POST', '/api/real/refresh', { token: fan.token })).status, 403);

      const ask = (q, id = 'a1') => s.req('POST', `/api/real/${id}/ask`, { body: { question: q } });
      assert.match((await ask('What was the score?')).body.answer, /264\/9 \(50 ov\).*168\/10 \(32\.1 ov\)/);
      assert.equal((await ask('Who won?')).body.answer, 'Canada won by 96 runs.');
      assert.equal((await ask('Who will win the next one?', 'b2')).body.source, 'refusal');
      assert.equal((await ask('How many sixes did the opener hit?')).body.source, 'refusal', 'no LLM, no data: refuse');
      assert.equal((await ask('score?', 'nope')).status, 404);
    } finally { await s.close(); }
  });
});
