// Google sign-in, password reset, sessions, and the security around them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { startServer } from './helpers.js';
import { createIpOf } from '../src/ip.js';

const CLIENT = 'test-client.apps.googleusercontent.com';
const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...pair.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' };
const mails = [];
const claims = (x = {}) => ({ sub: 'g-1', email: 'priya@gmail.com', email_verified: true, name: 'Priya N', ...x });
const credential = (c = claims(), { key = pair.privateKey, ...o } = {}) => jwt.sign(c, key, { algorithm: 'RS256', keyid: 'k1', audience: CLIENT, issuer: 'https://accounts.google.com', expiresIn: '1h', ...o });

let s;
before(async () => {
  s = await startServer({
    simulator: false, googleClientId: CLIENT, publicUrl: 'https://krikbuzz.test', mail: { apiKey: 'k', from: 'no-reply@krikbuzz.test' },
    googleFetch: async () => new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'cache-control': 'max-age=600' } }),
    mailFetch: async (_u, o) => { mails.push(JSON.parse(o.body)); return new Response('{}', { status: 201 }); },
  });
});
after(async () => { await s.close(); });
const post = (path, body, token) => s.req('POST', path, { body, token });

test('google: a valid token signs in, and the same person gets the same account', async () => {
  const a = await post('/api/auth/google', { credential: credential() });
  assert.equal(a.status, 200);
  assert.equal(a.body.user.email, 'priya@gmail.com');
  assert.equal(a.body.user.role, 'fan');
  assert.equal(a.body.user.hasPassword, false);
  const b = await post('/api/auth/google', { credential: credential() });
  assert.equal(b.body.user.id, a.body.user.id);
  assert.equal((await post('/api/auth/login', { email: 'priya@gmail.com', password: '' })).status, 401, 'an account without a password has no password login');
});

test('google: forged, expired, foreign and unverified tokens are refused', async () => {
  for (const [why, c] of [
    ['signed by someone else', credential(claims(), { key: other.privateKey })],
    ['for another app', credential(claims(), { audience: 'someone-else' })],
    ['wrong issuer', credential(claims(), { issuer: 'https://evil.example' })],
    ['expired', credential(claims(), { expiresIn: -10 })],
    ['unverified email', credential(claims({ sub: 'g-9', email_verified: false }))],
    ['HS256 with the public key', jwt.sign(claims(), 'x', { keyid: 'k1', audience: CLIENT, issuer: 'https://accounts.google.com' })],
    ['junk', 'abc'],
  ]) assert.equal((await post('/api/auth/google', { credential: c })).status, 401, why);
});

test('google: taking over an unproven account ends its old password and sessions', async () => {
  const squat = await post('/api/auth/signup', { email: 'victim@gmail.com', password: 'attacker-pass', name: 'Squatter' });
  const r = await post('/api/auth/google', { credential: credential(claims({ sub: 'g-2', email: 'victim@gmail.com' })) });
  assert.equal(r.status, 200);
  assert.equal((await post('/api/auth/login', { email: 'victim@gmail.com', password: 'attacker-pass' })).status, 401);
  assert.equal((await s.req('GET', '/api/auth/me', { token: squat.body.token })).status, 401);
  // Google cannot vouch for today's owner of an address it does not host.
  await post('/api/auth/signup', { email: 'x@corp.test', password: 'password123', name: 'Corp Fan' });
  assert.equal((await post('/api/auth/google', { credential: credential(claims({ sub: 'g-3', email: 'x@corp.test' })) })).status, 409);
});

test('a guest who signs up keeps the same account and points', async () => {
  const g = (await post('/api/auth/guest', { name: 'Ravi' })).body;
  const up = await post('/api/auth/signup', { email: 'ravi@test.local', password: 'password123', name: 'Ravi K' }, g.token);
  assert.equal(up.status, 201);
  assert.equal(up.body.user.id, g.user.id);
  const g2 = (await post('/api/auth/guest', { name: 'Meena' })).body;
  const up2 = await post('/api/auth/google', { credential: credential(claims({ sub: 'g-4', email: 'meena@gmail.com' })) }, g2.token);
  assert.equal(up2.body.user.id, g2.user.id);
  assert.equal(up2.body.user.name, 'Meena');
});

test('password reset: one use, ends old sessions, and never reveals who has an account', async () => {
  const f = await s.fan('Reset Me');
  await new Promise((r) => setTimeout(r, 50));
  mails.length = 0; // earlier sign-ups sent their code emails
  const known = await post('/api/auth/forgot', { email: f.email });
  const unknown = await post('/api/auth/forgot', { email: 'nobody@test.local' });
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]);
  for (let i = 0; i < 40 && !mails.length; i++) await new Promise((r) => setTimeout(r, 25));
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to[0].email, f.email);
  const token = mails[0].textContent.match(/https:\/\/krikbuzz\.test\/reset#(\S+)/)[1];
  assert.equal((await post('/api/auth/reset', { token, password: 'short' })).status, 400);
  assert.equal((await post('/api/auth/reset', { token, password: 'brand-new-pass' })).status, 200);
  assert.equal((await post('/api/auth/reset', { token, password: 'again-again-1' })).status, 400, 'works once');
  assert.equal((await s.req('GET', '/api/auth/me', { token: f.token })).status, 401);
  assert.equal((await post('/api/auth/login', { email: f.email, password: 'brand-new-pass' })).status, 200);
});

test('changing the password and signing out everywhere end other sessions', async () => {
  const f = await s.fan();
  assert.equal((await post('/api/auth/password', { current: 'wrong', password: 'new-password-1' }, f.token)).status, 403);
  const c = await post('/api/auth/password', { current: 'password123', password: 'new-password-1' }, f.token);
  assert.equal(c.status, 200);
  assert.equal((await s.req('GET', '/api/auth/me', { token: f.token })).status, 401);
  assert.equal((await s.req('GET', '/api/auth/me', { token: c.body.token })).status, 200);
  await post('/api/auth/logout-all', {}, c.body.token);
  assert.equal((await s.req('GET', '/api/auth/me', { token: c.body.token })).status, 401);
});

test('the visitor cannot choose the address rate limits use', () => {
  const req = (headers) => ({ headers, socket: { remoteAddress: '10.0.0.9' } });
  const xff = { 'x-forwarded-for': '1.1.1.1, 2.2.2.2' };
  assert.equal(createIpOf({})(req(xff)), '10.0.0.9');
  assert.equal(createIpOf({ trustProxy: 1 })(req(xff)), '2.2.2.2');
  assert.equal(createIpOf({ behindCloudflare: true })(req({ ...xff, 'cf-connecting-ip': '3.3.3.3' })), '3.3.3.3');
  assert.equal(createIpOf({ behindCloudflare: true })(req({ ...xff, 'cf-connecting-ip': 'junk' })), '2.2.2.2');
});

test('pages carry the security headers, and push only goes to real push services', async () => {
  const h = (await fetch(`${s.base}/api/health`)).headers;
  assert.match(h.get('content-security-policy'), /default-src 'self'.*frame-ancestors 'none'/);
  assert.equal(h.get('x-frame-options'), 'DENY');
  const r = await post('/api/matches/demo/push', { subscription: { endpoint: 'https://169.254.169.254/x', keys: {} } });
  assert.equal(r.status, 400);
});

test('production refuses the admin password published in the repo', async () => {
  const p = await startServer({ simulator: false, production: true, adminPassword: 'admin12345' });
  try { assert.equal((await p.req('POST', '/api/auth/login', { body: { email: 'admin@test.local', password: 'admin12345' } })).status, 401); } finally { await p.close(); }
});

test('sign-up code: emailed with the logo, wrong guesses count, then leagues open', async () => {
  mails.length = 0;
  const r = await post('/api/auth/signup', { email: 'code.fan@gmail.com', password: 'password123', name: 'Code Fan' });
  assert.equal(r.status, 201, 'the contract still answers with a token at once');
  assert.ok(r.body.token);
  assert.equal(r.body.user.verifyPending, true);
  for (let i = 0; i < 40 && !mails.length; i++) await new Promise((x) => setTimeout(x, 25));
  assert.equal(mails.length, 1);
  const m = mails[0];
  assert.equal(m.to[0].email, 'code.fan@gmail.com');
  assert.match(m.htmlContent, /https:\/\/krikbuzz\.test\/brand\/logo-email\.png/);
  const code = m.subject.match(/^(\d{6}) is your Krikbuzz code$/)[1];
  assert.ok(m.textContent.includes(code));
  const t = r.body.token;
  // Watching, calls and chat never wait for the code; leagues do.
  assert.equal((await post('/api/leagues', { name: 'Office XI' }, t)).status, 403);
  const wrong = code === '000000' ? '111111' : '000000';
  assert.equal((await post('/api/auth/verify', { code: wrong }, t)).status, 400);
  const ok = await post('/api/auth/verify', { code }, t);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.verifyPending, false);
  assert.equal((await post('/api/auth/verify', { code }, t)).status, 200, 'already confirmed is fine');
  assert.equal((await post('/api/leagues', { name: 'Office XI' }, ok.body.token)).status, 201);
});

test('sign-up code: five wrong guesses end it, and test addresses get no mail', async () => {
  const r = await post('/api/auth/signup', { email: 'guess.fan@gmail.com', password: 'password123', name: 'Guess Fan' });
  for (let i = 0; i < 5; i++) await post('/api/auth/verify', { code: String(100000 + i) }, r.body.token);
  await new Promise((x) => setTimeout(x, 60));
  const code = mails.find((m) => m.to[0].email === 'guess.fan@gmail.com').subject.slice(0, 6);
  const late = await post('/api/auth/verify', { code }, r.body.token);
  assert.equal(late.status, 400);
  assert.equal(late.body.error, 'code_expired');
  mails.length = 0;
  const t = await post('/api/auth/signup', { email: 'bot@example.com', password: 'password123', name: 'Load Bot' });
  assert.equal(t.body.user.verifyPending, false);
  await new Promise((x) => setTimeout(x, 60));
  assert.equal(mails.length, 0);
});
