# Implementation roadmap

Nothing in this roadmap has been started. It waits for approval. Order is by risk first, then user value. Every phase keeps the graded contract (routes, status codes, WS message types, Ask refusals) unchanged and must pass the full test suite on SQLite and Postgres before deploy.

```mermaid
gantt
  title Proposed order (working days)
  dateFormat  YYYY-MM-DD
  axisFormat  %d %b
  section Phase 0 · Safety
  Serialise ball production (P0-1)     :p01, 2026-12-23, 1d
  Recover failed insert (P0-2)         :p02, after p01, 1d
  trust proxy + login cap (P0-3)       :p03, 2026-12-23, 1d
  Move DB to Supabase (P0-4, user)     :crit, p04, 2026-12-23, 3d
  section Phase 1 · Essentials
  Admin safety + headers (P1-3, P1-4)  :p13, after p02, 1d
  Schema versioning + indexes (P1-5)   :p15, after p13, 2d
  No demo socket in live (P1-2)        :p12, after p13, 1d
  Real chat over WS (P1-1)             :p11, after p12, 2d
  AI entity grounding (P1-6)           :p16, after p15, 2d
  Admin entry in UI (P1-7)             :p17, after p12, 1d
  section Phase 2 · Quality
  UI fixes U1-U6 (P2-5)                :p25, after p11, 2d
  Chat report/hide/ban (P2-1)          :p21, after p25, 2d
  Retention job (P2-2)                 :p22, after p15, 1d
  Scorecard in over msg (P2-3)         :p23, after p21, 2d
  Bundle clean-up (P2-4)               :p24, after p23, 2d
  section Phase 3 · Growth
  Google login + email OTP (P3-1)      :p31, after p24, 4d
```

## Phase 0: safety (about 2 days of code + one user action)

| Step | Files | Test first | Done when |
|---|---|---|---|
| P0-1 | `server/src/match-service.js` | 10 concurrent `step` calls on Postgres, ordered delivery | Test green on both databases |
| P0-2 | `server/src/match-service.js` | `insertBall` throws once | Stored seq contiguous, score = replay |
| P0-3 | `server/src/app.js` | 11 logins with rotating `X-Forwarded-For` → `429` | Test green; manual check on Render |
| P0-4 | Render env only | – | New DB live; existing account signs in |

**User action needed:** a Supabase project and its session-pooler connection string pasted into Render's `DATABASE_URL` (or a decision to pay for Render Postgres).

## Phase 1: essentials (about 7 days)

| Step | Files | Notes |
|---|---|---|
| P1-3, P1-4 | `config.js`, `auth.js`, `app.js` | Check team logos still load under the CSP |
| P1-5 | `db.js` | Migration 1 = indexes from the DB audit |
| P1-2 | `web/src/App.jsx` | Online count in live mode hidden until P1-1 |
| P1-1 | `hub.js`, `app.js`, `useRealDetail.js` | Hub room check calls `real.get(id)`; keep polling fallback |
| P1-6 | `ai/guard.js`, `ai/ask.js`, `real/ask.js`, `test/ai.test.js` | Add name extraction to the guard |
| P1-7 | `App.jsx`, `AdminPanel.jsx` | Avatar menu item, admins only |

## Phase 2: quality (about 9 days)

UI fixes first (visible to fans), then chat tools, retention, the over-message scorecard and bundle work. Re-run `scripts/loadtest.mjs` with 1,000 clients after P2-3 and record the numbers in the README.

## Phase 3: growth

Google login and email OTP, done together with shorter-lived tokens and a refresh cookie. **Needs from the user:** a Google OAuth client ID/secret (Google Cloud console) and an email-sending account (e.g. Resend), plus the final logo.

## Definition of done for every step

1. New or updated test that fails before and passes after.
2. `npm test` green (SQLite) and green with `TEST_DATABASE_URL` (Postgres).
3. Browser check at 360 px, 412 px and desktop for any UI change.
4. README updated when an endpoint, env var or behaviour changes.
5. Deployed to Render and verified on https://krikbuzz-tawfeeq.onrender.com.

## Open decisions for the user

| Decision | Options | Recommendation |
|---|---|---|
| Database host | Supabase free · Render paid Postgres · stay (expires) | Supabase free |
| Start Phase 0 now? | Yes · after review | Yes: small, high-risk fixes |
| Google login provider setup | User creates OAuth client · skip for now | After Phase 1 |
