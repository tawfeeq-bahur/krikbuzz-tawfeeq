# Krikbuzz v4: colour, brand, pages and charts

## Why the app still looks AI-made

Two lists of AI tells ([pixelslop's pattern catalog](https://cdn.jsdelivr.net/npm/pixelslop@0.3.8/dist/skill/resources/ai-slop-patterns.md), [supercharge.design](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design)) both name the look we have now:

- A near-black background with a saturated glow behind it. Our gold ribbon is exactly that, and the catalog ranks it as one of the strongest tells.
- Gold used for everything (actions, highlights, selected tabs, numbers), so no colour means one thing.
- Generic avatar initials and coin-style crests standing in for real identity.

## Colour rules (all three directions)

1. One job per colour. Team colours appear only in data (bars, lines, team rows). The accent appears only on actions you can take. Red appears only on LIVE and wickets.
2. No pure black or pure white. Backgrounds are tinted.
3. No glow, no gradient, no blur. Depth comes from two or three surface steps.
4. Text contrast at least 4.5:1, including secondary text.
5. Team A and B colours stay apart for colour-blind fans (blue against orange).

Directions, shown in `docs/ui/mockups/v4-*.png`:

- **A. Floodlit pitch:** night-outfield green, ball red for actions, pitch tan for highlights, faint mowing stripes.
- **B. Scorebook:** light paper, navy ink, signal orange for actions. The most different from AI defaults.
- **C. Graphite broadcast:** today's look made honest: graphite instead of black, flat gold, no ribbon.

## Brand

- A new mark: a cricket ball with its seam, in the accent colour, next to a lowercase "krikbuzz" wordmark.
- The "Sim" badge goes. The sidebar says what you are watching in plain words ("Simulator, fictional teams").

## Pages

| Page | What it does | Data |
|---|---|---|
| Home | Live match tiles, your next call, upcoming | Existing |
| Match centre | Live, Scorecard, Overs, Charts, Commentary, Chat, Info | Existing |
| Match centre: Players tab (new) | One card per batter and bowler in this match: runs by ball, dot and boundary share, spell by over | Existing balls and scorecard |
| Predict | Your call plus the crowd's split for this over, then crowd against what happened | Existing: the server already sends pick counts |
| You (Profile + Statistics merged) | Points, accuracy trend, call history | Existing |
| Players (new) | Top run scorers and wicket takers across the simulator leagues | Needs one new read-only API route: your approval first |
| Standings (new) | League tables from simulator results | Needs the server to keep results: your approval first |

## Charts to add (from real match data only)

- Run rate against required rate, per over, with the gap labelled.
- Phases: runs and wickets by overs 1-2, 3-4 and 5 (each team side by side).
- Bowler spells: a grid of bowler by over, cell shows runs and wickets.
- Batter scatter: runs against balls, bubble size is boundaries.
- Partnership ladder: each stand as a bar, split by the two batters.
- Fall of wickets marked on the worm.
- Crowd against result: how fans split their calls for each over, next to the runs that came.
- Dot-ball pressure: run of dot balls per over as a strip.
