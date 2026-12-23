// One "match view" for both sources, so every screen renders the same way:
//  - a real match from CricketData.org (list row + optional full scorecard)
//  - the simulated demo match (live state + scorecard + recent balls)
// Plus a transparent, rule-based win estimate from run rate and wickets. It is labelled
// as an estimate everywhere it appears; the server's "Ask the match" never states it as fact.

export const FORMAT_OVERS = { T20: 20, T20I: 20, ODI: 50, T10: 10, ODM: 50, LIST: 50 };
const PAR = { 5: 48, 10: 100, 20: 165, 50: 280 };

const ballsOf = (overs) => {
  if (overs === null || overs === undefined || overs === '') return 0;
  const [o, b = '0'] = String(overs).split('.');
  return Number(o) * 6 + Number(b);
};
const rr = (runs, balls) => (balls > 0 ? Math.round((runs * 600) / balls) / 100 : 0);
export const oversText = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

function line({ batting, target, runs, balls, limitBalls, state, status }) {
  if (state === 'result') return status || 'Match over';
  if (state === 'upcoming') return status || 'Match yet to start';
  if (target && limitBalls) {
    const need = Math.max(0, target - runs);
    const left = Math.max(0, limitBalls - balls);
    return need === 0 ? `${batting.short || batting.name} have reached the target` : `${batting.short || batting.name} need ${need} run${need === 1 ? '' : 's'} from ${left} ball${left === 1 ? '' : 's'}`;
  }
  return `${batting.short || batting.name} batting`;
}

/** Real match: list row `m`, optional normalised scorecard `sc`. */
export function realView(m, sc = null) {
  if (!m) return null;
  const limitOvers = FORMAT_OVERS[m.format] || null;
  const teams = m.teams.map((t) => {
    const inns = (m.score || []).filter((s) => (s.team || '').toLowerCase() === t.name.toLowerCase());
    const last = inns[inns.length - 1];
    return { name: t.name, short: t.short, img: t.img, innings: inns, score: last ? { runs: last.runs, wickets: last.wickets, overs: last.overs } : null };
  });
  const order = (m.score || []).map((s) => teams.findIndex((t) => t.name.toLowerCase() === (s.team || '').toLowerCase()));
  const batIdx = m.state === 'live' && order.length ? order[order.length - 1] : -1;
  const bat = batIdx >= 0 ? teams[batIdx] : null;
  const cur = bat?.score;
  const limitBalls = limitOvers ? limitOvers * 6 : null;
  const curBalls = cur ? ballsOf(cur.overs) : 0;
  // Limited-overs chase: target = first innings + 1.
  const first = limitOvers && (m.score || []).length >= 2 ? m.score[0] : null;
  const target = first && batIdx >= 0 && order.length === 2 && order[1] === batIdx ? first.runs + 1 : null;

  const lastInn = sc?.innings?.[sc.innings.length - 1];
  const atCrease = m.state === 'live' && lastInn ? lastInn.batting.filter((b) => /not out|batting/i.test(b.dismissal || '')).slice(0, 2) : [];
  const bowlers = lastInn ? [...lastInn.bowling].sort((a, b) => (b.wickets ?? 0) - (a.wickets ?? 0) || (a.economy ?? 99) - (b.economy ?? 99)) : [];

  return {
    kind: 'real',
    id: m.id,
    chatId: `real-${m.id}`,
    name: m.name,
    series: m.series || m.name,
    format: m.format || '',
    venue: m.venue || '',
    startsAt: m.startsAt,
    state: m.state,
    status: m.status,
    teams,
    batIdx,
    runs: cur?.runs ?? null,
    wickets: cur?.wickets ?? null,
    overs: cur ? String(cur.overs ?? '') : null,
    balls: curBalls,
    limitBalls,
    crr: cur ? rr(cur.runs ?? 0, curBalls) : null,
    target,
    rrr: target && limitBalls && limitBalls > curBalls ? rr(Math.max(0, target - (cur?.runs ?? 0)), limitBalls - curBalls) : null,
    line: bat ? line({ batting: bat, target, runs: cur?.runs ?? 0, balls: curBalls, limitBalls, state: m.state, status: m.status }) : (m.status || ''),
    batters: atCrease.map((b) => ({ name: b.name, runs: b.runs, balls: b.balls, striker: false })),
    bowler: (() => {
      // The feed does not name the current bowler. A bowler part-way through an over
      // (e.g. 3.2) must be the one bowling; otherwise show the best figures, labelled so.
      const midOver = m.state === 'live' && lastInn ? lastInn.bowling.find((b) => { const o = Number(b.overs); return o && Math.round((o % 1) * 10) > 0; }) : null;
      const b = midOver || bowlers[0];
      return b ? { name: b.name, wickets: b.wickets, runs: b.runs, overs: b.overs, economy: b.economy, label: midOver ? 'Bowling' : 'Best bowler' } : null;
    })(),
    thisOver: null,
    asOf: cur ? `${cur.overs} overs` : null,
  };
}

/** Demo match from useMatch() state. */
export function demoView(m) {
  if (!m?.match || !m.live) return null;
  const teamsBy = Object.fromEntries(m.match.teams.map((t) => [t.code, t]));
  const live = m.live;
  const card = m.scorecard;
  const order = [live.innings[0]?.battingTeam || m.match.teams[0].code, live.innings[0]?.bowlingTeam || m.match.teams[1].code];
  const cur = live.innings[live.current - 1];
  const limitBalls = (live.oversPerInnings || 5) * 6;
  const teams = order.map((code) => {
    const t = teamsBy[code] || { code, name: code, short: code };
    const inn = live.innings.find((i) => i.battingTeam === code);
    return { name: t.name, short: t.code, code, color: t.color, img: t.img, innings: inn ? [inn] : [], score: inn && (inn.legalBalls > 0 || inn.complete || inn.number === live.current) ? { runs: inn.runs, wickets: inn.wickets, overs: inn.overs } : null };
  });
  const batIdx = live.status === 'complete' || !cur ? -1 : order.indexOf(cur.battingTeam);
  const bat = batIdx >= 0 ? teams[batIdx] : null;
  const state = live.status === 'complete' ? 'result' : 'live';
  const lastBall = m.balls[m.balls.length - 1];
  let thisOver = null;
  if (lastBall && cur) {
    const overNo = lastBall.innings === cur.number ? (lastBall.endOfOver ? lastBall.over : lastBall.over) : null;
    if (overNo !== null) thisOver = m.balls.filter((b) => b.cycle === live.cycle && b.innings === cur.number && b.over === overNo);
  }
  const cr = live.crease;
  return {
    kind: 'demo',
    id: m.match.id,
    chatId: m.match.id,
    name: `${teams[0].name} vs ${teams[1].name}`,
    series: `${m.match.title || 'Krikbuzz Blitz League'}, match ${live.cycle}`,
    league: m.match.title || 'Krikbuzz Blitz League',
    matchNo: live.cycle,
    format: `T${live.oversPerInnings}`,
    venue: m.match.venue || '',
    startsAt: null,
    state,
    status: live.result || '',
    teams,
    batIdx,
    runs: cur?.runs ?? null,
    wickets: cur?.wickets ?? null,
    overs: cur?.overs ?? null,
    balls: cur?.legalBalls ?? 0,
    limitBalls,
    crr: cur ? cur.runRate : null,
    target: cur?.target ?? null,
    rrr: cur?.requiredRunRate ?? null,
    line: state === 'result' ? (live.result || 'Match over') : bat ? line({ batting: bat, target: cur?.target, runs: cur.runs, balls: cur.legalBalls, limitBalls, state, status: '' }) : '',
    batters: cr ? [cr.striker, cr.nonStriker].filter(Boolean).map((b, i) => ({ name: b.name, runs: b.runs, balls: b.balls, striker: i === 0 })) : [],
    bowler: cr?.bowler ? { ...cr.bowler, label: 'Bowling' } : null,
    thisOver,
    asOf: cur ? `${cur.overs} overs` : null,
    card,
  };
}

/** One row of the simulator's match list (GET /api/matches). */
export function demoRow(info) {
  const batting = info.score.battingTeam;
  const order = [info.innings[0].battingTeam, info.teams.find((t) => t.code !== info.innings[0].battingTeam).code];
  const teams = order.map((code) => {
    const t = info.teams.find((x) => x.code === code);
    const inn = info.innings.find((i) => i.battingTeam === code);
    return { name: t.name, short: code, code, color: t.color, img: t.img, innings: inn ? [inn] : [], score: inn ? { runs: inn.runs, wickets: inn.wickets, overs: inn.overs } : null };
  });
  const state = info.result ? 'result' : 'live';
  const batIdx = state === 'live' ? order.indexOf(batting) : -1;
  const cur = info.innings[info.innings.length - 1];
  const limitBalls = info.oversPerInnings * 6;
  return {
    kind: 'demo',
    id: info.id,
    series: `${info.title}, match ${info.cycle}`,
    league: info.title,
    matchNo: info.cycle,
    name: `${teams[0].name} vs ${teams[1].name}`,
    format: `T${info.oversPerInnings}`,
    venue: info.venue || '',
    state,
    status: info.result || '',
    teams,
    batIdx,
    runs: cur.runs,
    wickets: cur.wickets,
    overs: cur.overs,
    balls: cur.legalBalls,
    limitBalls,
    crr: cur.legalBalls ? (cur.runs / cur.legalBalls) * 6 : null,
    target: info.score.target,
    line: state === 'result' ? info.result : line({ batting: teams[batIdx], target: info.score.target, runs: cur.runs, balls: cur.legalBalls, limitBalls, state, status: '' }),
  };
}

const logistic = (x) => 1 / (1 + Math.exp(-x));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Rule-based estimate, shown with its basis. Only for limited-overs matches in progress.
 * Chasing: compares the required rate with the current rate and weighs wickets in hand.
 * Batting first: compares the projected total with a typical par score for the format.
 */
export function winEstimate(v) {
  if (!v || v.state !== 'live' || v.batIdx < 0 || !v.limitBalls || v.runs === null) return null;
  const bat = v.teams[v.batIdx];
  const other = v.teams[1 - v.batIdx];
  const wktsLeft = 10 - (v.wickets ?? 0);
  const ballsLeft = Math.max(0, v.limitBalls - v.balls);
  let p;
  let basis;
  if (v.target) {
    const need = v.target - v.runs;
    if (need <= 0) p = 0.99;
    else if (ballsLeft === 0 || wktsLeft <= 0) p = 0.01;
    else {
      const req = (need * 6) / ballsLeft;
      const cur = v.crr || 0;
      const x = (cur - req) / Math.max(1.5, req * 0.25) + (wktsLeft - 5) * 0.3 - (req > 15 ? 1 : 0);
      p = logistic(x);
    }
    basis = `needs ${Math.max(0, v.target - v.runs)} from ${ballsLeft} balls with ${wktsLeft} wickets left`;
  } else {
    if (v.balls < 6) return null;
    const projected = projectedTotal(v);
    const par = PAR[v.limitBalls / 6] || (v.limitBalls / 6) * 8.2;
    // Early on a projection says little: pull towards 50/50 until the innings is well under way.
    const progress = clamp(v.balls / v.limitBalls, 0, 1);
    p = 0.5 + (logistic((projected - par) / (par * 0.12)) - 0.5) * (0.3 + 0.5 * progress);
    basis = `projected ${projected} against a par of about ${Math.round(par)}`;
  }
  const pct = Math.round(clamp(p, 0.03, 0.97) * 100);
  const favourite = pct >= 50 ? bat : other;
  return { team: favourite, pct: pct >= 50 ? pct : 100 - pct, batPct: pct, basis };
}

/** Current run rate carried to the end, trimmed when wickets are falling. */
export function projectedTotal(v) {
  if (!v?.limitBalls || v.runs === null) return null;
  const ballsLeft = Math.max(0, v.limitBalls - v.balls);
  const wktsLeft = 10 - (v.wickets ?? 0);
  const factor = wktsLeft >= 6 ? 1 : wktsLeft >= 3 ? 0.85 : 0.65;
  return Math.round(v.runs + ((v.crr || 0) / 6) * ballsLeft * factor);
}

/** Plain-language summary built only from the view. */
export function summarise(v) {
  if (!v) return "Can't answer from current data.";
  const [a, b] = v.teams;
  const sc = (t) => (t.score ? `${t.score.runs ?? '-'}${t.score.wickets !== null && t.score.wickets < 10 ? `/${t.score.wickets}` : ''}${t.score.overs !== null && t.score.overs !== undefined ? ` (${t.score.overs} ov)` : ''}` : 'yet to bat');
  if (v.state === 'upcoming') return `${a.name} play ${b.name}${v.format ? ` in a ${v.format}` : ''}${v.venue ? ` at ${v.venue}` : ''}. ${v.status || 'The match has not started yet.'}`;
  const parts = [`${a.name} ${sc(a)}, ${b.name} ${sc(b)}.`];
  if (v.state === 'result') parts.push(v.status || 'The match is over.');
  else {
    if (v.crr !== null) parts.push(`Current run rate ${v.crr.toFixed(2)}${v.rrr ? `, required ${v.rrr.toFixed(2)}` : ''}.`);
    if (v.batters.length) parts.push(`At the crease: ${v.batters.map((x) => `${x.name} ${x.runs ?? 0}${x.balls !== null && x.balls !== undefined ? ` (${x.balls})` : ''}`).join(' and ')}.`);
    if (v.line) parts.push(`${v.line}.`);
  }
  return parts.join(' ');
}

export function battingAnswer(v) {
  if (!v || v.batIdx < 0) return v?.state === 'upcoming' ? 'The match has not started yet.' : "Can't answer from current data.";
  const t = v.teams[v.batIdx];
  const who = v.batters.length ? ` ${v.batters.map((x) => `${x.name} ${x.runs ?? 0}${x.balls !== null && x.balls !== undefined ? ` (${x.balls})` : ''}${x.striker ? '*' : ''}`).join(' and ')} at the crease.` : '';
  return `${t.name} are batting, ${v.runs}/${v.wickets} in ${v.overs} overs.${who}`;
}

export function estimateAnswer(v) {
  const e = winEstimate(v);
  if (!e) return v?.state === 'result' ? (v.status || 'The match is over.') : 'An estimate needs a limited-overs match that is under way, so there is nothing to work out yet.';
  return `Estimate: ${e.team.name} about ${e.pct}%. Worked out from the score only: ${v.teams[v.batIdx].short || v.teams[v.batIdx].name} ${e.basis}. It is a run-rate model, not a prediction from the AI.`;
}
