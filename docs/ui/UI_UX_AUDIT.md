# UI/UX audit

Audited 22 Dec 2026 on commit `5398f05`. Method: every route opened in a real browser at **375, 390, 768 and 1440 px**, in both Live and Demo mode, signed in and signed out. Each page was measured with a script (rendered font sizes, tap-target sizes, overflow, nested borders, clipped text) and contrast was computed from the actual colour tokens. The user's five production screenshots (Home, Scorecard, Predictions, Fan Chat, Ask) were also reviewed.

Companion docs: [design system](DESIGN_SYSTEM.md) · [colour & type](COLOUR_TYPOGRAPHY_SPECIFICATION.md) · [components](COMPONENT_INVENTORY.md) · [mobile](MOBILE_DESIGN_SPECIFICATION.md) · [desktop](DESKTOP_DESIGN_SPECIFICATION.md) · [pages](PAGE_BY_PAGE_DESIGN_SPECIFICATION.md) · [states](INTERACTION_AND_STATE_SPECIFICATION.md) · [accessibility](ACCESSIBILITY_AUDIT.md) · [roadmap](UI_IMPLEMENTATION_ROADMAP.md)

## 1. Verdict

The direction is right. The burgundy and gold identity, the one-team-per-line score card, the compact header and the bottom tabs all work, and there is **no horizontal overflow on any page at any tested width**. Keep them.

What makes the app feel "generated" rather than designed is **inconsistency, not style**:

| Measure | Today | Target |
|---|---|---|
| Stylesheets layered on top of each other | 3 (`styles.css` 43 KB → `theme.css` 46 KB → `k.css` 51 KB) | 1 token file + 1 component sheet |
| Distinct font sizes in the CSS | **27** (8.5 px to 42 px, including 10.5, 11.5, 12.5, 13.5, 14.5 …) | 7 |
| Font sizes rendered on one page (Home) | 15 | ≤ 7 |
| Smallest rendered text | **9 px** (team code "WI"), 10 px badge, 10.5 px tab labels | 11 px |
| Corner radii in the CSS | **21** values | 3 |
| Hex colours in the CSS | **119** | ~16 tokens |
| Gradient declarations | 76 | 1 (primary button only) |
| Font families shipped | 3 (Inter, Bricolage, Playfair) | 1 (Inter) |
| Cards nested inside cards | Depth 2 on Home, Scorecard, Predict, Chat, Ask | Depth 1 |
| Tap targets under 24 px (WCAG 2.2 minimum) | "View All" 69×19, "Refresh" 67×19, search field 22 px tall | 0 |

## 2. Two generations of pages

The redesign in commits `43a45b3` and `64dc09c` rebuilt Home, Matches, Scorecard, Predict, Chat and Ask. Leaderboard, Profile, Notifications, Settings and 404 still use the older layout, so moving between tabs feels like switching apps:

| | New pages | Old pages |
|---|---|---|
| Page heading | Back arrow + 22 px title + grey subtitle | Gold uppercase eyebrow ("MATCH MOMENTS") + title, no back arrow |
| Footer | None | A "Krikbuzz · Demo simulator…" footer above the tab bar, which the floating Ask button overlaps |
| Stat tiles | 3-up, about 64 px tall | Profile: six 2-up tiles about 120 px tall (one screen of scrolling for six zeros) |
| Avatar | Inter initials | Profile avatar uses Playfair italic serif "AF" |
| 404 | – | "Out of the *ground*" in italic display type |

## 3. Findings, ranked

Severity: **High** = wrong or misleading information, or blocks a task. **Med** = visible inconsistency or ergonomic problem. **Low** = polish.

| # | Sev | Where | Finding | Evidence | Fix |
|---|---|---|---|---|---|
| F1 | High | Scorecard | **"Krik AI insights" heading over deterministic statistics.** Top scorer, best bowler, economy and so on are computed from the scorecard, not by AI; the footnote even says the estimate is "not a forecast from the AI". | `Scorecard.jsx:191` | Rename to "Match insights" and drop the sparkle icon. AI is only labelled where an LLM wrote the words. |
| F2 | High | Header (Live mode) | **The online count and the bell come from the demo match** while the user watches real cricket (count "1", badge "3"). New demo events are correctly skipped in Live mode, but the badge still counts demo notifications saved earlier, and the count is demo viewers. | `App.jsx` (subscribes to `demo` in both modes; `kb.notifications` is shared) | Live mode: hide the count; keep notifications per mode, built only from followed real matches in Live mode. |
| F3 | High | Home (demo) | **Win estimate shown twice** on one screen: in the score card's estimate panel and again as the "74 % Win estimate" stat tile. | Screenshot, 390 px | The stat row becomes CRR · RRR (or projected) · partnership. |
| F4 | High | Navigation | **Ask has two entry points (tab and floating button) and Matches has none on mobile.** Match discovery is only reachable through "View All". | `App.jsx` tabs | Tabs become Home · Matches · Scorecard · Predict · Chat; Ask lives in the floating button and opens a bottom sheet everywhere ([pages §0](PAGE_BY_PAGE_DESIGN_SPECIFICATION.md)). |
| F5 | Med | All tabs | Gold rounded box around the tab you just tapped (the user's screenshots) | Global `:focus-visible` ring in `styles.css` | Tab focus = 2 px gold indicator + tinted label; full ring only for keyboard focus inside content. |
| F6 | Med | Scorecard | Innings tabs truncate ("Chennai Cyclon…"); dismissal text truncates; the floating button covers the SR column | User screenshot | Short codes on tabs ("CHN · 1st"), dismissal wraps to 2 lines, page bottom padding = tab bar + FAB + 16 px. |
| F7 | Med | Scorecard | The LIVE pill appears twice (page title and score card), and the subtitle "Chennai Cyclones vs Mumbai Monsoon…" truncates | 390 px | One pill on the score card; the subtitle uses short codes plus format. |
| F8 | Med | Predict | Match switch says "Result" while the card offers "Next over · Over 1" of the next demo match | User screenshot | Between cycles, show "Next match starts soon". |
| F9 | Med | Every page | Card inside card inside card (score card → estimate box → batting box) adds three borders and 24 px of padding per level | `maxBorderNest = 2` on 5 pages | One surface per section; sub-groups separated by a 1 px divider and a caption label. |
| F10 | Med | Old pages | Footer above the tab bar on Leaderboard, Notifications, Settings, 404 and Home; the FAB overlaps it | Screenshots | Remove the footer on mobile; keep a slim footer on desktop only. |
| F11 | Med | Profile | Six 120 px stat tiles fill a whole screen | 390 px | One 3×2 compact stat grid (64 px rows), then history. |
| F12 | Med | Header | Bell badge reaches "9+" within a few minutes in demo | "End of each over" is on by default and a demo over lasts about 15 s (fours/sixes are already off) | Default: wickets, innings breaks, results and prediction results; over ends opt-in. |
| F13 | Med | Desktop scorecard | The batting table stretches to 760 px, putting runs 350 px away from the name | 1440 px | Cap tables at 640 px and use the right column for bowling. |
| F14 | Med | Fan chat | The empty chat takes 300 px; the composer starts low on short phones | User screenshot | Empty state 120 px; the score card collapses to a one-line strip on scroll. |
| F15 | Low | Home | "Good Morning! Audit": title case and an exclamation mark read as shouting next to calm copy elsewhere | `Home.jsx:11` | "Good morning, Audit". |
| F16 | Low | Ask page | The sparkle button top right does nothing different from the FAB | 375 px | Remove. |
| F17 | Low | Matches | Status line "T20 · England tour of …" clips | Measured | Allow two lines on the series name. |

## 4. What to keep

- The one-team-per-line score card (logo 32, short code, score right-aligned in tabular numbers).
- The burgundy page, gold primary button and gold active tab indicator.
- Welcome screen: two clear cards; honest copy about where the data comes from.
- The sign-in bottom sheet: single column, a clear title and a visible password toggle.
- Source chips ("From match data", "As of 17.2 ov") under answers and insights.
- The labelled, client-side win estimate.

## 5. Before and after (summary)

| Area | Before | After |
|---|---|---|
| Type | 27 sizes, 3 families | 7 sizes, Inter only, tabular numbers everywhere a number changes |
| Surfaces | Gradient cards, nested 3 deep | Flat surface, one level, dividers inside |
| Colour | 119 hex values | 16 tokens, all text pairs ≥ 4.5:1 |
| Navigation | Ask twice, no Matches tab | Matches tab, Ask as a sheet from any screen |
| Real-time | Only a pulsing red dot | Connection chip with Live / Reconnecting / Offline / "Updated 7 min ago" |
| Old pages | Different headings, footer, serif | Same page header, no footer, same tiles |
