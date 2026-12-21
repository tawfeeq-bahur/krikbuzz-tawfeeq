// G1: two instances behind a load balancer share one database and one Redis.
// One instance holds the simulator lock; balls fan out through Redis to fans on both.
// Uses an in-process Redis (ioredis-mock) and a shared SQLite file (or TEST_DATABASE_URL).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import RedisMock from 'ioredis-mock';
import { startServer, openWs, sleep } from './helpers.js';

describe('cluster: 2 instances + Redis pub/sub', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-cluster-'));
  const shared = {
    sqlitePath: path.join(dir, 'kb.db'),
    redisUrl: 'redis://mock:6379',
    redisFactory: RedisMock,
    ballIntervalMs: 150,
    leaderTtlMs: 1500,
  };
  let A; let B;
  before(async () => {
    await new RedisMock('redis://mock:6379').flushall();
    A = await startServer({ ...shared, instanceId: 'A' });
    await sleep(300);
    B = await startServer({ ...shared, instanceId: 'B', fresh: false });
  });
  after(async () => {
    await B?.close().catch(() => {});
    await A?.close().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('exactly one instance runs the simulator', async () => {
    assert.equal(A.kb.matches.isLeader(), true);
    assert.equal(B.kb.matches.isLeader(), false);
  });

  test('a fan on instance B receives every ball produced on instance A, in order', async () => {
    const c = openWs(B.wsUrl({ matchId: 'demo' }));
    await c.opened;
    await c.until((m) => m.type === 'synced');
    await c.until((_m, all) => all.filter((x) => x.type === 'ball').length >= 6, 5000);
    const seqs = c.balls().map((b) => b.seq);
    seqs.forEach((q, i) => i && assert.equal(q, seqs[i - 1] + 1));
    c.close();
  });

  test('follower state is in sync: predictions and chat work on either instance', async () => {
    await sleep(200);
    const a = (await A.req('GET', '/api/matches/demo')).body.lastSeq;
    const b = (await B.req('GET', '/api/matches/demo')).body.lastSeq;
    assert.ok(Math.abs(a - b) <= 1, `A ${a} vs B ${b}`);

    const fan = await B.fan('Cluster Fan');
    const open = (await B.req('GET', '/api/matches/demo/predictions/open')).body;
    const p = await B.req('POST', '/api/matches/demo/predictions', { token: fan.token, body: { innings: open.innings, over: open.over, bucket: '6-10' } });
    assert.ok([201, 423].includes(p.status), `status ${p.status}`); // 423 only if the over started in between

    const sock = openWs(B.wsUrl({ matchId: 'demo' }));
    await sock.opened;
    await sock.until((m) => m.type === 'synced');
    // Same JWT secret on both instances: a token from B works on A.
    const sent = await A.req('POST', '/api/matches/demo/chat', { token: fan.token, body: { text: 'hello from instance A' } });
    assert.equal(sent.status, 201);
    const got = await sock.until((m) => m.type === 'chat');
    assert.equal(got.message.text, 'hello from instance A');
    sock.close();
  });

  test('chat rate limit is shared across instances', async () => {
    const fan = await A.fan('Spread Spammer');
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await (i % 2 ? A : B).req('POST', '/api/matches/demo/chat', { token: fan.token, body: { text: `m${i}` } })).status);
    assert.deepEqual(codes, [201, 201, 201, 201, 201, 429]);
  });

  test('if the leader dies, the other instance takes over and seq continues without gaps', async () => {
    const c = openWs(B.wsUrl({ matchId: 'demo' }));
    await c.opened;
    await c.until((m) => m.type === 'synced');
    await A.close({ crash: true }); // no graceful hand-over: B must wait for the lock to expire
    A = null;
    await sleep(3500);
    assert.equal(B.kb.matches.isLeader(), true);
    const before = c.balls().length;
    await c.until((_m, all) => all.filter((x) => x.type === 'ball').length >= before + 3, 5000);
    const seqs = c.balls().map((b) => b.seq);
    seqs.forEach((q, i) => i && assert.equal(q, seqs[i - 1] + 1, 'no gap across the failover'));
    c.close();
  });
});
