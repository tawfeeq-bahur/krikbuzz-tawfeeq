# Security audit

Source: `server/src/app.js`, `auth.js`, `ratelimit.js`, `hub.js`, `config.js`, `web/src/api.js`. `npm audit --omit=dev` reported **0 vulnerabilities** on 22 Dec 2026. No secret is committed (`git grep` for the CricketData key returns nothing).

## Status, 24 Dec 2026

| # | Now |
|---|---|
| S1 | Fixed. The visitor's address comes from Cloudflare's header on Render, or from `TRUST_PROXY` hops. Logins are also limited per email from any address. |
| S2 | Fixed. In production the app will not use a password published in this repo, and closes an account that has one. |
| S3 | Partly fixed. Changing or resetting a password and "Sign out everywhere" end older sessions. Tokens are still in `localStorage`. |
| S4 | Fixed. Content-Security-Policy, HSTS, frame, opener and permissions headers. |
| S5 | Reduced. The public page shows which features are on, with no error text. |
| S7 | Fixed. 300 sockets per address (`SOCKETS_PER_IP`). |
| S8 | Open. No chat reporting or bans yet. |
| S10 | Partly fixed. Password reset and Google sign-in exist. Email addresses typed at sign-up are not verified. |

Push alerts are only sent to browsers' own push services. S6, S9, S11 and S12 are unchanged.

## 1. What is solid

| Area | Implementation |
|---|---|
| Passwords | scrypt (N=16384, r=8, p=1), 16-byte salt, `timingSafeEqual` |
| Tokens | HS256 JWT, algorithm pinned on verify, 7-day expiry |
| Roles | Sign-up always creates `fan`; role is re-read from the DB on every request, so demotion is instant; admin routes use `auth.role('admin')` |
| Input | JSON body limit 16 KB; WS max payload 16 KB; chat 280 chars; questions 300 chars; email/name/password validated |
| SQL | Parameterised everywhere |
| XSS | React escapes all text; chat is rendered as text; no `dangerouslySetInnerHTML` in the codebase |
| External images | Team logos accepted only from `https://` URLs (`safeImg`) |
| LLM keys | Redacted from logged errors |
| Headers | `nosniff`, `Referrer-Policy`, no `x-powered-by` |

## 2. Findings and attack scenarios

| # | Severity | Finding | Attack scenario | Mitigation |
|---|---|---|---|---|
| S1 | **P0** | **`trust proxy` is `true`**, so `req.ip` is the left-most `X-Forwarded-For` value, which the client controls. | An attacker sends a different `X-Forwarded-For` on every request. The login limit (10/min per IP+email) becomes unlimited, so passwords can be brute-forced; the sign-up limit and the anonymous Ask limit are bypassed too. | Set `app.set('trust proxy', 1)` (Render has one proxy hop). Add a per-email login limit that ignores IP (e.g. 20 per hour). |
| S2 | P1 | **Default admin password.** If `ADMIN_PASSWORD` is not set, the admin is created with `admin12345` (`config.js`). `render.yaml` marks it `sync: false`, so it is only safe if someone typed a value. | Anyone who reads the public repo can log in as admin on a deployment that forgot the variable and pause or flood the demo. | Refuse to create the admin in production when the password is the default or under 12 characters; log a loud warning. Verify the Render value is set. |
| S3 | P1 | **Tokens in `localStorage`** with a 7-day life and no server-side revocation (no logout endpoint, no token version). | Any future XSS (or a malicious browser extension) can steal a token that stays valid for a week. | Short-lived access token (1 h) + refresh in an `HttpOnly; Secure; SameSite=Strict` cookie, or at least a `token_version` column checked in `resolve()` so "log out everywhere" works. |
| S4 | P1 | **No Content-Security-Policy or HSTS.** | Limits damage of any injected script; HSTS prevents downgrade on first visit. | Add `Content-Security-Policy: default-src 'self'; img-src 'self' https: data:; connect-src 'self' wss:; style-src 'self' 'unsafe-inline'` and `Strict-Transport-Security: max-age=31536000`. |
| S5 | P2 | **`/api/health/details` is public** (instance, leader, last AI error). | Reconnaissance; error text may reveal provider or model details. | Admin only. |
| S6 | P2 | **CORS `*`.** Tokens are bearer headers, not cookies, so other sites cannot ride a session. | Low risk today. Becomes a problem if S3 moves tokens into cookies. | Restrict to the app origin when adopting cookies. |
| S7 | P2 | **WebSocket has no auth or per-IP connection cap.** | One client opens thousands of sockets and holds memory (each socket is cheap, but unbounded). | Cap sockets per IP (e.g. 20) at upgrade; reject unknown `matchId` (already done). |
| S8 | P2 | **No chat reporting or admin hide/ban.** | Moderation misses (see AI audit A3) stay visible; a banned user can keep posting. | Add `POST /chat/:msgId/report`, admin `DELETE /chat/:msgId`, and a `banned_until` column on users. |
| S9 | P2 | **Live mode is gated only in the client.** `/api/real/*` reads are public. | Not a leak (the data is public anyway), but anyone can use our CricketData quota indirectly. The server cache bounds upstream calls, so the real exposure is small. | Acceptable. If quota abuse appears, rate-limit `/api/real/*` per IP. |
| S10 | P3 | **No account lockout notification, no email verification, no password reset.** | Account takeover goes unnoticed; fake accounts are trivial. | Planned with email OTP (user request). |
| S11 | P3 | **Secrets fallback in the database** (`kv.jwt_secret`, `kv.vapid`). | DB read access → token forgery. | Production sets `JWT_SECRET` via Render; set `VAPID_*` too. |
| S12 | P3 | **Error leakage**: 5xx returns a generic message (good); 4xx messages are user-facing text only. | – | No action. |

## 3. Priority order

1. S1 trust proxy (one line, P0).
2. S2 check the admin password on Render, and refuse the default.
3. S4 security headers.
4. S3 token lifetime / revocation, together with Google login + email OTP work.
5. S8 chat reporting and admin tools.
