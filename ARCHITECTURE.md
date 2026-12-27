# Krikbuzz Live: architecture

Krikbuzz Live is one Node.js service that serves the REST API, the WebSocket hub, the ball simulator, the real-cricket proxy and the built React app. In production it runs on Render (free web service) with Postgres. Locally and in tests it uses SQLite. Redis is optional and only needed to run more than one instance.

Live: https://krikbuzz-tawfeeq.onrender.com

## Diagram

```mermaid
flowchart TB
  subgraph P["🖥️ Presentation layer (browser / installed PWA)"]
    UI["⚛️ React 19 + Vite<br/>desktop sidebar, phone tabs"]
    SW["📦 Service worker<br/>offline scorecard"]
  end

  subgraph E["🚪 Entry points (one Node 22 service on Render)"]
    API["🔑 Express 5 REST /api<br/>JWT auth, roles, rate limits"]
    HUB["🔌 WebSocket hub<br/>/ws?matchId=&since="]
  end

  subgraph M["🏏 Match engine"]
    SIM["🎲 Ball simulator<br/>24 matches, leader lock"]
    RED["🧮 Pure reducer<br/>applyDelivery()"]
    BUS(("📣 pub/sub"))
    AI["🤖 AI layer<br/>commentary, Ask Krik,<br/>moderation + grounding guard"]
    RF["🌍 Real-cricket proxy<br/>quota guard + cache"]
  end

  subgraph D["🗄️ Data persistence"]
    PG[("🐘 Postgres on Render<br/>SQLite locally")]
    RD[("⚡ Redis, optional<br/>multi-instance fan-out")]
  end

  subgraph X["☁️ External services"]
    LLM["Groq LLM"]
    CD["CricketData.org"]
    GG["Google sign-in, Web Push"]
  end

  UI -- "REST calls" --> API
  UI -- "WebSocket, live events" --> HUB
  SW -.- UI
  API -- "accounts, picks, chat" --> PG
  API -. "Ask / chat check" .-> AI
  API --> RF
  HUB -- "subscribes" --> BUS
  SIM -- "2. publish" --> BUS
  SIM --> RED
  SIM -- "1. store ball + seq" --> PG
  SIM -. "after the ball" .-> AI
  BUS -.- RD
  AI --> LLM
  RF --> CD
  API --> GG
```

### How one ball travels

```mermaid
sequenceDiagram
  autonumber
  participant S as 🏏 Simulator
  participant DB as 🐘 Database
  participant B as 📣 Bus
  participant H as 🔌 WS hub
  participant F as 📱 Fan
  participant AI as 🤖 AI
  S->>DB: insert ball (seq 1042)
  S->>B: publish ball
  B->>H: ball
  H->>F: type "ball": new score
  S-->>AI: write a line for ball 1042
  AI-->>H: commentary (checked by the grounding guard)
  H->>F: type "commentary"
  Note over F,H: Fan loses signal, reconnects with since=1040
  F->>H: /ws?matchId=demo&since=1040
  H->>F: balls 1041, 1042 in order, then "synced"
  H->>F: live balls again
```

1. The simulator leader picks a weighted outcome and runs it through the pure reducer `applyDelivery(state, outcome)` in `server/src/engine/cricket.js`.
2. The ball is written to the `balls` table with the next `seq` **before** it is sent anywhere.
3. It is published on the bus. Every WebSocket client in that match room gets a `ball` message with the new score.
4. Commentary is generated afterwards and sent as its own `commentary` message, so a slow or failed LLM never delays the score.
5. When the over ends, predictions for it are scored and a `leaderboard` message goes out.

A client that reconnects sends `since=<last seq it saw>`. The hub registers the socket first, replays every ball after that `seq` from its ring buffer or the database, sends `synced`, then streams live balls. No gaps, no duplicates.

## Data model

Same SQL on SQLite and Postgres (`server/src/db.js`). JSON blobs are stored as `TEXT`.

| Table | Key | What it holds |
|---|---|---|
| `users` | `id`; `email` unique; `google_sub` unique | Name, scrypt password hash, role `fan`/`admin`, Google id, email-check flag |
| `matches` | `id` (`demo`, `d02` … `d24`) | Teams, title, config (overs, venue, league) |
| `balls` | (`match_id`, `seq`) | One row per delivery: `cycle`, `innings`, `over_no`, the ball as JSON, its commentary. `seq` never resets, even across new games of the same fixture |
| `predictions` | `id`; unique (`match_id`, `user_id`, `cycle`, `innings`, `over_no`) | Fan's bucket `0-5` / `6-10` / `11+`, status, points, actual runs. The unique key is what returns `409` |
| `chat_messages` | `id` | Match, author, text (only messages that passed moderation) |
| `summaries` | (`match_id`, `cycle`, `innings`) | Innings headline + 3 highlights |
| `results` | (`match_id`, `cycle`) | Compact final scorecard of each finished game: feeds standings, player stats and records |
| `highlights` | (`match_id`, `cycle`) | The moments worth replaying after the balls are pruned |
| `real_picks` | (`match_id`, `user_id`) | Winner picks on real matches |
| `leagues`, `league_members` | `code`; (`code`, `user_id`) | Friends leagues joined by invite code |
| `push_subscriptions` | `endpoint` | Web Push subscriptions for wicket alerts |
| `password_resets`, `email_codes` | token / user | Only hashes of reset tokens and email codes |
| `kv` | `k` | Generated secrets (JWT, VAPID), real-cricket cache, quota counters |

Only the last few games of each simulated fixture keep their balls; `results` and `highlights` keep the history small and fast.

## Main modules

| Module | Job |
|---|---|
| `server/src/engine/cricket.js` | Pure reducer: runs, wickets, overs from legal balls only, strike rotation, chase, result text. Used for live play, rebuilding state after a restart, and the AI fact sheet |
| `server/src/match-service.js` | Runs the 24 simulated matches, leader lock (`SET NX PX` in Redis when present), scores predictions, writes summaries and results |
| `server/src/hub.js` | Match rooms, replay-then-live, heartbeat, viewer counts |
| `server/src/app.js` | Routes, auth, rate limits (5 chat messages / 10 s), error codes |
| `server/src/ai/*` | LLM client with budget, timeouts and circuit breaker; grounding guard that rejects AI text containing numbers not in the data; moderation; Ask Krik |
| `server/src/real/*` | CricketData.org proxy, cached so 100 calls a day are enough for everyone |
| `web/src/hooks/useMatch.js` | Snapshot, then socket with `since`, backoff reconnect, offline cache |
| `web/src/App.jsx`, `pages/*`, `components/*` | Sidebar on desktop, bottom tabs on phones, intro tour on the first visit |

## Trade-offs

| Decision | Why | Cost |
|---|---|---|
| One service for API, sockets, simulator and web app | One deploy, one URL, fits the free plan | API load and simulator share one CPU |
| Native `ws` instead of Socket.IO | Small, exact control over replay and message types | Reconnect and backoff are written by hand in the client |
| `seq` as the sync contract, stored before publish | A reconnecting fan can always ask for "everything after X" and get it in order | One extra database write before each broadcast |
| One reducer for live, replay and AI facts | The scoreboard cannot drift from stored data; the AI only sees real numbers | Every rule change touches one central file |
| AI is optional and never in the hot path | Scores keep flowing if the LLM is slow, rate-limited or down | Commentary can arrive a moment after its ball, or fall back to templates |
| Grounding guard on AI text (numbers must exist in the data) | Stops invented stats in commentary and Ask Krik | Some correct but rephrased answers are rejected and replaced by computed ones |
| SQLite locally, Postgres in production, same SQL | Tests run with no setup; production survives restarts | Only portable SQL; no Postgres-only features |
| Simulated matches with real team names, made-up players | There is always a live game for graders and the 50-client test | Not real ball-by-ball data; real matches come from CricketData.org at 15-minute freshness |
| Redis only when scaling out | Free plan needs no Redis; two instances + failover are still tested with `docker-compose.yml` | With one instance, a restart drops sockets until clients reconnect (they replay from `since`) |
| Free Render plan + a GitHub Actions ping every 14 minutes | No cost, stays awake | First request after a long idle can be slow if the ping misses |

## What breaks first at scale

At about 100,000 fans the single instance runs out of sockets and CPU first. The path is already in place: more instances behind a load balancer, Redis pub/sub for fan-out, the simulator on one leader, and Postgres for shared state. Next steps would be a managed Redis, sticky-free load balancing, and moving commentary generation to a worker.
