# Accessibility audit (WCAG 2.2 AA)

Method: measured in the browser at 375–1440 px; contrast computed from hex values; code searched for ARIA, focus and motion handling.

## 1. What already works

| Item | Evidence |
|---|---|
| Skip link "Skip to content" | `App.jsx:173` |
| Screen-reader announcements for wickets, boundaries, over ends | `aria-live` region in `App.jsx:174`; toasts are `role=status` |
| Tabs use `role="tab"` with `aria-selected` | 6 occurrences |
| All `<img>` have `alt` | none missing |
| Decorative icons `aria-hidden` | consistent in new components |
| Sign-in dialog traps focus and focuses the first field | `AuthDialog.jsx:22-29` |
| Ball chips have spoken labels ("Four runs", "Wicket") | `ballAria` in `ui.jsx` |
| No horizontal overflow at 375–1440 px (reflow, 1.4.10) | measured on all main routes |
| Main text contrast | 17.1:1 (text), 8.3:1 (secondary), 10.1:1 (gold) |

## 2. Failures and risks

| # | WCAG | Level | Finding | Measured | Fix |
|---|---|---|---|---|---|
| A1 | 1.4.3 Contrast | AA | White text on the red LIVE pill | **3.91:1** at 10.5 px | `--c-live-bg #C4262E` → 5.73:1 |
| A2 | 1.4.3 | AA | Red text (wicket, errors) on cards | **4.31:1** | `--c-live #FF6B70` → 6.85:1 |
| A3 | 1.4.3 | AA (borderline) | Tertiary text `rgba(…,.5)` on cards | 4.65:1, drops below 4.5 on lighter gradient stops | Solid `#9C8F8E` → ≥ 5.7:1 on every surface |
| A4 | 2.5.8 Target size (minimum) | AA | "View All" 69×19, "Refresh" 67×19, Matches search input 22 px tall | measured | 44 px hit areas (padding or `::after`) |
| A5 | 1.4.4 / readability | AA risk | Text at 9, 10, 10.5 px (team code "WI", badge count, tab labels, "Live" status) | measured | 11 px minimum |
| A6 | 2.3.3 / 2.2.2 Motion | AA (2.2.2) | `prefers-reduced-motion` handled only in `styles.css`; the pulsing live dot (`kpulse`, infinite) in `k.css` and new animations ignore it | code | Global reduced-motion rule in the token file; the live dot stops pulsing |
| A7 | 4.1.3 Status messages | AA | The announcement region is `aria-live="assertive"` and speaks every four, six and over end, even when the user turned those notifications off (Live mode is correctly silent) | `App.jsx:121-127` | `polite`; follow the same notification preferences |
| A8 | 2.4.7 / 2.4.11 Focus visible / not obscured | AA | Focus ring appears on tap (cosmetic issue reported by the user) and may be hidden under the sticky tab bar and FAB near the bottom of a page | screenshots | `:focus-visible` only; `scroll-padding-bottom` = tab bar + FAB |
| A9 | 1.4.11 Non-text contrast | AA | Toggle and input outlines use `rgba(232,196,119,.13–.28)` | about 1.3–1.9:1 | `--c-control #8C6B55` → 3.93:1 |
| A10 | 1.3.1 Info and relationships | A | Scorecard tables: check that real `<table>`, `<th scope>` are used (they are in the new scorecard); innings tabs need `aria-controls` | code | Add `aria-controls` / `tabpanel` |
| A11 | 3.3.1 Error identification | A (passes, improvable) | Sign-in errors are announced (`role="alert"`) but not tied to the field at fault | `AuthDialog.jsx:67` | Add `aria-invalid` + `aria-describedby` on the field |
| A12 | 2.4.6 Headings | AA | Two heading styles; some sections use styled `div`s instead of `h2` | old pages | One `PageTitle` (h1) and `SectionHeader` (h2) |

## 3. Checklist for every UI change

- [ ] Contrast ≥ 4.5:1 for text, ≥ 3:1 for controls and focus indicators (use the token table).
- [ ] Every target ≥ 24×24, aim for 44×44.
- [ ] Keyboard: Tab order follows reading order; Esc closes sheets; focus returns to the opener.
- [ ] Screen reader: buttons have names; status changes announced politely; scores read as "India 182 for 5 in 20 overs".
- [ ] Reduced motion: nothing moves.
- [ ] 200 % zoom at 1280 px: no loss of content.
- [ ] Colour is never the only signal (LIVE has text, wicket chip has "W").
