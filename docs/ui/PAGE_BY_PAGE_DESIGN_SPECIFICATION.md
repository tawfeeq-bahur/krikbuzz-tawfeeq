# Page-by-page design specification

Each page lists its sections in order (mobile), what changes and why. "Data" names the existing source; no page needs a new API.

## 0. Information architecture

```mermaid
flowchart TD
  W[Welcome: Live data / Demo] -->|Live needs sign-in| A[Sign in sheet]
  W --> H[Home]
  H --- M[Matches]
  H --- S[Scorecard]
  H --- P[Predict]
  H --- C[Chat]
  M -->|tap match| S
  S --> CM[Commentary tab: demo only]
  AV[Avatar menu] --> PR[Profile]
  AV --> LB[Leaderboard]
  AV --> N[Notifications]
  AV --> ST[Settings]
  AV --> AD[Admin: admins only]
  FAB[Ask Krik button] -.->|sheet over any match screen| ASK[Ask sheet]
```

The 18 screens requested map to this structure:

| Requested | Where it lives |
|---|---|
| Match discovery / landing | Welcome (first run) + Matches |
| Home, live scoreboard | Home (the score card is the live scoreboard) |
| Full scorecard, ball-by-ball commentary | Scorecard, with tabs Scorecard · Commentary (demo); real matches show a note that ball-by-ball is not in the data source |
| Upcoming, results, real listings | Matches with filters All · Live · Upcoming · Results (already built) |
| Predictions, leaderboard | Predict; full Leaderboard from the avatar menu and "View all" |
| Fan chat, Ask | Chat; Ask sheet |
| Login/signup | Sign-in sheet (exists) |
| Profile, notifications, settings | Avatar menu |
| Admin | New Admin page (avatar menu, admins only), reusing `AdminPanel` |
| Errors | Inline error states + 404 + offline banner (spec in states doc) |

No new pages beyond Admin and the Commentary tab.

---

## 1. Welcome

**Keep.** Already clear. Changes: logo 40 px (today 56), title 22/700, the two option cards at 88 px min height, "3 live now" in `--c-live` with a dot. Add "You can switch any time from the top bar" (exists).

## 2. Home

| # | Section | Change |
|---|---|---|
| 1 | Greeting "Good morning, Audit" 22/700 + meta | Sentence case; search button 44×44 |
| 2 | Score card (featured match) | Flatten: estimate and crease become rows inside the card; add a connection/freshness chip |
| 3 | This over (demo) | Inside the score card as its last row |
| 4 | Stat grid: CRR · RRR or Projected · Partnership | Remove the duplicate win estimate tile |
| 5 | Ask Krik banner | **Remove**: the FAB is always there; the banner costs 72 px |
| 6 | Other live matches | List with dividers, "View all" text button 44 px hit area |
| 7 | Upcoming | Same list; "Notify" small button |
| 8 | Predict the next over (demo) / Pick the winners (live) | Keep, one card |
| 9 | Top fans | Keep, top 3 rows + "View all" |
| 10 | Footer | Remove on mobile |

## 3. Matches

Keep the structure (search, chips with counts, list). Changes: search field 44 px tall (today 22 px input inside a taller box: make the whole box the input), "Refresh" becomes a 44 px text button, series name may wrap to 2 lines, rows on one card with dividers.

## 4. Scorecard

| # | Section | Change |
|---|---|---|
| 1 | PageTitle "Scorecard", meta "IND v PAK · T20 · Asia Cup" (short codes) | Remove the duplicate LIVE pill in the title row |
| 2 | Score card | As Home; target/toss/date in one meta line |
| 3 | Tabs: **Scorecard · Commentary** (demo) | New: brings ball-by-ball (`Feed`) back into the main app |
| 4 | Innings segmented: "IND · 1st" / "PAK · 2nd" | Short codes, no truncation |
| 5 | Batting table | Spec in component inventory; dismissal wraps; current batters marked with a gold bat icon (not ★) |
| 6 | Extras + total rows | Keep |
| 7 | Partnership, fall of wickets (demo) | One card, two groups |
| 8 | Bowling table | Same table spec |
| 9 | **Match insights** | Rename from "Krik AI insights"; 2-column key/value list |
| 10 | Freshness: "Updated 1 min ago · CricketData.org" + Refresh | Keep |

## 5. Commentary (demo, new tab in Scorecard)

Reverse-chronological list grouped by over. Over header row: "Over 3 · 8 runs · CHN 31/0". Ball row (min 48 px): ball chip 28 + "2.4" meta + commentary text 14 + "AI" micro-tag when the LLM wrote it (the template fallback has no tag). New balls insert at the top with a 200 ms slide; if the user has scrolled down, a "3 new balls" pill appears instead of moving their view.

## 6. Predict

| # | Section | Change |
|---|---|---|
| 1 | Match switch | "Next match starts soon" between cycles (fixes "Result" confusion) |
| 2 | Question card: "Next over · Over 3" + question 17/700 | Keep |
| 3 | Buckets (3 × 64 px) + Submit | States per component spec; lock countdown chip "Locks when ball 1 is bowled" |
| 4 | Fan split bars | Keep; hide percentages until at least 5 fans have voted (avoids "100 %" from one person) |
| 5 | Your stats (StatGrid) + recent predictions | Merge into one card |
| 6 | Leaderboard preview | Top 5 + "View all" |
| Live mode | Two team buttons (64 px) + "10 pts before start, 5 once live" + picks board | Keep |

## 7. Leaderboard

Adopt PageTitle (no eyebrow). Segmented: Picks · Match · Season. Rows 56 px: rank (tabular, gold for top 3), avatar 32, name, points right. Your row pinned at the bottom of the list when you are outside the top 20. "How points work" collapses into an ⓘ sheet.

## 8. Fan Chat

| # | Section | Change |
|---|---|---|
| 1 | Score strip (48 px, sticky) | Replaces the full score card after the first scroll |
| 2 | "1,204 watching" + "Be respectful · moderated" | Moves here from the header |
| 3 | Messages | Bubbles: others left on surface, mine right on raised with gold name; system lines (wicket, over) centred in meta |
| 4 | Empty state | 120 px tall, not 300 |
| 5 | Composer | Sticky above tabs; counter appears only after 200 chars |

## 9. Ask Krik (sheet)

See interaction doc §4. Suggested prompts change by page: Home → "Summarise this match", "Who is batting?"; Scorecard → "Top scorer?", "Best bowler?", "Required rate?"; Predict → "How many runs in the last over?".

## 10. Profile

PageTitle with avatar 56 (Inter initials), name, email, "Fan since". StatGrid 3×2 (64 px): Points, Rank, Accuracy, Exact hits, Streak, Matches. Then recent predictions, then real picks. Settings and Sign out move to the avatar menu (they are duplicated on the profile today).

## 11. Notifications

PageTitle + "Choose alerts" text button. List rows 56–72 px: icon 20 in a 32 circle (gold for match moments, live-bg for wickets), title 15/600, detail 12, time right. "Clear all" as a text button in the title row, not a big gold button at the bottom. Live mode shows only followed real matches.

## 12. Settings

Grouped list (iOS-style): Data mode, Notifications, Phone alerts, Motion, Account. Rows 52 px, toggles right. The group headers use caption labels instead of cards with icons.

## 13. Admin (new, admins only)

| Section | Controls | Data |
|---|---|---|
| Simulator | Pause / Resume, speed slider (300–3000 ms), Bowl one, Force wicket, Force boundary | `POST /api/matches/demo/simulate` |
| Real data | Refresh list, quota used today / 100, last refresh time | `POST /api/real/refresh`, `/api/admin/stats` |
| System | Viewers, sockets, LLM status (calls, fallbacks, breaker) | `/api/admin/stats` |

Destructive actions (pause) ask for confirmation in a small dialog.

## 14. Sign in / sign up

Keep the bottom sheet. Add an inline error under the field (not a toast), show password rules before submit, the primary button shows a spinner and keeps its width. Later: "Continue with Google" above the email form, and the OTP step as a 6-box code input.

## 15. 404 and errors

404: Empty component (icon 24, "Page not found", "Go home" primary). No italic display type. Error states: see interaction doc §6.
