# UI component to functionality mapping

Each row says what the component needs and whether it exists. Status: ✅ implemented · 🟡 partial · ❌ missing.
"WS" = WebSocket. "Auth" = needs a signed-in user. Demo = simulator mode, Real = live data mode.

## 1. App shell

| UI component | Frontend | Backend / API | DB | WS | AI | Auth | Status |
|---|---|---|---|---|---|---|---|
| Welcome: Live data / Demo simulator | `pages/Welcome.jsx`, `useMode` (localStorage) | `GET /real/matches` for the "N live now" count | – | – | – | Live needs sign-in (client gate) | ✅ |
| Header: K logo, wordmark | `Logo` in `components/ui.jsx` | – | – | – | – | – | ✅ (user will supply a final logo) |
| LIVE / DEMO pill | `App.jsx` `modepill`, links to `/welcome` | – | – | – | – | – | ✅ |
| Online count | `App.jsx` from demo `viewers` | hub presence | – | `viewers` | – | – | 🟡 counts demo sockets only; in live mode it still shows demo watchers |
| Bell + unread badge | `useNotifications` (localStorage) | – | – | demo balls | – | – | 🟡 notifications are built from demo balls only; real matches never notify. Badge shows "9+" quickly in demo because "End of each over" is on by default (an over every ~15 s) |
| Avatar menu | `App.jsx` | `GET /auth/me` | users | – | – | ✅ | ✅ |
| Bottom tabs (Home, Scorecard, Predict, Chat, Ask) | `App.jsx` `ktabs` | – | – | – | – | – | ✅ (see UI issue U1) |
| Desktop top nav | `App.jsx` `knav` | – | – | – | – | – | ✅ |
| Floating Ask button + sheet | `AskKrik.jsx` `AskFab` | `/matches/demo/ask`, `/real/:id/ask` | – | – | ✅ | – | ✅ |
| Offline banner | `ui.jsx` | – | – | socket state | – | – | 🟡 demo only |
| Admin controls | `components/AdminPanel.jsx` | `POST /matches/:id/simulate` | matches.status | `control` | – | admin | 🟡 only on hidden `/live` page; no link in the new UI |

## 2. Home

| UI component | Data | API / WS | Calculated? | Status |
|---|---|---|---|---|
| Greeting with name | user | `auth/me` | – | ✅ |
| Featured score card (teams, logos, scores, status, venue) | match view | Demo: WS `ball`; Real: `/real/matches` (60 s) | view model `lib/match.js` | ✅ |
| Win estimate + run rate | runs, wickets, balls, target | same | **Deterministic** client formula | ✅ (labelled) |
| Batting / bowling at the crease | batters, bowler | Demo: WS; Real: `/real/:id` scorecard | – | ✅ demo; 🟡 real (only when a scorecard is cached) |
| This over | last balls | Demo WS only | – | ✅ demo; ❌ real (API has no ball-by-ball) |
| Ask Krik AI banner | – | – | – | ✅ |
| Stat tiles (CRR, RRR/projected, estimate) | view | – | deterministic | ✅ |
| Other live matches | list | `/real/matches` | – | ✅ |
| Upcoming + Notify | list, `prefs.watch` | localStorage only | – | 🟡 "Notify" only alerts while the app is open; no push for real matches |
| Trending insights | view | – | deterministic | ✅ |

## 3. Matches

| UI component | API | Status |
|---|---|---|
| Search | client filter | ✅ |
| Filter chips All / Live / Upcoming / Results with counts | client | ✅ |
| "Updated N min ago" + refresh | `/real/matches` | ✅ |
| Match rows (team per line, logos, scores, status) | `/real/matches` | ✅ |
| Empty / not configured / error states | – | ✅ |

## 4. Scorecard

| UI component | Data source | Calculated? | Status |
|---|---|---|---|
| Score card + target / toss / date | Demo snapshot; Real `/real/:id` | – | ✅ |
| Follow team buttons | `usePrefs.follow` (localStorage) | – | 🟡 follow is local only; not used for notifications |
| Innings tabs | scorecard innings | – | ✅ (see U2) |
| Batting table (R, B, 4s, 6s, SR, dismissal) | scorecard | SR computed server-side (demo) or from API (real) | ✅ |
| Extras, total | scorecard | – | ✅ |
| Bowling table | scorecard | – | ✅ |
| Partnership, fall of wickets, runs per over | Demo scorecard | – | ✅ demo; ❌ real (not in API) |
| Scorecard insights (top scorer, lowest, best bowler, economy, fastest/slowest, projected, estimate) | scorecard | **Deterministic** | ✅ |
| Source chips ("From match data", "As of X overs") | view | – | ✅ |

## 5. Predict

| UI component | Backend | DB | WS | Auth | Status |
|---|---|---|---|---|---|
| Demo next-over buckets 0-5 / 6-10 / 11+ | `GET predictions/open`, `POST predictions` | predictions | `poll`, `over`, `leaderboard` | ✅ to submit | ✅ |
| Lock countdown / "closes when the over starts" | open over | – | `ball` | – | ✅ |
| Fan predictions split | `counts` | predictions | `poll` | – | ✅ |
| Your stats (points, rank, accuracy) | `/me/stats` | predictions | – | ✅ | ✅ |
| Recent predictions | `/predictions/me` | predictions | – | ✅ | ✅ |
| Leaderboard preview | `/leaderboard` | predictions + users | `leaderboard` | optional | ✅ |
| Real winner picks (two teams) | `/real/:id/picks`, `POST /real/:id/pick` | real_picks | – (refetch) | ✅ | ✅ |
| Picks leaderboard | `/real/picks/board` | real_picks + users | – | – | ✅ |

## 6. Fan Chat

| UI component | Backend | DB | WS | Auth | Status |
|---|---|---|---|---|---|
| Compact score card | as Home | – | demo WS | – | ✅ |
| Message list | `GET /matches/:id/chat` | chat_messages | demo: `chat`; real: **poll 4 s** | – | ✅ / 🟡 (real is polled) |
| Composer, 280 chars, 5 msgs/10 s | `POST /matches/:id/chat` | chat_messages | publishes `chat` | ✅ | ✅ |
| Moderation (422) | word list + LLM | – | – | – | ✅ |
| Report / hide / ban | – | – | – | – | ❌ |

## 7. Ask Krik AI

| UI component | Backend | Type | Status |
|---|---|---|---|
| Match switcher | – | – | ✅ |
| Prompt chips (summary, batting, likely winner, top scorer, best bowler, required rate) | summary/batting/winner answered on device; others → Ask API | deterministic + LLM | ✅ |
| Free-text question | `/matches/demo/ask`, `/real/:id/ask` | rules → LLM → guard | ✅ |
| "From match data" / "As of X overs" chips, refusal style | response `source`, `asOf` | – | ✅ |
| Voice ask (older component `Ask.jsx`) | Web Speech API | – | 🟡 only on hidden `/live` page |

## 8. Profile, Leaderboard, Notifications, Settings

| Screen | Backend | Status |
|---|---|---|
| Profile: points, rank, accuracy, streaks, badges, history, real picks | `/me/stats`, `/real/picks/me` | ✅ |
| Leaderboard: picks / match / season scopes | `/real/picks/board`, `/leaderboard?scope=` | ✅ |
| Notifications list | `useNotifications` (saved in localStorage, this browser only) | 🟡 demo events only; not synced across devices |
| Settings: data mode switch, notification toggles, motion | localStorage prefs | ✅ |
| Edit profile, change password, delete account | – | ❌ |

## 9. Issues seen in the latest screenshots (22 Dec, 09:49–09:50)

| # | Screen | What is wrong | Cause (verified in code) | Fix |
|---|---|---|---|---|
| U1 | All tabs after a tap | The tapped tab gets a rounded gold box | The global `:focus-visible` ring from `styles.css` (gold via `theme.css` `--focus`) draws on the focused tab link | Give `.ktab:focus-visible` its own subtle style (underline or tint) and keep the ring for keyboard users only |
| U2 | Scorecard | Innings tabs cut off ("Chennai Cyclon…") | Tabs use full team names in a horizontal scroller | Use short codes ("MUM 1st inns", "CHN 2nd inns") on phones |
| U3 | Scorecard | Dismissal text cut ("c Zaheer Ansari b"), floating Ask button covers the SR column | Name cell min-width on a 375 px screen; FAB sits over content | Let dismissal wrap to two lines; hide the FAB while the table is scrolled into view, or add bottom padding equal to the FAB |
| U4 | Predict | Match switcher says "Result" while the card asks about "Next over · Over 1" | Between demo cycles the old match is complete and predictions open for the next match | Show "Next match starts soon" instead of "Result" when the open over belongs to the next cycle |
| U5 | Chat | Chat box starts below the fold on short screens | Score card + title take ~300 px | Let the score card collapse to one line when the chat list is scrolled |
| U6 | Header | Bell shows "9+" within a few minutes in demo | Over-end alerts are on by default (fours/sixes are already off) | Notify only wickets, innings breaks and results by default |
