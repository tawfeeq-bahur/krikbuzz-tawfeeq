// Season numbers for the simulator, built only from finished simulator matches
// (the `results` table). Pure functions: no I/O, so they are easy to test.

/** Compact record of a finished match, saved once when its last ball is bowled. */
export function resultRecord(meta, state) {
  const [i1, i2] = state.innings;
  let winner = null;
  if (i2 && i2.target !== null && i2.runs >= i2.target) winner = i2.batting;
  else if (i2 && i2.runs !== i1.runs) winner = i1.batting;
  return {
    league: meta.title,
    venue: meta.venue,
    oversPerInnings: state.oversPerInnings,
    result: state.result,
    winner,
    innings: state.innings.map((inn) => ({
      batting: inn.batting,
      bowling: inn.bowling,
      runs: inn.runs,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      fours: inn.fours,
      sixes: inn.sixes,
      extras: { ...inn.extras },
      fow: inn.fallOfWickets,
      overRuns: inn.overRuns.map((r) => r ?? 0),
      bat: inn.battingOrder.map((n) => { const b = inn.batters[n]; return [b.name, b.runs, b.balls, b.fours, b.sixes, b.out ? 1 : 0, b.out || '']; }),
      bowl: inn.bowlingOrder.map((n) => { const b = inn.bowlers[n]; return [b.name, b.legalBalls, b.runs, b.wickets, b.dots]; }),
    })),
  };
}

const overs = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;
const rate = (runs, balls) => (balls ? Math.round((runs * 600) / balls) / 100 : 0);

/**
 * fixtures: [{ id, title, venue, teamA, teamB, oversPerInnings }]
 * teams: TEAMS map from the engine
 * results: rows from store.results(), newest first
 */
export function buildStats({ fixtures, teams, results }) {
  const teamRows = new Map();
  const fixtureOf = new Map();
  for (const f of fixtures) {
    for (const code of [f.teamA, f.teamB]) {
      const t = teams[code];
      fixtureOf.set(code, f);
      teamRows.set(code, {
        code, name: t.name, short: t.short, color: t.color, img: t.img, league: f.title, venue: f.venue, fixture: f.id,
        opponent: code === f.teamA ? f.teamB : f.teamA, players: t.players,
        played: 0, won: 0, lost: 0, tied: 0, points: 0, runsFor: 0, ballsFor: 0, runsAgainst: 0, ballsAgainst: 0,
        form: [], highest: null, lowest: null, games: [],
      });
    }
  }
  const players = new Map();
  const player = (name, team) => {
    if (!players.has(name)) {
      players.set(name, {
        name, team, matches: new Set(),
        bat: { inns: 0, runs: 0, balls: 0, fours: 0, sixes: 0, outs: 0, best: null, fifties: 0, thirties: 0 },
        bowl: { inns: 0, balls: 0, runs: 0, wickets: 0, dots: 0, best: null },
      });
    }
    return players.get(name);
  };
  const rec = {
    highestTotal: null, lowestTotal: null, biggestRunsWin: null, biggestChase: null,
    bestInnings: null, bestBowling: null, mostSixes: null, bestOver: null,
  };
  const better = (cur, cand, key) => (!cur || key(cand) > key(cur) ? cand : cur);

  // oldest first, so "form" ends with the latest match
  const ordered = [...results].sort((a, b) => a.ts - b.ts);
  for (const r of ordered) {
    const tag = { matchId: r.matchId, cycle: r.cycle, league: r.league, ts: r.ts };
    const [a, b] = r.innings;
    if (!a || !b) continue;
    const full = r.oversPerInnings * 6;
    for (const side of [a.batting, b.batting]) for (const n of teams[side]?.players || []) player(n, side).matches.add(`${r.matchId}:${r.cycle}`);
    for (const [inn, opp] of [[a, b], [b, a]]) {
      const t = teamRows.get(inn.batting);
      if (!t) continue;
      t.played += 1;
      t.runsFor += inn.runs;
      // Net run rate counts an all-out side as having faced its full overs.
      t.ballsFor += inn.wickets >= 10 ? full : inn.legalBalls;
      t.runsAgainst += opp.runs;
      t.ballsAgainst += opp.wickets >= 10 ? full : opp.legalBalls;
      const res = r.winner === null ? 'T' : r.winner === inn.batting ? 'W' : 'L';
      if (res === 'W') { t.won += 1; t.points += 2; } else if (res === 'L') t.lost += 1; else { t.tied += 1; t.points += 1; }
      t.form.push(res);
      t.games.push({ runs: inn.runs, wickets: inn.wickets, overs: overs(inn.legalBalls), vs: opp.batting, res, cycle: r.cycle, ts: r.ts, result: r.result });
      const score = { runs: inn.runs, wickets: inn.wickets, overs: overs(inn.legalBalls), vs: opp.batting, ...tag };
      t.highest = better(t.highest, score, (x) => x.runs);
      t.lowest = !t.lowest || inn.runs < t.lowest.runs ? score : t.lowest;
      rec.highestTotal = better(rec.highestTotal, { team: inn.batting, ...score }, (x) => x.runs);
      if (inn.legalBalls >= full || inn.wickets >= 10) rec.lowestTotal = !rec.lowestTotal || inn.runs < rec.lowestTotal.runs ? { team: inn.batting, ...score } : rec.lowestTotal;
      rec.mostSixes = better(rec.mostSixes, { team: inn.batting, sixes: inn.sixes, ...score }, (x) => x.sixes);
      inn.overRuns.forEach((runs, o) => { rec.bestOver = better(rec.bestOver, { team: inn.batting, runs, over: o + 1, vs: opp.batting, ...tag }, (x) => x.runs); });

      for (const [name, runs, balls, fours, sixes, out] of inn.bat) {
        const p = player(name, inn.batting);
        p.matches.add(`${r.matchId}:${r.cycle}`);
        if (!balls && !out) continue;
        const s = p.bat;
        s.inns += 1; s.runs += runs; s.balls += balls; s.fours += fours; s.sixes += sixes; s.outs += out;
        if (runs >= 50) s.fifties += 1; else if (runs >= 30) s.thirties += 1;
        const knock = { runs, balls, out: !!out, vs: inn.bowling, ...tag };
        s.best = !s.best || runs > s.best.runs || (runs === s.best.runs && !out && s.best.out) ? knock : s.best;
        rec.bestInnings = better(rec.bestInnings, { name, team: inn.batting, ...knock }, (x) => x.runs * 1000 - x.balls);
      }
      for (const [name, balls, runs, wickets, dots] of inn.bowl) {
        const p = player(name, inn.bowling);
        p.matches.add(`${r.matchId}:${r.cycle}`);
        const s = p.bowl;
        s.inns += 1; s.balls += balls; s.runs += runs; s.wickets += wickets; s.dots += dots;
        const fig = { wickets, runs, overs: overs(balls), vs: inn.batting, ...tag };
        const key = (x) => x.wickets * 1000 - x.runs;
        s.best = better(s.best, fig, key);
        rec.bestBowling = better(rec.bestBowling, { name, team: inn.bowling, ...fig }, key);
      }
    }
    if (r.winner && r.winner === a.batting) rec.biggestRunsWin = better(rec.biggestRunsWin, { team: a.batting, vs: b.batting, margin: a.runs - b.runs, result: r.result, ...tag }, (x) => x.margin);
    if (r.winner && r.winner === b.batting) rec.biggestChase = better(rec.biggestChase, { team: b.batting, vs: a.batting, target: a.runs + 1, runs: b.runs, wickets: b.wickets, overs: overs(b.legalBalls), ...tag }, (x) => x.target);
  }

  const teamList = [...teamRows.values()].map(({ players: squad, ...t }) => ({
    ...t,
    squad,
    nrr: t.ballsFor && t.ballsAgainst ? Math.round((rate(t.runsFor, t.ballsFor) - rate(t.runsAgainst, t.ballsAgainst)) * 1000) / 1000 : 0,
    form: t.form.slice(-5),
    games: t.games.slice(-12),
  }));
  const leagues = [...new Set(fixtures.map((f) => f.title))].map((name) => ({
    name,
    table: teamList.filter((t) => t.league === name).sort((x, y) => y.points - x.points || y.nrr - x.nrr || y.won - x.won || x.name.localeCompare(y.name)),
  }));
  const playerList = [...players.values()].map((p) => ({
    name: p.name, team: p.team, matches: p.matches.size,
    bat: { ...p.bat, avg: p.bat.outs ? Math.round((p.bat.runs * 100) / p.bat.outs) / 100 : null, sr: p.bat.balls ? Math.round((p.bat.runs * 10000) / p.bat.balls) / 100 : 0 },
    bowl: { ...p.bowl, overs: overs(p.bowl.balls), econ: rate(p.bowl.runs, p.bowl.balls), avg: p.bowl.wickets ? Math.round((p.bowl.runs * 100) / p.bowl.wickets) / 100 : null },
  }));
  const recent = [...results].sort((x, y) => y.ts - x.ts).slice(0, 120).map((r) => ({
    matchId: r.matchId, cycle: r.cycle, league: r.league, venue: r.venue, ts: r.ts, result: r.result, winner: r.winner,
    innings: r.innings.map((i) => ({ team: i.batting, runs: i.runs, wickets: i.wickets, overs: overs(i.legalBalls) })),
  }));
  return {
    matches: results.length,
    since: ordered.length ? ordered[0].ts : null,
    leagues,
    teams: teamList,
    players: playerList,
    records: rec,
    recent,
  };
}
