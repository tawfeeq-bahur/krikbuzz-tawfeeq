import { ChevronRight, Bell, BellRing, Globe2, Trophy, Radio, ArrowLeftRight, Target, Info } from 'lucide-react';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Link, navigate } from '../router.jsx';
import { TeamLogo, Empty, Avatar, useToast } from '../components/ui.jsx';
import { ScoreCard, MatchRow } from '../components/match.jsx';
import { fmtDay, fmtClock } from '../lib/format.js';
import { demoInnings } from '../lib/innings.js';
import { winEstimate, projectedTotal, oversText } from '../lib/match.js';

/** A titled card. Title in sentence case, one optional action on the right. */
function Panel({ title, sub, action, children, className = '' }) {
  return (
    <section className={`panel ${className}`}>
      <header className="panel__head">
        <div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** The four numbers a fan checks between balls. */
function Kpis({ v, inn }) {
  if (!v || v.state !== 'live') return null;
  const est = winEstimate(v);
  const proj = !v.target ? projectedTotal(v) : null;
  const left = v.limitBalls ? Math.max(0, v.limitBalls - v.balls) : null;
  const p = inn?.partnership;
  const items = [
    { k: 'Run rate', v: v.crr != null ? v.crr.toFixed(2) : '-', s: v.overs != null ? `${v.overs} overs bowled` : 'Current' },
    v.target
      ? { k: 'Required rate', v: v.rrr ? v.rrr.toFixed(2) : '-', s: left != null ? `${Math.max(0, v.target - (v.runs || 0))} from ${left} balls` : `Target ${v.target}` }
      : { k: 'Projected', v: proj ?? '-', s: v.limitBalls ? `At this rate, ${v.limitBalls / 6} overs` : 'At this rate' },
    est ? { k: 'Win estimate', v: `${est.team.short || est.team.name} ${est.pct}%`, s: 'Run-rate model, not AI', bar: est.pct } : { k: 'Overs left', v: left != null ? oversText(left) : '-', s: 'In this innings' },
    p ? { k: 'Partnership', v: p.runs, s: `Current stand, ${p.balls} balls` } : { k: 'Wickets in hand', v: v.wickets != null ? 10 - v.wickets : '-', s: 'Batting side' },
  ];
  return (
    <div className="kpis">
      {items.map((x) => (
        <div key={x.k} className="kpi">
          <span className="kpi__k">{x.k}{x.k === 'Win estimate' && <Info size={13} aria-label="Worked out from the run rate and wickets, not by AI" />}</span>
          <b className="kpi__v num">{x.v}{x.small && <small>{x.small}</small>}</b>
          {x.bar != null && <span className="kpi__bar" aria-hidden="true"><span style={{ width: `${x.bar}%` }} /></span>}
          <span className="kpi__s">{x.s}</span>
        </div>
      ))}
    </div>
  );
}

function Upcoming({ views, openMatch, configured }) {
  const { isWatching, toggleWatch } = usePrefs();
  const toast = useToast();
  const list = views.filter((x) => x.state === 'upcoming').slice(0, 4);
  return (
    <Panel title="Upcoming" action={list.length ? <Link to="/matches?f=upcoming" className="tbtn">All matches</Link> : null}>
      <ul className="list">
        {list.length ? list.map((x) => {
          const on = isWatching(x.id);
          return (
            <li key={x.id} className="up">
              <button type="button" className="up__main" onClick={() => openMatch(x.id)}>
                <span className="up__logos"><TeamLogo team={x.teams[0]} size={28} /><TeamLogo team={x.teams[1]} size={28} /></span>
                <span className="up__t"><b>{x.teams[0].short} v {x.teams[1].short}</b><small>{fmtDay(x.startsAt)}, {fmtClock(x.startsAt)}{x.league || x.series ? ` · ${x.league || x.series}` : ''}</small></span>
              </button>
              <button type="button" className="btn btn--ghost btn--sm" aria-pressed={on} onClick={() => { toggleWatch(x.id); toast(on ? 'Alert removed' : `You'll get an alert when ${x.teams[0].short} v ${x.teams[1].short} starts`, 'ok'); }}>
                {on ? <BellRing size={15} aria-hidden="true" /> : <Bell size={15} aria-hidden="true" />}{on ? 'Alert on' : 'Notify'}
              </button>
            </li>
          );
        }) : <li><Empty small title={configured === false ? 'Live scores are switched off' : 'No fixtures coming up'} /></li>}
      </ul>
    </Panel>
  );
}

function TopFans({ rows }) {
  return (
    <Panel title="Top fans" sub="Over predictions, this simulator" action={<Link to="/leaderboard" className="tbtn">Leaderboard</Link>}>
      <ol className="list fans">
        {rows.slice(0, 5).map((r) => (
          <li key={r.userId} className="fan">
            <span className={`rank ${r.rank <= 3 ? 'rank--top' : ''} num`}>{r.rank}</span>
            <Avatar name={r.name} />
            <span className="fan__n">{r.name}{r.sample && <span className="tag-sample">Sample</span>}</span>
            <b className="num">{r.points} pts</b>
          </li>
        ))}
        {!rows.length && <li><Empty small title="No scores yet">Points land when an over ends. Make a call to get on the board.</Empty></li>}
      </ol>
    </Panel>
  );
}

export default function Home({ mode, v, views, demoViews, m, real, fresh, openMatch, openDemo, onSwitchMode, teamName }) {
  const list = mode === 'demo' ? demoViews : views;
  const others = list.filter((x) => x.state === 'live' && x.id !== v?.id).slice(0, 4);
  const upcoming = list;
  const innings = v && mode === 'demo' ? demoInnings(v.card, teamName) : [];
  const cur = innings[innings.length - 1];
  const scoreTo = mode === 'demo' ? '/scorecard' : v ? `/scorecard/${encodeURIComponent(v.id)}` : '/matches';
  const liveOthers = list.filter((x) => x.state === 'live').length;

  const hero = v ? (
    <ScoreCard v={v} fresh={fresh} variant="hero" detail={false}>
      <div className="hc__actions">
        <Link to={scoreTo} className="btn btn--secondary"><Radio size={16} aria-hidden="true" />Match centre</Link>
        <Link to="/predict" className="btn btn--primary"><Target size={16} aria-hidden="true" />{mode === 'demo' ? 'Predict the next over' : 'Pick the winner'}</Link>
      </div>
    </ScoreCard>
  ) : (
    <div className="panel">
      {mode === 'live' && real.data && !real.data.configured ? <Empty title="Live scores are switched off on this server" action={<button type="button" className="btn btn--primary" onClick={onSwitchMode}>Watch the simulator</button>}>The server needs a CricketData.org key.</Empty>
        : mode === 'live' && real.data ? <Empty title="No match in progress right now" action={<Link to="/matches" className="btn btn--primary">Browse matches</Link>}>See upcoming fixtures and recent results.</Empty>
          : <div className="skel" style={{ height: 300 }} />}
    </div>
  );

  return (
    <div className="page">
      <header className="ph">
        <div className="ph__txt">
          <h1>{v?.state === 'live' ? 'Live now' : 'Match centre'}</h1>
          <p>{v ? [v.league || v.series, v.matchNo ? `Match ${v.matchNo}` : v.format, v.venue].filter(Boolean).join(' · ') : 'Live cricket'}{liveOthers > 1 ? ` · ${liveOthers - 1} more live` : ''}</p>
        </div>
        <div className="ph__end"><Link to="/matches" className="btn btn--secondary btn--sm"><ArrowLeftRight size={15} aria-hidden="true" />Change match</Link></div>
      </header>

      {hero}
      <Kpis v={v} inn={cur} />

      <div className="cols">
        <div className="cols__a">
          {mode === 'demo' ? (
            <Panel title="Predict the next over" sub="How many runs will the next over go for?" action={<span className="pts">+10 pts</span>}>
              <Link to="/predict" className="buckets buckets--link" aria-label="Open predictions">
                {[['0-5', 'Quiet over'], ['6-10', 'Steady'], ['11+', 'Big over']].map(([b, s]) => <span key={b} className="bucket"><b>{b}</b><small>{s}</small></span>)}
              </Link>
              <p className="hint">10 points for the right range, 3 if you're one range off. Calls lock when the first ball is bowled.</p>
            </Panel>
          ) : (
            <Panel title="Winner picks" sub="10 points before the start, 5 once it's live">
              <button type="button" className="row" onClick={() => navigate('/predict')}>
                <span className="row__icon"><Trophy size={16} aria-hidden="true" /></span>
                <span className="row__main"><span className="row__title">Pick who wins</span><span className="row__meta">Open matches and your picks</span></span>
                <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
              </button>
            </Panel>
          )}
          {mode === 'demo' ? <TopFans rows={m.leaderboard || []} /> : null}
        </div>
        <div className="cols__b">
          {others.length > 0 && (
            <Panel title="Other live matches" sub={mode === 'demo' ? 'Around the leagues' : 'Live now'} action={<Link to={mode === 'demo' ? '/matches?f=live' : '/matches?f=live'} className="tbtn">See all</Link>}>
              <div className="mlist">{others.map((x) => <MatchRow key={x.id} v={x} onOpen={() => (mode === 'demo' ? openDemo(x.id) : openMatch(x.id))} />)}</div>
            </Panel>
          )}
          {mode === 'live' && <Upcoming views={upcoming} openMatch={openMatch} configured={real.data?.configured} />}
          {mode === 'demo' && (
            <button type="button" className="panel row row--cta" onClick={onSwitchMode}>
              <span className="row__icon"><Globe2 size={16} aria-hidden="true" /></span>
              <span className="row__main"><span className="row__title">Follow real matches</span><span className="row__meta">Official scores from CricketData.org</span></span>
              <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
