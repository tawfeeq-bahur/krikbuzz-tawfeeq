# Colour and typography specification

All contrast ratios below were computed from the hex values (WCAG 2.x relative luminance), not estimated.

## 1. Colour tokens

### Surfaces (dark burgundy, flat: no gradients)

| Token | Hex | Use |
|---|---|---|
| `--c-bg` | `#14060C` | Page background |
| `--c-surface` | `#1E0A12` | Cards, sheets, tab bar, header (header gets 92 % opacity + blur) |
| `--c-raised` | `#2A0F1A` | Selected rows, active segment track, input fill, hover on surface |
| `--c-divider` | `#3A1A24` | Hairlines inside cards, table row separators (decorative, no contrast requirement) |
| `--c-border` | `rgba(232,196,119,.16)` | Card outline |
| `--c-control` | `#8C6B55` | Input, checkbox and toggle outlines: **3.93:1** on surface, meets non-text 3:1 |

### Brand and action

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `--c-gold` | `#E8C477` | Primary button fill, active tab, selected chip, key numbers, links | 11.37:1 on surface |
| `--c-gold-hover` | `#F0D08E` | Primary hover | – |
| `--c-gold-pressed` | `#CFA757` | Primary pressed | on-gold text 8.10:1 |
| `--c-on-gold` | `#2A0A12` | Text and icons on gold | **10.95:1** |
| `--c-gold-tint` | `rgba(232,196,119,.12)` | Selected chip/segment background, focus halo | – |
| `--c-cream` | `#F6EBD9` | Reserved for a future light theme and printed/shared score images. **Not used as a surface in the dark app**: light cards on a dark page break the hierarchy and pull the eye away from scores. | – |

### Text

| Token | Hex | On bg / surface / raised |
|---|---|---|
| `--c-text` | `#F6F3EE` | 17.88 / 17.13 / 16.06 |
| `--c-text-2` | `#C9BFBD` | 11.00 / 10.54 / 9.88 |
| `--c-text-3` | `#9C8F8E` | 6.35 / 6.08 / 5.70 |

`--c-text-3` replaces today's `rgba(246,243,238,.5)` (4.65:1 on cards, borderline) with a solid colour that passes on every surface.

### Status

| Token | Hex | Use | Contrast on surface |
|---|---|---|---|
| `--c-live` | `#FF6B70` | Live text, wicket text, error text | 6.85:1 (today's `#E5484D` is **4.31:1, fails**) |
| `--c-live-bg` | `#C4262E` | LIVE pill and wicket chip fill, white text | white on it **5.73:1** (today 3.91:1, fails) |
| `--c-success` | `#4CC38A` | Points won, "Correct", connected dot | 8.56:1 |
| `--c-warning` | `#F5B849` | Reconnecting, quota low, locking soon | 10.69:1 |
| `--c-info` | `--c-text-2` | Neutral notices | – |

Status is never shown by colour alone: every status colour comes with an icon or a word ("LIVE", "W", "Reconnecting").

### Ball chips

| Outcome | Fill | Text |
|---|---|---|
| Dot | `--c-raised` | `--c-text-3` "•" |
| 1–3 runs | `--c-raised` | `--c-text` |
| Four | `--c-gold-tint` with 1 px `--c-gold` | `--c-gold` "4" |
| Six | `--c-gold` | `--c-on-gold` "6" |
| Wicket | `--c-live-bg` | `#FFFFFF` "W" |
| Wide / no-ball | `--c-raised` | `--c-text-2` "wd" / "nb" |

### Removed

- Purple: none anywhere (confirmed in the current CSS).
- All decorative gradients except the primary button (a 6 % vertical sheen is allowed there).
- Glows and coloured shadows on cards.

## 2. Typography

**One family: Inter** (variable, Latin subset only, self-hosted via `@fontsource-variable/inter`). It is the font used by many sports and streaming apps for its compact figures, tabular numbers and good legibility at 11–14 px. Bricolage Grotesque and Playfair Display are removed (about 90 KB).

Numbers that change or line up (scores, overs, tables, points, percentages, timers) always use `font-variant-numeric: tabular-nums` so digits do not shift as the score ticks.

### Type scale (7 steps)

| Token | Size / line height | Weight | Tracking | Use |
|---|---|---|---|---|
| `--t-caption` | 11 / 14 | 600 | +0.04em, uppercase | Section labels ("BATTING", "THIS OVER"), table headers, tab labels (no uppercase on tabs) |
| `--t-meta` | 12 / 16 | 500 | 0 | Overs in brackets, venue, timestamps, helper text |
| `--t-body` | 14 / 20 | 400 (500 for names) | 0 | Default text, list rows, chat, table cells |
| `--t-title-sm` | 15 / 20 | 600 | -0.01em | Card titles, team names in rows |
| `--t-section` | 17 / 22 | 700 | -0.01em | Section headings on a page |
| `--t-page` | 22 / 28 | 700 | -0.02em | Page title (one per screen) |
| `--t-score` | 22 / 26 (mobile), 26 / 30 (≥ 1024) | 700 tabular | -0.02em | Team score in the score card only |

Rules:

- **Minimum rendered size is 11 px.** This removes today's 8.5, 9, 10 and 10.5 px text.
- Two weights do most of the work: 400 and 600. 700 for headings and scores. No 800 or 900 (today 900 appears on the scorecard).
- Headline numbers (score, points) are the largest thing on a card. A label never outweighs its number.
- Line length for prose (answers, summaries): max 64 characters.

### Mapping from today

| Today | Becomes |
|---|---|
| 10, 10.5, 11, 11.25 px | `--t-caption` 11 |
| 11.5, 12, 12.5 px | `--t-meta` 12 |
| 13, 13.5, 14, 14.5 px | `--t-body` 14 |
| 15, 15.5, 16 px | `--t-title-sm` 15 |
| 16.5, 17, 18 px | `--t-section` 17 |
| 20, 21, 22 px | `--t-page` / `--t-score` 22 |
| 24–42 px | removed (only the 404 and old pages use them) |
