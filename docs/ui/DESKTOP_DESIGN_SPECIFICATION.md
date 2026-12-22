# Desktop and tablet design specification

Desktop must feel like the same product as mobile: same cards, type, colours and order. The difference is that the side column holds what mobile stacks below.

## 1. Tablet (600–1023 px, tested at 768)

- Still bottom tabs and FAB (thumb reach matters on tablets held in two hands).
- Content column max 720 px, centred, side margins 20 px.
- Grids switch to 2-up: stat tiles (3-up stays), match lists, upcoming matches, leaderboard + your stats.
- Today at 768 px the layout is a stretched phone (single column at full width). The score card's batting/bowling sit side by side, which works. Keep that.

## 2. Desktop (≥ 1024 px, tested at 1440)

```
┌──────────────────────────────── 1440 ────────────────────────────────┐
│ Header 64: [K] Krikbuzz LIVE   Home Matches Scorecard Predict Chat   🔔 AF │
├──────────────────────────────────────────────────────────────────────┤
│        ┌──────────── container 1200, 12 cols, gap 32 ────────────┐    │
│        │ Page title                                               │    │
│        │ ┌──── main: 8 cols (≈ 776) ────┐ ┌─ side: 4 cols (≈ 392) ─┐│    │
│        │ │ Score card                   │ │ Other live matches    ││    │
│        │ │ Crease / this over           │ │ Upcoming              ││    │
│        │ │ …                            │ │ Ask Krik (inline)     ││    │
│        │ └──────────────────────────────┘ └───────────────────────┘│    │
│        └──────────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────────────┘
```

| Token | Value |
|---|---|
| Header height | 64 |
| Container | max 1200 px, margins auto, side padding 24 |
| Grid | 12 columns, gutter 32 |
| Main / side | 8 / 4 columns |
| Card padding | 24 |
| Score size | 26 px |

## 3. Per-page desktop layout

| Page | Main (8 cols) | Side (4 cols) |
|---|---|---|
| Home | Score card, crease, this over, stat grid | Other live, upcoming, insights, picks prompt |
| Matches | Filters + list (2-up rows at ≥ 1280) | Selected match preview (score card + Open) |
| Scorecard | Score card, innings tabs, **batting table capped at 640 px** | Bowling table, partnership/FOW, match insights |
| Predict | Prediction card, fan split | Your stats, leaderboard |
| Chat | Chat column (max 680 px) | Score strip, crease, this over |
| Ask (`/ask`) | Conversation (max 680 px) | Match switcher and context |
| Leaderboard | Table | Your rank, how points work |
| Profile | Stats + history | Picks, badges |

## 4. Desktop interaction

- Hover states on rows, chips and buttons (raised background, 120 ms).
- The Ask sheet becomes a **right-side panel, 400 px**, overlaying the side column, not the main column. The FAB label "Ask Krik AI" shows at ≥ 1180 px (exists).
- Keyboard: `/` focuses the Ask input; `g h`, `g m`, `g s` jump to Home / Matches / Scorecard (optional, P3).
- The footer is allowed on desktop only: one line with the data source, privacy, version.

## 5. Issues observed at 1440 px today

| Issue | Fix |
|---|---|
| The batting table spans about 760 px, numbers far from names | Cap at 640 px; the bowling table moves to the side column |
| "Krik AI insights" label on computed statistics | "Match insights" |
| Side column cards (Trending insights) repeat the estimate already in the score card | Show only for *other* matches |
| The FAB with label overlaps the bottom of the side column | Side column bottom padding 88 px, or the panel opens in place of the FAB |
