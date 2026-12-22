# Design system

One token file (`web/src/tokens.css`) and one component sheet replace the three layered stylesheets. Colour and type tokens are in [COLOUR_TYPOGRAPHY_SPECIFICATION.md](COLOUR_TYPOGRAPHY_SPECIFICATION.md); everything else is here.

## 1. Principles

1. **Numbers first.** On every screen the score, overs and required rate are the most legible things. Decoration never competes with them.
2. **One surface per idea.** A section is one flat card. Inside it, groups are separated by dividers and caption labels, never by another card.
3. **Gold means "act" or "you".** Primary button, selected tab, your pick, your rank. Nothing decorative is gold.
4. **Honest data.** Every number shows its source and age when it is not live ("Updated 7 min ago", "As of 17.2 ov"). AI is labelled only where an LLM produced the words.
5. **Calm motion.** Things change in place. Nothing flashes or jumps.

## 2. Tokens

### Spacing (4-point grid)

| Token | px | Typical use |
|---|---|---|
| `--s-1` | 4 | Icon to label inside a chip |
| `--s-2` | 8 | Between related lines, chip gaps |
| `--s-3` | 12 | Card padding on phones below 360 px, list row vertical padding |
| `--s-4` | 16 | **Card padding**, page side margin on phones, gap between cards |
| `--s-5` | 20 | Page side margin at ≥ 600 px |
| `--s-6` | 24 | Between page sections, desktop card padding |
| `--s-8` | 32 | Desktop column gap |
| `--s-10` | 40 | Top of empty states |

Margins come from the parent's `gap`, not from children, so nothing doubles up.

### Radius (3 values)

| Token | px | Use |
|---|---|---|
| `--r-sm` | 8 | Chips, ball chips (as 50 % circles), inputs, table header cells, small buttons |
| `--r-md` | 12 | Cards, sheets (top corners), dialogs, segmented controls, primary buttons |
| `--r-pill` | 999 | Status pills (LIVE, DEMO), avatar, FAB, toggles |

### Borders

| Token | Value |
|---|---|
| `--b-hair` | 1 px `--c-divider` (inside cards) |
| `--b-card` | 1 px `--c-border` |
| `--b-control` | 1 px `--c-control` |
| `--b-focus` | 2 px `--c-gold` + 2 px offset |
| `--b-indicator` | 2 px `--c-gold` (active tab, active segment underline) |

### Elevation (only things that float)

| Token | Value | Use |
|---|---|---|
| `--e-0` | none | Cards and everything in the page flow |
| `--e-1` | `0 4px 12px rgba(0,0,0,.35)` | FAB, menus, toasts |
| `--e-2` | `0 -8px 32px rgba(0,0,0,.5)` | Bottom sheets, dialogs |

### Component heights

| Token | px | Use |
|---|---|---|
| `--h-header` | 56 | App header |
| `--h-tabbar` | 64 + `env(safe-area-inset-bottom)` | Bottom tabs |
| `--h-btn` | 44 | Primary/secondary buttons, inputs |
| `--h-btn-sm` | 32 (hit area padded to 44) | Inline actions ("View all", "Refresh", "Notify") |
| `--h-row` | 56 | List rows (match row compact, leaderboard, notification) |
| `--h-row-table` | 40 | Scorecard table rows (two-line rows grow to 52) |
| `--h-chip` | 32 | Filter chips, prompt chips |
| `--h-fab` | 52 | Ask button |
| `--h-ball` | 28 | Ball chip in "This over" |

### Icons

lucide-react only, stroke 1.75. Sizes: **16** inline with text, **20** buttons and navigation, **24** empty-state and page-level. Decorative icons carry `aria-hidden`. Team logos: 32 in the score card, 24 in rows and switchers, 20 in tables.

### Breakpoints

| Name | Range | Layout |
|---|---|---|
| `phone` | 0–599 | One column, bottom tabs, 16 px margins |
| `tablet` | 600–1023 | One column up to 720 px wide centred, 2-up grids for tiles and match lists, bottom tabs |
| `desktop` | ≥ 1024 | Top navigation, 12-column grid, container 1200 px, main 8 cols + side 4 cols |

Tested widths: 375, 390, 430, 768, 1440.

### Z-index

| Token | Value |
|---|---|
| `--z-base` | 0 |
| `--z-sticky` | 10 (sticky table headers, sticky strip score) |
| `--z-header` / `--z-tabbar` | 40 |
| `--z-fab` | 50 |
| `--z-sheet` | 60 |
| `--z-toast` | 70 |
| `--z-dialog` | 80 |

Today there are 11 different z-index values (1 to 100); these 7 replace them.

### Motion

| Token | Value | Use |
|---|---|---|
| `--m-fast` | 120 ms | Press, hover, toggle |
| `--m-base` | 200 ms | Chip pop, toast in, tab change |
| `--m-slow` | 320 ms | Sheet up, dialog in |
| `--m-ease` | `cubic-bezier(.2,.8,.2,1)` | Everything entering |
| `--m-ease-out` | `cubic-bezier(.4,0,1,1)` | Everything leaving |

Only `transform` and `opacity` are animated. With `prefers-reduced-motion: reduce`, all motion becomes an instant change (the rule exists in `styles.css` today but not in `theme.css` or `k.css`).

## 3. Component rules (short)

| Component | Rule |
|---|---|
| Card | `--c-surface`, `--b-card`, `--r-md`, padding `--s-4`. Optional caption header row 32 px. No nested cards. |
| Primary button | Gold fill, on-gold text 15/600, height 44, radius 12, full width on phones inside forms. One per view. |
| Secondary button | Transparent, `--b-control`, text `--c-text`. |
| Text button | Gold text 14/600, no border, 44 px hit area. "View all", "Refresh". |
| Chip | 32 px, radius 8, `--c-raised`; selected = gold tint + gold text + gold 1 px border. |
| Segmented control | Track `--c-raised`, radius 12; selected segment `--c-gold` fill with on-gold text. Max 3 segments on phones. |
| Pill | 20 px tall, radius pill, caption type. LIVE = live-bg + white; DEMO = gold outline; RESULT = raised + text-2; UPCOMING = raised + text-2. |
| Input | 44 px, `--c-raised` fill, `--b-control`, radius 8, focus ring. Label above, helper below in meta. |
| Table | Caption header row, body rows 40 px, numbers right-aligned and tabular, names left; first column flexible, number columns fixed (R 32, B 32, 4s 28, 6s 28, SR 48). |
| List row | 56 px, leading 24 icon/logo, title 15/600 + meta 12, trailing value or chevron. Divider between rows, not cards. |

Full specifications in [COMPONENT_INVENTORY.md](COMPONENT_INVENTORY.md).
