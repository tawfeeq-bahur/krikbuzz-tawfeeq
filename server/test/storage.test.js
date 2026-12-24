// What the database keeps, and who can reach it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { startServer } from './helpers.js';
import { schemaSql, USER_TABLES } from '../src/db.js';

test('docs/supabase.sql is the schema this server uses (npm run db:sql)', () => {
  const file = fs.readFileSync(new URL('../../docs/supabase.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(file, schemaSql());
});

test('followed teams and alert choices are saved with the account', async () => {
  const s = await startServer({ simulator: false });
  try {
    assert.equal((await s.req('GET', '/api/me/prefs')).status, 401);
    const token = (await s.req('POST', '/api/auth/guest', { body: { name: 'Ravi' } })).body.token;
    const other = (await s.req('POST', '/api/auth/guest', { body: { name: 'Mala' } })).body.token;
    assert.equal((await s.req('GET', '/api/me/prefs', { token })).body.prefs, null);
    const body = { follow: ['India', 'India', 7, ' '], watch: 'x', notify: { wickets: false, evil: true }, push: { start: true, wicket: 'yes' }, role: 'admin', reduceMotion: true };
    assert.equal((await s.req('PUT', '/api/me/prefs', { token, body })).status, 200);
    assert.deepEqual((await s.req('GET', '/api/me/prefs', { token })).body.prefs, { follow: ['India'], watch: [], notify: { wickets: false }, push: { start: true }, reduceMotion: true });
    assert.equal((await s.req('GET', '/api/me/prefs', { token: other })).body.prefs, null);
  } finally { await s.close(); }
});

test('Postgres: only people\'s tables exist, each closed to other database roles', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const s = await startServer({ simulator: false });
  try {
    const rows = await s.kb.store.db.all('SELECT relname FROM pg_class WHERE relnamespace = current_schema()::regnamespace AND relrowsecurity');
    assert.deepEqual(rows.map((r) => r.relname).sort(), [...USER_TABLES].sort());
  } finally { await s.close(); }
});

test('simulator in memory: people keep their points over a restart, and numbers are never reused', async () => {
  // A file stands in for the real database when TEST_DATABASE_URL is not set.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-split-'));
  const cfg = { simInMemory: true, sqlitePath: path.join(dir, 'main.db'), oversPerInnings: 1, sampleFans: 4, simBackfill: 2, demoMatches: 2, ballIntervalMs: 60 };
  const board = async (s, token) => (await s.req('GET', '/api/matches/demo/leaderboard?limit=100', { token })).body;
  const wait = async (fn) => { for (let i = 0; i < 100; i++) { const x = await fn(); if (x) return x; await new Promise((r) => setTimeout(r, 60)); } throw new Error('timed out'); };
  let s = await startServer(cfg);
  try {
    // The season tables are not empty on a new server.
    assert.equal((await s.kb.store.results()).length >= 4, true);
    const token = (await s.req('POST', '/api/auth/guest', { body: { name: 'Ravi' } })).body.token;
    await wait(async () => {
      const o = (await s.req('GET', '/api/matches/demo/predictions/open', { token })).body;
      return (await s.req('POST', '/api/matches/demo/predictions', { token, body: { innings: o.innings, over: o.over, bucket: '6-10' } })).status === 201;
    });
    const scored = await wait(async () => { const settled = (await s.req('GET', '/api/matches/demo/predictions/me', { token })).body.predictions.every((p) => p.status !== 'open'); const b = await board(s, token); return settled && b.leaderboard.some((r) => r.sample) && b; });
    const mine = scored.leaderboard.find((r) => r.name === 'Ravi');
    assert.ok(mine && !mine.sample, JSON.stringify(scored));
    assert.equal(mine.rank, scored.leaderboard.filter((r) => r.points > mine.points).length + scored.leaderboard.filter((r) => r.points === mine.points).findIndex((r) => r.name === 'Ravi') + 1);
    assert.ok(scored.me.rank >= 1 && scored.me.rank <= 5, `rank ${scored.me.rank}`);
    await s.req('POST', '/api/matches/demo/chat', { token, body: { text: 'what an over' } });

    // Nothing from the simulator, nor its sample fans, is in the main database.
    const main = s.kb.store.db;
    assert.equal(Number((await main.get("SELECT COUNT(*) AS n FROM users WHERE email LIKE '%@sample.krikbuzz.invalid'")).n), 0);
    assert.equal(Number((await main.get('SELECT COUNT(DISTINCT user_id) AS n FROM predictions')).n), 1);
    await assert.rejects(() => main.get('SELECT 1 FROM balls'));

    const before = (await s.req('GET', '/api/matches')).body.matches.find((m) => m.id === 'demo').cycle;
    const seq = (await s.req('GET', '/api/matches/demo')).body.lastSeq;
    await s.close();
    s = await startServer({ ...cfg, fresh: false });
    assert.ok((await s.req('GET', '/api/matches')).body.matches.find((m) => m.id === 'demo').cycle > before);
    assert.ok((await s.req('GET', '/api/matches/demo')).body.lastSeq > seq);
    const after = await board(s, token);
    assert.equal(after.me.points, scored.me.points);
    assert.ok((await s.req('GET', '/api/matches/demo/chat')).body.messages.some((m) => m.text === 'what an over'));
  } finally { await s.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
