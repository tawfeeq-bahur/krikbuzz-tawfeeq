// Normalised innings for the demo scorecard and CricketData.org scorecards.
export function demoInnings(card, teamName) {
  return (card?.innings || []).map((inn) => ({
    key: `d${inn.number}`,
    team: teamName(inn.battingTeam),
    short: inn.battingTeam,
    total: { runs: inn.runs, wickets: inn.wickets, overs: inn.overs },
    batting: inn.batting.map((b) => ({ name: b.name, how: b.out || (inn.complete ? 'not out' : 'batting'), runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, sr: b.strikeRate, atCrease: !inn.complete && (inn.striker === b.name || inn.nonStriker === b.name), striker: !inn.complete && inn.striker === b.name })),
    bowling: inn.bowling.map((b) => ({ name: b.name, overs: b.overs, maidens: null, runs: b.runs, wickets: b.wickets, economy: b.economy })),
    extras: { total: inn.extras?.total ?? 0, text: `wd ${inn.extras?.wides ?? 0}, nb ${inn.extras?.noballs ?? 0}` },
    fow: inn.fallOfWickets || [],
    partnership: inn.complete ? null : inn.partnership,
    overRuns: inn.overRuns || [],
    current: !inn.complete,
  }));
}
export function realInnings(sc, teams) {
  return (sc?.innings || []).map((inn, i) => {
    const e = inn.extras || null;
    const total = e ? (e.r ?? e.total ?? Object.values(e).filter((x) => typeof x === 'number').reduce((a, b) => a + b, 0)) : null;
    const text = e ? Object.entries(e).filter(([k, val]) => k !== 'r' && k !== 'total' && typeof val === 'number').map(([k, val]) => `${k} ${val}`).join(', ') : '';
    const t = teams.find((x) => x.name.toLowerCase() === String(inn.team || '').toLowerCase());
    return {
      key: `r${i}`,
      team: inn.team,
      short: t?.short || inn.team,
      total: inn.total,
      batting: inn.batting.map((b) => ({ ...b, how: b.dismissal, atCrease: /not out|batting/i.test(b.dismissal || '') && i === sc.innings.length - 1, striker: false })),
      bowling: inn.bowling,
      extras: total !== null ? { total, text } : null,
      fow: [],
      partnership: null,
      overRuns: [],
    };
  });
}

