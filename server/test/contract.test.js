// Contract tests: the exact API the problem statement specifies, against a real server.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openWs, sleep } from './helpers.js';

describe('live server (simulator running fast)', () => {
  let s;
  before(async () => { s = await startServer({ ballIntervalMs: 100 }); await sleep(600); });
  after(async () => { await s.close(); });

  test('GET /api/health -> {status:"ok"}', async () => {
    const r = await s.req('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { status: 'ok' });
  });

  test('signup + login return a token and user; duplicates and bad passwords are rejected', async () => {
    const email = `c${Date.now()}@test.local`;
    const su = await s.req('POST', '/api/auth/signup', { body: { email, password: 'password123', name: 'Contract Fan' } });
    assert.equal(su.status, 201);
    assert.ok(su.body.token);
    assert.equal(su.body.user.email, email);
    assert.equal(su.body.user.role, 'fan');
    assert.equal(su.body.user.password_hash, undefined, 'never leak the hash');

    const dup = await s.req('POST', '/api/auth/signup', { body: { email, password: 'password123', name: 'Again' } });
    assert.equal(dup.status, 409);

    const li = await s.req('POST', '/api/auth/login', { body: { email, password: 'password123' } });
    assert.equal(li.status, 200);
    assert.ok(li.body.token);
    assert.equal(li.body.user.name, 'Contract Fan');

    const bad = await s.req('POST', '/api/auth/login', { body: { email, password: 'wrong-password' } });
    assert.equal(bad.status, 401);

    const me = await s.req('GET', '/api/auth/me', { token: li.body.token });
    assert.equal(me.body.user.email, email);
  });

  test('signup cannot self-assign admin', async () => {
    const r = await s.req('POST', '/api/auth/signup', { body: { email: `x${Date.now()}@test.local`, password: 'password123', name: 'Sneaky', role: 'admin' } });
    assert.equal(r.body.user.role, 'fan');
  });

  test('GET /api/matches lists the always-live demo match', async () => {
    const r = await s.req('GET', '/api/matches');
    assert.equal(r.status, 200);
    assert.ok(r.body.matches.some((m) => m.id === 'demo'));
  });

  test('GET /api/matches/:id/balls?since=<seq> returns every ball after seq, in order', async () => {
    await sleep(500);
    const all = await s.req('GET', '/api/matches/demo/balls?since=0');
    assert.ok(all.body.balls.length >= 3);
    const seqs = all.body.balls.map((b) => b.seq);
    seqs.forEach((q, i) => assert.equal(q, i + 1, 'seq is contiguous from 1'));
    const since = seqs[1];
    const r = await s.req('GET', `/api/matches/demo/balls?since=${since}`);
    assert.ok(r.body.balls.every((b) => b.seq > since));
    assert.equal(r.body.balls[0].seq, since + 1);
    assert.equal(r.body.balls[0].type, 'ball');
  });

  test('unknown match -> 404', async () => {
    const r = await s.req('GET', '/api/matches/nope/balls');
    assert.equal(r.status, 404);
  });

  test('WebSocket replays missed balls in order, then streams live ones with increasing seq', async () => {
    const latest = (await s.req('GET', '/api/matches/demo')).body.lastSeq;
    const since = Math.max(0, latest - 5);
    const c = openWs(s.wsUrl({ matchId: 'demo', since }));
    await c.opened;
    await c.until((m) => m.type === 'ball' && m.seq >= latest + 3, 5000);
    const seqs = c.balls().map((b) => b.seq);
    assert.equal(seqs[0], since + 1, 'first message is the first missed ball');
    seqs.forEach((q, i) => assert.equal(q, since + 1 + i, 'no gaps, no duplicates'));
    c.close();
  });

  test('a reconnecting client gets exactly the balls it missed', async () => {
    const a = openWs(s.wsUrl({ matchId: 'demo' }));
    await a.opened;
    await a.until((m) => m.type === 'ball');
    await a.until((_m, all) => all.filter((x) => x.type === 'ball').length >= 3);
    const last = a.balls().at(-1).seq;
    a.close();
    await sleep(700); // ~7 balls happen while "offline"
    const b = openWs(s.wsUrl({ matchId: 'demo', since: last }));
    await b.opened;
    await b.until((m) => m.type === 'ball' && m.seq >= last + 9, 5000);
    const seqs = b.balls().map((x) => x.seq);
    seqs.forEach((q, i) => assert.equal(q, last + 1 + i));
    const synced = b.msgs.find((m) => m.type === 'synced');
    assert.ok(synced, 'server marks the end of the replay');
    b.close();
  });

  test('fan-out: 20 sockets all receive the same ball within 1 second', async () => {
    const clients = Array.from({ length: 20 }, () => openWs(s.wsUrl({ matchId: 'demo' })));
    await Promise.all(clients.map((c) => c.opened));
    await Promise.all(clients.map((c) => c.until((m) => m.type === 'synced')));
    const allSynced = Date.now();
    const first = await clients[0].until((m) => m.type === 'ball' && m._at > allSynced);
    const got = await Promise.all(clients.map((c) => c.until((m) => m.type === 'ball' && m.seq === first.seq, 3000)));
    for (const m of got) assert.ok(m._at - m.ts < 1000, `latency ${m._at - m.ts}ms`);
    clients.forEach((c) => c.close());
  });

  test('POST /simulate is admin only (401 anon, 403 fan, 200 admin)', async () => {
    assert.equal((await s.req('POST', '/api/matches/demo/simulate', { body: { action: 'status' } })).status, 401);
    const f = await s.fan();
    assert.equal((await s.req('POST', '/api/matches/demo/simulate', { token: f.token, body: { action: 'pause' } })).status, 403);
    const a = await s.admin();
    const ok = await s.req('POST', '/api/matches/demo/simulate', { token: a.token, body: { action: 'status' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.ok, true);
  });
});

describe('manual match (no automatic balls) - predictions, chat, ask', () => {
  let s;
  const bowl = (o) => s.kb.matches.bowl('demo', o);
  const two = { runs: 2, extraType: null, isWicket: false };

  before(async () => { s = await startServer({ ballIntervalMs: 10_000_000 }); });
  after(async () => { await s.close(); });

  test('predictions: open for the next over, one per fan per over, locked once the over starts, scored after', async () => {
    const [a, b, c] = [await s.fan('Asha'), await s.fan('Bala'), await s.fan('Chitra')];
    // Nothing bowled yet: over 0 of innings 1 is open.
    const open = await s.req('GET', '/api/matches/demo/predictions/open');
    assert.deepEqual([open.body.innings, open.body.over], [1, 0]);

    assert.equal((await s.req('POST', '/api/matches/demo/predictions', { body: { innings: 1, over: 0, bucket: '11+' } })).status, 401);
    assert.equal((await s.req('POST', '/api/matches/demo/predictions', { token: a.token, body: { innings: 1, over: 0, bucket: '7-9' } })).status, 400);
    assert.equal((await s.req('POST', '/api/matches/demo/predictions', { token: a.token, body: { innings: 1, over: 0, bucket: '11+' } })).status, 201);
    assert.equal((await s.req('POST', '/api/matches/demo/predictions', { token: a.token, body: { innings: 1, over: 0, bucket: '0-5' } })).status, 409, 'no double predictions');
    assert.equal((await s.req('POST', '/api/matches/demo/predictions', { token: b.token, body: { innings: 1, over: 0, bucket: '6-10' } })).status, 201);
    assert.equal((await s.req('POST', '/api/matches/demo/predictions', { token: c.token, body: { innings: 1, over: 0, bucket: '0-5' } })).status, 201);

    await bowl(two); // over 0 has started
    const late = await s.req('POST', '/api/matches/demo/predictions', { token: (await s.fan()).token, body: { innings: 1, over: 0, bucket: '0-5' } });
    assert.equal(late.status, 423, 'locked when the over starts');
    // ...but over 1 is now open
    assert.equal((await s.req('POST', '/api/matches/demo/predictions', { token: c.token, body: { innings: 1, over: 1, bucket: '0-5' } })).status, 201);
    // and over 2 is not open yet
    assert.equal((await s.req('POST', '/api/matches/demo/predictions', { token: c.token, body: { innings: 1, over: 2, bucket: '0-5' } })).status, 400);

    for (let i = 0; i < 5; i++) await bowl(two); // over 0 = 12 runs -> "11+"
    await sleep(100);
    const lb = await s.req('GET', '/api/matches/demo/leaderboard');
    const pts = Object.fromEntries(lb.body.leaderboard.map((r) => [r.name, r.points]));
    assert.equal(pts.Asha, 10, 'right bucket = 10');
    assert.equal(pts.Bala, 3, 'next bucket = 3');
    assert.equal(pts.Chitra, 0, 'two buckets away = 0');
    assert.equal(lb.body.leaderboard[0].name, 'Asha');
  });

  test('scoreboard: overs count legal balls only, run rate is correct', async () => {
    await bowl({ runs: 0, extraType: 'wide', isWicket: false });
    await bowl({ runs: 4, extraType: 'noball', isWicket: false });
    const snap = (await s.req('GET', '/api/matches/demo')).body;
    const inn = snap.scorecard.innings[0];
    // 6 legal balls of 2 + wide (1) + no-ball (1 + 4)
    assert.equal(inn.runs, 12 + 1 + 5);
    assert.equal(inn.legalBalls, 6);
    assert.equal(inn.overs, '1.0');
    assert.equal(inn.runRate, 18);
  });

  test('chat: auth required, realtime fan-out, AI moderation 422, 5 per 10s rate limit 429', async () => {
    const f = await s.fan('Chatty');
    assert.equal((await s.req('POST', '/api/matches/demo/chat', { body: { text: 'hi' } })).status, 401);

    const sock = openWs(s.wsUrl({ matchId: 'demo' }));
    await sock.opened;
    await sock.until((m) => m.type === 'synced');
    const ok = await s.req('POST', '/api/matches/demo/chat', { token: f.token, body: { text: 'What a shot!' } });
    assert.equal(ok.status, 201);
    const pushed = await sock.until((m) => m.type === 'chat');
    assert.equal(pushed.message.text, 'What a shot!');
    sock.close();

    const abuse = await s.req('POST', '/api/matches/demo/chat', { token: f.token, body: { text: 'you are a f*cking idiot' } });
    assert.equal(abuse.status, 422);
    const threat = await s.req('POST', '/api/matches/demo/chat', { token: f.token, body: { text: 'I will kill you' } });
    assert.equal(threat.status, 422);

    const g = await s.fan('Spammer');
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await s.req('POST', '/api/matches/demo/chat', { token: g.token, body: { text: `msg ${i}` } })).status);
    assert.deepEqual(codes, [201, 201, 201, 201, 201, 429]);
  });

  test('ask: answers from stored data, refuses what the data cannot answer', async () => {
    const facts = await s.kb.matches.factsFor('demo');
    const top = facts.innings[0].batting.slice().sort((x, y) => y.runs - x.runs)[0];
    const r = await s.req('POST', '/api/matches/demo/ask', { body: { question: 'who is the top scorer?' } });
    assert.equal(r.status, 200);
    assert.match(r.body.answer, new RegExp(top.name));
    assert.match(r.body.answer, new RegExp(`\\b${top.runs}\\b`));

    const score = await s.req('POST', '/api/matches/demo/ask', { body: { question: "what's the score?" } });
    assert.match(score.body.answer, /18\/0/);

    for (const q of ['who will win this match?', "what is Kabir Shah's career average?", 'what is the weather like?']) {
      const x = await s.req('POST', '/api/matches/demo/ask', { body: { question: q } });
      assert.equal(x.body.source, 'refusal', q);
    }
    assert.equal((await s.req('POST', '/api/matches/demo/ask', { body: {} })).status, 400);
  });

  test('commentary arrives for every ball and never blocks the feed', async () => {
    const sock = openWs(s.wsUrl({ matchId: 'demo' }));
    await sock.opened;
    await sock.until((m) => m.type === 'synced');
    const ball = await bowl(two);
    const first = await sock.until((m) => m.seq === ball.seq);
    assert.equal(first.type, 'ball', 'the ball is sent before its commentary');
    const c = await sock.until((m) => m.type === 'commentary' && m.seq === ball.seq);
    assert.ok(c.text.length > 5);
    sock.close();
  });
});
