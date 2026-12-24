import WebSocket from 'ws';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

const quiet = { info() {}, warn() {}, error: (...a) => console.error(...a), debug() {} };

/** Boot a real server on a random port with an in-memory database and no LLM. */
export async function startServer({ fresh = true, ...overrides } = {}) {
  // Set TEST_DATABASE_URL to run the same suite against Postgres (fresh tables per server).
  const pgUrl = process.env.TEST_DATABASE_URL || '';
  if (pgUrl && fresh) {
    const { default: pg } = await import('pg');
    const c = new pg.Client({ connectionString: pgUrl });
    await c.connect();
    await c.query('DROP TABLE IF EXISTS users, matches, balls, predictions, chat_messages, summaries, push_subscriptions, kv, real_picks, results, highlights, leagues, league_members, password_resets');
    await c.end();
  }
  const cfg = loadConfig({
    port: 0,
    sqlitePath: ':memory:',
    databaseUrl: pgUrl,
    redisUrl: '',
    jwtSecret: 'test-secret',
    adminEmail: 'admin@test.local',
    adminPassword: 'admin-pass-123',
    ballIntervalMs: 100,
    otherBallMs: overrides.ballIntervalMs ?? 100,
    oversPerInnings: 5,
    simSeed: 'tests',
    demoMatches: 1,
    simInMemory: !!pgUrl && !overrides.redisUrl,
    simBackfill: 0,
    featuredMatches: false,
    sampleFans: 0,
    ...overrides,
  });
  cfg.llm = { ...cfg.llm, apiKey: '', baseUrl: '', model: '' };
  const kb = await createApp(cfg, quiet);
  await new Promise((r) => kb.server.listen(0, '127.0.0.1', r));
  const { port } = kb.server.address();
  const base = `http://127.0.0.1:${port}`;

  async function req(method, path, { body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json };
  }

  let n = 0;
  async function fan(name = 'Test Fan') {
    const email = `fan${Date.now()}${n++}@test.local`;
    const r = await req('POST', '/api/auth/signup', { body: { email, password: 'password123', name } });
    return { token: r.body.token, user: r.body.user, email };
  }
  async function admin() {
    const r = await req('POST', '/api/auth/login', { body: { email: 'admin@test.local', password: 'admin-pass-123' } });
    return { token: r.body.token, user: r.body.user };
  }

  return {
    kb, base, port, req, fan, admin,
    wsUrl: (q) => `ws://127.0.0.1:${port}/ws?${new URLSearchParams(q)}`,
    close: () => kb.close(),
  };
}

/** Open a socket and collect messages. */
export function openWs(url) {
  const ws = new WebSocket(url);
  const msgs = [];
  const waiters = [];
  ws.on('message', (d) => {
    const m = JSON.parse(String(d));
    m._at = Date.now();
    msgs.push(m);
    for (const w of [...waiters]) if (w.pred(m, msgs)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); }
  });
  const opened = new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  const until = (pred, ms = 8000) => new Promise((resolve, reject) => {
    const hit = msgs.find((m) => pred(m, msgs));
    if (hit) return resolve(hit);
    const w = { pred, resolve };
    waiters.push(w);
    setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); reject(new Error('timeout waiting for ws message')); } }, ms);
  });
  return { ws, msgs, opened, until, balls: () => msgs.filter((m) => m.type === 'ball'), close: () => ws.close() };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
