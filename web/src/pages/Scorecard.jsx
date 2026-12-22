import { useEffect, useMemo, useState } from 'react';
import { Star, BarChart3, Handshake, Trophy, RotateCw, Sparkles, CalendarDays, Coins } from 'lucide-react';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Empty } from '../components/ui.jsx';
import { ago, fmtDate } from '../components/kit.jsx';
import { MatchHero, PageTitle, SourceChips, BatIcon, BallIcon, StatePill } from '../components/match-ui.jsx';
import { winEstimate, projectedTotal } from '../lib/match.js';

const num = (x) => (x === null || x === undefined ? '-' : x);

/** Both sources -> one innings shape. */
function demoInnings(card, teamName) {
  return (card?.innings || []).map((inn) => ({
    key: `d${inn.number}`,
    team: teamName(inn.battingTeam),
    total: { runs: inn.runs, wickets: inn.wickets, overs: inn.overs },
    batting: inn.batting.map((b) => ({ name: b.name, how: b.out || (inn.complete ? 'not out' : 'batting'), runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, sr: b.strikeRate, atCrease: !inn.complete && (inn.striker === b.name || inn.nonStriker === b.name), striker: !inn.complete && inn.striker === b.name })),
    bowling: inn.bowling.map((b) => ({ name: b.name, overs: b.overs, maidens: null, runs: b.runs, wickets: b.wickets, economy: b.economy, dots: b.dots })),
    extras: { total: inn.extras?.total ?? 0, text: `w ${inn.extras?.wides ?? 0}, nb ${inn.extras?.noballs ?? 0}` },
    fow: inn.fallOfWickets || [],
    partnership: inn.complete ? null : inn.partnership,
    overRuns: inn.overRuns || [],
    current: !inn.complete,
  }));
}
function realInnings(sc) {
  return (sc?.innings || []).map((inn, i) => {
    const e = inn.extras || null;
    const total = e ? (e.r ?? e.total ?? Object.values(e).filter((x) => typeof x === 'number').reduce((a, b) => a + b, 0)) : null;
    const text = e ? Object.entries(e).filter(([k, val]) => k !== 'r' && k !== 'total' && typeof val === 'number').map(([k, val]) => `${k} ${val}`).join(', ') : '';
    return {
      key: `r${i}`,
      team: inn.team,
      label: inn.inning,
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
  const bats = innings.flatMap((inn) => inn.batting.map((b) => ({ ...b, team: inn.team }))).filter((b) => b.runs !== null && b.runs !== undefined);
  const bowls = innings.flatMap((inn) => inn.bowling.map((b) => ({ ...b, team: inn.team }))).filter((b) => b.wickets !== null && b.wickets !== undefined);
  const top = [...bats].sort((a, b) => b.runs - a.runs || (a.balls ?? 0) - (b.balls ?? 0))[0];
  const best = [...bowls].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const fastest = bats.filter((b) => (b.balls ?? 0) >= 10).sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
  const tight = bowls.filter((b) => parseFloat(b.overs) >= 2 && b.economy !== null && b.economy !== undefined).sort((a, b) => a.economy - b.economy)[0];
  const quiet = bats.filter((b) => (b.balls ?? 0) >= 8).sort((a, b) => (a.runs / a.balls) - (b.runs / b.balls))[0];
  const out = [];
  if (top) out.push({ k: 'Top scorer', v: `${top.name} ${top.runs}${top.balls !== null ? ` (${top.balls})` : ''}`, s: top.team });
  if (best && best.wickets > 0) out.push({ k: 'Best bowler', v: `${best.name} ${best.wickets}/${best.runs}`, s: `${best.overs} ov` });
  if (fastest && fastest.name !== top?.name) out.push({ k: 'Fastest scoring', v: `${fastest.name}`, s: `SR ${((fastest.runs * 100) / fastest.balls).toFixed(1)}` });
  if (tight) out.push({ k: 'Most economical', v: tight.name, s: `${Number(tight.economy).toFixed(2)} an over` });
  if (quiet && quiet.name !== fastest?.name && quiet.name !== top?.name) out.push({ k: 'Slowest scoring', v: quiet.name, s: `SR ${((quiet.runs * 100) / quiet.balls).toFixed(1)}` });
  const proj = v?.state === 'live' && !v.target ? projectedTotal(v) : null;
  if (proj) out.push({ k: 'Projected total', v: String(proj), s: 'at the current rate' });
  const est = winEstimate(v);
  if (est) out.push({ k: 'Win estimate', v: `${est.team.short || est.team.name} ${est.pct}%`, s: 'run rate & wickets' });
  return out;
}

export default function Scorecard({ mode, v, detail, teamName }) {
  const { isFollowing, toggleFollow } = usePrefs();
  const innings = useMemo(() => (mode === 'demo' ? demoInnings(v?.card, teamName) : realInnings(detail?.data?.scorecard)), [mode, v?.card, detail?.data, teamName]);
  const [tab, setTab] = useState(null);
  const active = innings.find((i) => i.key === tab) || innings[innings.length - 1];
  useEffect(() => { setTab(null); }, [v?.id, innings.length]);

  if (!v) {
    return (
      <div className="page">
        <PageTitle title="Scorecard" back />
        <div className="kcard"><Empty icon={BarChart3} title={detail?.error || 'Pick a match first'}>Open a match from the list to see its scorecard.</Empty></div>
      </div>
    );
  }
  const ins = insights(innings, v);
  const reason = detail?.data?.reason;
  const top = active ? [...active.batting].filter((b) => b.runs !== null).sort((a, b) => b.runs - a.runs)[0] : null;

  return (
    <div className="page">
      <PageTitle back title="Scorecard" sub={`${v.teams[0].name} vs ${v.teams[1].name}${v.series ? ` · ${v.series}` : ''}${v.format ? ` · ${v.format}` : ''}`} right={<StatePill state={v.state} />} />
      <div className="cols">
        <div className="cols__main">
          <MatchHero v={v}>
            {(v.target || detail?.data?.scorecard?.toss || (v.startsAt && v.state !== 'live')) && (
              <p className="hero2__extra">
                {v.target ? <span>Target <b className="num">{v.target}</b></span> : null}
                {detail?.data?.scorecard?.toss ? <span><Coins size={13} aria-hidden="true" />{detail.data.scorecard.toss.winner} chose to {detail.data.scorecard.toss.choice}</span> : null}
                {v.startsAt && v.state !== 'live' ? <span><CalendarDays size={13} aria-hidden="true" />{fmtDate(v.startsAt)}</span> : null}
              </p>
            )}
            {v.kind === 'real' && (
              <div className="follow-row">
                {v.teams.map((t) => (
                  <button key={t.name} type="button" className={`followbtn ${isFollowing(t.name) ? 'is-on' : ''}`} onClick={() => toggleFollow(t.name)} aria-pressed={isFollowing(t.name)}>
                    <Star size={14} aria-hidden="true" fill={isFollowing(t.name) ? 'currentColor' : 'none'} />{isFollowing(t.name) ? 'Following' : 'Follow'} {t.short}
                  </button>
                ))}
              </div>
            )}
          </MatchHero>

          {innings.length > 1 && (
            <div className="itabs" role="tablist" aria-label="Innings">
              {innings.map((inn, i) => (
                <button key={inn.key} type="button" role="tab" aria-selected={active?.key === inn.key} className="itab" onClick={() => setTab(inn.key)}>
                  {inn.team} {i === 0 ? '1st' : i === 1 ? '2nd' : i === 2 ? '3rd' : `${i + 1}th`} Innings
                </button>
              ))}
            </div>
          )}

          {!active ? (
            <div className="kcard">
              <Empty icon={BarChart3} title={v.state === 'upcoming' || reason === 'not_started' ? 'The scorecard appears once play starts' : reason === 'quota' ? 'Scorecard paused to save the daily data limit' : detail?.loading ? 'Loading scorecard' : 'No detailed scorecard for this match'}>
                {reason === 'quota' ? 'The scores above are still live. Detailed cards come back after the daily reset.' : v.status}
              </Empty>
            </div>
          ) : (
            <>
              <section className="kcard tbl">
                <h2 className="tbl__h"><BatIcon />Batting</h2>
                <div className="tbl__scroll">
                  <table className="ktable">
                    <thead><tr><th scope="col">Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
                    <tbody>
                      {active.batting.map((b) => (
                        <tr key={b.name} className={b.atCrease ? 'is-crease' : ''}>
                          <td className="nm">{top?.name === b.name && b.runs > 0 && <Star className="nm__star" size={16} fill="currentColor" aria-label="Top scorer" />}<b>{b.name}{b.striker ? '*' : ''}</b><small>{b.how || ''}</small></td>
                          <td className="num"><b>{num(b.runs)}</b></td><td className="num">{num(b.balls)}</td><td className="num">{num(b.fours)}</td><td className="num">{num(b.sixes)}</td>
                          <td className="num">{b.sr !== null && b.sr !== undefined ? Number(b.sr).toFixed(2) : '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {active.extras && <div className="tbl__extras"><span>Extras</span><b className="num">{active.extras.total} {active.extras.text && <small>({active.extras.text})</small>}</b></div>}
                {active.total && <div className="tbl__total"><b>{active.team}</b><b className="num">{active.total.runs}{active.total.wickets !== null && active.total.wickets < 10 ? `/${active.total.wickets}` : ''}{active.total.overs !== null && active.total.overs !== undefined ? ` · ${active.total.overs} overs` : ''}</b></div>}
              </section>

              {active.partnership && (
                <div className="kcard pship2">
                  <span>{active.batting.filter((b) => b.atCrease).map((b) => `${b.name} ${b.runs}${b.striker ? '*' : ''}`).join(' · ')}</span>
                  <span>Partnership: <b className="num">{active.partnership.runs} ({active.partnership.balls})</b></span>
                </div>
              )}

              <section className="kcard tbl">
                <h2 className="tbl__h"><BallIcon />Bowling</h2>
                <div className="tbl__scroll">
                  <table className="ktable">
                    <thead><tr><th scope="col">Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>ECON</th></tr></thead>
                    <tbody>
                      {active.bowling.map((b) => (
                        <tr key={b.name}><td className="nm"><b>{b.name}</b></td><td className="num">{num(b.overs)}</td><td className="num">{num(b.maidens)}</td><td className="num">{num(b.runs)}</td><td className="num"><b>{num(b.wickets)}</b></td><td className="num">{b.economy !== null && b.economy !== undefined ? Number(b.economy).toFixed(2) : '-'}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {(active.fow.length > 0 || active.overRuns.length > 0) && (
                <section className="kcard fowp">
                  {active.fow.length > 0 && (
                    <div>
                      <h3><Trophy size={18} aria-hidden="true" />Fall of Wickets</h3>
                      <ol>{active.fow.map((w) => <li key={w.wicket}><span className="num">{w.wicket}</span><b className="num">{w.runs}</b><span>{w.batter}</span><small className="num">({w.overs})</small></li>)}</ol>
                    </div>
                  )}
                  {active.overRuns.length > 0 && (
                    <div>
                      <h3><Handshake size={18} aria-hidden="true" />Over by Over</h3>
                      <div className="obo">{active.overRuns.map((r, i) => <span key={i} className={i === active.overRuns.length - 1 && active.current ? 'is-now' : ''}><b>{i + 1}</b><small className="num">({r})</small></span>)}</div>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        <aside className="cols__side">
          <section className="kcard aiins">
            <h2><Sparkles size={20} aria-hidden="true" />Krik AI insights</h2>
            {ins.length ? (
              <ul>{ins.map((x) => <li key={x.k}><span>{x.k}</span><b>{x.v}</b><small>{x.s}</small></li>)}</ul>
            ) : <p className="muted">Insights appear once the scorecard has numbers.</p>}
            <SourceChips source={ins.some((x) => x.k === 'Win estimate') ? 'data' : 'data'} asOf={v.asOf} />
            {ins.some((x) => x.k === 'Win estimate') && <p className="aiins__note">The win estimate is a simple model of run rate and wickets in hand - not a forecast from the AI.</p>}
          </section>
          {v.kind === 'real' && detail?.data && (
            <p className="source-line"><button type="button" className="linkbtn" onClick={detail.reload}><RotateCw size={14} aria-hidden="true" />Refresh</button>{detail.data.fetchedAt ? `Scorecard updated ${ago(detail.data.fetchedAt)}` : ''} · CricketData.org</p>
          )}
        </aside>
      </div>
    </div>
  );
}
