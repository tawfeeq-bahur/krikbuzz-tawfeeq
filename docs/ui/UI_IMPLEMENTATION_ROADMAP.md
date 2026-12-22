# UI implementation roadmap

**Status: proposal, waiting for approval.** Nothing below has been changed in the app. UI only: no API, database or WebSocket behaviour changes. Every phase ends with the full test suite green, screenshots at 375 / 390 / 430 / 768 / 1440 px in both modes, a deploy, and a check on the live site.

```mermaid
flowchart LR
  P1[Phase 1<br/>Tokens + fixes<br/>~2 days] --> P2[Phase 2<br/>Components<br/>~3 days]
  P2 --> P3[Phase 3<br/>Pages + navigation<br/>~3 days]
  P3 --> P4[Phase 4<br/>Real-time states + Ask sheet<br/>~3 days]
  P4 --> P5[Phase 5<br/>Clean-up + a11y pass<br/>~1–2 days]
```

## Phase 1: tokens and quick, visible fixes (about 2 days)

Lowest risk, biggest visible gain. Fixes everything the user pointed at in the screenshots.

| Step | Files | Done when |
|---|---|---|
| 1.1 Create `tokens.css` with the colour, type, spacing, radius, elevation, z-index and motion tokens; import it first | `web/src/tokens.css`, `main.jsx` | Tokens present; nothing looks different yet |
| 1.2 Re-point `k.css` variables to tokens (gold, text, live, success) | `k.css` | LIVE pill 5.73:1, red text 6.85:1 |
| 1.3 Tab focus box removed (keyboard ring kept) | `k.css` | Tapping a tab shows no box; Tab key still shows a ring |
| 1.4 Rename "Krik AI insights" → "Match insights" | `Scorecard.jsx` | – |
| 1.5 Innings tabs short codes; dismissal wraps; page bottom padding for FAB | `Scorecard.jsx`, `k.css` | No truncation at 375 px |
| 1.6 Remove the duplicate estimate tile and the Ask banner on Home | `Home.jsx` | Home ≤ 1,800 px at 390 |
| 1.7 Live mode: hide the demo online count; keep notifications per mode | `App.jsx`, `useNotifications` | Live mode shows no demo count or demo notifications |
| 1.8 Notification defaults: over ends off; announcements follow preferences and are polite | `usePrefs`, `App.jsx` | Bell stays quiet for 5 minutes of demo without a wicket |
| 1.9 44 px hit areas for text buttons; 11 px minimum text | `k.css` | Measurement script reports 0 targets < 24 px and no text < 11 px |

## Phase 2: one component set (about 3 days)

| Step | Merge / build |
|---|---|
| 2.1 `PageTitle` everywhere; delete `PageHead` |
| 2.2 `SectionHeader`, `StatGrid`, `StatusPill`, `TeamLogo` (merges listed in the component inventory) |
| 2.3 Flatten `MatchHero` (estimate, crease, this over as rows); add `strip` variant |
| 2.4 Buttons, chips, segmented, inputs, toggles on tokens with all states |
| 2.5 Scorecard table spec (fixed numeric columns) |

Done when: every page uses the shared components; the measurement script shows ≤ 7 font sizes and border nesting depth 1 on every page.

## Phase 3: pages and navigation (about 3 days)

| Step | |
|---|---|
| 3.1 Tabs → Home · Matches · Scorecard · Predict · Chat (needs approval, see below) |
| 3.2 Old pages (Leaderboard, Profile, Notifications, Settings, 404) rebuilt to the page spec; mobile footer removed |
| 3.3 Scorecard **Commentary** tab (demo) from the existing `Feed` data |
| 3.4 **Admin** page in the avatar menu, reusing `AdminPanel` logic |
| 3.5 Desktop 8/4 grid; tables capped at 640 px |
| 3.6 Predict "Next match starts soon" between cycles |

## Phase 4: real-time states and Ask sheet (about 3 days)

| Step | |
|---|---|
| 4.1 Connection/freshness chip on the score card (uses existing `conn` and `fetchedAt`) |
| 4.2 Ball, wicket, over and settle animations per the state spec; reduced-motion respected |
| 4.3 Ask as a bottom sheet (right panel on desktop) with context prompts, voice input and read-aloud (moved from the old `Ask.jsx`) |
| 4.4 Chat: sticky score strip, "New messages" pill, inline 429/422 errors |

## Phase 5: clean-up and accessibility pass (1–2 days)

- Delete `Live.jsx`, `Insights.jsx`, `ScoreHero.jsx`, old `Predict.jsx`, old `Scorecard.jsx`, old `Ask.jsx` and their CSS; redirect `/live` → `/`, `/insights` → `/scorecard`.
- Fold `styles.css` and `theme.css` into the component sheet; remove the Bricolage and Playfair fonts.
- Fix A10–A13 from the accessibility audit; run the checklist on every page.
- Target: CSS under 50 KB (today 117 KB built), JS chunk smaller after removing old pages.

## Decisions needed from you

| # | Decision | Recommendation |
|---|---|---|
| 1 | Bottom tabs: replace the **Ask** tab with **Matches** and keep Ask on the floating button (opens over any screen) | Yes |
| 2 | Remove the Ask Krik banner from Home (the floating button is always visible) | Yes |
| 3 | Remove the old `/live` and `/insights` pages after moving voice input and commentary into the new app | Yes |
| 4 | Logo: keep the current K mark until your final logo arrives | Yes |
| 5 | Start with Phase 1 (fixes everything in your screenshots, about 2 days) | Yes |
