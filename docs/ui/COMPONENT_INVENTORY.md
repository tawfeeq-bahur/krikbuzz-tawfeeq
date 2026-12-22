# Component inventory

Every component in `web/src/components` and `web/src/pages`. Decision: **Keep** (only restyle with tokens), **Merge** (duplicate of another), **Redesign**, or **Remove**.

## 1. Inventory and decisions

| Component | File | Used by | Decision | Why |
|---|---|---|---|---|
| `Logo` | `ui.jsx` | Header, Welcome, footer | Keep | Replace the mark when the user supplies the final logo |
| `TeamLine` | `match-ui.jsx` | MatchHero, MatchRow | **Keep: reference component** | Best-aligned component in the app |
| `MatchHero` | `match-ui.jsx` | Home, Scorecard, Chat | Redesign (light) | Flatten inner panels; add a connection/freshness chip; add a `strip` variant for sticky use |
| `EstimatePanel` | `match-ui.jsx` | Home | Redesign | Becomes a row inside MatchHero (no inner card) |
| `CreasePanel` | `match-ui.jsx` | Home, Chat | Redesign | Batting and bowling as two groups in one card, divider between |
| `ThisOver` | `match-ui.jsx` | Home, Chat | Keep | Ball chips to the new spec |
| `MatchRow` | `match-ui.jsx` | Home, Matches | Keep | Height 56–72 px, list with dividers instead of separate cards |
| `MatchSwitch` | `match-ui.jsx` | Predict, Ask | Redesign | Fix "Result" between cycles; opens a sheet listing matches |
| `SourceChips` | `match-ui.jsx` | Scorecard, Ask | Keep | |
| `PageTitle` | `match-ui.jsx` | New pages | **Keep: the one page header** | Replaces `PageHead` |
| `PageHead` | `kit.jsx` | Leaderboard, Profile, Notifications, Settings | **Merge into `PageTitle`** | Second heading style (gold eyebrow) |
| `SectionHead` (kit) + `SecHead` (Home) | `kit.jsx`, `Home.jsx` | Many | **Merge** into one `SectionHeader` (title + optional text button) | Two components for one job |
| `StatTile` (kit) + `Tiles` (Home) | `kit.jsx`, `Home.jsx` | Home, Profile, Predict | **Merge** into `StatGrid` (3 columns, 64 px cells) | Two tile styles; Profile tiles are 120 px |
| `TeamBadge` (kit) + team logo in `TeamLine` | `kit.jsx` | Old pages | Merge into one `TeamLogo` (24/32 px, falls back to the code on a raised circle) | |
| `StateTag` (kit) + `StatePill` (match-ui) | both | Both | **Merge** into `StatusPill` | Same job, two looks |
| `Segmented` | `kit.jsx` | Leaderboard, Scorecard innings | Keep | Token restyle; max 3 on phones |
| `Toggle` | `kit.jsx` | Settings | Keep | 44 px row, 3:1 outline when off |
| `FollowStar` | `kit.jsx` | Scorecard | Keep | |
| `BallChip` | `ui.jsx` | ThisOver, Feed | Keep | New colour table |
| `Avatar` | `ui.jsx` | Header, chat, Profile | Keep | Inter initials only (Profile uses serif today) |
| `Empty` | `ui.jsx` | Many | Keep | 24 px icon, title 15/600, one line of meta, optional action |
| `ToastProvider` | `ui.jsx` | App | Keep | Bottom above tab bar, max 1 visible |
| `AskPanel`, `AskFab` | `AskKrik.jsx` | Ask page, Home | **Keep: the one assistant** | Becomes a bottom sheet on every match screen |
| `Ask` (old, with voice) | `Ask.jsx` | `/live` only | **Remove** after moving voice input into `AskPanel` | Duplicate assistant |
| `Chat` | `Chat.jsx` | ChatPage, Live | Keep | Composer sticky above tab bar |
| `Predict` (old) | `components/Predict.jsx` | `/live` only | Remove | Replaced by `pages/Predict.jsx` |
| `ScoreHero` (+ Burst, Worm) | `ScoreHero.jsx` | `/live` only | Remove | Replaced by MatchHero; the full-screen FOUR/SIX burst conflicts with "never flash the screen" |
| `Feed` | `Feed.jsx` | `/live` only | **Redesign** as `Commentary` and bring into the Scorecard (demo) | Ball-by-ball commentary is not reachable from the new navigation |
| `Scorecard` (old component) | `components/Scorecard.jsx` | `/live`, `/insights` | Remove | Replaced by `pages/Scorecard.jsx` |
| `AdminPanel` | `AdminPanel.jsx` | `/live` only | **Redesign** as the Admin page | Admins have no entry point in the new UI |
| `AuthDialog` | `AuthDialog.jsx` | App | Keep | Already a good bottom sheet; add Google + OTP later |
| Pages `Live`, `Insights` | `pages/` | Hidden routes | Remove; redirect to `/` and `/scorecard` | Duplicate experiences |

Net result: **about 9 fewer components** and one way to do each job.

## 2. Key component specs

### Score card (`MatchHero`)

```
┌───────────────────────────────────────────┐  card, padding 16, radius 12
│ ● LIVE  T20                  ● Live · 2s  │  pills 20px · connection chip (meta)
│                                           │  gap 12
│ [32] IND                     182/5  (20)  │  TeamLine: logo 32, 15/600, score 22/700 tab, overs 12
│ [32] PAK  ●                  148/3 (17.2) │  ● = batting (gold 6px)
│ ───────────────────────────────────────── │  divider
│ PAK need 35 from 16 balls                 │  14/500 gold
│ Dubai International Stadium               │  12 text-3
│ ───────────────────────────────────────── │
│ WIN ESTIMATE ⓘ           RUN RATE         │  caption
│ IND 69 %  ▓▓▓▓▓▓▓░░░     8.54 · need 13.1 │  body + 4px bar
└───────────────────────────────────────────┘
```

- Height on a 390 phone: about 220 px (today about 420 px including nested panels).
- The `strip` variant (sticky, 48 px): `IND 182/5 · PAK 148/3 (17.2) · need 35 off 16`, used on Chat and Scorecard after scrolling.

### Scorecard table

| Column | Width | Align | Type |
|---|---|---|---|
| Batter (name 14/500 + dismissal 12 text-3, wraps to 2 lines) | flex, min 120 | left | body |
| R | 32 | right | 14/700 tabular |
| B | 32 | right | 14 tabular text-2 |
| 4s / 6s | 28 each | right | 14 tabular text-2 |
| SR | 52 | right | 14 tabular text-2 |

Total fixed: 172 px, leaving 171 px for the name at 375 px with 16 px margins and 16 px card padding. On phones below 360 px, 4s and 6s merge into one "4s/6s" column.

### Prediction buckets

Three equal buttons, 64 px tall, radius 12, label 17/700 tabular ("0-5"), meta 12 ("Quiet"). States: default (raised), selected (gold tint, gold 1 px border, check icon), locked (opacity .5, lock icon, `aria-disabled`), result (correct = success outline + "+10", adjacent = "+3").

### Ask sheet

Bottom sheet, max height 85 vh, radius 12 top, drag handle 4×36. Header: "Ask Krik" 17/700 + match switcher (24 px logos) + close. Body: suggested prompts (chips, horizontally scrollable, context-aware per page), then Q/A bubbles. Composer: 44 px input + mic + send. Answers carry source chips.

### Bottom tab bar

5 items, each min 64×48, icon 20, label 11/600 (not uppercase). Active: gold icon + gold label + 2 px gold bar on top (24 px wide, centred). No focus box on tap.
