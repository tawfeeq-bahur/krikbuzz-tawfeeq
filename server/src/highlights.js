// Picks the moments worth replaying from a match's balls. Pure function, easy to test.
const MAX = 14;

/** Rough chance of the chasing side winning, from the score alone. */
function chaseChance(need, ballsLeft, wicketsLeft) {
  if (need <= 0) return 1;
  if (!ballsLeft || !wicketsLeft) return 0;
  const likely = ballsLeft * 1.35 * (wicketsLeft / 10) ** 0.45;
  return 1 / (1 + Math.exp((need - likely) / (3 + ballsLeft * 0.12)));
}

// Only what the replay needs, so a stored match stays small.
const slim = (b) => ({
  matchId: b.matchId, cycle: b.cycle, innings: b.innings, seq: b.seq, over: b.over, label: b.label,
  battingTeam: b.battingTeam, batter: b.batter, bowler: b.bowler, runs: b.runs, totalRuns: b.totalRuns, extraType: b.extraType,
  isWicket: b.isWicket, wicketKind: b.wicketKind, dismissed: b.dismissed, fielder: b.fielder, isFour: b.isFour, isSix: b.isSix,
  score: { runs: b.score.runs, wickets: b.score.wickets, overs: b.score.overs },
});

export function pickHighlights(balls, oversPerInnings, max = MAX) {
  const runs = new Map(); // `${innings}:${batter}` -> runs so far
  let chance = null;
  let swing = null;
  const out = [];
  for (const b of balls) {
    const key = `${b.innings}:${b.batter}`;
    const before = runs.get(key) || 0;
    const after = before + (b.runs || 0);
    runs.set(key, after);
    let weight = 0; let kind = null; let title = '';
    if (b.isSix) { kind = 'six'; weight = 2; title = `${b.batter} hits a six`; }
    if (b.isWicket) {
      kind = 'wicket'; weight = 3 + (after >= 30 ? 2 : 0);
      title = after >= 30 ? `${b.dismissed} is out for ${after}` : `${b.dismissed} is out`;
    }
    for (const mark of [50, 100]) {
      if (before < mark && after >= mark) { kind = 'milestone'; weight = mark === 100 ? 9 : 5; title = `${mark} up for ${b.batter}`; }
    }
    if (weight && b.over >= oversPerInnings - 3) weight += 1;
    if (b.innings === 2 && b.score.target) {
      const now = chaseChance(b.score.target - b.score.runs, oversPerInnings * 6 - b.score.legalBalls, 10 - b.score.wickets);
      if (chance !== null && !b.endOfMatch && (b.isWicket || b.runs >= 4) && Math.abs(now - chance) > Math.abs(swing?.by || 0.08)) swing = { seq: b.seq, by: now - chance };
      chance = now;
    }
    if (b.endOfMatch) { kind = 'result'; weight = 10; title = b.result || 'Match over'; }
    if (weight) out.push({ kind, weight, title, ball: slim(b) });
  }
  const turn = swing && out.find((x) => x.ball.seq === swing.seq);
  if (turn && turn.kind !== 'result') { turn.turning = true; turn.weight = 8; }
  return out.sort((a, b) => b.weight - a.weight || b.ball.seq - a.ball.seq).slice(0, max)
    .sort((a, b) => a.ball.seq - b.ball.seq).map(({ weight, ...x }) => x);
}
