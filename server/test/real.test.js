// Real cricket feed: normalising CricketData.org payloads, caching inside the 100-calls-a-day
// quota, serving the last good copy on errors, full scorecards, and grounded Ask.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { normaliseMatch, normaliseScoreRow, parseScoreText, assignInnings, mergeLists, normaliseScorecard } from '../src/real/feed.js';

const iso = (h) => new Date(Date.now() + h * 3600e3).toISOString().slice(0, 19);
const CURRENT = [
  { id: 'a1', name: 'Canada vs Uganda, 28th Match, ICC CWC Qualifiers Playoff', matchType: 'odi', status: 'Canada won by 96 runs', venue: 'Harare Sports Club', dateTimeGMT: iso(-8), teams: ['Canada', 'Uganda'], teamInfo: [{ name: 'Canada', shortname: 'CAN', img: 'https://h.cricapi.com/img/can.png' }, { name: 'Uganda', shortname: 'UGA', img: 'javascript:alert(1)' }], score: [{ r: 264, w: 9, o: 50, inning: 'Canada Inning 1' }, { r: 168, w: 10, o: 32.1, inning: 'Uganda Inning 1' }], matchStarted: true, matchEnded: true },
];
const SCORE = [
  { id: 'b2', dateTimeGMT: iso(-2), matchType: 't20', status: 'Nepal need 40 runs in 30 balls', ms: 'live', t1: 'Kuwait [KUW]', t2: 'Nepal [NEP]', t1s: '150/4 (20)', t2s: '111/2 (15)', t1img: 'https://g.cricapi.com/k.webp', t2img: '', series: 'Asia Cup' },
  { id: 'c3', dateTimeGMT: iso(20), matchType: 'odi', status: 'Match starts soon', ms: 'fixture', t1: 'United Arab Emirates [UAE]', t2: 'Namibia [NAM]', t1s: '', t2s: '', series: 'CWC League 2' },
  { id: 'a1', dateTimeGMT: iso(-8), matchType: 'odi', status: 'Canada won by 96 runs', ms: 'result', t1: 'Canada [CAN]', t2: 'Uganda [UGA]', t1s: '264/9 (50)', t2s: '168 (32.1)', series: 'ICC CWC Qualifiers Playoff' },
  { id: 'old', dateTimeGMT: iso(-24 * 9), matchType: 't20', status: 'X won', ms: 'result', t1: 'X', t2: 'Y', t1s: '1/0 (1)', t2s: '' },
];
const SCORECARD = { ...CURRENT[0], tossWinner: 'uganda', tossChoice: 'bowl', matchWinner: 'Canada', scorecard: [
  { inning: 'canada Inning 1', batting: [{ batsman: { name: 'Navneet Dhaliwal' }, 'dismissal-text': 'c X b Y', r: 88, b: 97, '4s': 9, '6s': 2, sr: 90.72 }, { batsman: { name: 'Aaron Johnson' }, 'dismissal-text': 'lbw b Z', r: 41, b: 30, '4s': 6, '6s': 1, sr: 136.67 }], bowling: [{ bowler: { name: 'Riazat Ali Shah' }, o: 10, m: 1, r: 44, w: 3, wd: 2, nb: 0, eco: 4.4 }], extras: {} },
  { inning: 'Canada,Uganda Inning 1', batting: [{ batsman: { name: 'Riazat Ali Shah' }, 'dismissal-text': 'b Kaleem Sana', r: 52, b: 60, '4s': 5, '6s': 1, sr: 86.67 }], bowling: [{ bowler: { name: 'Kaleem Sana' }, o: 7.1, m: 2, r: 21, w: 4, wd: 0, nb: 0, eco: 2.93 }] },
] };

describe('real cricket: normalising', () => {
  test('currentMatches rows: drops unsafe images, assigns innings to the right team', () => {
    const can = normaliseMatch(CURRENT[0]);
    assert.equal(can.format, 'ODI');
    assert.equal(can.series, 'ICC CWC Qualifiers Playoff');
    assert.deepEqual(can.score[1], { inning: 'Uganda innings', team: 'Uganda', runs: 168, wickets: 10, overs: 32.1 });
    assert.equal(can.teams[1].img, null, 'non-https images are dropped');
  });
  test('cricScore rows and score text', () => {
    const r = normaliseScoreRow(SCORE[0]);
    assert.equal(r.state, 'live');
    assert.deepEqual(r.teams.map((t) => t.short), ['KUW', 'NEP']);
    assert.deepEqual(r.score.map((s) => [s.team, s.runs, s.wickets, s.overs]), [['Kuwait', 150, 4, 20], ['Nepal', 111, 2, 15]]);
    assert.deepEqual(parseScoreText('250 & 180/4 (45.2)', 'India').map((s) => [s.runs, s.wickets, s.overs]), [[250, 10, null], [180, 4, 45.2]]);
    assert.equal(normaliseScoreRow(SCORE[1]).state, 'upcoming');
  });
  test('messy innings labels', () => {
    const r = assignInnings([{ inning: 'jammu and kashmir Inning 1' }, { inning: 'Jammu and Kashmir,Hyderabad Inning 1' }], ['Jammu and Kashmir', 'Hyderabad'], 'odi');
    assert.deepEqual(r.map((x) => x.team), ['Jammu and Kashmir', 'Hyderabad']);
    const t = assignInnings([{ inning: 'India Inning 1' }, { inning: 'England Inning 1' }, { inning: 'India Inning 2' }], ['India', 'England'], 'test');
    assert.deepEqual(t.map((x) => x.inning), ['India innings 1', 'England innings 1', 'India innings 2']);
  });
  test('merge: details enrich the list, order live > upcoming > results, old results dropped', () => {
    const list = mergeLists(SCORE.map(normaliseScoreRow), CURRENT.map(normaliseMatch));
    assert.deepEqual(list.map((m) => m.id), ['b2', 'c3', 'a1']);
    assert.equal(list[2].venue, 'Harare Sports Club');
  });
  test('scorecard', () => {
    const sc = normaliseScorecard(SCORECARD);
    assert.deepEqual(sc.innings.map((i) => i.team), ['Canada', 'Uganda']);
    assert.equal(sc.innings[0].batting[0].runs, 88);
    assert.equal(sc.innings[1].bowling[0].wickets, 4);
    assert.deepEqual(sc.toss, { winner: 'uganda', choice: 'bowl' });
  });
});

describe('real cricket: API', () => {
  test('without a key the endpoint says it is not configured', async () => {
    const s = await startServer({ cricket: { apiKey: '', baseUrl: 'http://x' } });
    try {
      const r = await s.req('GET', '/api/real/matches');
      assert.equal(r.body.configured, false);
      assert.deepEqual(r.body.matches, []);
    } finally { await s.close(); }
  });

  test('caching, quota guard, stale copy, scorecard and grounded Ask', async () => {
    const calls = {}; let fail = false; let hits = 10;
    const cricketFetch = async (url) => {
      const path = new URL(url).pathname.split('/').pop();
      calls[path] = (calls[path] || 0) + 1;
      assert.match(String(url), /apikey=k123/);
      if (fail) return new Response('boom', { status: 503 });
      hits++;
      const data = { cricScore: SCORE, currentMatches: CURRENT, match_scorecard: SCORECARD }[path];
      return Response.json({ status: 'success', info: { hitsToday: hits, hitsLimit: 100 }, data });
    };
    const s = await startServer({ cricket: { apiKey: 'k123', baseUrl: 'https://api.test/v1', listMs: 60_000, detailsMs: 60_000, liveCardMs: 60_000, reserve: 12, timeoutMs: 1000 }, cricketFetch });
    try {
      const [a, b] = await Promise.all([s.req('GET', '/api/real/matches'), s.req('GET', '/api/real/matches')]);
      assert.deepEqual(calls, { cricScore: 1, currentMatches: 1 }, 'concurrent requests share one call each');
      assert.deepEqual(a.body.matches.map((m) => m.id), ['b2', 'c3', 'a1']);
      assert.deepEqual(b.body.matches, a.body.matches);
      assert.equal(a.body.quota.used, 12);
      await s.req('GET', '/api/real/matches');
      assert.deepEqual(calls, { cricScore: 1, currentMatches: 1 }, 'cached within the refresh window');

      // Full scorecard for a finished match is fetched once and kept.
      const d1 = await s.req('GET', '/api/real/a1');
      assert.equal(d1.status, 200);
      assert.equal(d1.body.scorecard.innings[0].batting[0].name, 'Navneet Dhaliwal');
      await s.req('GET', '/api/real/a1');
      assert.equal(calls.match_scorecard, 1);
      const up = await s.req('GET', '/api/real/c3');
      assert.equal(up.body.scorecard, null);
      assert.equal(up.body.reason, 'not_started', 'no call spent on a match that has not started');
      assert.equal(calls.match_scorecard, 1);

      const ask = async (q, id = 'a1') => (await s.req('POST', `/api/real/${id}/ask`, { body: { question: q } })).body;
      assert.equal((await ask('Who was the top scorer?')).answer, 'Navneet Dhaliwal (Canada) top-scored with 88 off 97 balls.');
      assert.equal((await ask('Who was the best bowler?')).answer, 'Kaleem Sana has the best figures: 4/21 in 7.1 overs.');
      assert.equal((await ask('Who won?')).answer, 'Canada won by 96 runs.');
      assert.equal((await ask('Who will win the next one?', 'b2')).source, 'refusal');
      assert.equal((await ask('What is his career average?')).source, 'refusal', 'no LLM, no data: refuse');
      assert.equal((await s.req('POST', '/api/real/nope/ask', { body: { question: 'score?' } })).status, 404);

      // API down: forced refresh serves the last good copy, marked stale. Admin only.
      fail = true;
      const { token } = await s.admin();
      const forced = await s.req('POST', '/api/real/refresh', { token });
      assert.equal(forced.body.stale, true);
      assert.equal(forced.body.matches.length, 3);
      const fan = await s.fan();
      assert.equal((await s.req('POST', '/api/real/refresh', { token: fan.token })).status, 403);

      // Quota guard: near the daily limit no background refresh is attempted.
      fail = false; hits = 95;
      const before = { ...calls };
      await s.req('POST', '/api/real/refresh', { token }); // spends calls, reports 96+ used
      const after = { ...calls };
      await s.req('POST', '/api/real/refresh', { token });
      assert.deepEqual(calls, after, 'over the reserve: serve cache, make no calls');
      assert.ok(after.cricScore > before.cricScore);
    } finally { await s.close(); }
  });
});
