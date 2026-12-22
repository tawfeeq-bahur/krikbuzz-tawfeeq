import { useEffect, useMemo, useState } from 'react';
import { Star, BarChart3, RotateCw } from 'lucide-react';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { navigate } from '../router.jsx';
import { PageHeader, Section, Segmented, Empty, StatusPill } from '../components/ui.jsx';
import { ScoreCard, SourceChips } from '../components/match.jsx';
import Commentary from '../components/Commentary.jsx';
import { winEstimate, projectedTotal } from '../lib/match.js';
import { ago, fmtDate } from '../lib/format.js';
import { demoInnings, realInnings } from '../lib/innings.js';
import { Manhattan, Worm, RunSources, TopScorers, BowlingFigures, Partnerships, Dismissals, SERIES } from '../components/charts.jsx';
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

const TABS = [{ id: 'summary', label: 'Summary' }, { id: 'card', label: 'Scorecard' }, { id: 'commentary', label: 'Commentary' }, { id: 'charts', label: 'Charts' }];

/** Underlined tabs. Arrow keys move between them. */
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
    <div className="utabs" role="tablist" aria-label="Match centre" onKeyDown={onKey}>
      {tabs.map((t) => <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={value === t.id} aria-controls="mc-panel" tabIndex={value === t.id ? 0 : -1} className="utabs__t" onClick={() => onChange(t.id)}>{t.label}</button>)}
    </div>
  );
}

export default function Scorecard({ mode, v, m, detail, fresh, teamName }) {
  const { isFollowing, toggleFollow } = usePrefs();
  const innings = useMemo(() => (mode === 'demo' ? demoInnings(v?.card, teamName) : realInnings(detail?.data?.scorecard, v?.teams || [])), [mode, v?.card, v?.teams, detail?.data, teamName]);
  const [inn, setInn] = useState(null);
  const [view, setView] = useState(() => { const t = new URLSearchParams(location.search).get('tab'); return TABS.some((x) => x.id === t) ? t : 'summary'; });
  const active = innings.find((i) => i.key === inn) || innings[innings.length - 1];
  useEffect(() => { setInn(null); }, [v?.id, innings.length]);
  const pickView = (x) => { setView(x); navigate(x === 'summary' ? location.pathname : `${location.pathname}?tab=${x}`, { replace: true }); };
  const cols = v ? teamColors(v.teams) : [SERIES[0], SERIES[1]];
  const innCols = innings.map((x, i) => inningsColor(x, v?.teams || [], cols, SERIES[i % 2]));

  if (!v) {
    return (
      <div className="page">
        <PageHeader title="Match centre" back />
        <div className="group"><Empty icon={BarChart3} title={detail?.error || 'Choose a match first'} action={<button type="button" className="btn btn--primary" onClick={() => navigate('/matches')}>Browse matches</button>}>Open any match to see its full scorecard.</Empty></div>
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

  const tabs = TABS.filter((t) => t.id !== 'commentary' || mode === 'demo');
  const maxOvers = v.limitBalls ? v.limitBalls / 6 : null;
  const summary = (
    <div className="cols">
      <div className="cols__a">
        <section className="panel">
          <header className="panel__head"><div><h2>State of play</h2><p>{v.status || v.line || ''}</p></div><StatusPill state={v.state} /></header>
          {v.line && v.state === 'live' && <p className="lead">{v.line}</p>}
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
        {v.kind === 'real' && (
          <section className="panel">
            <header className="panel__head"><div><h2>Follow</h2><p>Get alerts for these teams</p></div></header>
            <div className="btnrow">
              {v.teams.map((t) => (
                <button key={t.name} type="button" className="btn btn--secondary btn--sm" onClick={() => toggleFollow(t.name)} aria-pressed={isFollowing(t.name)}>
                  <Star size={14} aria-hidden="true" fill={isFollowing(t.name) ? 'currentColor' : 'none'} />{isFollowing(t.name) ? `Following ${t.short}` : `Follow ${t.short}`}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
  const charts = innings.length ? (
    <div className="vizgrid vizgrid--2">
      <Worm innings={innings} maxOvers={maxOvers} target={v.target} colors={innCols} />
      <Manhattan innings={innings} maxOvers={maxOvers} colors={innCols} />
      <TopScorers inn={active} />
      <BowlingFigures inn={active} />
      <RunSources innings={innings} />
      <Dismissals innings={innings} />
      {mode === 'demo' && <Partnerships inn={innings[innings.length - 1]} />}
    </div>
  ) : <div className="panel"><Empty icon={BarChart3} title={reason === 'quota' ? 'Charts paused until the daily data reset' : 'Charts appear with the scorecard'} /></div>;

  return (
    <div className="page">
      <PageHeader back title="Match centre" sub={[v.league || v.series, v.matchNo ? `Match ${v.matchNo}` : null, v.format, v.venue].filter(Boolean).join(' · ')} />
      <ScoreCard v={v} fresh={fresh} variant="hero" detail={false}>{extra}</ScoreCard>
      <Tabs tabs={tabs} value={tabs.some((t) => t.id === view) ? view : 'summary'} onChange={pickView} />
      <div id="mc-panel" role="tabpanel" aria-labelledby={`tab-${view}`} className="mc">
        {view === 'card' ? tables
          : view === 'commentary' && mode === 'demo' ? <Commentary balls={m.balls} summaries={m.summaries} teams={Object.fromEntries((m.match?.teams || []).map((t) => [t.code, t]))} />
            : view === 'charts' ? charts : summary}
      </div>
      {v.kind === 'real' && detail?.data && (
        <p className="note"><button type="button" onClick={detail.reload}><RotateCw size={12} aria-hidden="true" /> Refresh</button> {detail.data.fetchedAt ? `Scorecard updated ${ago(detail.data.fetchedAt)}.` : ''} Source: CricketData.org.</p>
      )}
      {v.asOf && <SourceChips source="data" asOf={v.asOf} />}
    </div>
  );
}
