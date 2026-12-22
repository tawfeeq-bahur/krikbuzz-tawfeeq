# API and WebSocket audit

Source: `server/src/app.js`, `server/src/hub.js`, `server/src/match-service.js`, `web/src/hooks/useMatch.js`.

## 1. Endpoint inventory

All responses are JSON. Errors are `{ error, message, ...extra }`. Auth is `Authorization: Bearer <jwt>`.

| Method | Path | Auth | Limit | Purpose |
|---|---|---|---|---|
| GET | `/api/health` | – | – | `{status:"ok"}` (Render health check) |
| GET | `/api/health/details` | – | – | instance, db, leader, **LLM stats incl. last error**, hub rooms |
| POST | `/api/auth/signup` | – | 20 / hour / IP | create fan account, returns token |
| POST | `/api/auth/login` | – | 10 / min / IP+email | returns token |
| GET | `/api/auth/me` | required | – | current user |
| GET | `/api/matches` | – | – | demo match list |
| GET | `/api/matches/:id` | – | – | snapshot: scorecard, last 36 balls, `lastSeq`, open over, summaries |
| GET | `/api/matches/:id/balls?since=` | – | – | balls after `since`, up to 5,000 |
| GET | `/api/matches/:id/scorecard` | – | – | scorecard + `lastSeq` |
| GET | `/api/matches/:id/predictions/open` | – | – | open over + bucket counts |
| POST | `/api/matches/:id/predictions` | required | – | `201` / `400` / `409` / `423` |
| GET | `/api/matches/:id/predictions/me` | required | – | history + rank |
| GET | `/api/matches/:id/leaderboard?scope=match` | optional | – | top 20 + my rank |
| GET | `/api/me/stats?match=` | required | – | points, streaks, badges |
| GET | `/api/matches/:id/chat` | – | – | last 50 messages (`demo` or `real-<id>`) |
| POST | `/api/matches/:id/chat` | required | 5 / 10 s / user / room | moderated message, `422` blocked, `429` + `Retry-After` |
| POST | `/api/matches/:id/ask` | optional | 8 / min / user or IP | grounded answer |
| POST | `/api/matches/:id/simulate` | admin | – | pause, resume, speed, step, wicket, boundary |
| GET | `/api/admin/stats` | admin | – | hub, LLM, viewers |
| GET | `/api/real/matches` | – | – | real list (cached, `Cache-Control: 30 s`) |
| GET | `/api/real/:id` | – | – | real match + scorecard |
| POST | `/api/real/:id/ask` | optional | 8 / min | grounded answer from API data |
| GET | `/api/real/:id/picks` | optional | – | pick counts, my pick, winner |
| POST | `/api/real/:id/pick` | required | – | `201`, `400` bad team, `423` match over |
| GET | `/api/real/picks/me` | required | – | my picks and points |
| GET | `/api/real/picks/board` | optional | – | picks leaderboard |
| POST | `/api/real/refresh` | admin | – | force list refresh |
| GET | `/api/push/key`, POST `/api/matches/:id/push`, POST `/api/push/unsubscribe` | optional | – | Web Push |

The graded contract (health, auth, matches, balls, predictions, chat, ask, simulate) is covered by `server/test/contract.test.js`. **Those routes and status codes must not change.**

## 2. WebSocket contract

`GET /ws?matchId=demo&since=<seq>`. No auth (read-only stream).

```mermaid
sequenceDiagram
  participant C as Client
  participant H as Hub
  participant S as Store / ring buffer
  participant B as Bus
  C->>H: connect ?since=120
  H->>H: register socket (catching up, queue live msgs)
  H-->>C: hello {latestSeq}
  H->>S: balls seq > 120 (memory if possible, else DB in 5k pages)
  S-->>H: 121..130
  H-->>C: ball 121 ... ball 130
  B-->>H: ball 131 (arrived during replay, queued)
  H-->>C: ball 131 (from queue, dupes skipped)
  H-->>C: synced {lastSeq:131}
  B-->>H: ball 132
  H-->>C: ball 132 (live)
```

| Server message | Payload | Notes |
|---|---|---|
| `hello` | `matchId, since, latestSeq, instance, serverTime` | first message |
| `ball` | full ball incl. `seq`, `score`, batter/bowler figures | strictly increasing per socket |
| `synced` | `lastSeq, replayed` | replay finished |
| `commentary` | `seq, text, source` | after its ball |
| `over`, `leaderboard`, `poll` | over result, top 20, bucket counts | |
| `chat`, `summary`, `viewers`, `control`, `reset`, `error` | | |
| client → `ping` | `{t}` → server `pong` | app-level keep-alive every 20 s |

## 3. What works

- **Replay without gaps or duplicates.** The socket is registered before the backlog is read; queued live balls are flushed after it, skipping `seq ≤ lastSent`. The client also ignores seen `seq`. Covered by contract and load tests.
- **Ring buffer** of the last 1,000 balls per room: reconnect storms do not hit the database.
- **Backpressure**: sockets with more than 4 MB buffered are terminated instead of growing memory.
- **Heartbeat** every 25 s removes dead TCP connections.
- **Seq never resets** across match cycles, so `since` always means "after this exact ball".
- **Commentary never blocks** the ball: it is a separate message sent later.

## 4. Findings

| # | Severity | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| R1 | P0 | **Concurrent `bowl()` calls can publish out of order.** The timer and an admin `step` (or `step` twice quickly) both run `bowl()`. Each computes its `seq` synchronously, then awaits `insertBall`. With a Postgres pool the second insert can finish first and be published first. The hub then drops the earlier ball for every live client (`seq ≤ lastSeq`), so **fans silently miss a ball** until they reconnect. Found by code reading; not reproduced locally (SQLite resolves inserts in order, so it needs Postgres). | `match-service.js` `bowl()`, `control('step')` | Serialise ball production per match with a promise chain (`m.chain = m.chain.then(() => bowl(m))`). One-line change plus a test that fires `step` 10 times at once. |
| R2 | P0 | **Insert failure creates a seq gap** (see Database audit D1). Clients never receive the missing seq; followers resync; the leader's score includes a ball nobody saw. | `bowl()` | Reload state from storage on insert failure. |
| R3 | P1 | **Real-match chat is polled every 4 s per viewer.** 1,000 viewers on a real match = 250 requests/s just for chat, plus one DB query each. The hub refuses `real-<id>` rooms because it requires a `matches` row. | `useRoomChat`, `hub.onConnection` (`store.getMatch`) | Let the hub accept `real-<id>` rooms when `real.get(id)` exists, push `chat` messages over the socket (already published to the bus today), and keep polling only as a fallback. |
| R4 | P1 | **Live-mode users still hold a demo WebSocket.** `App.jsx` always calls `useMatch('demo')` for the live chip and notifications, even in live mode. | `App.jsx` line 58 | Only connect to `demo` in demo mode. Halves sockets at scale and removes demo notifications from live users. |
| R5 | P2 | **Snapshot can be one ball behind its own scorecard.** `snapshot()` captures memory state (which may include a ball whose insert is still pending), then reads stored balls `≤ stateSeq`. `lastSeq` can be `N-1` while the scorecard includes ball `N`; the client then receives `N` again over the socket. Harmless today because ball messages carry absolute scores. | `match-service.snapshot` | Read `lastSeq` from the last stored ball and build the scorecard from storage, or record `stateSeq` only after the insert resolves. |
| R6 | P2 | **`/api/health/details` is public** and returns the last LLM error text (keys are redacted), instance id and leader status. | `app.js` | Restrict to admin, or drop `lastError` from the public view. |
| R7 | P2 | **Admin `speed` accepts 300–3,000 ms only on the leader**; followers get it from the `control` message. Correct, but `pause` on a follower writes `matches.status` while the leader keeps bowling until the bus message arrives. | `control()` | Acceptable; document that admin actions should go to any instance and are relayed. |
| R8 | P3 | **No API versioning.** Fine for a single client shipped with the server. | – | Add `/api/v1` only if a native app is built. |
| R9 | P3 | **Error format is consistent**, but 5xx returns a generic message without a request id, which makes support harder. | error handler | Add `X-Request-Id` and log it. |

## 5. Correctness of cricket scores

The reducer (`engine/cricket.js`) is pure and covered by 21 unit tests: wides, no-balls, strike rotation, last-ball strike change, all-out, chases, exact replay, and 20 simulated matches. Overs count legal balls only. No score-corrupting path was found in the reducer itself. The only paths that can make a fan see a wrong score are **R1** and **R2** above, both in ball production, not in the maths.

## 6. Loading, empty and error states (client)

| State | Demo | Real |
|---|---|---|
| Loading | Skeletons, then snapshot | Skeleton list, 60 s refresh |
| Offline | Banner; reconnect with jittered backoff and on the `online` event; last snapshot cached | Last fetched list stays on screen; no offline banner on real pages |
| Socket dropped | Reconnect with `since` | n/a |
| API key missing | n/a | "Real scores are not switched on" states |
| Quota used up | n/a | Last good copy is served by the server |
| Logged out | Can watch; predict/chat show "Sign in" | Welcome gate requires sign-in for Live mode |
