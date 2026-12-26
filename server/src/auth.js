// Auth: scrypt password hashes, HS256 JWT bearer tokens, roles enforced on the server.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';

const scrypt = promisify(crypto.scrypt);

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const [alg, saltB64, keyB64] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(keyB64, 'base64');
  const key = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(key, expected);
}

const PUBLISHED = ['admin12345', 'change-me-please']; // defaults anyone can read in the repo

export const publicUser = (u) => (u ? { id: Number(u.id), email: u.email, name: u.name, role: u.role, google: !!u.google_sub, hasPassword: !!u.password_hash, verifyPending: !!Number(u.verify_pending) } : null);

export function createAuth({ store, cfg, log = console }) {
  const sign = (user) => jwt.sign({ sub: String(user.id), role: user.role, tv: Number(user.token_version) || 0 }, cfg.jwtSecret, { expiresIn: cfg.jwtTtl, algorithm: 'HS256' });

  async function resolve(req) {
    const h = req.headers.authorization || '';
    const m = h.match(/^Bearer\s+(.+)$/i);
    if (!m) return null;
    try {
      const payload = jwt.verify(m[1], cfg.jwtSecret, { algorithms: ['HS256'] });
      // Always re-read the user: a demoted admin loses access immediately.
      const u = await store.userById(Number(payload.sub));
      // "Sign out everywhere" and password changes raise the version, which ends older tokens.
      return u && (Number(u.token_version) || 0) === (payload.tv || 0) ? u : undefined;
    } catch {
      return undefined; // present but invalid
    }
  }

  const optional = async (req, _res, next) => {
    try { const u = await resolve(req); req.user = u || null; next(); } catch (e) { next(e); }
  };
  const required = async (req, res, next) => {
    try {
      const u = await resolve(req);
      if (!u) return res.status(401).json({ error: 'unauthorized', message: 'Sign in to do that' });
      req.user = u;
      next();
    } catch (e) { next(e); }
  };
  const role = (...roles) => [required, (req, res, next) => (roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'forbidden', message: 'Admins only' }))];

  async function ensureAdmin() {
    if (!cfg.adminEmail || !cfg.adminPassword) return;
    const existing = await store.userByEmail(cfg.adminEmail);
    if (cfg.production && PUBLISHED.includes(cfg.adminPassword)) {
      log.warn('[auth] ADMIN_PASSWORD is not set, so there is no admin login. Set it to use the admin page.');
      // An earlier start may have made the account with the published password: close it.
      if (existing && (await Promise.all(PUBLISHED.map((p) => verifyPassword(p, existing.password_hash)))).some(Boolean)) {
        await store.setPassword(existing.id, '');
        await store.endSessions(existing.id);
      }
      return;
    }
    if (cfg.production && cfg.adminPassword.length < 12) log.warn('[auth] ADMIN_PASSWORD is short. Use 12 characters or more.');
    if (!existing) await store.createUser({ email: cfg.adminEmail, name: 'Match Admin', passwordHash: await hashPassword(cfg.adminPassword), role: 'admin' });
    else {
      if (existing.role !== 'admin') await store.setRole(existing.id, 'admin');
      // The environment is the source of truth, so changing it there changes the login.
      if (!(await verifyPassword(cfg.adminPassword, existing.password_hash))) {
        await store.setPassword(existing.id, await hashPassword(cfg.adminPassword));
        await store.endSessions(existing.id);
      }
    }
  }

  return { sign, optional, required, role, ensureAdmin };
}
