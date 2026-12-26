// HTTP API + WebSocket hub wiring. `createApp(cfg)` is used by index.js and by the tests.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { openDb } from './db.js';
import { randomSecret } from './config.js';
import { createStore } from './store.js';
import { splitStore } from './split-store.js';
import { createPubSub } from './pubsub.js';
import { createHub } from './hub.js';
import { createAuth, hashPassword, verifyPassword, publicUser } from './auth.js';
import { createRateLimiter } from './ratelimit.js';
import { createMatchService } from './match-service.js';
import { createLlm } from './ai/llm.js';
import { createCommentator } from './ai/commentary.js';
import { createModerator } from './ai/moderation.js';
import { createAsker } from './ai/ask.js';
import { createSummariser } from './ai/summary.js';
import { createPush } from './push.js';
import { BUCKETS } from './engine/cricket.js';
import { createGoogle } from './google.js';
import { createMailer, codeEmail } from './mail.js';
import { createIpOf } from './ip.js';
import { createPage } from './page.js';
import { createRealFeed, winnerOf } from './real/feed.js';
import { createRealAsker } from './real/ask.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const httpError = (status, error, message, extra = {}) => Object.assign(new Error(message), { status, error, extra });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export async function createApp(cfg, log = console) {
  const db = await openDb(cfg);
  const simDb = cfg.simInMemory ? await openDb({ sqlitePath: ':memory:' }) : null;
  const store = simDb ? splitStore(createStore(db), createStore(simDb)) : createStore(db);
  if (!cfg.jwtSecret) cfg.jwtSecret = await store.kvGetOrCreate('jwt_secret', randomSecret);
  const pubsub = await createPubSub(cfg, log);
  const limiter = createRateLimiter(pubsub.redis);
  const llm = createLlm(cfg.llm, log);
  const publish = (matchId, msg) => pubsub.publish(matchId, msg);
  // The LLM budget is small and shared: spend it only on matches a fan has open.
  // The others, the main demo too, get the instant template lines.
  let hub = null;
  const useAi = (id) => !!hub?.watching(id);
  const ai = {
    useAi,
    lively: (id) => id === 'demo' || useAi(id), // where sample fans play and chat
    commentator: createCommentator({ llm, store, publish, log, useAi }),
    moderate: createModerator({ llm, log }),
    ask: createAsker({ llm, log }),
    summarise: createSummariser({ llm, log }),
  };
  let push = null;
  try { push = await createPush({ store, cfg, log }); } catch (e) { log.warn('[push] disabled:', e.message); }
  const real = createRealFeed({ store, cfg, log, fetchImpl: cfg.cricketFetch || fetch });
  const realAsk = createRealAsker({ llm, log });
  const auth = createAuth({ store, cfg, log });
  const google = createGoogle({ clientId: cfg.googleClientId, fetchImpl: cfg.googleFetch || fetch });
  const mailer = createMailer({ ...cfg.mail, fetchImpl: cfg.mailFetch || fetch });
  const ipOf = createIpOf(cfg);
  await auth.ensureAdmin();
  const matches = createMatchService({ store, pubsub, cfg, ai, push, log });
  await matches.init();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  const CSP = [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
    "script-src 'self' https://accounts.google.com/gsi/client",
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "img-src 'self' https: data: blob:", "font-src 'self' data:", "worker-src 'self' blob:", "manifest-src 'self'",
    "connect-src 'self' ws: wss: https://accounts.google.com/gsi/", 'frame-src https://accounts.google.com/gsi/',
  ].join('; ');
  app.use((req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Frame-Options', 'DENY');
    // Google's sign-in window has to be able to answer the page that opened it.
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=(), microphone=(self)');
    if (cfg.production) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    req.clientIp = ipOf(req);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Instance', cfg.instanceId);
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  const api = express.Router();
  // Chat rooms: the demo match, or "real-<id>" for a real match in the current list.
  const chatRoomOr404 = async (req) => {
    const id = String(req.params.id);
    if (id.startsWith('real-')) {
      const m = await real.get(id.slice(5));
      if (!m) throw httpError(404, 'not_found', 'That match is not in the current list');
      return id;
    }
    matchOr404(req);
    return id;
  };
  const matchOr404 = (req) => {
    const m = matches.get(req.params.id);
    if (!m) throw httpError(404, 'not_found', `No match with id "${req.params.id}"`);
    return m;
  };

  // ---------- health
  api.get('/health', (_req, res) => res.json({ status: 'ok' }));
  api.get('/health/details', (_req, res) => res.json({
    status: 'ok', instance: cfg.instanceId, pubsub: pubsub.kind, db: db.dialect, simulator: simDb ? 'memory' : 'db', leader: matches.isLeader(), uptimeSec: Math.round(process.uptime()),
    features: { ai: llm.stats().enabled, realMatches: !!cfg.cricket.apiKey, google: google.enabled, resetEmails: mailer.enabled, push: !!push },
  }));

  // What this server has switched on. The Google client id is public by design.
  api.get('/config', (_req, res) => res.json({ googleClientId: google.enabled ? cfg.googleClientId : null, passwordReset: mailer.enabled, contactEmail: cfg.contactEmail || null }));

  // ---------- auth
  const isGuest = (u) => !!u?.email?.endsWith('@guest.krikbuzz.invalid');
  const session = (user) => ({ token: auth.sign(user), user: publicUser(user) });
  const goodPassword = (p) => { if (p.length < 8 || p.length > 128) throw httpError(400, 'weak_password', 'Password must be at least 8 characters'); };
  const sha = (x) => crypto.createHash('sha256').update(x).digest('hex');
  // Checked for unknown addresses too, so the answer takes as long either way.
  const decoy = await hashPassword(crypto.randomBytes(16).toString('hex'));

  api.post('/auth/signup', auth.optional, wrap(async (req, res) => {
    const ip = req.clientIp;
    if (!(await limiter.hit(`signup:${ip}`, 20, 60 * 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many sign-ups from this network, try later');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
    if (!EMAIL_RE.test(email) || email.length > 120) throw httpError(400, 'invalid_email', 'Enter a valid email address');
    goodPassword(password);
    if (name.length < 2 || name.length > 40) throw httpError(400, 'invalid_name', 'Name must be 2-40 characters');
    if (await store.userByEmail(email)) throw httpError(409, 'email_taken', 'An account with this email already exists');
    // Role is never taken from the request body: everyone signs up as a fan.
    const passwordHash = await hashPassword(password);
    const user = await (isGuest(req.user) ? store.upgradeGuest(req.user.id, { email, name, passwordHash }) : store.createUser({ email, name, passwordHash, role: 'fan' }))
      .catch((e) => { if (/unique|duplicate/i.test(e.message)) throw httpError(409, 'email_taken', 'An account with this email already exists'); throw e; });
    if (await sendCode(user)) user.verify_pending = 1;
    res.status(201).json(session(user));
  }));

  // Reserved test domains never get mail: test scripts sign up with them by the hundred.
  const mailable = (email) => mailer.enabled && !/@(example\.(com|org|net)|[^@]+\.(test|invalid|example|localhost|local))$/i.test(email);
  /** Emails a new 6-digit code. Returns false when this server sends no mail. */
  async function sendCode(user) {
    if (!mailable(user.email)) return false;
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await store.saveCode(user.id, sha(`${user.id}:${code}`), Date.now() + 10 * 60_000);
    await store.setVerifyPending(user.id, true);
    mailer.send({ to: user.email, ...codeEmail({ name: user.name, code, siteUrl: cfg.publicUrl }) }).catch((e) => log.error('[mail] code email failed:', e.message));
    return true;
  }

  api.post('/auth/verify', auth.required, wrap(async (req, res) => {
    if (!Number(req.user.verify_pending)) return res.json(session(req.user));
    if (!(await limiter.hit(`verify:${req.user.id}`, 20, 60 * 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many tries. Ask for a new code in an hour.');
    const code = String(req.body?.code || '').replace(/\D/g, '');
    if (code.length !== 6) throw httpError(400, 'bad_code', 'Enter the 6 digits from the email');
    const r = await store.checkCode(req.user.id, sha(`${req.user.id}:${code}`));
    if (r === 'wrong') throw httpError(400, 'bad_code', 'That code is not right. Check the email and try again.');
    if (r === 'expired') throw httpError(400, 'code_expired', 'This code has expired. Send a new one.');
    res.json(session(await store.userById(req.user.id)));
  }));

  api.post('/auth/verify/resend', auth.required, wrap(async (req, res) => {
    if (!Number(req.user.verify_pending)) return res.json({ ok: true });
    const ok = await Promise.all([limiter.hit(`resend:${req.user.id}`, 3, 15 * 60_000), limiter.hit(`resend-ip:${req.clientIp}`, 20, 60 * 60_000)]);
    if (ok.some((t) => !t.allowed)) throw httpError(429, 'rate_limited', 'Wait a few minutes before asking for another code.');
    await sendCode(req.user);
    res.json({ ok: true });
  }));
  // Leagues and real-match picks wait for the emailed code. Watching, calls and chat do not.
  const needVerified = (u) => { if (Number(u.verify_pending)) throw httpError(403, 'verify_email', 'Enter the 6-digit code we emailed you first'); };

  // Simulator guests: a name is all it takes. The account has an unguessable password and a
  // reserved .invalid address, so it can only be used from the browser that made it.
  api.post('/auth/guest', wrap(async (req, res) => {
    if (!(await limiter.hit(`guest:${req.clientIp}`, 60, 60 * 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many new players from this network, try later');
    const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 40) throw httpError(400, 'invalid_name', 'Name must be 2-40 characters');
    const email = `guest-${crypto.randomUUID()}@guest.krikbuzz.invalid`;
    const user = await store.createUser({ email, name, passwordHash: await hashPassword(crypto.randomBytes(24).toString('hex')), role: 'fan' });
    res.status(201).json({ token: auth.sign(user), user: publicUser(user) });
  }));

  api.post('/auth/login', wrap(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    // Per address and email, per address, and per email from anywhere.
    const tries = await Promise.all([limiter.hit(`login:${req.clientIp}:${email}`, 10, 60_000), limiter.hit(`login-ip:${req.clientIp}`, 60, 60_000), limiter.hit(`login-to:${email.slice(0, 120)}`, 50, 60 * 60_000)]);
    if (tries.some((t) => !t.allowed)) throw httpError(429, 'rate_limited', 'Too many attempts, wait a minute');
    const user = email && (await store.userByEmail(email));
    const right = password.length <= 128 && await verifyPassword(password, user?.password_hash || decoy);
    if (!user || !right) throw httpError(401, 'invalid_credentials', 'Wrong email or password');
    res.json(session(user));
  }));

  api.post('/auth/google', auth.optional, wrap(async (req, res) => {
    if (!google.enabled) throw httpError(404, 'google_disabled', 'Google sign-in is not set up on this server');
    if (!(await limiter.hit(`google:${req.clientIp}`, 30, 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many attempts, wait a minute');
    const g = await google.verify(req.body?.credential);
    let user = await store.userByGoogle(g.sub);
    if (!user) {
      const same = await store.userByEmail(g.email);
      if (same) {
        if (!g.authoritative) throw httpError(409, 'email_taken', 'An account with this email already exists. Sign in with your password.');
        // Whoever made that account never proved the address was theirs. Google just did for
        // this person, so the old password and its sessions end here.
        if (same.role !== 'admin') { await store.setPassword(same.id, ''); await store.endSessions(same.id); }
        await store.setGoogle(same.id, g.sub);
        user = await store.userById(same.id);
      } else {
        const name = g.name.length >= 2 ? g.name : 'Cricket fan';
        if (isGuest(req.user)) user = await store.upgradeGuest(req.user.id, { email: g.email, name: req.user.name, passwordHash: '', googleSub: g.sub });
        else { user = await store.createUser({ email: g.email, name, passwordHash: '', role: 'fan' }); await store.setGoogle(user.id, g.sub); user = await store.userById(user.id); }
      }
    }
    // Google has just shown the address is theirs, so no emailed code is needed.
    if (Number(user.verify_pending)) { await store.setVerifyPending(user.id, false); user = await store.userById(user.id); }
    res.json(session(user));
  }));

  // Same answer whether or not the address has an account.
  api.post('/auth/forgot', wrap(async (req, res) => {
    if (!mailer.enabled || !cfg.publicUrl) throw httpError(404, 'reset_disabled', 'Password reset emails are not set up on this server');
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 120) throw httpError(400, 'invalid_email', 'Enter a valid email address');
    const ok = await Promise.all([limiter.hit(`forgot:${req.clientIp}`, 10, 60 * 60_000), limiter.hit(`forgot-to:${email}`, 3, 60 * 60_000)]);
    if (ok.some((t) => !t.allowed)) throw httpError(429, 'rate_limited', 'Too many reset emails. Try again in an hour.');
    res.json({ ok: true });
    (async () => {
      const user = await store.userByEmail(email);
      if (!user || isGuest(user) || email.endsWith('.invalid')) return;
      const token = crypto.randomBytes(32).toString('base64url');
      await store.saveReset(sha(token), user.id, Date.now() + 30 * 60_000);
      // After the #, so the token never reaches a server log or another site.
      await mailer.send({ to: email, subject: 'Reset your Krikbuzz password', text: `Hi ${user.name},\n\nOpen this link to choose a new password. It works once, for 30 minutes:\n${cfg.publicUrl}/reset#${token}\n\nIf you didn't ask for this, ignore this email. Your password stays the same.` });
    })().catch((e) => log.error('[mail] reset email failed:', e.message));
  }));

  api.post('/auth/reset', wrap(async (req, res) => {
    if (!(await limiter.hit(`reset:${req.clientIp}`, 20, 60 * 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many attempts. Try again in an hour.');
    const password = String(req.body?.password || '');
    goodPassword(password);
    const id = await store.takeReset(sha(String(req.body?.token || '')));
    if (!id) throw httpError(400, 'bad_token', 'This link has expired or was already used. Ask for a new one.');
    await store.setPassword(id, await hashPassword(password));
    await store.endSessions(id);
    res.json(session(await store.userById(id)));
  }));

  api.post('/auth/password', auth.required, wrap(async (req, res) => {
    if (isGuest(req.user)) throw httpError(400, 'guest', 'Create an account first');
    if (!(await limiter.hit(`password:${req.user.id}`, 10, 60 * 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many attempts. Try again in an hour.');
    const next = String(req.body?.password || '');
    goodPassword(next);
    if (!(await verifyPassword(String(req.body?.current || '').slice(0, 128), req.user.password_hash))) throw httpError(403, 'wrong_password', 'Your current password is not right');
    await store.setPassword(req.user.id, await hashPassword(next));
    await store.endSessions(req.user.id);
    res.json(session(await store.userById(req.user.id)));
  }));

  api.post('/auth/logout-all', auth.required, wrap(async (req, res) => { await store.endSessions(req.user.id); res.json({ ok: true }); }));

  api.get('/auth/me', auth.required, (req, res) => res.json({ user: publicUser(req.user) }));

  // Followed teams and alert choices, kept with the account so every device has them.
  const names = (v, max) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 80)))].slice(-max) : []);
  const flags = (v, keys) => Object.fromEntries(keys.filter((k) => typeof v?.[k] === 'boolean').map((k) => [k, v[k]]));
  api.get('/me/prefs', auth.required, (req, res) => res.json({ prefs: req.user.prefs ? JSON.parse(req.user.prefs) : null }));
  api.put('/me/prefs', auth.required, wrap(async (req, res) => {
    if (!(await limiter.hit(`prefs:${req.user.id}`, 60, 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many changes. Try again in a minute.');
    const p = req.body || {};
    const prefs = {
      follow: names(p.follow, 30), watch: names(p.watch, 40),
      notify: flags(p.notify, ['wickets', 'boundaries', 'overs', 'innings', 'predictions']),
      push: flags(p.push, ['start', 'wicket', 'result']),
      ...flags(p, ['reduceMotion']),
    };
    await store.setPrefs(req.user.id, prefs);
    res.json({ prefs });
  }));

  // ---------- matches & balls
  api.get('/matches', (_req, res) => res.json({ matches: matches.list() }));
  // Season numbers from finished simulator matches: standings, players, teams, records.
  api.get('/sim/stats', wrap(async (_req, res) => { res.set('Cache-Control', 'public, max-age=10'); res.json(await matches.stats()); }));
  api.get('/matches/:id', wrap(async (req, res) => { matchOr404(req); res.json(await matches.snapshot(req.params.id)); }));
  api.get('/matches/:id/scorecard', wrap(async (req, res) => { matchOr404(req); const s = await matches.snapshot(req.params.id); res.json({ scorecard: s.scorecard, lastSeq: s.lastSeq }); }));
  api.get('/matches/:id/highlights', wrap(async (req, res) => { matchOr404(req); res.json(await matches.highlights(req.params.id)); }));
  api.get('/results/:id/:cycle', wrap(async (req, res) => {
    const cycle = Number(req.params.cycle);
    const r = Number.isInteger(cycle) && cycle > 0 ? await matches.finished(req.params.id, cycle) : null;
    if (!r) throw httpError(404, 'not_found', 'That match is no longer kept');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(r);
  }));
  api.get('/matches/:id/balls', wrap(async (req, res) => {
    matchOr404(req);
    const since = Math.max(0, Math.floor(Number(req.query.since ?? 0)) || 0);
    const limit = Math.min(5000, Math.max(1, Number(req.query.limit) || 5000));
    const balls = await store.ballsSince(req.params.id, since, limit);
    res.json({ balls, lastSeq: matches.get(req.params.id).state.lastSeq, hasMore: balls.length === limit });
  }));

  // ---------- predictions
  const AHEAD = 2; // `ahead: true` also takes the two overs after the next one
  api.get('/matches/:id/predictions/open', wrap(async (req, res) => {
    matchOr404(req);
    const next = matches.nextOver(req.params.id);
    const count = (over) => store.bucketCounts(req.params.id, next.cycle, next.innings, over);
    const ahead = [];
    for (let over = next.over + 1; over <= next.over + AHEAD && over < matches.get(req.params.id).meta.oversPerInnings; over++) ahead.push({ ...next, over, counts: await count(over) });
    res.json({ ...next, buckets: BUCKETS, counts: await count(next.over), ahead });
  }));

  api.post('/matches/:id/predictions', auth.required, wrap(async (req, res) => {
    matchOr404(req);
    const matchId = req.params.id;
    const innings = Number(req.body?.innings);
    const over = Number(req.body?.over);
    const bucket = String(req.body?.bucket ?? '');
    if (!BUCKETS.includes(bucket)) throw httpError(400, 'invalid_bucket', 'bucket must be one of 0-5, 6-10, 11+');
    if (!Number.isInteger(innings) || !Number.isInteger(over) || innings < 1 || innings > 2 || over < 0) throw httpError(400, 'invalid_over', 'innings (1-2) and over (0-based) must be integers');
    const next = matches.nextOver(matchId);
    const asKey = (i, o) => i * 1000 + o;
    const early = req.body?.ahead === true && innings === next.innings && over > next.over && over <= next.over + AHEAD && over < matches.get(matchId).meta.oversPerInnings;
    if (!early && (innings !== next.innings || over !== next.over)) {
      if (next.cycle === matches.get(matchId).state.cycle && asKey(innings, over) < asKey(next.innings, next.over)) {
        throw httpError(423, 'locked', 'That over has already started - predictions are locked', { open: next });
      }
      throw httpError(400, 'not_open', `Predictions are open for innings ${next.innings}, over ${next.over} only`, { open: next });
    }
    // Belt and braces: the database is the final word on whether the over has started.
    if (await store.overStarted(matchId, next.cycle, innings, over)) throw httpError(423, 'locked', 'That over has already started - predictions are locked', { open: matches.nextOver(matchId) });
    const created = await store.createPrediction({ matchId, userId: req.user.id, cycle: next.cycle, innings, over, bucket });
    if (!created) throw httpError(409, 'duplicate', 'You already predicted this over');
    const counts = await store.bucketCounts(matchId, next.cycle, innings, over);
    publish(matchId, { type: 'poll', matchId, cycle: next.cycle, innings, over, counts }).catch(() => {});
    res.status(201).json({ prediction: { matchId, cycle: next.cycle, innings, over, bucket, status: 'open' }, counts });
  }));

  api.get('/matches/:id/predictions/me', auth.required, wrap(async (req, res) => {
    matchOr404(req);
    const rows = await store.userPredictions(req.params.id, req.user.id);
    res.json({
      predictions: rows.map((p) => ({ cycle: p.cycle, innings: p.innings, over: p.over_no, bucket: p.bucket, status: p.status, points: p.points, actualRuns: p.actual_runs })),
      me: await store.userRank(req.params.id, req.user.id),
    });
  }));

  api.get('/matches/:id/leaderboard', auth.optional, wrap(async (req, res) => {
    matchOr404(req);
    // ?scope=match -> only the current match (cycle); default -> all-time ("season").
    const cycle = req.query.scope === 'match' ? matches.list().find((x) => x.id === req.params.id)?.cycle ?? null : null;
    const leaderboard = await matches.leaderboard(req.params.id, Math.min(100, Number(req.query.limit) || 20), cycle);
    res.json({ leaderboard, scope: cycle === null ? 'season' : 'match', cycle, me: req.user ? await store.userRank(req.params.id, req.user.id, cycle) : null });
  }));

  // ---------- my profile: points, rank, accuracy, streaks, achievements, history
  api.get('/me/stats', auth.required, wrap(async (req, res) => {
    const matchId = String(req.query.match || 'demo');
    const rows = await store.allUserPredictions(matchId, req.user.id);
    const scored = rows.filter((p) => p.status === 'scored');
    let streak = 0; let best = 0; let run = 0;
    for (const p of scored) { run = p.points > 0 ? run + 1 : 0; best = Math.max(best, run); }
    for (let i = scored.length - 1; i >= 0 && scored[i].points > 0; i--) streak++;
    const exact = scored.filter((p) => p.points === 10).length;
    const near = scored.filter((p) => p.points === 3).length;
    const points = scored.reduce((a, p) => a + (p.points || 0), 0);
    const matchesPlayed = new Set(rows.map((p) => p.cycle)).size;
    const chats = await store.userChatCount(matchId, req.user.id);
    const rank = await store.userRank(matchId, req.user.id);
    const players = await store.countPlayers(matchId);
    const accuracy = scored.length ? Math.round(((exact + near) / scored.length) * 100) : 0;
    const badge = (id, name, desc, have, need) => ({ id, name, desc, progress: Math.min(have, need), goal: need, earned: have >= need });
    res.json({
      user: { ...publicUser(req.user), createdAt: Number(req.user.created_at) || null },
      points, rank: rank?.rank ?? null, players,
      predictions: rows.length, settled: scored.length, exact, near, accuracy,
      streak, bestStreak: best, matchesPlayed, chats,
      achievements: [
        badge('first', 'First Call', 'Make your first prediction', rows.length, 1),
        badge('sharp', 'Sharp Eye', 'Get 5 overs exactly right', exact, 5),
        badge('streak', 'Hot Streak', 'Score points 5 overs in a row', best, 5),
        badge('century', 'Century', 'Reach 100 points', points, 100),
        badge('regular', 'Regular', 'Predict in 5 different matches', matchesPlayed, 5),
        badge('voice', 'Voice of the Stands', 'Send 10 chat messages', chats, 10),
      ],
      history: rows.slice(-20).reverse().map((p) => ({ cycle: p.cycle, innings: p.innings, over: p.over_no, bucket: p.bucket, status: p.status, points: p.points, actualRuns: p.actual_runs, at: Number(p.created_at) })),
    });
  }));

  // ---------- chat
  api.get('/matches/:id/chat', wrap(async (req, res) => {
    await chatRoomOr404(req);
    res.json({ messages: await store.recentChat(req.params.id, Math.min(100, Number(req.query.limit) || 50)) });
  }));

  api.post('/matches/:id/chat', auth.required, wrap(async (req, res) => {
    await chatRoomOr404(req);
    const text = String(req.body?.text ?? '').replace(/\s+/g, ' ').trim();
    if (!text) throw httpError(400, 'empty', 'Message cannot be empty');
    if (text.length > cfg.chat.maxLen) throw httpError(400, 'too_long', `Keep it under ${cfg.chat.maxLen} characters`);
    const rl = await limiter.hit(`chat:${req.params.id}:${req.user.id}`, cfg.chat.limit, cfg.chat.windowMs);
    if (!rl.allowed) {
      res.setHeader('Retry-After', Math.ceil(rl.retryAfterMs / 1000));
      throw httpError(429, 'rate_limited', `Slow down - max ${cfg.chat.limit} messages every ${cfg.chat.windowMs / 1000} seconds`, { retryAfterMs: rl.retryAfterMs });
    }
    const verdict = await ai.moderate(text);
    if (!verdict.allowed) throw httpError(422, 'blocked', `Message blocked: ${verdict.reason}`, { reason: verdict.reason });
    const message = { matchId: req.params.id, userId: Number(req.user.id), name: req.user.name, text, ts: Date.now() };
    message.id = await store.insertChat({ ...message, userName: req.user.name });
    await publish(req.params.id, { type: 'chat', matchId: req.params.id, message });
    res.status(201).json({ message });
  }));

  // ---------- friends leagues
  const CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L to misread
  const LEAGUE_MAX = 50;
  const leagueView = (l) => ({ code: l.code, name: l.name, owner: l.owner_name, ownerId: Number(l.owner_id), members: Number(l.members), createdAt: Number(l.created_at) });
  const leagueOr404 = async (req) => {
    // Codes are the only key to a league: guessing them is slowed down.
    if (!(await limiter.hit(`league:${req.clientIp}`, 60, 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many tries, wait a minute');
    const l = await store.league(String(req.params.code || '').toUpperCase());
    if (!l) throw httpError(404, 'not_found', 'No league has that code');
    return l;
  };
  api.get('/leagues', auth.required, wrap(async (req, res) => {
    const leagues = await Promise.all((await store.userLeagues(req.user.id)).map(async (l) => {
      const rows = await store.leagueTable(l.code, Number(l.created_at));
      const i = rows.findIndex((r) => Number(r.user_id) === Number(req.user.id));
      return { ...leagueView(l), rank: i + 1, points: Number(rows[i]?.points || 0) };
    }));
    res.json({ leagues });
  }));
  api.post('/leagues', auth.required, wrap(async (req, res) => {
    needVerified(req.user);
    const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 40) throw httpError(400, 'invalid_name', 'League name must be 2-40 characters');
    if (!(await limiter.hit(`league-new:${req.user.id}`, 10, 60 * 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many new leagues, try later');
    if ((await store.userLeagues(req.user.id)).length >= 20) throw httpError(400, 'too_many', 'You can be in 20 leagues at most');
    if (!(await ai.moderate(name)).allowed) throw httpError(422, 'blocked', 'Choose a friendlier name');
    let code;
    do { code = Array.from({ length: 6 }, () => CODE[crypto.randomInt(CODE.length)]).join(''); } while (!(await store.createLeague({ code, name, ownerId: Number(req.user.id) })));
    await store.joinLeague(code, req.user.id);
    res.status(201).json({ league: leagueView(await store.league(code)) });
  }));
  // Someone with the code sees the name and size. Only members see the table.
  api.get('/leagues/:code', auth.optional, wrap(async (req, res) => {
    const l = await leagueOr404(req);
    const member = !!req.user && await store.inLeague(l.code, req.user.id);
    const rows = member ? await store.leagueTable(l.code, Number(l.created_at)) : [];
    res.json({ league: leagueView(l), member, table: rows.map((r, i) => ({ rank: i + 1, userId: Number(r.user_id), name: r.name, points: Number(r.points), calls: Number(r.calls), hits: Number(r.hits) })) });
  }));
  api.post('/leagues/:code/join', auth.required, wrap(async (req, res) => {
    needVerified(req.user);
    const l = await leagueOr404(req);
    if (!(await store.inLeague(l.code, req.user.id))) {
      if (Number(l.members) >= LEAGUE_MAX) throw httpError(409, 'full', `This league is full (${LEAGUE_MAX} fans)`);
      if ((await store.userLeagues(req.user.id)).length >= 20) throw httpError(400, 'too_many', 'You can be in 20 leagues at most');
      await store.joinLeague(l.code, req.user.id);
    }
    res.json({ league: leagueView(await store.league(l.code)) });
  }));
  // The owner leaving closes the league for everyone.
  api.post('/leagues/:code/leave', auth.required, wrap(async (req, res) => {
    const l = await leagueOr404(req);
    if (Number(l.owner_id) === Number(req.user.id)) await store.deleteLeague(l.code); else await store.leaveLeague(l.code, req.user.id);
    res.json({ ok: true });
  }));

  // ---------- ask the match
  api.post('/matches/:id/ask', auth.optional, wrap(async (req, res) => {
    matchOr404(req);
    const question = String(req.body?.question ?? '').trim();
    if (question.length < 2) throw httpError(400, 'empty', 'Ask a question about the match');
    if (question.length > 300) throw httpError(400, 'too_long', 'Keep the question under 300 characters');
    const who = req.user ? `u${req.user.id}` : `ip${req.clientIp}`;
    const rl = await limiter.hit(`ask:${who}`, cfg.ask.limit, cfg.ask.windowMs);
    if (!rl.allowed) throw httpError(429, 'rate_limited', 'Too many questions, try again in a moment');
    const facts = await matches.factsFor(req.params.id);
    const result = await ai.ask(question, facts);
    res.json({ answer: result.answer, source: result.source, grounded: result.grounded, asOf: { overs: facts.innings[facts.innings.length - 1]?.overs, innings: facts.match.currentInnings } });
  }));

  // ---------- admin
  api.post('/matches/:id/simulate', ...auth.role('admin'), wrap(async (req, res) => {
    matchOr404(req);
    res.json(await matches.control(req.params.id, req.body || {}));
  }));
  api.get('/admin/stats', ...auth.role('admin'), (_req, res) => res.json({ hub: hub.stats(), llm: llm.stats(), viewers: hub.viewers(), leader: matches.isLeader(), instance: cfg.instanceId }));

  // ---------- real cricket (official scores from CricketData.org)
  api.get('/real/matches', wrap(async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30');
    const list = await real.current();
    settlePicks(list).catch((e) => log.warn('[picks] settle failed:', e.message));
    tellFollowers(list);
    res.json(list);
  }));
  // Real matches: tell followers when one starts or ends. Runs whenever fresh scores come in.
  const lastState = new Map();
  function tellFollowers(list) {
    for (const m of list?.matches || []) {
      const was = lastState.get(m.id);
      lastState.set(m.id, m.state);
      if (!push || !was || was === m.state || m.state === 'upcoming') continue;
      const kind = m.state === 'live' ? 'start' : 'result';
      push.notify(`real-${m.id}`, { title: m.name, body: kind === 'start' ? 'The match has started' : m.status, tag: `${kind}-${m.id}`, url: `/matches/${encodeURIComponent(m.id)}` }, { kind, teams: m.teams.map((t) => t.name) }).catch(() => {});
    }
  }
  // Winner picks: 10 points before the start, 5 while live, settled from the result line.
  let lastSettle = 0;
  async function settlePicks(list) {
    if (Date.now() - lastSettle < 30_000) return;
    lastSettle = Date.now();
    const open = await store.openPickMatches();
    if (!open.length) return;
    const byId = new Map((list?.matches || []).map((m) => [m.id, m]));
    for (const { match_id: id } of open) {
      const m = byId.get(id) || await real.get(id);
      if (m?.state === 'result') await store.settlePicks(id, winnerOf(m));
    }
  }
  const pickView = (p) => p && { team: p.team, early: !!Number(p.early), status: p.status, points: p.points === null || p.points === undefined ? null : Number(p.points), at: Number(p.created_at) };
  api.get('/real/picks/me', auth.required, wrap(async (req, res) => {
    await settlePicks(await real.current()).catch(() => {});
    const rows = await store.userPicks(req.user.id);
    const picks = rows.map((p) => ({ matchId: p.match_id, match: p.label, ...pickView(p) }));
    res.json({ picks, points: picks.reduce((a, p) => a + (p.points || 0), 0), won: picks.filter((p) => p.status === 'won').length, settled: picks.filter((p) => p.status === 'won' || p.status === 'lost').length });
  }));
  api.get('/real/picks/board', auth.optional, wrap(async (_req, res) => {
    const rows = await store.pickBoard(20);
    res.json({ leaderboard: rows.map((r, i) => ({ rank: i + 1, userId: Number(r.user_id), name: r.name, points: Number(r.points || 0), picks: Number(r.picks), won: Number(r.won || 0) })) });
  }));
  api.get('/real/:id/picks', auth.optional, wrap(async (req, res) => {
    const m = await real.get(String(req.params.id));
    if (!m) throw httpError(404, 'not_found', 'That match is not in the current list');
    if (m.state === 'result') await store.settlePicks(m.id, winnerOf(m)).catch(() => {});
    const rows = await store.pickCounts(m.id);
    const counts = m.teams.map((t) => ({ team: t.name, n: Number(rows.find((r) => r.team === t.name)?.n || 0) }));
    const mine = req.user ? pickView(await store.userPick(m.id, req.user.id)) : null;
    res.json({ counts, total: counts.reduce((a, c) => a + c.n, 0), mine, open: m.state !== 'result', winner: winnerOf(m) });
  }));
  api.post('/real/:id/pick', auth.required, wrap(async (req, res) => {
    needVerified(req.user);
    const m = await real.get(String(req.params.id));
    if (!m) throw httpError(404, 'not_found', 'That match is not in the current list');
    if (m.state === 'result') throw httpError(423, 'closed', 'This match is over - picks are closed');
    const team = m.teams.find((t) => t.name === String(req.body?.team ?? ''));
    if (!team) throw httpError(400, 'bad_team', 'Pick one of the two teams');
    await store.upsertPick({ matchId: m.id, userId: Number(req.user.id), team: team.name, early: m.state === 'upcoming', label: m.name });
    res.status(201).json({ mine: pickView(await store.userPick(m.id, req.user.id)) });
  }));
  api.post('/real/refresh', ...auth.role('admin'), wrap(async (_req, res) => res.json(await real.current({ force: true }))));
  api.get('/real/:id', wrap(async (req, res) => {
    const m = await real.get(String(req.params.id));
    const sc = await real.scorecard(String(req.params.id));
    if (!m && !sc.scorecard) throw httpError(404, 'not_found', 'That match is not in the current list');
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({ match: m || sc.scorecard.match, ...sc });
  }));
  api.post('/real/:id/ask', auth.optional, wrap(async (req, res) => {
    const m = await real.get(String(req.params.id));
    if (!m) throw httpError(404, 'not_found', 'That match is not in the current list');
    const question = String(req.body?.question ?? '').trim();
    if (question.length < 2) throw httpError(400, 'empty', 'Ask a question about the match');
    if (question.length > 300) throw httpError(400, 'too_long', 'Keep the question under 300 characters');
    const who = req.user ? `u${req.user.id}` : `ip${req.clientIp}`;
    const rl = await limiter.hit(`ask:${who}`, cfg.ask.limit, cfg.ask.windowMs);
    if (!rl.allowed) throw httpError(429, 'rate_limited', 'Too many questions, try again in a moment');
    res.json(await realAsk(question, m, await real.peekScorecard(m.id)));
  }));

  // ---------- push (bonus)
  api.get('/push/key', (_req, res) => (push ? res.json({ publicKey: push.publicKey }) : res.status(503).json({ error: 'push_disabled' })));
  api.post('/matches/:id/push', auth.optional, wrap(async (req, res) => {
    matchOr404(req);
    if (!push) throw httpError(503, 'push_disabled', 'Push is not configured');
    if (!(await limiter.hit(`push:${req.clientIp}`, 60, 60 * 60_000)).allowed) throw httpError(429, 'rate_limited', 'Too many changes, try later');
    const list = (x, max, len) => (Array.isArray(x) ? x : []).filter((t) => typeof t === 'string' && t.length <= len).slice(0, max);
    const kinds = Array.isArray(req.body?.kinds) ? list(req.body.kinds, 3, 10) : ['start', 'wicket', 'result'];
    try {
      await push.subscribe(req.params.id, req.user?.id, req.body?.subscription);
      await push.follow(req.body.subscription.endpoint, list(req.body?.teams, 30, 60), kinds);
    } catch { throw httpError(400, 'invalid_subscription', 'Invalid push subscription'); }
    res.status(201).json({ ok: true });
  }));
  api.post('/push/unsubscribe', wrap(async (req, res) => { if (push && req.body?.endpoint) await push.unsubscribe(String(req.body.endpoint)); res.json({ ok: true }); }));

  api.use((_req, res) => res.status(404).json({ error: 'not_found', message: 'No such endpoint' }));
  app.use('/api', api);

  // ---------- web client (built by `npm run build`)
  const webDist = cfg.webDist || path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(path.join(webDist, 'index.html'))) {
    app.use(express.static(webDist, {
      index: false,
      setHeaders: (res, file) => {
        if (/[\\/]assets[\\/]/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else res.setHeader('Cache-Control', 'no-cache');
      },
    }));
    // A missing hashed asset (old tab after a rebuild) must be a 404, never index.html.
    app.use('/assets', (_req, res) => res.status(404).type('text').send('Not found'));
    const page = createPage({ file: path.join(webDist, 'index.html'), matches, store, cfg });
    app.get(/^\/(?!api|ws).*/, wrap(async (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.type('html').send(await page(req.path)); }));
  } else {
    app.get('/', (_req, res) => res.type('text').send('Krikbuzz Live API is running. Build the web app with `npm run build`.'));
  }

  // ---------- errors
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json', message: 'Body must be valid JSON' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'too_large', message: 'Request body too large' });
    const status = err.status || 500;
    if (status >= 500) log.error('[api]', err);
    res.status(status).json({ error: err.error || 'server_error', message: status >= 500 && !err.expose ? 'Something went wrong' : err.message, ...(err.extra || {}) });
  });

  const server = http.createServer(app);
  server.keepAliveTimeout = 65_000;
  hub = createHub({ server, store, pubsub, cfg, ipOf, log });
  for (const m of matches.list()) await hub.warm(m.id);

  return {
    app, server, store, matches, hub, llm, cfg,
    async close(opts) {
      await matches.stop(opts);
      hub.close();
      await new Promise((r) => server.close(() => r()));
      await pubsub.close();
      await db.close();
      await simDb?.close();
    },
  };
}
