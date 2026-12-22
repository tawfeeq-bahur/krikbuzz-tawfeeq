# Mobile design specification (375 / 390 / 430 px)

## 1. Frame

```
┌──────────────── 390 ────────────────┐
│ Header 56: [K] Krikbuzz  LIVE   🔔 AF│  sticky, surface 92% + blur
├─────────────────────────────────────┤
│ 16 │ Page title 22/700           │ 16│  PageTitle: back (if nested) + title + meta
│    │ meta 12                      │   │
│    │ ── gap 16 ──                 │   │
│    │ [ card ]                     │   │  cards full width, gap 16
│    │ [ card ]                     │   │
│    │ bottom padding = 64 + 52 + 16│   │  tab bar + FAB + air
├─────────────────────────────────────┤
│ Tabs 64 + safe area                  │  Home · Matches · Scorecard · Predict · Chat
└─────────────────────────────────────┘
                               (✦) FAB 52, right 16, bottom = tabbar + 16
```

| Width | Side margin | Card padding | Score size | Notes |
|---|---|---|---|---|
| 375 | 16 | 16 | 22 | Smallest supported target; tables use the 5-column layout |
| 390 | 16 | 16 | 22 | Reference design width |
| 430 | 16 | 16 | 22 | Extra width goes to names, not to bigger type |
| < 360 (fallback) | 12 | 12 | 20 | 4s/6s merge; team names switch to codes (exists today below 420 px) |

## 2. Header

| Element | Spec |
|---|---|
| Height | 56 |
| Logo | 28 px mark + "Krikbuzz" 17/700 (wordmark hidden below 360 px) |
| Mode pill | LIVE (live-bg) or DEMO (gold outline), 20 px, taps to Welcome |
| Connection | Not in the header. It sits on the score card where it applies to the data shown |
| Bell | 44×44 hit area, icon 20, badge 16 px min (caption 11, not 10) |
| Avatar | 32 px, 44 hit area, opens menu: Profile, Leaderboard, Notifications, Settings, Admin (admins), Sign out |

The online count leaves the header: it only applied to the demo, and it reappears inside Fan Chat as "1,204 watching" where it is meaningful.

## 3. Navigation

**Decision: Home · Matches · Scorecard · Predict · Chat**, with Ask Krik on the floating button.

| Option | Pros | Cons |
|---|---|---|
| A. Today: Home · Scorecard · Predict · Chat · Ask (+ FAB) | Matches the user's blueprint | Ask has two entries; match discovery has none; Ask is a page you must leave the match to use |
| **B. Home · Matches · Scorecard · Predict · Chat + Ask sheet** | Every destination reachable; Ask works over the screen you are on, with its context | Changes the blueprint's 5th tab |
| C. Home · Matches · Predict · Chat · Profile + Ask sheet | Profile one tap away | Scorecard (the most visited match screen) becomes a sub-page |

B wins: discovery gets a tab, the assistant becomes contextual instead of a destination, and nothing is lost. The `/ask` route stays as a full-height version of the sheet for links and desktop.

## 4. Touch and ergonomics

- Every tappable element has a hit area of at least **44×44** (WCAG 2.2 AA requires 24×24; 44 is the iOS/Android guidance). Today "View All" and "Refresh" are 19 px tall.
- Primary actions (Submit prediction, Send, Pick) sit in the bottom half of the screen.
- No horizontal scrolling except intentional chip rows, which show a partial chip at the edge.
- Sticky composer in Chat sits directly above the tab bar; the keyboard pushes it, the tab bar hides while typing.

## 5. Scrolling budget

| Screen | Today at 390 px | Target |
|---|---|---|
| Home (live) | 2,144 px | ≤ 1,600 px (flatten score card, single estimate, compact lists) |
| Scorecard | 1,992 px | ≤ 1,800 px (tables are the content; save on hero and insights) |
| Predict | 1,449 px | ≤ 1,200 px |
| Profile | ≈ 1,500 px (six 120 px tiles) | ≤ 900 px |

## 6. Safe areas

Already correct today: `viewport-fit=cover` is set and `env(safe-area-inset-bottom)` is added to the tab bar, page padding and FAB position. Keep it, and add it to sheet bottom padding (Ask sheet, sign-in sheet).
