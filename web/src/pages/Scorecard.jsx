import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Star, BarChart3, RotateCw } from 'lucide-react';
import { navigate } from '../router.jsx';
import { PageHeader, Section, Segmented, Empty } from '../components/ui.jsx';
import { SourceChips } from '../components/match.jsx';
import { MatchHeader, BroadcastBoard, Sparkline } from '../components/board.jsx';
import { BallChart, Momentum, HeatStrip, MatchPulse } from '../components/terminal.jsx';
import { cycleBalls, inningsSeries, oversOf } from '../lib/balls.js';
import { Slot } from '../components/ui.jsx';
import Commentary from '../components/Commentary.jsx';
import Chat from '../components/Chat.jsx';
import FollowButton, { AlertsButton } from '../components/Follow.jsx';
import ShareButton from '../components/Share.jsx';
import Highlights, { useLiveHighlights } from '../components/Highlights.jsx';
import { GroundTab, LiveGround } from '../components/ground.jsx';
import { useCycleBalls } from '../hooks/useCycleBalls.js';

// Three.js is large: it loads only when someone opens the 3D tab.
const Ground3D = lazy(() => import('../components/Ground3D.jsx'));
import { useRoomChat } from '../hooks/useRealDetail.js';
import { winEstimate, projectedTotal } from '../lib/match.js';
import { ago, fmtDate } from '../lib/format.js';
import { demoInnings, realInnings } from '../lib/innings.js';
import { Manhattan, Worm, RunSources, TopScorers, BowlingFigures, Partnerships, Dismissals, RateRace, Phases, SERIES } from '../components/charts.jsx';
import { teamColors, inningsColor } from '../lib/teamColor.js';

const num = (x) => (x === null || x === undefined ? '-' : x);
const ORD = ['1st', '2nd', '3rd', '4th'];

function insights(innings, v) {
  const bats = innings.flatMap((inn) => inn.batting.map((b) => ({ ...b, team: inn.short }))).filter((b) => b.runs !== null && b.runs !== undefined);
  const bowls = innings.flatMap((inn) => inn.bowling.map((b) => ({ ...b, team: inn.short }))).filter((b) => b.wickets !== null && b.wickets !== undefined);
  const top = [...bats].sort((a, b) => b.runs - a.runs || (a.balls ?? 0) - (b.balls ?? 0))[0];
  const best = [...bowls].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const fastest = bats.filter((b) => (b.balls ?? 0) >= 10).sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
  const tight = bowls.filter((b) => parseFloat(b.overs) >= 2 && b.economy !== null && b.economy !== undefined).sort((a, b) => a.economy - b.economy)[0];
  const out = [];
  if (top) out.push({ k: 'Top scorer', v: `${top.name} ${top.runs}${top.balls !== null && top.balls !== undefined ? ` (${top.balls})` : ''}`, s: top.team });
  if (best && best.wickets > 0) out.push({ k: 'Best bowling', v: `${best.name} ${best.wickets}/${best.runs}`, s: `${best.overs} ov` });
  if (fastest && fastest.name !== top?.name) out.push({ k: 'Fastest scoring', v: fastest.name, s: `SR ${((fastest.runs * 100) / fastest.balls).toFixed(1)}` });
  if (tight) out.push({ k: 'Most economical', v: tight.name, s: `${Number(tight.economy).toFixed(2)} an over` });
  const proj = v?.state === 'live' && !v.target ? projectedTotal(v) : null;
  if (proj) out.push({ k: 'Projected total', v: String(proj), s: 'at the current rate' });
  const est = winEstimate(v);
  if (est) out.push({ k: 'Win estimate', v: `${est.team.short || est.team.name} ${est.pct}%`, s: 'run-rate model' });
  return out;
}

const TABS = [
  // The 3D view is switched off for now; its code stays in components/Ground3D.jsx.
  { id: 'live', label: 'Live' }, { id: 'highlights', label: 'Highlights' }, { id: 'card', label: 'Scorecard' }, { id: 'overs', label: 'Overs' },
  { id: 'charts', label: 'Charts' }, { id: 'ground', label: 'Ground' }, { id: 'commentary', label: 'Commentary' }, { id: 'chat', label: 'Chat' }, { id: 'info', label: 'Info' },
];
const ALIAS = { summary: 'live' };

/** Pill tabs. Arrow keys move between them. */
function Tabs({ tabs, value, onChange }) {
  const onKey = (e) => {
    const i = tabs.findIndex((t) => t.id === value);
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = tabs[(i + d + tabs.length) % tabs.length];
    onChange(n.id);
    requestAnimationFrame(() => document.getElementById(`tab-${n.id}`)?.focus());
  };
  return (
    <div className="ptabs" role="tablist" aria-label="Match centre" onKeyDown={onKey}>
      {tabs.map((t) => <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={value === t.id} aria-controls="mc-panel" tabIndex={value === t.id ? 0 : -1} className="ptabs__t" onClick={() => onChange(t.id)}>{t.label}</button>)}
    </div>
  );
}

/** Every over, newest first: its balls, runs and the score at the end. */
function OversList({ innings, seriesBy, cols, active, setInn, real }) {
  const idx = innings.indexOf(active);
  const series = seriesBy[idx] || [];
  const overs = oversOf(series);
  const most = Math.max(12, ...overs.map((o) => o.runs));
  return (
    <>
      {innings.length > 1 && <Segmented label="Innings" value={active.key} onChange={setInn} options={innings.map((x, i) => ({ id: x.key, label: `${x.short}, ${ORD[i] || `${i + 1}th`}` }))} />}
      {overs.length ? (
        <ol className="ovl" aria-label={`${active.team}, overs newest first`} style={{ '--tc': cols[idx] }}>
          {overs.map((o) => (
            <li key={o.over} className="ovl__r">
              <span className="ovl__n num">{o.over + 1}</span>
              <span className="ovl__who">{o.balls[0]?.raw?.bowler || (o.agg ? 'Before you joined' : '')}{(o.wickets > 0 || !o.balls.length) && <small className={o.wickets ? 'is-w' : ''}>{o.wickets ? `${o.wickets} wicket${o.wickets > 1 ? 's' : ''}` : 'Only the total is known'}</small>}</span>
              <span className="ovl__balls">{o.balls.map((e) => <Slot key={e.key} ball={e.raw} />)}</span>
              <span className="ovl__bar" aria-hidden="true"><i style={{ width: `${(o.runs / most) * 100}%` }} /></span>
              <b className="ovl__runs num">{o.runs}</b>
              <span className="ovl__end num">{active.short} {o.end}</span>
            </li>
          ))}
        </ol>
      ) : <div className="panel">{real ? <Empty small title="This feed has no ball-by-ball data">Real matches come with the score and the full scorecard. The Scorecard tab has every batter and bowler.</Empty> : <Empty small title="No overs yet" />}</div>}
    </>
  );
}

/** Trading-style match terminal: per-ball bars, running totals, momentum, every ball, win pulse. */
function Terminal({ v, innings, seriesBy, cols, innCols, hasBalls }) {
  const [show, setShow] = useState('both');
  const [unit, setUnit] = useState(hasBalls ? 'ball' : 'over');
  const slots = v.limitBalls || Math.max(6, ...innings.map((x) => x.overRuns.length * 6));
  const lanes = innings.map((x, i) => ({ key: x.key, short: x.short, color: innCols[i], series: seriesBy[i] || [], overRuns: x.overRuns }))
    .filter((l, i) => show === 'both' || String(i) === show);
  const chaseIdx = innings.length > 1 ? v.teams.findIndex((t) => t.short === innings[1].short || t.code === innings[1].short) : -1;
  const proj = v.state === 'live' ? projectedTotal(v) : null;
  const tot = innings.reduce((a, x) => a + (seriesBy[innings.indexOf(x)] || []).filter((e) => !e.agg).length, 0);
  const four = innings.flatMap((x, i) => (seriesBy[i] || [])).filter((e) => e.four).length;
  const six = innings.flatMap((x, i) => (seriesBy[i] || [])).filter((e) => e.six).length;
  const dots = innings.flatMap((x, i) => (seriesBy[i] || [])).filter((e) => !e.agg && !e.runs && !e.wicket).length;
  return (
    <section className="term" aria-label="Match terminal">
      <header className="term__head">
        <div className="term__kpis num">
          <div><small>Run rate</small><b>{v.crr != null ? v.crr.toFixed(2) : '-'}</b></div>
          {v.target ? <div><small>Required</small><b>{v.rrr ? v.rrr.toFixed(2) : '-'}</b></div> : <div><small>Projected</small><b>{proj ?? '-'}</b></div>}
          {hasBalls && <div><small>Fours, sixes</small><b>{four}, {six}</b></div>}
          {hasBalls && <div><small>Dot balls</small><b>{dots}<span>/{tot}</span></b></div>}
        </div>
        <div className="term__sw">
          <div className="seg" role="group" aria-label="Teams">
            <button type="button" aria-pressed={show === 'both'} onClick={() => setShow('both')}>Both</button>
            {innings.map((x, i) => <button key={x.key} type="button" aria-pressed={show === String(i)} onClick={() => setShow(String(i))}><i style={{ background: innCols[i] }} aria-hidden="true" />{x.short}</button>)}
          </div>
          {hasBalls && (
            <div className="seg" role="group" aria-label="Bars per">
              <button type="button" aria-pressed={unit === 'ball'} onClick={() => setUnit('ball')}>Ball</button>
              <button type="button" aria-pressed={unit === 'over'} onClick={() => setUnit('over')}>Over</button>
            </div>
          )}
        </div>
      </header>
      <div className="term__grid">
        <div className="term__main">
          <div className="term__block">
            <h3>{unit === 'ball' ? 'Every ball, with the running total' : 'Runs per over, with the running total'}</h3>
            <BallChart lanes={lanes} slots={slots} target={show === 'both' || String(chaseIdx) === show ? v.target : null} projected={proj} mode={unit} />
            <p className="term__key"><span><i className="k-bar" />Runs off the ball</span><span><i className="k-wk" />Wicket</span><span><i className="k-ln" />Running total</span>{hasBalls && <span><i className="k-agg" />Over known only as a total</span>}</p>
          </div>
          {hasBalls && <div className="term__block"><h3>Momentum <small>runs in the last six deliveries, {lanes[0]?.short} above the line{lanes[1] ? `, ${lanes[1].short} below` : ''}</small></h3><Momentum lanes={lanes} slots={slots} /></div>}
          {hasBalls && <div className="term__block"><h3>Every delivery <small>dot, single, two, three, four, six, wicket</small></h3><HeatStrip lanes={lanes} slots={slots} /></div>}
        </div>
        <aside className="term__side">
          <h3>Teams</h3>
          <ul className="term__teams">
            {innings.map((x, i) => (
              <li key={x.key}>
                <span className="tlr__bar" style={{ background: innCols[i] }} aria-hidden="true" />
                <span className="term__tn"><b>{x.short}</b><small>{x.team}</small></span>
                <Sparkline values={x.overRuns} slots={v.limitBalls ? v.limitBalls / 6 : undefined} color={innCols[i]} width={84} height={26} />
                <b className="num">{x.total ? `${x.total.runs}/${x.total.wickets ?? 0}` : '-'}</b>
              </li>
            ))}
          </ul>
          {chaseIdx >= 0 && hasBalls && (
            <>
              <h3>Match pulse <small>chance of winning after each ball</small></h3>
              <MatchPulse series={seriesBy[1] || []} teams={v.teams} chaseIdx={chaseIdx} limitBalls={v.limitBalls} cols={cols} />
              <p className="hint">Run-rate model from the score only, not AI.</p>
            </>
          )}
        </aside>
      </div>
    </section>
  );
}

export default function Scorecard({ mode, v, m, detail, fresh, teamName, overTick }) {
  const room = useRoomChat(mode === 'live' ? v?.chatId : null);
  const innings = useMemo(() => (mode === 'demo' ? demoInnings(v?.card, teamName) : realInnings(detail?.data?.scorecard, v?.teams || [])), [mode, v?.card, v?.teams, detail?.data, teamName]);
  const [inn, setInn] = useState(null);
  const [view, setView] = useState(() => { const q = new URLSearchParams(location.search).get('tab'); const t = ALIAS[q] || q; return TABS.some((x) => x.id === t) ? t : 'live'; });
  const active = innings.find((i) => i.key === inn) || innings[innings.length - 1];
  useEffect(() => { setInn(null); }, [v?.id, innings.length]);
  const pickView = (x) => { setView(x); navigate(x === 'live' ? location.pathname : `${location.pathname}?tab=${x}`, { replace: true }); };
  const cols = v ? teamColors(v.teams) : [SERIES[0], SERIES[1]];
  const innCols = innings.map((x, i) => inningsColor(x, v?.teams || [], cols, SERIES[i % 2]));
  const byInn = useMemo(() => (mode === 'demo' && v ? cycleBalls(m?.balls, v.matchNo) : {}), [mode, m?.balls, v?.matchNo]);
  const seriesBy = useMemo(() => innings.map((x, i) => inningsSeries(x, byInn[i + 1] || [])), [innings, byInn]);
  const hasBalls = Object.keys(byInn).length > 0;
  const cycle = useCycleBalls(mode === 'demo' ? v?.id : null, mode === 'demo' ? v?.matchNo : null, mode === 'demo' ? m?.balls || [] : []);
  const teamMap = useMemo(() => Object.fromEntries((v?.teams || []).map((t, i) => [t.code || t.short, { ...t, color: teamColors(v.teams)[i] }])), [v?.teams]);

  const moments = useLiveHighlights(v?.id, `${v?.matchNo}:${overTick}`, mode === 'demo' && view === 'highlights');

  if (!v) {
    return (
      <div className="page">
        <PageHeader title="Match centre" />
        <div className="group"><Empty icon={BarChart3} title={detail?.error || 'Choose a match first'} action={<button type="button" className="btn btn--primary" onClick={() => navigate('/matches')}>Pick a match</button>}>Pick any match and it shows here, ball by ball.</Empty></div>
      </div>
    );
  }
  const ins = insights(innings, v);
  const reason = detail?.data?.reason;
  const toss = detail?.data?.scorecard?.toss;
  const top = active ? [...active.batting].filter((b) => b.runs !== null && b.runs !== undefined).sort((a, b) => b.runs - a.runs)[0] : null;
  const extra = (toss || (v.startsAt && v.state !== 'live')) ? (
    <p className="score__extra">
      {toss ? <span>{toss.winner} chose to {toss.choice}</span> : null}
      {v.startsAt && v.state !== 'live' ? <span>{fmtDate(v.startsAt)}</span> : null}
    </p>
  ) : null;

  const tables = !active ? (
    <div className="group">
      <Empty icon={BarChart3} title={v.state === 'upcoming' || reason === 'not_started' ? 'The scorecard appears once play starts' : reason === 'quota' ? 'Detailed scorecard paused for today' : detail?.loading ? 'Loading the scorecard' : 'No detailed scorecard for this match'}>
        {reason === 'quota' ? 'The score above stays live. Detailed cards return after the daily data reset.' : v.status}
      </Empty>
    </div>
  ) : (
    <>
      {innings.length > 1 && <Segmented label="Innings" value={active.key} onChange={setInn} options={innings.map((x, i) => ({ id: x.key, label: `${x.short}, ${ORD[i] || `${i + 1}th`}` }))} />}
      <Section title="Batting">
        <div className="group tbl-wrap tbl-cap">
          <table className="tbl">
            <thead><tr><th scope="col">Batter</th><th scope="col" className="w-r">R</th><th scope="col" className="w-b">B</th><th scope="col" className="w-4 hide-xs">4s</th><th scope="col" className="w-4 hide-xs">6s</th><th scope="col" className="w-sr">SR</th></tr></thead>
            <tbody>
              {active.batting.map((b) => (
                <tr key={b.name} className={b.atCrease ? 'is-crease' : ''}>
                  <td><span className="who"><b>{b.name}{b.striker ? ' *' : ''}{top?.name === b.name && b.runs > 0 && <Star size={12} className="bat" fill="currentColor" aria-label="Top scorer" />}</b><small>{b.how || ''}</small></span></td>
                  <td className="n">{num(b.runs)}</td><td>{num(b.balls)}</td><td className="hide-xs">{num(b.fours)}</td><td className="hide-xs">{num(b.sixes)}</td>
                  <td>{b.sr !== null && b.sr !== undefined ? Number(b.sr).toFixed(1) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {active.extras && <div className="tbl__foot"><span>Extras</span><span className="num"><b>{active.extras.total}</b> {active.extras.text && <small>({active.extras.text})</small>}</span></div>}
          {active.total && <div className="tbl__foot tbl__foot--total"><span>Total</span><span className="num">{active.total.runs}{active.total.wickets !== null && active.total.wickets < 10 ? `/${active.total.wickets}` : ''}{active.total.overs !== null && active.total.overs !== undefined ? <small style={{ fontWeight: 500 }}> ({active.total.overs} ov)</small> : ''}</span></div>}
        </div>
      </Section>
      <Section title="Bowling">
        <div className="group tbl-wrap tbl-cap">
          <table className="tbl">
            <thead><tr><th scope="col">Bowler</th><th scope="col" className="w-o">O</th><th scope="col" className="w-r hide-xs">M</th><th scope="col" className="w-r">R</th><th scope="col" className="w-r">W</th><th scope="col" className="w-e">Econ</th></tr></thead>
            <tbody>
              {active.bowling.map((b) => (
                <tr key={b.name}><td><span className="who"><b>{b.name}</b></span></td><td>{num(b.overs)}</td><td className="hide-xs">{num(b.maidens)}</td><td>{num(b.runs)}</td><td className="n">{num(b.wickets)}</td><td>{b.economy !== null && b.economy !== undefined ? Number(b.economy).toFixed(2) : '-'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      {(active.partnership || active.fow.length > 0 || active.overRuns.length > 0) && (
        <Section title="Innings progress">
          <div className="card stack">
            {active.partnership && <div><p className="subhead">Current partnership</p><p className="num"><b>{active.partnership.runs}</b> runs from {active.partnership.balls} balls</p></div>}
            {active.fow.length > 0 && <div><p className="subhead">Fall of wickets</p><p className="fow">{active.fow.map((w) => <span key={w.wicket} className="num"><b>{w.runs}/{w.wicket}</b> {w.batter} ({w.overs})</span>)}</p></div>}
            {active.overRuns.length > 0 && <div><p className="subhead">Runs per over</p><div className="obo">{active.overRuns.map((r, i) => <span key={i} className={i === active.overRuns.length - 1 && active.current ? 'is-now' : ''}><small>Ov {i + 1}</small><b className="num">{r}</b></span>)}</div></div>}
          </div>
        </Section>
      )}
    </>
  );

  // 3D and Ground need ball-by-ball data, which only the simulator has.
  const tabs = TABS.filter((t) => (!['commentary', '3d', 'ground', 'highlights'].includes(t.id) || mode === 'demo') && (t.id !== 'overs' || innings.length));
  const maxOvers = v.limitBalls ? v.limitBalls / 6 : null;
  const infoTab = (
    <div className="cols">
      <div className="cols__a">
        <section className="panel">
          <header className="panel__head"><div><h2>Key numbers</h2><p>{v.status || v.line || ''}</p></div></header>
          {ins.length ? (
            <dl className="facts">
              {ins.map((x) => <div key={x.k}><dt>{x.k}</dt><dd>{x.v}</dd><small>{x.s}</small></div>)}
            </dl>
          ) : <Empty small title="Insights appear once the scorecard has numbers" />}
          <p className="hint">Worked out from the scorecard. The win estimate is a run-rate model, not AI.</p>
        </section>
      </div>
      <div className="cols__b">
        {active && (active.partnership || active.fow.length > 0 || active.overRuns.length > 0) ? (
          <section className="panel">
            <header className="panel__head"><div><h2>Innings progress</h2><p>{active.team}</p></div></header>
            <div className="stack">
              {active.partnership && <div><p className="subhead">Current partnership</p><p className="num"><b>{active.partnership.runs}</b> runs from {active.partnership.balls} balls</p></div>}
              {active.fow.length > 0 && <div><p className="subhead">Fall of wickets</p><p className="fow">{active.fow.map((w) => <span key={w.wicket} className="num"><b>{w.runs}/{w.wicket}</b> {w.batter} ({w.overs})</span>)}</p></div>}
              {active.overRuns.length > 0 && <div><p className="subhead">Runs per over</p><div className="obo">{active.overRuns.map((r, i) => <span key={i} className={i === active.overRuns.length - 1 && active.current ? 'is-now' : ''}><small>Ov {i + 1}</small><b className="num">{r}</b></span>)}</div></div>}
            </div>
          </section>
        ) : null}
        <section className="panel">
          <header className="panel__head"><div><h2>Match</h2></div></header>
          <dl className="facts">
            {[['Competition', v.league || v.series], ['Match', v.matchNo ? `Match ${v.matchNo}` : v.name], ['Format', v.format], ['Venue', v.venue], ['Toss', toss ? `${toss.winner} chose to ${toss.choice}` : null], ['Date', v.startsAt ? fmtDate(v.startsAt) : null], ['Data', v.kind === 'demo' ? 'Simulated match, made-up players' : 'CricketData.org']].filter((x) => x[1]).map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}
          </dl>
        </section>
      </div>
    </div>
  );
  const charts = innings.length ? (
    <>
    <Terminal v={v} innings={innings} seriesBy={seriesBy} cols={cols} innCols={innCols} hasBalls={hasBalls} />
    <h2 className="mc__h">More charts</h2>
    <div className="vizgrid vizgrid--2">
      <RateRace innings={innings} maxOvers={maxOvers} target={v.target} colors={innCols} />
      <Phases innings={innings} maxOvers={maxOvers} colors={innCols} />
      <Worm innings={innings} maxOvers={maxOvers} target={v.target} colors={innCols} />
      <Manhattan innings={innings} maxOvers={maxOvers} colors={innCols} />
      <TopScorers inn={active} />
      <BowlingFigures inn={active} />
      <RunSources innings={innings} />
      <Dismissals innings={innings} />
      {mode === 'demo' && <Partnerships inn={innings[innings.length - 1]} />}
    </div>
    </>
  ) : <div className="panel"><Empty icon={BarChart3} title={reason === 'quota' ? 'Charts paused until the daily data reset' : 'Charts appear with the scorecard'} /></div>;

  const cur = innings[innings.length - 1];
  const last10 = mode === 'demo' ? (m?.balls || []).filter((b) => b.cycle === v.matchNo).slice(-10) : [];
  const feed = mode === 'demo' ? <Commentary balls={m.balls} summaries={m.summaries} teams={Object.fromEntries((m.match?.teams || []).map((t) => [t.code, t]))} height={560} /> : null;
  const liveTab = v.state === 'live' ? (mode === 'demo' ? (
    <div className="mc__live mc__live--ground">
      <div className="mc__board"><BroadcastBoard v={v} inn={cur} lastBalls={last10} /></div>
      <LiveGround balls={(m?.balls || []).filter((b) => b.cycle === v.matchNo)} innings={innings} cols={innCols} />
      <RateRace innings={innings} maxOvers={maxOvers} target={v.target} colors={innCols} />
    </div>
  ) : (
    <div className="mc__live">
      <div className="mc__col">
        <BroadcastBoard v={v} inn={cur} lastBalls={last10} />
        <RateRace innings={innings} maxOvers={maxOvers} target={v.target} colors={innCols} />
      </div>
      {infoTab}
    </div>
  )) : infoTab;

  return (
    <div className="page page--mc">
      <PageHeader title={v.teams?.length > 1 ? `${v.teams[0].name} v ${v.teams[1].name}` : v.name || 'Match centre'} end={<button type="button" className="btn btn--secondary btn--sm" onClick={() => navigate('/matches')}>Change match</button>} />
      <MatchHeader v={v} fresh={fresh} innings={innings} extra={extra} />
      <div className="fbar">
        {v.teams.map((t) => <FollowButton key={t.name} name={t.name} label={t.short} />)}
        <AlertsButton teams={v.teams.map((t) => t.name)} matchId={mode === 'demo' ? v.id : 'demo'} />
        <ShareButton title="Share this match" text={`${v.teams.map((t) => (t.score ? `${t.name} ${t.score.runs}/${t.score.wickets}` : t.name)).join(' v ')}. Follow it on Krikbuzz${mode === 'demo' ? ' (simulated match)' : ''}:`} path={`/matches/${encodeURIComponent(v.id)}`} />
      </div>
      <Tabs tabs={tabs} value={tabs.some((t) => t.id === view) ? view : 'live'} onChange={pickView} />
      <div id="mc-panel" role="tabpanel" aria-labelledby={`tab-${view}`} className="mc">
        {view === 'card' ? tables
          : view === 'overs' && innings.length ? <OversList innings={innings} seriesBy={seriesBy} cols={innCols} active={active} setInn={setInn} real={v.kind === 'real'} />
            : view === 'commentary' && feed ? <section className="panel panel--flush">{feed}</section>
              : view === 'chat' ? <Chat matchId={v.chatId} messages={mode === 'demo' ? m.chat : room.messages} onSent={room.reload} viewers={mode === 'demo' ? m.viewers : null} />
              : view === '3d' && mode === 'demo' ? <Suspense fallback={<div className="g3d g3d--off"><p>Loading the ground</p></div>}><Ground3D balls={cycle} teams={teamMap} /></Suspense>
              : view === 'ground' && mode === 'demo' ? <GroundTab balls={cycle} innings={innings} cols={innCols} />
              : view === 'highlights' && mode === 'demo' ? <Highlights moments={moments} teams={Object.values(teamMap)} scope={`${v.id}:${v.matchNo}`} />
              : view === 'charts' ? charts
                : view === 'info' ? infoTab : liveTab}
      </div>
      {v.kind === 'real' && detail?.data && (
        <p className="note"><button type="button" onClick={detail.reload}><RotateCw size={12} aria-hidden="true" /> Refresh</button> {detail.data.fetchedAt ? `Scorecard updated ${ago(detail.data.fetchedAt)}.` : ''} Source: CricketData.org.</p>
      )}
      {v.asOf && <SourceChips source="data" asOf={v.asOf} />}
    </div>
  );
}
