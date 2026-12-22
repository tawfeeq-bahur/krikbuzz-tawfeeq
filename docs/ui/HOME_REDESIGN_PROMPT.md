# Home page redesign: the brief

Written as a prompt for an implementing agent. Scope is the Home match centre (`web/src/pages/Home.jsx`, `components/match.jsx`, `components/charts.jsx`, `app.css`). Brand palette (burgundy surface, gold for "act" and "you") and the existing tokens stay. Everything else is open.

## What is wrong today

### A. Generic "AI dashboard" patterns to remove

1. **A greeting.** "Good evening, Deepak" plus a tagline ("The simulator bowls a ball every few seconds", "Live scores from around the world"). A scoreboard does not say hello.
2. **Caption under every chart.** "Drawn from the ball-by-ball scorecard. Hover or tap for exact numbers.", "Bar length is runs; strike rate on the right", "Dots are wickets; bar is runs per over". The chart should be readable without a paragraph.
3. **Disclaimers on the page body.** "Run-rate model, not AI", "AI answers only from match data", "Ball-by-ball commentary is not in the free feed". Honesty stays, but as a small tooltip or a one-word source chip, not sentences.
4. **Nine equal cards.** Run race, runs per over, top scorers (x2), bowling (x2), run sources, dismissals, partnerships all have the same size, border and heading style, so nothing leads.
5. **Same-looking everything.** Every block is a burgundy rounded rectangle with a bold title and a grey subtitle.
6. **Decoration with no meaning.** Gold swooshes in the hero corners, glow shadows, serif display headings on a data screen.
7. **Pill soup.** Run rate / Required / Overs / Win estimate as four identical chips; a "Simulated" pill next to a "Live" pill next to a "DEMO" pill.
8. **Placeholder-feeling widgets.** "Top fans" with one row, bucket buttons that are really a link, "1 watching".

### B. Cricket clarity problems

1. **You cannot tell who is batting and who is bowling.** The only cue is a 7px gold dot next to the batting team's name.
2. **Colour is tied to innings order, not to teams.** Gold = first innings, teal = second. Next match the same team has a different colour.
3. **Confusing chart titles.** "Bowling to CHN" means MUM's bowlers; "Top scorers, CHN" sits next to it. A fan has to translate.
4. **Batters and their bowlers are split into separate cards** far apart on the page.
5. **No chart is the hero.** The run race (the one chart that tells the story of a chase) is the same size as dismissal types.
6. **Real matches show no visual at all** when only the list score is known.

## What to build

### 1. Team identity
- One colour per team, used everywhere: logo ring, score underline, chart series, bars, role chips. Demo teams carry `color`; real teams get a stable colour hashed from the team name, and the two teams of a match must never share a colour.
- Colour is never the only cue. Role is also written ("Batting", "Bowling") and shown as a filled vs hollow marker.

### 2. Hero scoreboard
- Two team panels, each with logo, name, **its own score**, overs and a role tag.
- **Batting panel is lit**: team-colour top edge, full-brightness score, "Batting" tag with a filled marker.
- **Bowling panel recedes**: dimmer, smaller score, "Bowling" tag with a hollow marker.
- In a chase the centre strip is the chase itself: "Need 22 from 19" in large type over a progress bar in the batting team's colour, with the target marked at the end of the bar.
- First innings: show run rate and projected total instead of a chase bar.
- Remove the corner swooshes from the hero.

### 3. The crease strip
- Batters on the left under "MUM batting" with a team-colour edge; the bowler on the right under "CHN bowling" with the other team's edge; this over in the middle. Same layout, now unmistakable.

### 4. Page hierarchy (top to bottom)
1. Hero scoreboard (full width).
2. **Run race** (the lead chart, wide) beside the chase tracker (runs needed ring, run rate vs required, wickets in hand).
3. **Innings card, batting vs bowling side by side**: left half is the batting team (top scorers with bars), right half is the bowling team (wickets and economy). One card, one title, so a fan reads "MUM batted, CHN bowled" in one glance. A second card for the earlier innings.
4. Runs per over (wide).
5. "More breakdowns" collapsed: where the runs came from, partnerships, how wickets fell.
6. Predict the next over and top fans.

### 5. Copy
- No greeting, no taglines, no "Drawn from...", no "Hover or tap...". Chart subtitles only when they carry data ("Chasing 36", "Target 36").
- Sources and the "run-rate model, not AI" note live in a tooltip on the win-estimate chip and in the accessible label.

### 6. Charts
- Series colours are team colours. Legend items are team short codes.
- Wickets stay rose dots on every chart.
- Every chart keeps its screen-reader data table and keyboard-reachable tooltips.

## Constraints
- Do not change data contracts or the server.
- Keep keyboard focus, `aria-live` announcements, reduced motion and mobile layouts working (360px wide must have no horizontal scroll).
- No new dependencies.
- Every colour pair on text must keep at least 4.5:1 contrast on the burgundy surface; team colours are for fills, edges and bars, not body text.

## Done when
A fan who glances for two seconds can say: which team is batting, what they need, who is bowling, and whether the chase is on track, without reading a single sentence of helper text.
