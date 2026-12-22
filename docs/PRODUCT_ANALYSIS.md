# Product analysis

Krikbuzz Live, as verified in code on 22 Dec 2026. Companion documents: [architecture](CURRENT_ARCHITECTURE.md), [UI mapping](UI_COMPONENT_MAPPING.md), [database](DATABASE_AUDIT.md), [API & WebSocket](API_AND_WEBSOCKET_AUDIT.md), [AI](AI_CAPABILITIES_AUDIT.md), [security](SECURITY_AUDIT.md), [performance](PERFORMANCE_AUDIT.md), [recommendations](FEATURE_RECOMMENDATIONS.md), [roadmap](IMPLEMENTATION_ROADMAP.md).

## 1. What the product is

A mobile-first cricket match centre with two modes chosen on the first screen:

- **Live data**: real matches from CricketData.org (scores, scorecards, team logos), winner picks, fan chat and a grounded Ask assistant. Requires sign-in.
- **Demo simulator**: a fictional T5 match that never stops (a ball every 2.5 s), with sub-second WebSocket updates, next-over predictions, AI commentary, chat and Ask. This is the part the assignment graders test.

## 2. Verdict

The engineering core is strong for its size: one pure cricket reducer, `seq`-based replay with no gaps, a numeric grounding guard on every AI output, database-enforced one-prediction-per-over, 75 passing tests on SQLite and Postgres, and Redis-ready scale-out. The UI now matches the burgundy and champagne-gold references.

The real risks are not missing features. They are:

1. **Two rare ball-production bugs** that can make fans miss a ball or see a score that later changes (API audit R1, R2).
2. **A rate-limit bypass** through a spoofed `X-Forwarded-For` header (security S1), which makes login brute-force possible.
3. **The free Render database expires around 20 Jan 2027.** That is an outage with data loss, not a code problem.
4. **Real-match data is limited by the API**: 100 calls a day, no ball-by-ball. Live mode can never be as fast as the demo, and the product should say so instead of implying it.

## 3. Feature inventory (existing)

| Area | Feature | State |
|---|---|---|
| Accounts | Email + password sign-up/login, roles fan/admin | ✅ |
| Accounts | Google login, email OTP, password reset, edit profile | ❌ (requested) |
| Live demo | Ball-by-ball WS feed, replay on reconnect, commentary, summaries, scorecard | ✅ |
| Real cricket | Match list, filters, search, scorecards, logos, quota-safe caching | ✅ |
| Real cricket | Ball-by-ball, live commentary, push alerts | ❌ (API limits) |
| Predictions | Next-over buckets (demo), winner picks (real), leaderboards, badges | ✅ |
| Chat | Moderated, rate-limited, per match | ✅ (real rooms polled) |
| Chat | Report, hide, ban | ❌ |
| AI | Grounded Ask (demo + real), commentary, innings summary, moderation | ✅ |
| Analytics | Scorecard insights, labelled win estimate | ✅ deterministic |
| Notifications | In-app (demo), Web Push for demo wickets | 🟡 |
| Admin | Simulator controls, real refresh, stats | 🟡 hidden in the new UI |
| PWA | Installable, offline scorecard | ✅ |

## 4. Users and jobs

| User | Job | Served today? |
|---|---|---|
| Fan following a real match at work | Glance at score and status, know who is ahead | ✅ but refresh is ~15 min |
| Fan in a group of friends | Predict, compare points, banter | ✅ demo; ✅ picks on real |
| Curious fan | "Who is the top scorer?", "What's the required rate?" | ✅ |
| Grader | Contract endpoints, 50-client WS test, AI refusals | ✅ |
| Admin | Run the demo, handle abuse | 🟡 no chat tools, controls hidden |

## 5. Constraints that shape every decision

- **Graded contract**: routes, status codes, WS message types and Ask refusals must stay as they are.
- **Free tiers**: one Render instance (0.1 CPU), free Postgres (expiring), 100 cricket API calls a day, Groq free RPM.
- **Truthfulness**: no fabricated statistics; estimates must be labelled as estimates.
- **Design**: burgundy identity, champagne gold actions, no purple, dense and clean, no decorative imagery.

## 6. Top recommendations (details in [FEATURE_RECOMMENDATIONS.md](FEATURE_RECOMMENDATIONS.md))

| Priority | Item |
|---|---|
| P0 | Serialise ball production; reload state on insert failure; fix `trust proxy`; move the DB before it expires |
| P1 | Real chat over WebSocket; no demo socket in live mode; admin-password guard; security headers; schema versioning; entity grounding for AI; admin entry point in the UI |
| P2 | Chat report/hide/ban; data retention; scorecard sent in `over` messages; bundle and CSS clean-up; UI fixes U1–U6 |
| P3 | Google login + email OTP (user priority, but not a correctness item); answer caching; better win model with historical data |
