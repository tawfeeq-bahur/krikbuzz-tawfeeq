# Interaction and state specification

## 1. Universal states

| State | Visual | Notes |
|---|---|---|
| Default | Token colours | |
| Hover (pointer devices only) | Background → `--c-raised`; gold button → `--c-gold-hover` | `@media (hover: hover)` so phones never get sticky hover |
| Focus (keyboard) | `--b-focus` ring 2 px gold, 2 px offset | Only `:focus-visible`; tabs use an indicator instead (fixes the gold box seen after tapping) |
| Pressed | `transform: scale(.98)`, gold → `--c-gold-pressed`, 120 ms | |
| Selected | Gold tint fill + gold 1 px border + gold text; segmented = gold fill | Also `aria-pressed` / `aria-selected` |
| Disabled | 40 % opacity, no pointer, `aria-disabled` + reason in helper text | Never disable without saying why |
| Loading | Button: spinner 16 replaces icon, label stays, width fixed. Content: skeleton blocks with 1.2 s shimmer (none with reduced motion) | |
| Success | Toast 3 s with success icon; inline "+10" chip on the result | |
| Error | Inline under the control in `--c-live` with an icon; toasts only for background failures | |
| Empty | `Empty`: icon 24, title, one line, optional action | |
| Locked | Lock icon + reason ("Locked: over in progress") | Predictions, finished matches |
| Logged out | Action replaced by "Sign in to predict" secondary button that opens the sheet and returns to the same action | |
| Offline | Banner below the header (36 px, warning) + data shows "Last updated 2:31 pm" | |

## 2. Connection and freshness chip

One chip, on the score card's top row, right side. It answers "can I trust this number right now?"

| Mode | State | Chip |
|---|---|---|
| Demo | Connecting | grey dot + "Connecting…" |
| Demo | Live (synced) | green dot + "Live" |
| Demo | Catching up (replaying missed balls) | gold spinner + "Catching up" |
| Demo | Reconnecting | amber dot + "Reconnecting…" (after 3 s without a socket) |
| Demo | Offline | grey dot + "Offline · 2:31 pm" |
| Live data | Fresh (< 5 min) | "Updated 2 min ago" |
| Live data | Stale (≥ 15 min) | amber "Updated 23 min ago" + refresh icon button |
| Live data | Quota used up | "Scores paused until tomorrow's refresh" (honest about the 100 calls a day) |

No new data is needed: `useMatch` already exposes `conn` (`connecting | live | reconnecting | offline`), and the real-match responses carry `fetchedAt` (already used on the Matches page).

## 3. Real-time updates

Rule: **only the thing that changed moves.** No full-card flashes, no layout shift.

| Event | Animation | Duration | Other feedback |
|---|---|---|---|
| New ball (runs) | Score digits change in place (tabular numbers, no width change); a 2 px gold underline under the score fades out | 600 ms | New ball chip pops into "This over" (scale .8 → 1, opacity) |
| Four | Ball chip "4" with gold outline pops | 200 ms | Optional notification (off by default) |
| Six | Gold "6" chip pops | 200 ms | Optional notification |
| Wicket | Red "W" chip pops; the batter row in the crease fades out and the new batter fades in | 200 / 320 ms | Toast "WICKET · Rizwan c Kohli b Bumrah 58 (44)" 4 s; screen-reader announcement (polite) |
| Over complete | "This over" row collapses into a summary "Over 4 · 10 runs" and a new empty over appears | 320 ms | Prediction card switches to the next over |
| Innings break | Score card shows "Innings break · Target 183" row | – | Notification |
| Match complete | Status pill → RESULT; result line in gold | – | Notification, prediction summary |
| Prediction locks | Buckets fade to locked state; countdown chip → "Locked" | 200 ms | If the user had a selection not submitted: "Not submitted" in meta |
| Prediction settles | Your bucket gets "+10 / +3 / 0" chip; points count up | 600 ms | Toast once |
| Chat message | Slides in from below if at bottom; otherwise a "New messages ↓" pill | 200 ms | No sound |
| Viewer count | Number changes in place, no animation; updated at most every 30 s | – | |

The current full-screen FOUR/SIX/WICKET "burst" on `/live` is removed: it covers the score it celebrates.

## 4. Ask Krik assistant

Placement options compared:

| Option | Verdict |
|---|---|
| Separate page only | Forces the user to leave the match; loses context |
| Inline box on every page | Takes space on every screen; competes with scores |
| **Floating button → bottom sheet (desktop: right panel)** | **Chosen.** Always one tap away, keeps the match visible behind (sheet at 60 % height, draggable to 85 %), knows which match and page it was opened from |

Sheet anatomy and behaviour:

| Part | Spec |
|---|---|
| Header | "Ask Krik" 17/700 · match switcher (current match preselected) · close 44 px |
| Prompts | Chip row, horizontally scrollable, 3–5 context-aware prompts |
| Question bubble | Right-aligned, raised, 14/400 |
| Answer bubble | Left, surface with 1 px border; text 14/20; below it source chips: "From match data", "As of 17.2 ov", or "Estimate, not AI" for the win estimate |
| Refusal | Same bubble, text-2, starts with "I can only answer from this match's data." No red, it is not an error |
| Loading | Three-dot typing indicator in an answer bubble (static dots with reduced motion) |
| Error | "Couldn't reach Krik. Try again" + Retry text button inside the bubble |
| Composer | 44 px input, mic button (Web Speech API, hidden if unsupported), send button gold when text present |
| Voice | Tap mic → pulsing ring (static with reduced motion) + live transcript in the input; tap again to stop |
| Read aloud | Speaker icon on each answer (speechSynthesis), off by default |
| Keyboard | Enter sends, Esc closes, focus returns to the FAB |

## 5. Forms

- Labels always visible above fields; placeholder is an example, never the label.
- Validate on blur, then on change once an error is shown.
- Submit button never disabled for invalid input; pressing it shows what is wrong and focuses the first error.
- Password field has a show/hide toggle (exists).

## 6. Error and fallback screens

| Situation | Treatment |
|---|---|
| Real data not configured | Empty: "Live scores are switched off on this server" + "Try the demo" button |
| Upstream API down / quota | Last good data with an amber freshness chip; no blocking screen |
| Match not found | Empty: "This match is no longer available" + "Back to matches" |
| WebSocket can't connect for 30 s | Freshness chip "Offline" + a retry text button; the snapshot stays |
| 429 on chat | Inline under the composer: "Slow down: you can send again in 6 s" with a countdown |
| 422 moderation | Inline: "That message wasn't posted: keep it friendly" and the text stays in the box |
| 401 (session expired) | Sign-in sheet with "Your session ended. Sign in again" |
| 500 | Toast "Something went wrong. Try again" with request id when available |
