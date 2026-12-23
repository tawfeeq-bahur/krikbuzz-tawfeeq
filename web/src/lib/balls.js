// Ball-by-ball series for the simulator, built only from balls the server sent plus the
// scorecard's runs per over. Overs that came before the first ball we hold are kept as
// whole-over entries (marked `agg`), so nothing is invented.
import { winEstimate } from './match.js';

const isLegal = (b) => b.extraType !== 'wide' && b.extraType !== 'noball';

/** The balls of the current cycle grouped by innings number. */
export function cycleBalls(balls = [], cycle) {
  const out = {};
  for (const b of balls) {
    if (cycle !== undefined && b.cycle !== cycle) continue;
    (out[b.innings] = out[b.innings] || []).push(b);
  }
  return out;
}

/**
 * Entries for one innings, in order. Each entry: { key, over, label, runs, wicket, four, six, extra, total, agg }.
 * `total` is the running score after the entry.
 */
export function inningsSeries(card, balls) {
  const list = (balls || []).slice().sort((a, b) => a.seq - b.seq);
  const overRuns = card?.overRuns || [];
  const firstOver = list.length ? list[0].over : overRuns.length;
  const out = [];
  let total = 0;
  for (let o = 0; o < Math.min(firstOver, overRuns.length); o += 1) {
    total += overRuns[o];
    out.push({ key: `o${o}`, over: o, label: `Over ${o + 1}`, runs: overRuns[o], wicket: false, total, agg: true });
  }
  // a partial first over: the balls before ours are folded into one entry
  if (list.length && list[0].ball > 1 && list[0].score) {
    const before = list[0].score.runs - list[0].totalRuns;
    if (before > total) { out.push({ key: `p${firstOver}`, over: firstOver, label: `Start of over ${firstOver + 1}`, runs: before - total, wicket: false, total: before, agg: true }); total = before; }
  }
  for (const b of list) {
    total = b.score?.runs ?? total + (b.totalRuns || 0);
    out.push({ key: `b${b.seq}`, raw: b, seq: b.seq, over: b.over, ballNo: b.ball, label: b.label, runs: b.totalRuns || 0, wicket: !!b.isWicket, four: !!b.isFour, six: !!b.isSix, extra: b.extraType || null, legal: isLegal(b), total, wickets: b.score?.wickets ?? null, legalBalls: b.score?.legalBalls ?? null, target: b.score?.target ?? null, runRate: b.score?.runRate ?? null });
  }
  return out;
}

/** Runs in the last `n` entries at each point (momentum). */
export function rolling(series, n = 6) {
  return series.map((_, i) => series.slice(Math.max(0, i - n + 1), i + 1).reduce((a, e) => a + (e.agg ? 0 : e.runs), 0));
}

/** Chasing side's estimated chance after each ball, using the same run-rate model as the rest of the app. */
export function chasePulse(series, { teams, chaseIdx, limitBalls }) {
  const pts = [];
  for (const e of series) {
    if (e.agg || e.legalBalls === null || !e.target) continue;
    const est = winEstimate({ state: 'live', batIdx: chaseIdx, teams, limitBalls, runs: e.total, wickets: e.wickets ?? 0, balls: e.legalBalls, target: e.target, crr: e.legalBalls ? (e.total * 6) / e.legalBalls : 0 });
    if (est) pts.push({ label: e.label, pct: est.batPct });
  }
  return pts;
}

/** Overs for the Overs tab, newest first, each with its balls and the score at the end. */
export function oversOf(series) {
  const by = new Map();
  for (const e of series) {
    const o = by.get(e.over) || { over: e.over, balls: [], runs: 0, end: e.total, wickets: 0, agg: false };
    if (e.agg) o.agg = true; else o.balls.push(e);
    o.runs += e.runs; o.end = e.total; if (e.wicket) o.wickets += 1;
    by.set(e.over, o);
  }
  return [...by.values()].sort((a, b) => b.over - a.over);
}
