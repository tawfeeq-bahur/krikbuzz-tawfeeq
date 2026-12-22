# Current architecture

Verified against the source on 22 Dec 2026 (commit `64dc09c`). Line references are to files in this repo.

## 1. Summary

Krikbuzz Live is **one Node.js process** that serves the REST API, the WebSocket hub, the ball simulator, the real-cricket proxy and the built React app. It stores everything in **SQLite** (local, tests) or **Postgres** (Render, Supabase). **Redis** is optional and only needed when running more than one instance.

| Layer | Technology | Where |
|---|---|---|
| Runtime | Node 22.13+ (`node:sqlite`, global `fetch`) | `server/src/index.js` |
| HTTP | Express 5, JSON bodies capped at 16 KB | `server/src/app.js` |
| Realtime | `ws` (no Socket.IO), path `/ws?matchId=&since=` | `server/src/hub.js` |
| Storage | SQLite (WAL) or Postgres via one tiny driver, same SQL | `server/src/db.js`, `server/src/store.js` |
| Fan-out between instances | In-process EventEmitter, or Redis pub/sub | `server/src/pubsub.js` |
| Simulator | Pure reducer + weighted random outcomes, leader lock in Redis | `server/src/engine/*`, `server/src/match-service.js` |
| Real cricket | CricketData.org (cricapi) proxy with quota guard and DB cache | `server/src/real/feed.js` |
| AI | Any OpenAI-compatible endpoint (Groq in production) | `server/src/ai/*`, `server/src/real/ask.js` |
| Auth | scrypt hashes, HS256 JWT bearer tokens | `server/src/auth.js` |
| Push | Web Push (VAPID) for wickets | `server/src/push.js` |
| Web | React 19 + Vite 8, hand-written router, lucide icons | `web/src/*` |
| Deploy | Render free web service + free Postgres, auto-deploy on push to `main` | `render.yaml` |
| CI | GitHub Actions: tests on SQLite and Postgres 16, then build | `.github/workflows/ci.yml` |

## 2. Runtime view

```mermaid
flowchart LR
  subgraph Browser["Browser (PWA)"]
    UI[React app]
    LS[(localStorage<br/>token, mode, prefs)]
  end
  subgraph Node["Node process (one Render instance)"]
    API[Express /api]
    HUB[WebSocket hub /ws]
    SIM[Simulator<br/>leader only]
    RF[Real feed<br/>quota guard]
    AI[AI: commentary, ask,<br/>moderation, summary]
    BUS((pub/sub bus))
  end
  DB[(Postgres / SQLite)]
  REDIS[(Redis, optional)]
  CD[CricketData.org]
  LLM[Groq LLM]

  UI -- REST --> API
  UI -- WS since=seq --> HUB
  UI -- poll 60 s / 4 s --> API
  SIM -- insert ball --> DB
  SIM -- publish --> BUS
  BUS --> HUB
  BUS -.-> REDIS
  API --> DB
  API --> RF --> CD
  RF --> DB
  API --> AI --> LLM
  SIM -. async .-> AI
```

## 3. Two data worlds

The app now has two very different data sources. Most of the design follows from this split.

| | Demo simulator (`demo`) | Real cricket (`real-<id>` / `/api/real/*`) |
|---|---|---|
| Source | Our own simulator, a ball every 2.5 s, forever | CricketData.org free plan, 100 calls a day |
| Freshness | Sub-second over WebSocket | List refreshed at most every 15 min, details 45 min, live scorecards 20 min |
| Ball-by-ball | Yes, every delivery stored with `seq` | No. The API gives totals and scorecards only |
| Predictions | Next-over buckets, 10/3/0 points | Match winner picks, 10 before start / 5 once live |
| Chat | WebSocket push | Client polling every 4 s |
| AI Ask | Fact sheet rebuilt from stored balls | Facts from the cached API response |
| Graded by the assignment | Yes: contract tests and a 50-client WS test | No |

## 4. Server modules

```mermaid
flowchart TB
  index[index.js<br/>listen, keep-alive ping, shutdown] --> app[app.js<br/>routes + wiring]
  app --> auth[auth.js]
  app --> rl[ratelimit.js]
  app --> ms[match-service.js]
  app --> hub[hub.js]
  app --> real[real/feed.js]
  app --> rask[real/ask.js]
  app --> ai[ai/*]
  app --> push[push.js]
  ms --> engine[engine/cricket.js<br/>pure reducer]
  ms --> outcomes[engine/outcomes.js]
  ms --> store[store.js]
  hub --> store
  real --> store
  store --> db[db.js<br/>sqlite | pg]
  ms --> bus[pubsub.js]
  hub --> bus
```

| Module | Responsibility | Notes |
|---|---|---|
| `engine/cricket.js` | `applyDelivery(state, outcome)`: one pure reducer for live play, restart recovery and AI facts | Legal-ball maths, strike rotation, fall of wickets, chase and result text |
| `match-service.js` | Owns the in-memory state per match; leader bowls, follower mirrors | Leader election via Redis `SET NX PX`, 10 s TTL |
| `hub.js` | Rooms, 1,000-ball ring buffer, replay-then-live, heartbeat, presence | Registers the socket before replay so no ball is lost |
| `real/feed.js` | Calls cricapi, normalises, caches in memory + `kv` table, tracks quota | Shares one in-flight call between concurrent requests |
| `ai/llm.js` | Token-bucket budget, timeouts, circuit breaker, model auto-selection | Returns `null` on any failure; callers fall back |
| `ai/guard.js` | Rejects AI text containing numbers not in the facts | Numbers only, not names (see AI audit) |
| `ai/moderation.js` | Local word list + LLM classifier | Fails open to the local filter when the LLM is down |

## 5. Web app

| Area | Files | Notes |
|---|---|---|
| Shell and routing | `App.jsx`, `router.jsx` | Welcome gate until a mode is chosen; live mode needs a signed-in user |
| Modes | `hooks/useMode.jsx` | `kb.mode` = `live` / `demo`, `kb.focus` = chosen match |
| Demo data | `hooks/useMatch.js` | Snapshot, then socket with `since`, backoff reconnect, offline cache |
| Real data | `hooks/useRealMatches.js` (60 s), `hooks/useRealDetail.js` (60 s detail, 4 s chat) | Polling; the server caches upstream calls |
| View model | `lib/match.js` | `realView` / `demoView` produce one shape for every screen; win estimate lives here |
| Screens | `pages/Home, Matches, Scorecard, Predict, ChatPage, AskPage, Leaderboard, Profile, Notifications, Settings, Welcome` | Plus older `Live` and `Insights` pages, reachable by URL only |
| Styles | `styles.css` → `theme.css` → `k.css` | Three layered sheets; `k.css` is the current design |

## 6. Deployment

- Render free web service `krikbuzz-m311`, Node 22.14, `npm ci && npm run build`, `npm start`, health check `/api/health`.
- Render free Postgres via `DATABASE_URL`. **It expires 30 days after creation (about 20 Jan 2027).**
- The process pings its own public URL every 10 min so the free instance does not sleep.
- No Redis in production, so there is exactly one instance and it is always the simulator leader.
- Secrets live in Render env vars (`JWT_SECRET`, `LLM_API_KEY`, `CRICKET_API_KEY`, `ADMIN_*`). If `JWT_SECRET` is missing, one is generated and stored in the `kv` table; VAPID keys are stored there too.

## 7. What the documentation gets wrong or leaves out

| README claim | Reality |
|---|---|
| "64 tests" | 75 tests (63 named test blocks across 7 files, several with sub-tests) |
| Theme "light and dark" | The theme is forced to dark in `main.jsx` |
| "Bricolage Grotesque + Inter" | The UI now renders only Inter; Bricolage and Playfair are still bundled (about 90 KB of unused fonts) |
| Real-match picks and real chat | Not described in the README API table (`/api/real/picks/*`, `/api/real/:id/pick`, chat rooms `real-<id>`) |
| Admin controls in the UI | Only on the hidden `/live` page; the new navigation has no route to them |
