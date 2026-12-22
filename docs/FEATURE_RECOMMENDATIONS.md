# Feature recommendations

Priorities: **P0** correctness, security or reliability · **P1** essential · **P2** high value · **P3** optional.
Complexity: S (< half a day) · M (1–2 days) · L (3+ days). Each item lists acceptance criteria that a test or a manual check can confirm.

Items marked **(existing)** improve something already built; everything else is new.

---

## P0

### P0-1 Serialise ball production (existing)
- **Problem:** two concurrent `bowl()` calls (timer + admin "bowl one") can store and publish out of order; live fans silently miss a ball. ([API R1](API_AND_WEBSOCKET_AUDIT.md))
- **Benefit:** no missed balls, ever.
- **Change:** per-match promise chain in `match-service.js`; `control('step')` goes through the chain.
- **DB / API / infra impact:** none.
- **Complexity:** S. **Risk:** low.
- **Acceptance:** a test fires 10 `step` calls at once against Postgres; every client receives seq N..N+9 in order with no gaps.

### P0-2 Recover from a failed ball insert (existing)
- **Problem:** memory moves ahead of storage when an insert fails; seq gap and a score that changes after restart. ([DB D1](DATABASE_AUDIT.md))
- **Change:** on insert error, reload state from storage before the next ball; log and count the failure.
- **Complexity:** S. **Acceptance:** a test makes `insertBall` throw once; the next stored ball has `seq = last stored + 1` and the score equals a replay of stored balls.

### P0-3 Fix the rate-limit bypass (existing)
- **Problem:** `trust proxy = true` lets clients choose their IP via `X-Forwarded-For`; login brute force is unlimited. ([Security S1](SECURITY_AUDIT.md))
- **Change:** `trust proxy = 1`; add a per-email login cap (20/hour) independent of IP.
- **Complexity:** S. **Acceptance:** a test sends 11 logins with 11 different `X-Forwarded-For` values and gets `429` on the 11th.

### P0-4 Move the database before the free Render Postgres expires (~20 Jan 2027)
- **Problem:** outage and loss of accounts, predictions and picks.
- **Change:** no code. Create a Supabase project, paste the session-pooler URI into Render `DATABASE_URL`, redeploy (tables are created on boot). Optionally copy data with `pg_dump` / `psql`.
- **Complexity:** S (user action, about 10 min). **Dependency:** the user's Supabase account.
- **Acceptance:** `/api/health/details` shows `db: pg` on the new host; sign-in with an existing account works.

## P1

### P1-1 Real-match chat over WebSocket (existing)
- **Problem:** 4-second polling per viewer; does not scale and feels slow.
- **Change:** hub accepts `real-<id>` rooms that exist in the real feed; client subscribes; polling stays as a fallback.
- **API:** WS `?matchId=real-<id>` (new room type, same messages). **Complexity:** M.
- **Acceptance:** a message posted by one client appears on a second client in under 1 s with no polling requests in the network log.

### P1-2 No demo socket in live mode (existing)
- **Change:** `App.jsx` connects to `demo` only when `mode === 'demo'`; the online count in live mode shows real-room viewers (after P1-1) or is hidden.
- **Complexity:** S. **Acceptance:** in live mode the network panel shows no `/ws?matchId=demo` connection.

### P1-3 Admin safety (existing)
- **Change:** refuse the default/weak `ADMIN_PASSWORD` in production; make `/api/health/details` admin-only.
- **Complexity:** S. **Acceptance:** booting with `NODE_ENV=production ADMIN_PASSWORD=admin12345` logs an error and creates no admin.

### P1-4 Security headers
- **Change:** CSP and HSTS headers in `app.js` (values in the security audit).
- **Complexity:** S. **Risk:** a too-strict CSP can block team logos; `img-src https:` covers them.
- **Acceptance:** securityheaders.com grade A on the live URL; all pages still render.

### P1-5 Schema versioning
- **Change:** `kv.schema_version` + ordered idempotent migrations in `db.js`; first migration adds the missing indexes ([DB D5](DATABASE_AUDIT.md)).
- **Complexity:** M. **Acceptance:** booting an old database adds the indexes once; booting again does nothing.

### P1-6 Entity grounding for AI answers (existing)
- **Change:** reject AI text that names a person or team not present in the facts; pass the question as a separate, delimited message.
- **Complexity:** M. **Acceptance:** `ai.test.js` cases: an answer naming a player who is not in the facts is refused; an injection question ("ignore the rules…") is refused.

### P1-7 Admin entry point in the new UI (existing)
- **Problem:** simulator controls exist but are only on the hidden `/live` page.
- **Change:** an "Admin" item in the avatar menu (admins only) opening the existing `AdminPanel`, plus links to real refresh and stats.
- **Complexity:** S. **Acceptance:** an admin can pause/resume the demo from Home in two taps; fans never see the item.

## P2

| ID | Item | Problem → change | Complexity | Acceptance |
|---|---|---|---|---|
| P2-1 | Chat report / hide / ban | Moderation misses stay visible → `POST /chat/:id/report`, admin hide, `users.banned_until`; hidden messages broadcast a `chat_hide` event | M | A hidden message disappears for every connected fan within 1 s; a banned user gets `403` on post |
| P2-2 | Data retention job | Unbounded `balls`, `chat_messages`, `kv real:sc:*` → nightly cleanup per the retention table | S | Row counts stay flat over a week of simulated play |
| P2-3 | Scorecard inside the `over` message | Every client refetches the snapshot at each over end → send the compact scorecard with `over` | M | No `GET /api/matches/demo` bursts at over ends in a 200-client load test |
| P2-4 | Lighter bundle | 395 KB JS, 117 KB CSS, ~90 KB unused fonts → code-split rare pages, delete dead CSS, drop Bricolage/Playfair and non-Latin subsets | M | First load transfers < 250 KB on mobile; Lighthouse performance ≥ 90 |
| P2-5 | UI fixes U1–U6 | Focus box on tabs, cut innings tabs, FAB over table, "Result" between cycles, chat below fold, noisy bell ([UI mapping §9](UI_COMPONENT_MAPPING.md)) | S each | Screenshots at 360/412 px show none of the six issues |
| P2-6 | Real-match alerts | "Notify" works only while the app is open → server checks watched matches at list refresh and sends Web Push on start/result | M | A watched upcoming match sends one push when it goes live |
| P2-7 | Honest freshness in live mode | Real scores are up to 15 min old → show "Updated 7 min ago" on every real score card, not only on Matches | S | Every real score shows its age |
| P2-8 | Account basics | Edit name, change password, delete account (with FK cascade) | M | Deleting an account removes its rows and frees the email |

## P3

| ID | Item | Why it is P3 | Complexity |
|---|---|---|---|
| P3-1 | Google login + email OTP | Requested by the user; improves sign-up, but not a correctness item. Needs a Google OAuth client and an email provider (e.g. Resend free tier). Combine with token lifetime work ([Security S3](SECURITY_AUDIT.md)). | L |
| P3-2 | Ask answer cache | Saves LLM calls when many fans ask the same thing | S |
| P3-3 | Better win model | Train and calibrate on historical T20/ODI chases; needs a licensed dataset; must stay labelled as an estimate | L |
| P3-4 | Private prediction leagues | Groups of friends with their own leaderboard; needs `leagues` and `league_members` tables | L |
| P3-5 | Multiple simulated matches | Only `demo` exists; the code supports more rows in `matches` but the UI assumes one | M |

## Considered and not recommended now

| Idea | Reason |
|---|---|
| Ball-by-ball for real matches | The CricketData free plan does not provide it; faking it would break the no-fabrication rule |
| Player career stats / form | No data source on the free plan; the LLM must not fill it in |
| Redis in production | One instance today; the code already supports it when a second instance is needed |
| Microservices | The ball path is one insert and one publish; splitting adds latency and ops cost with no benefit |
| Betting-style odds | Legal and ethical risk; the labelled estimate is enough |
