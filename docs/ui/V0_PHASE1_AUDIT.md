# v0 redesign: Phase 1 audit

Date: 23 Dec 2026. Branch `redesign-v0` (from `main` at bb3f56d). No code changed.

Screenshots: `docs/screenshots/before-v0/`, every screen at 360 px and 1440 px, full page, simulator mode, signed in as a name-only guest unless noted. Fixed elements (bottom tabs, Ask button) appear mid-page in full-page captures; that is how the capture works, not a layout bug.

Checks run: `npm test` 80/80 pass. No console errors on any route. No sideways scrolling at 360 or 1440. Live site `/api/health` 200; `/api/auth/guest` deployed.

## Pages

| Page (route) | Sections | What is wrong | Data and actions | Works today? |
|---|---|---|---|---|
| Welcome (`/welcome`) | Logo, Live data card, Demo card, source note | Tells a name-only guest "Signed in as …" under Live data, but Live needs a full account. Plain, but fine | `useAuth`, `useMode`; pick mode, opens sign-up for Live | Yes (copy bug) |
| Name prompt (modal on `/` in demo) | Name field, Start watching, I have an account, Just watch | Fine; looks like a different product from the sign-in sheet | `POST /api/auth/guest` | Yes |
| Home (`/`) | Match line + Change match, hero score card (league, teams, VS, this over, target, crease, 3 buttons), Chase ring + bars, Run race chart, batting/bowling bars, Runs per over chart, Predict teaser, Top fans, Follow real matches, More breakdowns, Other live matches | 3.9k px tall on a phone; three charts plus a batting/bowling table repeat the scorecard; desktop hero has a large empty band; Ask button covers the bowling column; team colours differ from Scorecard (MUM blue here, gold there) | `useMatch` WS snapshot + balls, `/api/matches`, leaderboard; open match, predict, scorecard | Yes |
| Matches (`/matches`) | Trophy header, search, filters with counts, featured card + 2 tiles, league sections of tiles, league banner, Closest contests, switch mode | 8.7k px tall on a phone (24 tall cards); league name shown in the section heading and again on every card; featured card repeats Home | `/api/matches` (3 s poll) or `/api/real/matches`; search, filter, open match, follow | Yes |
| Live match centre: Scorecard (`/scorecard`, `/matches/:id`) | Title, score card, innings switch, batting, bowling, innings progress, match insights, 4 charts, source chips | Score card is a third design (not the Home hero); LIVE shown twice; charts repeat Home; on desktop the commentary rail duplicates the Commentary tab | WS match or `/api/real/:id`; switch innings, refresh | Demo yes. Real: **scorecard empty on the live site today** (see broken list) |
| Commentary (`/scorecard?tab=commentary`) + desktop rail | Ball-by-ball list, Moments, Ask Krik tab, input | Rail shows on Scorecard and Admin but not Home; two commentary UIs | WS balls, `ai` commentary | Yes |
| Predict (`/predict`) | Match switch, over question + 3 buckets + submit + countdown, fan split, your stats, recent calls, leaderboard top 5; live mode: winner picks | Ask button and tab bar cover the fan split on phones; team order flips (CHN v MUM here, MUM v CHN on Home); "0 fans" shown mid-over while sample fans are picking (needs a check) | `POST /api/matches/:id/predictions`, `poll` WS message, `/api/real/:id/pick` | Yes |
| Chat (`/chat`) | Match switch, watching count, Moderated, messages, composer | Fine on phone; on desktop very wide; no score strip | WS `chat`, `POST` chat (429 rate limit, 422 moderation) | Yes (tests pass) |
| Ask (`/ask`, Ask button sheet, rail tab) | Prompts, conversation, input, voice, read aloud | Three entry points with three looks (page, sheet, rail tab) | `POST /api/matches/:id/ask`, `/api/real/:id/ask`; refusals | Yes (tests pass) |
| Leaderboard (`/leaderboard`) | Title, segmented (picks/match/season), podium, rows, Sample tags, call to compete | Fine; podium and rows use different styles | `/api/leaderboard`, `/api/real/picks/board` | Yes |
| Statistics (`/stats`) | Charts for the current match | Same charts as Home and Scorecard a third time | WS match | Yes |
| Profile (`/profile`) | Avatar, stats grid, recent predictions, real picks | Plain; duplicates Leaderboard numbers | `/api/auth/me`, predictions, picks | Yes |
| Notifications (`/notifications`) | List, Clear all | Plain; bell count grows fast in demo (27 unread after one session) | Local `useNotifications` | Yes |
| Settings (`/settings`) | Data mode, notifications, phone alerts, motion, account | Plain card stack | `usePrefs`, push | Yes |
| Admin (`/admin`) | Simulator controls, real-data refresh, system stats | Shows only "Admins only" to everyone else; desktop shows the commentary rail beside it | `/api/matches/demo/simulate`, `/api/real/refresh`, `/api/admin/stats` | Not checked (needs an admin account) |
| Sign in / sign up (sheet) | Email, password, name, switch | Different look from the name prompt; no inline field errors | `/api/auth/login`, `/api/auth/signup` | Yes (tests pass) |
| 404 (`/anything`) | Message, Go home | Fine | none | Yes |

## Broken features (separate from design)

1. **Real scorecards are empty on the live site again.** `/api/real/:id` returns `scorecard: null, reason: "quota"` at 18:52 UTC on 22 Dec. The free CricketData key's 100 calls a day ran out.
2. **The real match list is 4 hours stale.** Last fetch 14:53 UTC, but 3 matches are still shown as LIVE with old scores. The UI does not say the data is old.
3. **Welcome tells a name-only guest they are signed in for Live data.** Tapping it opens sign-up instead, because Live needs a full account.
4. **Predict "How fans called it" showed 0 fans mid-over** while sample fans were picking. Needs checking: it may be timing or a bug.
5. **Admin page not verified.** No admin account in the local run.

## Design problems (whole app)

- Three different score-card designs (Home hero, Scorecard, Matches tile) and two Ask designs.
- The same charts appear on Home, Scorecard and Statistics.
- Pages are far too long on phones (Home 3.9k px, Matches 8.7k px).
- The fixed bottom tabs and the Ask button cover content; there is no bottom padding for them.
- Team order and team colours change between pages.
- Gold is used for buttons, highlights, ranks and chart series, so nothing stands out. Crimson, gold, blue, cyan and red all compete. The v0 brief asks for one accent colour.
- Two display faces (Fraunces serif headings, Inter body) plus many sizes.
- The older design docs (`UI_IMPLEMENTATION_ROADMAP`, `PAGE_BY_PAGE…`, `DESKTOP…`) describe the app before the last four redesigns (files such as `k.css`, `Live.jsx` no longer exist), so they are only partly current.

## v0 plan (needs approval before any generation)

| Step | Generations |
|---|---|
| Design system | 1, plus up to 2 revisions |
| Pages: Home, Matches, Match centre (scorecard + commentary), Predict, Leaderboard, Chat, Ask, Sign in/up + name prompt, Admin, Profile/Stats, Notifications/Settings, Welcome + 404 + error states | 12, plus about 1 revision each |
| **Total** | **about 15 to start, up to 27 with revisions** |

v0 is connected and reachable. Usage over the last 7 days is 0 credits. The account's credit allowance is not shown by the tool, so check it on v0.app before approving.
