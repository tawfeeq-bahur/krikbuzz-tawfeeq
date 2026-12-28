<div align="center">

<img src="web/public/brand/logo.webp" width="300" alt="Krikbuzz logo" />

# Krikbuzz Live

**A real-time cricket match centre that fans keep open through a whole match.**
Ball-by-ball scores, commentary, over-by-over predictions with a live leaderboard, friends leagues, fan chat and Ask Krik, on desktop and phone.

**[Open the live site](https://krikbuzz-tawfeeq.onrender.com)** · [Setup guide](docs/SETUP.md) · [Architecture](ARCHITECTURE.md) · [API](#api) · [Tests](#tests) · [AI usage log](#ai-usage-log)

</div>

> **The Render link is paused right now.** The free hosting hours for December ran out on 28 December 2026, so Render suspended the service. It comes back on its own on 1 January 2027. Until then, every screen is shown below, and the [Setup guide](docs/SETUP.md) runs the whole app on your machine with `npm install` and `npm run dev`.

<p align="center">
  <img src="docs/readme/showcase.webp" width="100%" alt="Krikbuzz on a laptop and a phone: home, match centre, matches, predict, leaderboard, standings and the intro tour" />
</p>
<p align="center"><sub>Every screen on desktop and phone, playing on a loop. Full-size pictures are below.</sub></p>

<details>
  <summary><b>See every screen full size</b></summary>
  <br/>
  <table>
    <tr><th>Screen</th><th>Desktop</th><th>Phone</th></tr>
    <tr><td><b>Home</b></td><td><img src="docs/screenshots/readme/desktop-home.jpg" width="560" alt="Home on desktop" /></td><td><img src="docs/screenshots/readme/phone-home.jpg" width="180" alt="Home on a phone" /></td></tr>
    <tr><td><b>Match centre</b></td><td><img src="docs/screenshots/readme/desktop-match.jpg" width="560" alt="Match centre on desktop" /></td><td><img src="docs/screenshots/readme/phone-match.jpg" width="180" alt="Match centre on a phone" /></td></tr>
    <tr><td><b>Matches</b></td><td><img src="docs/screenshots/readme/desktop-matches.jpg" width="560" alt="Matches on desktop" /></td><td><img src="docs/screenshots/readme/phone-matches.jpg" width="180" alt="Matches on a phone" /></td></tr>
    <tr><td><b>Predict</b></td><td><img src="docs/screenshots/readme/desktop-predict.jpg" width="560" alt="Predict on desktop" /></td><td><img src="docs/screenshots/readme/phone-predict.jpg" width="180" alt="Predict on a phone" /></td></tr>
    <tr><td><b>Leaderboard</b></td><td><img src="docs/screenshots/readme/desktop-leaderboard.jpg" width="560" alt="Leaderboard on desktop" /></td><td><img src="docs/screenshots/readme/phone-leaderboard.jpg" width="180" alt="Leaderboard on a phone" /></td></tr>
    <tr><td><b>Standings</b></td><td><img src="docs/screenshots/readme/desktop-standings.jpg" width="560" alt="Standings on desktop" /></td><td><img src="docs/screenshots/readme/phone-standings.jpg" width="180" alt="Standings on a phone" /></td></tr>
    <tr><td><b>Intro tour</b></td><td><img src="docs/screenshots/readme/desktop-tour.jpg" width="560" alt="Intro tour on desktop" /></td><td><img src="docs/screenshots/readme/phone-tour.jpg" width="180" alt="Intro tour on a phone" /></td></tr>
  </table>
</details>

## What a fan can do

<p align="center"><img src="docs/readme/features.svg" width="100%" alt="Feature map: the match centre in the middle, with live score, predict, leaderboard, fan chat, Ask Krik, season stats, real matches, and alerts around it" /></p>

## Test logins

| Who | How |
|---|---|
| Fan, no account | Open the site, choose **Simulator**, type any name. You can watch, predict, chat and use Ask Krik straight away |
| Fan with an account | **Sign in → Create account** with any email and a password of 8+ characters, or **Continue with Google**. The live site does not send an email check |
| Admin (local run) | `admin@krikbuzz.live` / `change-me-please` from [.env.example](.env.example). Production refuses these published values, so the live admin uses its own `ADMIN_EMAIL` / `ADMIN_PASSWORD` set on Render |

## Feature status

| Feature | Status |
|---|---|
| Sign up, log in, roles (fan / admin), Google sign-in | Done, live |
| Live ball-by-ball feed over WebSocket with `since` replay | Done, live (24 simulated matches, one ball every few seconds) |
| Over-by-over predictions, live leaderboard, friends leagues | Done, live |
| Fan chat with rate limit and moderation | Done, live |
| AI commentary, Ask Krik, innings summaries | Done, live on Groq's free plan; falls back to computed text when the AI is rate-limited |
| Real matches (CricketData.org) with winner picks | Done, live; scores refresh every 15 minutes (100 free API calls a day) |
| Standings, players, teams, records, results | Done, live |
| Web Push wicket alerts, installable PWA, offline scorecard | Done, live |
| Intro tour for first-time visitors | Done, live (replay from Settings) |
| Password-reset emails | Built; off on the live site until a `BREVO_API_KEY` is set |
| 3D ground view | Built, hidden for now (`web/src/components/Ground3D.jsx`) |
| Two instances + Redis failover | Done, covered by tests and `docker-compose.yml`; the live site runs one instance |

## What's inside

| Requirement | How it is met |
|---|---|
| **M1 Auth & roles** | Sign up / log in with email + password (scrypt hashes), HS256 JWT bearer tokens. Roles `fan` / `admin` checked on the server on every request (the user row is re-read, so a demoted admin loses access immediately). Sign-up can never set a role. With `BREVO_API_KEY` set, a new email account gets a 6-digit code by email (hashed, 10 minutes, 5 tries); signup still answers with a token at once, as the contract asks, and only leagues and real-match picks wait for the code. Admin account is bootstrapped from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. |
| **M2 Live feed & data model** | Every delivery is stored with a monotonically increasing `seq` (never resets, even across matches). One pure reducer (`server/src/engine/cricket.js`) builds the scoreboard: runs, wickets, overs from **legal balls only**, run rate, required rate, batting/bowling cards, fall of wickets. |
| **M3 Realtime** | Native WebSockets at `/ws?matchId=&since=`. The ball is broadcast the instant it is stored (local test: 50 clients p95 **8 ms**, 1,000 clients p95 **64 ms**). Reconnecting clients send `since` and get every missed ball in order before live ones — no gaps, no duplicates. |
| **M4 Predictions** | Fans pick `0-5`, `6-10` or `11+` for the next over. Locked the moment the over's first delivery is bowled (`423`), one per fan per over (DB unique key, `409`), scored when the over ends (10 exact / 3 adjacent), live leaderboard over the socket, live crowd split. |
| **M5 Fan chat** | Realtime over the same socket, **5 messages / 10 s** sliding window per fan (`429` + `Retry-After`), two-layer moderation (instant local filter for English/Hindi/Tamil abuse + LLM classifier) that blocks with **`422`**. |
| **M6 AI** | (a) One line of commentary per ball from the ball record only; sent as a separate message so it **never blocks the feed**; rejected and replaced if it contains a number not in the ball. (b) "Ask the match" answers from stored data, with a numeric grounding guard and explicit refusals. |
| **M7 Product quality** | Mobile-first responsive UI (bottom nav on phones, 3-column desktop), skeleton loading, empty and error states, offline banner, keyboard navigation (skip link, arrow-key tabs, focus trap in dialogs), screen-reader live announcements for wickets and boundaries, `prefers-reduced-motion`, light and dark themes. |
| **G1 Scale-out** | `REDIS_URL` turns on Redis pub/sub fan-out, shared rate limits and **simulator leader election** (`SET NX PX` lock). Two instances + failover are covered by tests and `docker-compose.yml`. |
| **G2 Innings summary** | When an innings ends: a headline + exactly **3 highlights**, AI-written if it passes the grounding guard, otherwise computed. |
| **Bonus** | ✅ Web Push notifications for wickets · ✅ installable **PWA** with offline scorecard · ✅ **Voice** "Ask the match" (speech in, spoken answers out). |

## Quick start

Requires **Node 22.13+** (uses the built-in `node:sqlite`, so there are no native modules to compile).

```bash
npm install
npm run build        # builds the web app into web/dist
npm start            # API + WebSocket hub + simulator + web app on http://localhost:8080
```

Open http://localhost:8080 — 24 simulated matches are live side by side (`demo`, `d02` … `d24`), each with its own teams, score, chat, predictions and leaderboard. `demo` bowls every 2.5 s; the others at slightly different speeds. Set `DEMO_MATCHES` (1-24) to run fewer. Only the last three games of each are stored, to keep the database small.

Development with hot reload: `npm run dev:server` and `npm run dev:web` (Vite on :5173 proxies `/api` and `/ws`).

**Admin:** log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` (defaults in [.env.example](.env.example) — change them in production) to get the simulator controls: pause, resume, speed, bowl one, force a six or a wicket.

**AI:** set `LLM_PROVIDER` (`groq`, `gemini`, `openrouter`, `openai`) and `LLM_API_KEY`. Without a key everything still works: commentary, moderation, Ask and summaries fall back to deterministic code paths.

## Tests

```bash
npm test                                   # 111 tests: contract, accounts, leagues, unit, AI guardrails, 2-instance cluster
TEST_DATABASE_URL=postgres://... npm test  # the same suite against Postgres
npm run loadtest -- http://localhost:8080 50 30   # 50 WebSocket clients, drop half, reconnect with since
```

| Suite | Covers |
|---|---|
| `contract.test.js` | Every endpoint in the required contract, WS replay order, reconnect replay, 20-socket fan-out under 1 s, predictions (open / 401 / 400 / 409 / 423 / scoring 10-3-0), scoreboard legal-ball maths, chat 401/422/429 + realtime, Ask grounding/refusals, commentary-after-ball ordering, admin-only simulate. |
| `unit.test.js` | Cricket engine (wides, no-balls, strike rotation, all out, chases, exact replay, 20 simulated matches balance), prediction scoring, grounding guard, moderation (incl. false positives like "Scunthorpe"), deterministic Ask answers. |
| `account.test.js` | Google sign-in (forged, expired and foreign tokens refused), account takeover, guest upgrades, password reset, ending sessions, real client address, security headers. |
| `social.test.js` | Friends leagues, calling overs ahead, highlights and finished matches, link previews, team alerts, upgrading an older database. |
| `storage.test.js` | The Supabase script matches the server's schema, preferences saved per account, tables closed to other database roles. |
| `ai.test.js` | The LLM paths against a fake OpenAI-compatible server: grounded output used, invented numbers rejected, timeouts and 5xx fall back. |
| `cluster.test.js` | Two instances + Redis: one simulator leader, a fan on B gets A's balls in order, chat crosses instances, shared rate limit, leader crash → takeover with no seq gap. |

Load test output on a laptop (server and clients on the same machine):

```
clients=50   balls every client got 10/10 gaps/dupes 0/0   latency p50/p95/max 3.5/7.5/9.5 ms PASS
clients=1000 balls every client got 12/12 gaps/dupes 0/0   latency p50/p95/max 27/64/84 ms    PASS
```

## API

All JSON. Auth is `Authorization: Bearer <token>`.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | `{ "status": "ok" }` |
| GET | `/api/real/matches` | Real cricket: live / recent / upcoming matches with official scores (CricketData.org), cached server-side |
| POST | `/api/real/:id/ask` | `{question}` → `{answer, source}`, answered only from that match's official score data |
| POST | `/api/real/refresh` | admin: force a refresh of the real-match list |
| POST | `/api/auth/signup` | `{email,password,name}` → `201 { token, user }` |
| POST | `/api/auth/login` | `{email,password}` → `{ token, user }` |
| GET | `/api/auth/me` | current user |
| GET | `/api/matches` | `{ matches: [...] }` |
| GET | `/api/matches/:id` | snapshot: scorecard, last 36 balls, `lastSeq`, open prediction, summaries |
| GET | `/api/matches/:id/balls?since=<seq>` | `{ balls: [...] }` every ball with `seq > since`, in order |
| GET | `/api/matches/:id/scorecard` | full scorecard |
| GET | `/api/matches/:id/predictions/open` | `{ cycle, innings, over, counts }` — the over you can predict now (`over` is 0-based) |
| POST | `/api/matches/:id/predictions` | `{innings, over, bucket}` bucket ∈ `0-5`,`6-10`,`11+` → `201`; `400` not open / bad bucket, `409` already predicted, `423` over started |
| GET | `/api/matches/:id/predictions/me` | your predictions + rank |
| GET | `/api/matches/:id/leaderboard` | `{ leaderboard: [...], me }` |
| GET/POST | `/api/matches/:id/chat` | POST `{text}` → `201`; `422` blocked by moderation, `429` rate limited |
| POST | `/api/matches/:id/ask` | `{question}` → `{ answer, source: data\|ai\|refusal, grounded }` |
| POST | `/api/matches/:id/simulate` | **admin only** — `{action: pause\|resume\|speed\|step\|wicket\|boundary\|status, intervalMs?}` |
| POST | `/api/matches/:id/push` | save a Web Push subscription (wicket alerts) |

**WebSocket** `GET /ws?matchId=demo&since=<seq>` — server messages:

| `type` | When |
|---|---|
| `hello` | on connect (`latestSeq`) |
| `ball` | every delivery, increasing integer `seq`, includes the score and the batters'/bowler's live figures |
| `synced` | replay of missed balls finished; live from here |
| `commentary` | `{seq, text, source}` a moment after its ball |
| `over` / `leaderboard` / `poll` | over result, updated leaderboard, crowd split for the open over |
| `chat`, `summary`, `viewers`, `control` | chat message, innings summary, fans watching, simulator state |

## Architecture

<p align="center"><img src="docs/readme/architecture.svg" width="100%" alt="Layered architecture: fans, entry points (WebSocket hub, REST API), match engine (pub/sub, simulator, AI layer, real-cricket proxy), data (Redis, Postgres) and external services (Groq, CricketData.org)" /></p>

- **One reducer, three uses.** `applyDelivery(state, outcome)` creates live balls, rebuilds state after a restart (replay of the stored balls), and builds the fact sheet the AI is allowed to see. The scoreboard can't drift from the data.
- **Seq is the contract.** Balls are written to the database *before* they are published. `seq` never resets (a new match cycle keeps counting), so `since` always means "after this exact ball".
- **Followers are exact.** Instances that don't run the simulator apply the same balls from pub/sub to their own copy of the state (and resync from storage on any gap), so predictions and Ask behave the same on every instance.
- **Storage:** SQLite (`node:sqlite`, WAL) by default, Postgres via `DATABASE_URL`; the same SQL runs on both (`server/src/db.js`). Full table list in [ARCHITECTURE.md](ARCHITECTURE.md#data-model).

### One ball, from simulator to screen

<p align="center"><img src="docs/readme/life-of-a-ball.svg" width="100%" alt="Life of one ball: bowled, scored, stored first, broadcast, commentary, over settled; and the reconnect path with since" /></p>

### Data model

```mermaid
erDiagram
  USERS ||--o{ PREDICTIONS : makes
  USERS ||--o{ CHAT_MESSAGES : writes
  USERS ||--o{ LEAGUE_MEMBERS : joins
  LEAGUES ||--o{ LEAGUE_MEMBERS : has
  USERS ||--o{ REAL_PICKS : picks
  MATCHES ||--o{ BALLS : "bowled in"
  MATCHES ||--o{ PREDICTIONS : "for an over of"
  MATCHES ||--o{ CHAT_MESSAGES : "talked about in"
  MATCHES ||--o{ SUMMARIES : "innings summary"
  MATCHES ||--o{ RESULTS : "finished games"
  USERS {
    bigint id PK
    text email UK
    text name
    text role "fan or admin"
  }
  MATCHES {
    text id PK
    text team_a
    text team_b
    text config
  }
  BALLS {
    text match_id PK
    bigint seq PK "never resets"
    int innings
    int over_no
    text data
  }
  PREDICTIONS {
    bigint id PK
    bigint user_id FK
    int over_no
    text bucket "0-5, 6-10, 11+"
    int points
  }
  CHAT_MESSAGES {
    bigint id PK
    bigint user_id FK
    text text
  }
  LEAGUES {
    text code PK
    text name
    bigint owner_id FK
  }
```


### Project layout

```
server/src/
  app.js            routes + wiring          hub.js         WebSocket hub, replay, heartbeat, presence
  match-service.js  simulator, leader lock, prediction settlement, summaries
  engine/           cricket reducer, weighted outcomes, fictional teams
  ai/               llm client (budget + timeouts + circuit breaker), guard, commentary, ask, moderation, summary
  db.js store.js    SQLite/Postgres driver + queries       pubsub.js ratelimit.js auth.js push.js
web/src/
  hooks/useMatch.js snapshot → socket(since) → backoff reconnect; offline cache
  components/       ScoreHero, Feed, Scorecard, Predict, Chat, Ask, AuthDialog, AdminPanel
scripts/loadtest.mjs  N-client fan-out + reconnect test against any URL
```

## Walkthrough answers

### How does a reconnecting fan get the balls they missed?

1. The client always knows the `seq` of the last ball it applied. On first load it fetches the REST snapshot, whose `lastSeq` lines up exactly with the balls it contains, then opens the socket with `since=lastSeq` — nothing can fall between the two.
2. On reconnect (exponential backoff with jitter, plus an instant retry on the browser's `online` event) it opens `/ws?since=<lastSeq>`.
3. The server **registers the socket first** in "catching up" mode, so live balls published during the replay are queued, not lost. It then reads the missed balls — from an in-memory ring buffer of the last 1,000 balls (no database hit during a reconnect storm) or from the database for longer gaps — and sends them in `seq` order.
4. It flushes the queue, **skipping any ball with `seq` ≤ the last one sent**, sends `{type:"synced"}`, and switches the socket to live. The client also ignores any `seq` it already has, so duplicates are impossible end to end.
5. Tested by `contract.test.js` ("reconnecting client gets exactly the balls it missed"), the cluster failover test, and `scripts/loadtest.mjs` (drops half the clients mid-match).

### How do you stop the AI from inventing stats?

- **It never sees anything but our data.** Commentary gets one ball's record; Ask and summaries get a fact sheet rebuilt from the stored balls with the same reducer as the scoreboard. Teams and players are fictional, so there is no real-world career data to "remember".
- **The common questions don't use the model at all.** Top scorer, score, run rate, required rate, who's batting/bowling, a named player's figures, sixes, fours, extras, partnership, last wicket, result — answered by code from the fact sheet: exact and instant.
- **Refuse rather than guess.** Predictions ("who will win"), career stats, weather, other matches are refused up front; the model is told to set `answerable:false` when the facts don't contain the answer.
- **Numeric grounding guard.** Every number in a model's output must exist in the data it was given (`server/src/ai/guard.js`). If not — an invented "73% chance", "98 metres", "his 3rd six" — the output is discarded: commentary falls back to a template line, Ask returns a refusal, the summary falls back to computed highlights. `ai.test.js` proves each case against a fake model.
- **Never blocks.** Hard timeouts, a request budget (`LLM_RPM`) that keeps a reserve for user-facing calls, and a circuit breaker after repeated failures.
- **Fits a free key.** On `demo` the model writes a line for every ball while someone watches; on the other matches only for wickets, sixes and innings ends. A ball the model can't cover in time gets a template line. Commentary stops while 40% of the provider's daily allowance is left, so chat moderation and Ask keep working. After a 429 that model rests for as long as the provider asks and the next one takes over.

### What breaks first at 100,000 fans?

Roughly in order, with what we'd do:

1. **WebSocket fan-out on one node.** 100k sockets × one message every 2.5 s is ~40k sends/s plus ~100k sockets of memory. One Node process handles a few tens of thousands comfortably. Fix: run N instances behind the load balancer (already supported — no sticky sessions needed, Redis carries each ball once per instance, not once per fan). Messages are serialised once and written to every socket; slow sockets past a 4 MB buffer are dropped instead of growing memory.
2. **Reconnect storms.** A mobile network blip can reconnect tens of thousands of fans in the same second. Jittered backoff spreads them out; replays come from each instance's in-memory ring buffer instead of the database; the snapshot endpoint is the next hotspot → put a 1-second CDN/micro-cache on `GET /api/matches/:id`.
3. **The over boundary.** Everyone predicts in the seconds before an over and the leaderboard is recomputed with a `GROUP BY` when it ends. Fix: dedupe predictions with Redis `SET NX`, batch the inserts, keep the leaderboard in a Redis sorted set (`ZINCRBY`) and publish only the top 20 + each fan's own rank.
4. **Chat is O(n²).** 100k fans at up to 5 messages / 10 s cannot all be delivered to everyone. Fix: slow mode as load grows, shard into rooms of a few thousand, and fan out a sample of messages plus the fan's own.
5. **LLM quotas.** Commentary is one call per ball no matter how many fans (fine); Ask scales with fans — most questions already skip the model, and answers can be cached per (normalised question, `lastSeq`).
6. **Database connections.** Each instance has a small pool; past a handful of instances add PgBouncer.

The ball path itself (one insert + one publish per ball) is nowhere near a limit.

## AI usage log

AI tools used while building Krikbuzz, and what for:

| Tool | Used for |
|---|---|
| Claude Code (Anthropic Claude) | Pair-programming: server and React code, tests, refactors, debugging, screenshots, docs (README, ARCHITECTURE.md, audits in `docs/`) and git housekeeping |
| v0 by Vercel | Early UI design explorations (before/after screens in `docs/screenshots/before-v0` and `after-v0`). Only UI code and made-up sample data were shared with it |
| ChatGPT image generation | The Krikbuzz logo (`web/public/brand/`) |
| Groq-hosted models at runtime | Inside the app: ball commentary, Ask Krik, chat moderation and innings summaries, with a grounding guard and computed fallbacks |

Every change was run locally and checked with the test suite (`npm test`), the 50-client WebSocket load test and the live site before it was pushed. No secrets or user data were given to any AI tool.

## Deploying

**Render (one click, free tier):** Dashboard → New → **Blueprint** → select this repo. [`render.yaml`](render.yaml) creates the web service. Set `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and any optional keys when prompted. [`docs/SETUP.md`](docs/SETUP.md) walks through the database, Google sign-in and reset emails. Free web services sleep after 15 minutes without inbound traffic. The server can ping its own public URL to stay awake (`KEEPALIVE_MIN=10`), but it is off by default: an always-on service uses ~744 of the 750 free instance-hours a month, and those hours are shared by every free service in the workspace, so running out suspends them all until the next month. If it ever does sleep, simulated matches start again on wake-up; accounts, points and chat are in the database.

**Database: Supabase** (Render's own free Postgres expires after 30 days): create a project at supabase.com → **Connect** → copy the **Session pooler** URI (IPv4-reachable from Render) and set it as `DATABASE_URL`. Tables are created automatically on first boot.

**Real cricket:** sign up free at cricketdata.org, copy the API key and set `CRICKET_API_KEY`. The server fetches `/currentMatches` at most every `CRICKET_REFRESH_MIN` (15) minutes, stores it in the database and shares it with every fan, so the free 100-calls-a-day quota is never exceeded. The always-on `demo` match stays simulated: the realtime contract needs a ball at least every 3 seconds, forever, which no real match can give.

**Docker:** `docker build -t krikbuzz . && docker run -p 8080:8080 krikbuzz`

**Two instances + Redis + Postgres + nginx (G1):** `docker compose up --build` → http://localhost:8080. Stop one app container and the other takes over the simulator.

## Tech

Node 22 · Express 5 · `ws` · `node:sqlite` / Postgres (`pg`) · Redis (`ioredis`) · `jsonwebtoken` · `web-push` · React 19 · Vite · lucide icons · Bricolage Grotesque + Inter (self-hosted via Fontsource) · `node:test`.
