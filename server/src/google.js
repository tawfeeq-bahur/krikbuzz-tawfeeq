// "Continue with Google": checks the ID token the browser got from Google Identity Services.
// The signature is verified against Google's published keys, then the audience (our client
// id), issuer and expiry. Nothing the browser says about the user is trusted without this.
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';

export function createGoogle({ clientId, fetchImpl = fetch }) {
  let keys = new Map();
  let freshUntil = 0;
  let lastFetch = 0;

  async function load() {
    const res = await fetchImpl(CERTS, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`Google keys: HTTP ${res.status}`);
    const maxAge = Number((res.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1]) || 3600;
    const { keys: list } = await res.json();
    keys = new Map(list.map((k) => [k.kid, crypto.createPublicKey({ key: k, format: 'jwk' })]));
    lastFetch = Date.now();
    freshUntil = lastFetch + maxAge * 1000;
  }

  return {
    enabled: !!clientId,
    /** Returns { sub, email, name, authoritative } or throws an error with status 401 / 503. */
    async verify(credential) {
      const bad = (m) => Object.assign(new Error(m), { status: 401, error: 'invalid_google_token' });
      const kid = jwt.decode(String(credential), { complete: true })?.header?.kid;
      if (!kid) throw bad('Google sign-in failed. Try again.');
      try {
        // Google rotates its keys: look again for an unknown one, at most once a minute.
        if (Date.now() > freshUntil || (!keys.has(kid) && Date.now() - lastFetch > 60_000)) await load();
      } catch (e) {
        if (!keys.has(kid)) throw Object.assign(new Error('Google sign-in is not reachable right now. Try again.'), { status: 503, error: 'google_unreachable', expose: true, cause: e });
      }
      const key = keys.get(kid);
      if (!key) throw bad('Google sign-in failed. Try again.');
      let p;
      try {
        p = jwt.verify(String(credential), key, { algorithms: ['RS256'], audience: clientId, issuer: ['accounts.google.com', 'https://accounts.google.com'] });
      } catch { throw bad('Google sign-in failed or expired. Try again.'); }
      const email = String(p.email || '').toLowerCase();
      if (!p.sub || !email || p.email_verified !== true) throw bad('That Google account has no verified email address.');
      return {
        sub: String(p.sub), email, name: String(p.name || email.split('@')[0]).trim().slice(0, 40),
        // Google only vouches for who owns the address today for Gmail and Workspace accounts.
        authoritative: email.endsWith('@gmail.com') || !!p.hd,
      };
    },
  };
}
