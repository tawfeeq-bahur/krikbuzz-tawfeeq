// Friends leagues, calling overs ahead, highlights, finished matches, team alerts, previews.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from './helpers.js';
import { pickHighlights } from '../src/highlights.js';
import { createPush } from '../src/push.js';
import { openDb } from '../src/db.js';
import { createStore } from '../src/store.js';

let s; let dist;
before(async () => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<html><head></head><body></body></html>');
  s = await startServer({ ballIntervalMs: 60_000, webDist: dist, publicUrl: 'https://krikbuzz.test' });
});
after(async () => { await s.close(); fs.rmSync(dist, { recursive: true, force: true }); });
const RUN = { runs: 1, extraType: null, isWicket: false };
const over = async (o = RUN) => { for (let i = 0; i < 6; i++) await s.kb.matches.bowl('demo', { ...o }); };

test('a league: make, preview, join, table from the day it began, leave', async () => {
  const [a, b, c] = [await s.fan('Asha'), await s.fan('Bala'), await s.fan('Chitra')];
  assert.equal((await s.req('POST', '/api/leagues', { body: { name: 'Office XI' } })).status, 401);
  const made = await s.req('POST', '/api/leagues', { token: a.token, body: { name: 'Office XI' } });
  assert.equal(made.status, 201);
  const { code } = made.body.league;
  assert.match(code, /^[A-HJKMNP-Z2-9]{6}$/);
  const peek = (await s.req('GET', `/api/leagues/${code.toLowerCase()}`, { token: b.token })).body;
  assert.equal(peek.league.name, 'Office XI');
  assert.deepEqual([peek.member, peek.table], [false, []], 'only members see the table');
  await s.req('POST', `/api/leagues/${code}/join`, { token: b.token });
  await s.req('POST', `/api/leagues/${code}/join`, { token: b.token });
  assert.equal((await s.req('POST', '/api/leagues/ZZZZZZ/join', { token: c.token })).status, 404);
  const open = (await s.req('GET', '/api/matches/demo/predictions/open')).body;
  await s.req('POST', '/api/matches/demo/predictions', { token: b.token, body: { innings: open.innings, over: open.over, bucket: '6-10' } });
  await over();
  let t;
  for (let i = 0; i < 40; i++) { t = (await s.req('GET', `/api/leagues/${code}`, { token: a.token })).body; if (t.table[0].points) break; await new Promise((r) => setTimeout(r, 25)); }
  assert.deepEqual(t.table.map((r) => [r.rank, r.name, r.points]), [[1, 'Bala', 10], [2, 'Asha', 0]]);
  const mine = (await s.req('GET', '/api/leagues', { token: a.token })).body.leagues[0];
  assert.equal(mine.rank, t.table.find((r) => r.userId === a.user.id).rank, 'the list says where you stand');
  await s.req('POST', `/api/leagues/${code}/leave`, { token: b.token });
  assert.equal((await s.req('GET', `/api/leagues/${code}`)).body.league.members, 1);
  await s.req('POST', `/api/leagues/${code}/leave`, { token: a.token });
  assert.equal((await s.req('GET', `/api/leagues/${code}`)).status, 404, 'closes with its owner');
});

test('overs can be called two ahead, no further', async () => {
  const f = await s.fan();
  const open = (await s.req('GET', '/api/matches/demo/predictions/open')).body;
  assert.deepEqual(open.ahead.map((x) => x.over), [open.over + 1, open.over + 2]);
  const call = (n, extra) => s.req('POST', '/api/matches/demo/predictions', { token: f.token, body: { innings: open.innings, over: open.over + n, bucket: '0-5', ...extra } });
  assert.equal((await call(1)).status, 400, 'without asking for it, only the next over is open');
  assert.equal((await call(2, { ahead: true })).status, 201);
  assert.equal((await call(2, { ahead: true })).status, 409);
  assert.equal((await call(3, { ahead: true })).status, 400);
});

test('highlights while it is played, then a finished match with its card', async () => {
  await s.kb.matches.bowl('demo', { runs: 6, extraType: null, isWicket: false });
  const live = (await s.req('GET', '/api/matches/demo/highlights')).body;
  assert.ok(live.moments.some((m) => m.kind === 'six'));
  const { cycle } = live;
  let ball;
  do { ball = await s.kb.matches.bowl('demo'); } while (!ball.endOfMatch);
  let r;
  for (let i = 0; i < 40; i++) { r = await s.req('GET', `/api/results/demo/${cycle}`); if (r.status === 200) break; await new Promise((x) => setTimeout(x, 25)); }
  assert.equal(r.status, 200);
  assert.equal(r.body.result, ball.result);
  assert.equal(r.body.innings.length, 2);
  assert.equal(r.body.teams.length, 2);
  assert.equal(r.body.moments.at(-1).kind, 'result');
  assert.ok(r.body.moments.length <= 14);
  const stats = (await s.req('GET', '/api/sim/stats')).body;
  assert.ok(stats.recent.some((x) => x.matchId === 'demo' && x.cycle === cycle));
  assert.equal((await s.req('GET', '/api/results/demo/9999')).status, 404);
});

test('a shared link previews the match, and names are escaped', async () => {
  const html = await (await fetch(`${s.base}/matches/demo`)).text();
  assert.match(html, /og:title" content="[^"]+ v [^"]+"/);
  const f = await s.fan('A "><script>x</script>');
  const { code } = (await s.req('POST', '/api/leagues', { token: f.token, body: { name: 'B "><b>' } })).body.league;
  assert.ok(!(await (await fetch(`${s.base}/leagues/${code}`)).text()).includes('<script>x'));
});

test('the pick keeps the big moments in order', () => {
  const b = (seq, x) => ({ matchId: 'm', cycle: 1, innings: 1, seq, over: 0, batter: 'A', bowler: 'B', runs: 0, score: { runs: 0, wickets: 0, overs: '0.1' }, ...x });
  const balls = [...Array.from({ length: 30 }, (_, i) => b(i + 1, { runs: 6, isSix: true })), b(31, { isWicket: true, dismissed: 'A' }), b(32, { endOfMatch: true, result: 'Won' })];
  const m = pickHighlights(balls, 20);
  assert.equal(m.length, 14);
  assert.deepEqual(m.slice(-2).map((x) => x.kind), ['wicket', 'result']);
  assert.equal(m.filter((x) => x.kind === 'milestone').length, 2);
});

test('an older database gains the new columns and alerts reach followers only', async () => {
  const file = path.join(dist, 'old.db');
  const { DatabaseSync } = await import('node:sqlite');
  const old = new DatabaseSync(file);
  old.exec("CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'fan', created_at BIGINT NOT NULL); INSERT INTO users (email, name, password_hash, created_at) VALUES ('a@b.co', 'Old Fan', 'x', 1)");
  old.close();
  const db = await openDb({ sqlitePath: file });
  const store = createStore(db);
  assert.equal((await store.userByEmail('a@b.co')).token_version, 0);
  const push = await createPush({ store, cfg: { vapid: { subject: 'mailto:a@b.co' } } });
  const ep = 'https://fcm.googleapis.com/fcm/send/1';
  await push.subscribe('demo', null, { endpoint: ep });
  await push.follow(ep, ['Chennai Super Kings'], ['start']);
  const [row] = await store.pushFor('other');
  assert.deepEqual([row.teams, row.kinds], [['Chennai Super Kings'], ['start']]);
  await db.close();
});
