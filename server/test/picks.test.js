// Winner picks and chat rooms on real matches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { winnerOf } from '../src/real/feed.js';

const iso = (h) => new Date(Date.now() + h * 3600e3).toISOString().slice(0, 19);

test('winnerOf reads the result line', () => {
  const m = (status, state = 'result') => ({ state, status, teams: [{ name: 'Namibia', short: 'NAM' }, { name: 'United Arab Emirates', short: 'UAE' }] });
  assert.equal(winnerOf(m('Namibia won by 4 wkts')), 'Namibia');
  assert.equal(winnerOf(m('UAE won by 20 runs')), 'United Arab Emirates');
  assert.equal(winnerOf(m('Match tied')), null);
  assert.equal(winnerOf(m('No result')), null);
  assert.equal(winnerOf(m('Namibia won by 4 wkts', 'live')), null);
});

test('picks: open before and during, scored from the result; real chat rooms', async () => {
  const rows = [
    { id: 'up1', dateTimeGMT: iso(5), matchType: 't20', status: 'Match starts soon', ms: 'fixture', t1: 'United Arab Emirates [UAE]', t2: 'Namibia [NAM]', t1s: '', t2s: '', series: 'T20 Tri-Series' },
    { id: 'lv1', dateTimeGMT: iso(-1), matchType: 't20', status: 'Nepal need 40 runs in 30 balls', ms: 'live', t1: 'Kuwait [KUW]', t2: 'Nepal [NEP]', t1s: '150/4 (20)', t2s: '111/2 (15)', series: 'Asia Cup' },
  ];
  const cricketFetch = async (url) => {
    const path = new URL(url).pathname.split('/').pop();
    const data = { cricScore: rows, currentMatches: [] }[path] || null;
    return Response.json({ status: 'success', info: { hitsToday: 1, hitsLimit: 100 }, data });
  };
  const s = await startServer({ cricket: { apiKey: 'k', baseUrl: 'https://api.test/v1', listMs: 0, detailsMs: 600_000, liveCardMs: 600_000, reserve: 5, timeoutMs: 1000 }, cricketFetch });
  try {
    const a = await s.fan(); const b = await s.fan();
    await s.req('GET', '/api/real/matches');
    assert.equal((await s.req('POST', '/api/real/up1/pick', { body: { team: 'Namibia' } })).status, 401);
    assert.equal((await s.req('POST', '/api/real/up1/pick', { token: a.token, body: { team: 'India' } })).status, 400);
    assert.equal((await s.req('POST', '/api/real/up1/pick', { token: a.token, body: { team: 'Namibia' } })).status, 201);
    assert.equal((await s.req('POST', '/api/real/up1/pick', { token: b.token, body: { team: 'United Arab Emirates' } })).status, 201);
    const live = await s.req('POST', '/api/real/lv1/pick', { token: a.token, body: { team: 'Nepal' } });
    assert.equal(live.body.mine.early, false, 'a pick during the match is a late pick');

    const counts = (await s.req('GET', '/api/real/up1/picks', { token: a.token })).body;
    assert.equal(counts.total, 2);
    assert.equal(counts.mine.team, 'Namibia');
    assert.equal(counts.open, true);

    // The fixture finishes: Namibia win.
    Object.assign(rows[0], { ms: 'result', status: 'Namibia won by 4 wkts', t1s: '140/8 (20)', t2s: '141/6 (19.2)' });
    const after = (await s.req('GET', '/api/real/up1/picks')).body;
    assert.equal(after.winner, 'Namibia');
    assert.equal(after.open, false);
    assert.equal((await s.req('POST', '/api/real/up1/pick', { token: b.token, body: { team: 'Namibia' } })).status, 423);
    const meA = (await s.req('GET', '/api/real/picks/me', { token: a.token })).body;
    assert.equal(meA.points, 10);
    assert.equal(meA.picks.find((p) => p.matchId === 'up1').status, 'won');
    assert.equal(meA.picks.find((p) => p.matchId === 'lv1').status, 'open');
    const meB = (await s.req('GET', '/api/real/picks/me', { token: b.token })).body;
    assert.equal(meB.points, 0);
    const board = (await s.req('GET', '/api/real/picks/board')).body;
    assert.equal(board.leaderboard[0].name, a.user.name);

    // Chat room for a real match.
    assert.equal((await s.req('GET', '/api/matches/real-nope/chat')).status, 404);
    assert.equal((await s.req('POST', '/api/matches/real-lv1/chat', { token: a.token, body: { text: 'Nepal can chase this' } })).status, 201);
    const chat = (await s.req('GET', '/api/matches/real-lv1/chat')).body;
    assert.equal(chat.messages.at(-1).text, 'Nepal can chase this');
  } finally { await s.close(); }
});
