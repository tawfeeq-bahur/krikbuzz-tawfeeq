import { useEffect, useMemo, useState } from 'react';
import { Star, BarChart3, RotateCw } from 'lucide-react';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { navigate } from '../router.jsx';
import { PageHeader, Section, Segmented, Empty } from '../components/ui.jsx';
import { ScoreCard, SourceChips } from '../components/match.jsx';
import Commentary from '../components/Commentary.jsx';
import { winEstimate, projectedTotal } from '../lib/match.js';
import { ago, fmtDate } from '../lib/format.js';

const num = (x) => (x === null || x === undefined ? '-' : x);
const ORD = ['1st', '2nd', '3rd', '4th'];

function demoInnings(card, teamName) {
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
function realInnings(sc, teams) {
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

export default function Scorecard({ mode, v, m, detail, fresh, teamName }) {
  const { isFollowing, toggleFollow } = usePrefs();
  const innings = useMemo(() => (mode === 'demo' ? demoInnings(v?.card, teamName) : realInnings(detail?.data?.scorecard, v?.teams || [])), [mode, v?.card, v?.teams, detail?.data, teamName]);
  const [inn, setInn] = useState(null);
  const [view, setView] = useState(() => (new URLSearchParams(location.search).get('tab') === 'commentary' ? 'commentary' : 'card'));
  const active = innings.find((i) => i.key === inn) || innings[innings.length - 1];
  useEffect(() => { setInn(null); }, [v?.id, innings.length]);
  const pickView = (x) => { setView(x); navigate(x === 'commentary' ? '/scorecard?tab=commentary' : location.pathname, { replace: true }); };

  if (!v) {
    return (
      <div className="page">
        <PageHeader title="Scorecard" back />
        <div className="group"><Empty icon={BarChart3} title={detail?.error || 'Choose a match first'} action={<button type="button" className="btn btn--primary" onClick={() => navigate('/matches')}>Browse matches</button>}>Open any match to see its full scorecard.</Empty></div>
      </div>
    );
  }
  const ins = insights(innings, v);
  const reason = detail?.data?.reason;
  const toss = detail?.data?.scorecard?.toss;
  const top = active ? [...active.batting].filter((b) => b.runs !== null && b.runs !== undefined).sort((a, b) => b.runs - a.runs)[0] : null;
  const extra = (v.target || toss || (v.startsAt && v.state !== 'live')) ? (
    <p className="score__extra">
      {v.target ? <span>Target <b className="num">{v.target}</b></span> : null}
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

  return (
    <div className="page">
      <PageHeader back title="Scorecard" sub={`${v.teams[0].short} v ${v.teams[1].short}${v.format ? `, ${v.format}` : ''}${v.series ? `, ${v.series}` : ''}`} />
      <div className="cols">
        <div>
          <ScoreCard v={v} fresh={fresh} detail={false} extra={extra}>
            {v.kind === 'real' && (
              <div className="score__actions">
                {v.teams.map((t) => (
                  <button key={t.name} type="button" className="btn btn--secondary btn--sm" onClick={() => toggleFollow(t.name)} aria-pressed={isFollowing(t.name)}>
                    <Star size={14} aria-hidden="true" fill={isFollowing(t.name) ? 'currentColor' : 'none'} />{isFollowing(t.name) ? `Following ${t.short}` : `Follow ${t.short}`}
                  </button>
                ))}
              </div>
            )}
          </ScoreCard>
          {mode === 'demo' && <Segmented label="Scorecard view" value={view} onChange={pickView} options={[{ id: 'card', label: 'Scorecard' }, { id: 'commentary', label: 'Commentary' }]} />}
          {mode === 'demo' && view === 'commentary'
            ? <Commentary balls={m.balls} summaries={m.summaries} teams={Object.fromEntries((m.match?.teams || []).map((t) => [t.code, t]))} />
            : tables}
        </div>
        <div>
          <Section title="Match insights" note="Worked out from the scorecard. The win estimate is a run-rate model, not AI.">
            {ins.length ? (
              <div className="group">
                {ins.map((x) => (
                  <div key={x.k} className="row" style={{ minHeight: 52 }}>
                    <span className="row__main"><span className="row__meta">{x.k}</span><span className="row__title" style={{ fontWeight: 600 }}>{x.v}</span></span>
                    <span className="row__end"><small className="muted">{x.s}</small></span>
                  </div>
                ))}
              </div>
            ) : <div className="group"><Empty small title="Insights appear once the scorecard has numbers" /></div>}
          </Section>
          {v.kind === 'real' && detail?.data && (
            <p className="note"><button type="button" onClick={detail.reload}><RotateCw size={12} aria-hidden="true" /> Refresh</button> {detail.data.fetchedAt ? `Scorecard updated ${ago(detail.data.fetchedAt)}.` : ''} Source: CricketData.org.</p>
          )}
          {v.asOf && <SourceChips source="data" asOf={v.asOf} />}
        </div>
      </div>
    </div>
  );
}
