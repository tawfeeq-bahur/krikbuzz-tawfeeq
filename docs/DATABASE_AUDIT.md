# Database audit

Source: `server/src/db.js` (schema) and `server/src/store.js` (every query). The same SQL runs on SQLite and Postgres; `?` placeholders are rewritten to `$n` for Postgres.

## 1. Schema as it exists

```mermaid
erDiagram
  users ||--o{ predictions : makes
  users ||--o{ chat_messages : writes
  users ||--o{ real_picks : picks
  users |o--o{ push_subscriptions : owns
  matches ||--o{ balls : has
  matches ||--o{ predictions : on
  matches ||--o{ summaries : has
  users {
    bigint id PK
    text email UK
    text name
    text password_hash
    text role "fan|admin"
    bigint created_at
  }
  matches {
    text id PK "only 'demo' today"
    text title
    text team_a
    text team_b
    text config "JSON"
    text status "live|paused"
  }
  balls {
    text match_id PK
    bigint seq PK "never resets"
    int cycle
    int innings
    int over_no
    text data "JSON ball"
    text commentary
    text commentary_source
  }
  predictions {
    bigint id PK
    text match_id
    bigint user_id
    int cycle
    int innings
    int over_no
    text bucket
    int points
    text status "open|scored|void"
    int actual_runs
  }
  chat_messages {
    bigint id PK
    text match_id "demo or real-<id>"
    bigint user_id
    text user_name
    text text
  }
  real_picks {
    text match_id PK
    bigint user_id PK
    text team
    int early
    text status "open|won|lost|void"
    int points
    text label
  }
  summaries {
    text match_id PK
    int cycle PK
    int innings PK
    text data "JSON"
  }
  push_subscriptions {
    text endpoint PK
    bigint user_id
    text match_id
    text data "JSON"
  }
  kv {
    text k PK
    text v
  }
```

There are **no foreign keys**. Relationships are kept by the application only.

## 2. What is done well

- `balls (match_id, seq)` is the primary key. Two leaders can never both store the same ball: the second insert fails.
- `predictions` has `UNIQUE (match_id, user_id, cycle, innings, over_no)`. One prediction per fan per over is enforced by the database (`409`), not only by code.
- `real_picks` has `PRIMARY KEY (match_id, user_id)`. One pick per fan per match, changed with `ON CONFLICT DO UPDATE`.
- Ball rows are append-only, and the scoreboard is rebuilt from them with the same reducer. Restarts cannot drift from what was stored.
- All queries are parameterised. No string-built SQL with user input (the only interpolation is a fixed `AND p.cycle = ?` fragment).

## 3. Findings

| # | Severity | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| D1 | P0 | **A failed ball insert leaves memory ahead of the database.** `bowl()` applies the delivery to in-memory state and bumps `lastSeq` before `insertBall`. If the insert throws (e.g. a dropped pooler connection), the next ball gets `seq + 1`. Storage then has a gap, and the live score includes a ball that was never stored or broadcast. After a restart the score changes. | `match-service.js` `bowl()` | On insert failure, reload state from storage (`m.state = await load(m.meta)`) before the next ball. Add a test that makes `insertBall` throw once. |
| D2 | P1 | **No schema migrations.** Tables are created with `CREATE TABLE IF NOT EXISTS`. A new column added later is never applied to an existing database. | `db.js` `openDb` | Add a `schema_version` row in `kv` and ordered, idempotent `ALTER` steps. |
| D3 | P1 | **Unbounded growth of `kv`.** Every real scorecard ever opened is stored as `real:sc:<id>` and never removed. | `real/feed.js` `scorecard()` | Store `fetchedAt` (already there) and delete rows older than 7 days on refresh, or move them to a `real_scorecards` table with an index on time. |
| D4 | P2 | **Chat and balls are kept forever.** At one ball every 2.5 s, `balls` grows by about 35,000 rows a day (about 12.6 M a year). `chat_messages` grows with use. Free Postgres plans are 0.5–1 GB. | `balls`, `chat_messages` | Keep the current and previous cycle of balls (replay only needs those), archive or delete older cycles nightly. Keep chat for 30 days. |
| D5 | P2 | **Missing indexes for per-user queries.** `predictions` is only indexed by over; `userPredictions`, `userRank`, `allUserPredictions` filter by `(match_id, user_id)`. `real_picks` has no index on `user_id` (profile, board) or `status` (settlement). `chat_messages` count per user has none. | `store.js` | `CREATE INDEX predictions_user_idx ON predictions (match_id, user_id)`; `real_picks_user_idx (user_id)`; `real_picks_open_idx (status)`. |
| D6 | P2 | **Leaderboard is a full `GROUP BY` on every over.** Cheap today (few users), linear in predictions. | `store.leaderboard`, called from `settleOver` | Fine below about 50k predictions. Beyond that, keep a `scores` table updated at settlement, or a Redis sorted set (see performance audit). |
| D7 | P2 | **No foreign keys.** Deleting a user would leave orphans; there is no delete-account path today, so no harm yet. | schema | Add FKs (`ON DELETE CASCADE`) when account deletion is built. |
| D8 | P3 | **Secrets stored in the database.** The fallback JWT secret and the VAPID private key live in `kv`. Anyone with database read access can sign tokens. | `app.js`, `push.js` | Production sets `JWT_SECRET` from Render, so only the fallback path is affected. Document that `JWT_SECRET` and `VAPID_*` must be set as env vars in production. |
| D9 | P3 | **Settlement is not transactional.** `settlePicks` runs two `UPDATE`s; `settleOver` updates predictions one by one. Both are idempotent (`status = 'open'` filter), so a crash mid-way only leaves some rows open until the next run. | `store.settlePicks`, `match-service.settleOver` | Acceptable. Wrap in a transaction if the driver gains one. |
| D10 | P3 | **`winnerOf` can match the wrong team** when one name starts with the other (e.g. "India" and "India A"), because it checks `status.startsWith(name)` in team order. | `real/feed.js` `winnerOf` | Match the longest team name first, or require the name to be followed by " won". |

## 4. Race conditions checked

| Scenario | Result |
|---|---|
| Two fans predict the same over at the same moment | Safe: unique key, second gets `409` |
| Prediction arrives as the over's first ball is being stored | Small window: the API checks memory, then `overStarted` in the DB, then inserts. A ball committed between the check and the insert can let one late prediction in. Low impact (one over, one fan). Closing it needs the check and insert in one statement (`INSERT ... WHERE NOT EXISTS (SELECT 1 FROM balls ...)`). |
| Two instances both think they lead (Redis partition) | Safe for storage: the `(match_id, seq)` key rejects the duplicate. Triggers D1 on the loser, which is another reason to fix D1. |
| Admin "bowl one" at the same moment as the timer's ball | **Unsafe**, see API audit R1: two `bowl()` calls can store and publish out of order. |
| Re-pick a real match after it started | Allowed; the pick becomes `early = 0` (5 points). Intended. |

## 5. Retention proposal

| Data | Keep | Why |
|---|---|---|
| `balls` | Current + previous cycle | Replay and AI facts only need the current cycle; the previous one serves late reconnects and summaries |
| `predictions` | Forever (small) | Season leaderboard and profile history |
| `chat_messages` | 30 days | Moderation review window |
| `kv real:sc:*` | 7 days after the match ends | Scorecards of old matches are rarely opened |
| `push_subscriptions` | Until the push service returns 404/410 (already deleted then) | Correct today |
