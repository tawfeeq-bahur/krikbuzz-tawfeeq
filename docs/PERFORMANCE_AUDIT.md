# Performance and scalability audit

Measured: local load test (`scripts/loadtest.mjs`) on a laptop: **50 clients p95 7 ms, 1,000 clients p95 119 ms**, no gaps or duplicates. Production: one Render **free** instance (0.1 CPU, 512 MB), free Postgres, no Redis.

## 1. Cost of one fan

| Activity | Demo mode | Live (real) mode |
|---|---|---|
| WebSocket | 1 socket, a ball every 2.5 s + commentary + viewers every 5 s | **1 demo socket as well** (finding R4) |
| Polling | – | Match list every 60 s; open match detail every 60 s; **chat every 4 s** on the Chat page |
| On over end / wicket | One scorecard refetch (jittered 0.4–2.9 s) | – |
| DB per fan action | predict: 3 queries; chat: 1 insert + moderation call | pick: 2 queries; chat poll: 1 query every 4 s |

## 2. Behaviour by scale

| Fans | What happens on today's setup | What to change |
|---|---|---|
| **100** | Comfortable. ~40 WS sends/s, a handful of polls. | Nothing. |
| **1,000** | Works on a real machine (tested). On the free 0.1-CPU Render instance, fan-out of ~400 sends/s plus JSON serialisation is near the limit; the over-end scorecard refetch burst (1,000 requests in ~2.5 s) and real-chat polling (250 req/s if everyone is on Chat) are the first pain points. | Paid instance (1 CPU). Push real chat over WS (R3). Drop the demo socket in live mode (R4). Micro-cache `GET /api/matches/:id` for 1 s. |
| **10,000** | One Node process can hold 10k sockets (~4k sends/s) but the over-end refetch burst becomes 10k requests and the leaderboard `GROUP BY` runs on every over. Postgres free plan caps connections (pool max 5). | 2–4 instances behind Render's load balancer **with Redis** (already supported: pub/sub, shared rate limits, leader lock). Send the updated scorecard inside the `over` message instead of making every client refetch. Leaderboard: keep a score table or Redis sorted set updated at settlement. |
| **100,000** | Fan-out ~40k sends/s across instances; reconnect storms after a network blip; chat to everyone is O(n²). | 10+ instances, Redis, CDN/micro-cache for snapshots, chat sharded into rooms of a few thousand with sampling, PgBouncer. README section "What breaks first at 100,000 fans" covers this correctly. |

## 3. Bottlenecks found in code

| # | Severity | Where | Problem | Fix | Needed at |
|---|---|---|---|---|---|
| P1 | P1 | `useRoomChat` (4 s poll) | Polling chat scales with viewers × 0.25 req/s and hits the DB each time. | WS push for `real-<id>` rooms (hub change), poll as fallback. | ~500 viewers on one real match |
| P2 | P1 | `App.jsx` `useMatch('demo')` | Every live-mode fan also holds a demo socket and receives every ball. | Connect only in demo mode. | Any scale (pure waste) |
| P3 | P1 | `useMatch` `refreshScorecard` on every over and wicket | N clients × GET snapshot in a 2.5 s window. | Include the scorecard (or a compact delta) in the `over` message; keep refetch for recovery. | ~2,000 fans |
| P4 | P2 | `settleOver` → `leaderboard()` | Full `GROUP BY` over all predictions for the match, every over. | Incremental scores table or Redis ZSET. | ~50k predictions |
| P5 | P2 | `hub` presence every 5 s | Sends `viewers` to every socket every 5 s (100k sockets → 20k msgs/s just for a counter). | Send only when the count changes by >1 %, or every 30 s. | ~10k fans |
| P6 | P2 | Web bundle | One JS chunk (395 KB raw), 117 KB CSS from three layered sheets, unused fonts (Bricolage, Playfair; ~90 KB). | Code-split rarely used pages (Insights, Live, Leaderboard, Profile); delete dead CSS from `styles.css`/`theme.css`; drop unused fonts and non-Latin Inter subsets. | Mobile first load on 3G |
| P7 | P3 | `hub.missedBalls` from DB | Long gaps page through 5,000 rows at a time. | Fine; ring buffer covers normal reconnects. | – |

## 4. Why not Redis or microservices now

Production is a single instance, so Redis adds a moving part with no benefit until a second instance is needed (around 5–10k concurrent fans on a paid plan). The code already supports it with one env var (`REDIS_URL`), and the cluster tests prove failover. Microservices are not justified: the ball path is one insert + one publish, and the slow parts (LLM, cricapi) are already asynchronous and cached.

## 5. Free-tier limits that matter more than code

| Limit | Effect | Mitigation |
|---|---|---|
| Render free instance sleeps after 15 min idle | Demo pauses | Self-ping every 10 min (in place) |
| 750 free instance hours / month | One always-on service uses ~744 | Do not add a second free service |
| Render free Postgres expires after 30 days (~20 Jan 2027) | **Data loss and outage** | Move `DATABASE_URL` to Supabase (session pooler) or a paid plan before then |
| CricketData free: 100 calls/day | Real scores refresh every 15 min at best | Quota guard in place; paid plan for live ball-by-ball is not available on this API anyway |
| Groq free tier RPM | AI falls back to templates when busy | Token budget + circuit breaker in place |
