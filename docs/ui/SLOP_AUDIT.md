# Krikbuzz: AI-look audit

Sources for the list of tells: [supercharge.design, 60 signs](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design), [Fountain Institute, 7 tells](https://www.thefountaininstitute.com/blog/signs-vibe-coded-ui), [uxdesign.cc, de-slopify](https://uxdesign.cc/how-to-de-slopify-your-designs-4c40c57c1dc9), [Built In](https://builtin.com/articles/ai-design-slop-era), and the stop-slop writing rules ([hardikpandya/stop-slop](https://github.com/hardikpandya/stop-slop)) for every piece of copy.

## Tells found in the app, and the fix

| Tell | Where it was | Fix |
|---|---|---|
| The same destination in two places | Bell in the top bar and Notifications in the sidebar. Sparkle button and Ask Krik in the sidebar. Page name in the top bar and again as the page heading | One entry each. Bell stays, sidebar item goes. Ask lives in the top bar only. Top bar loses the page name |
| Chat as a separate page | Chat in the sidebar and tab bar, away from the match it belongs to | Chat is a tab inside Match centre. `/chat` still works |
| The same scoreboard on two pages | Home had the full live card (badges, win bar, need pill); Match centre had it again, and its board repeated the score a third time | Home lists matches and sends you to them. The full score lives only in Match centre's header; the board shows batters and bowlers |
| Sparkle icon for "AI" | Top bar, sidebar | A text button: "Ask" |
| Count badges that never go down | "9+" on the bell and in the sidebar | A small unread dot |
| Pills on everything | +10 pts, Simulated, Sample, need text, league chips with coloured dots | Plain text where the pill added nothing. Pills kept only for tabs and filters |
| Middle-dot meta strings | "Match 13 · T10 · Venue" on every card | Commas, or a second line |
| Glass blur and gradient washes | Every panel had backdrop blur; live cards, board, podium and tiles had gradients | Flat surfaces. The gold ribbon backdrop stays, because you asked for it |
| Cards inside cards | Top fans and leaderboard rows were boxed rows inside a boxed panel | One panel, rows split by hairlines |
| Decoration with no job | Corner arrow on cards, crown on the podium, rotating hover arrows, dots beside "Batting" | Removed |
| Disclaimers on repeat | "Run-rate model, not AI" under every win bar | Said once, in the bar's label |
| Small grey text | 11 to 13 px labels in light grey | Nothing below 13 px; labels at 14 px and a brighter grey |
| Oversized page titles | 40 px headings on every page | 30 px desktop, 26 px phone |
| Letter-spaced small caps labels | Table heads, "Last 10 balls" | Sentence case, no tracking |
