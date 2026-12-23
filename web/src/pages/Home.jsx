import { ChevronRight, Bell, BellRing, Globe2, Trophy, ArrowLeftRight } from 'lucide-react';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Link, navigate } from '../router.jsx';
import { TeamLogo, Empty, Avatar, useToast } from '../components/ui.jsx';
import { LiveCard, Badge } from '../components/board.jsx';
import { leagueOf } from '../components/crest.jsx';
import { useEffect, useRef, useState } from 'react';
import { fmtDay, fmtClock } from '../lib/format.js';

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

function countdown(ts, now) {
  const ms = new Date(ts).getTime() - now;
  if (!Number.isFinite(ms)) return '';
  if (ms <= 0) return 'Starting';
  const m = Math.round(ms / 60000);
  if (m < 60) return `Starts in ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `Starts in ${h} h ${m % 60} min`;
  return fmtDay(ts);
}

function Upcoming({ views, openMatch, configured }) {
  const { isWatching, toggleWatch } = usePrefs();
  const toast = useToast();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const list = views.filter((x) => x.state === 'upcoming').slice(0, 6);
  return (
    <section className="stack-s">
      <header className="sec__h"><h2>Upcoming</h2>{list.length ? <Link to="/matches?f=upcoming" className="tbtn">All matches</Link> : null}</header>
      {list.length ? (
        <div className="ups">
          {list.map((x) => {
            const on = isWatching(x.id);
            return (
              <article key={x.id} className="upc">
                <span className="upc__when">{countdown(x.startsAt, now)}</span>
                <button type="button" className="upc__vs" onClick={() => openMatch(x.id)} aria-label={`${x.teams[0].name} v ${x.teams[1].name}, open match`}>
                  <Badge team={x.teams[0]} size={30} /><small>v</small><Badge team={x.teams[1]} size={30} />
                  <span className="upc__clock num"><b>{fmtClock(x.startsAt)}</b><small>{fmtDay(x.startsAt)}</small></span>
                </button>
                <span className="upc__foot"><span>{x.teams[0].short} v {x.teams[1].short}</span><span>{x.format || x.league || ''}</span></span>
                <button type="button" className="btn btn--ghost btn--sm" aria-pressed={on} onClick={() => { toggleWatch(x.id); toast(on ? 'Alert removed' : `You'll get an alert when ${x.teams[0].short} v ${x.teams[1].short} starts`, 'ok'); }}>
                  {on ? <BellRing size={15} aria-hidden="true" /> : <Bell size={15} aria-hidden="true" />}{on ? 'Alert on' : 'Notify me'}
                </button>
              </article>
            );
          })}
        </div>
      ) : <div className="panel"><Empty small title={configured === false ? 'Live scores are switched off' : 'No fixtures coming up'} /></div>}
    </section>
  );
}

/** Live cards side by side; swipe or use the dots. */
function Slider({ children, label }) {
  const ref = useRef(null);
  const [at, setAt] = useState(0);
  const n = children.length;
  const go = (i) => { const el = ref.current; const kid = el?.children[i]; if (kid) el.scrollTo({ left: kid.offsetLeft - el.offsetLeft, behavior: 'smooth' }); };
  return (
    <div className="slider" aria-roledescription="carousel" aria-label={label}>
      <div className="slider__track" ref={ref} onScroll={(e) => { const el = e.currentTarget; const w = el.children[0]?.offsetWidth || 1; setAt(Math.round(el.scrollLeft / (w + 14))); }}>{children}</div>
      {n > 1 && <div className="slider__dots">{Array.from({ length: n }, (_, i) => <button key={i} type="button" aria-label={`Show match ${i + 1} of ${n}`} aria-current={at === i} onClick={() => go(i)} />)}</div>}
    </div>
  );
}

function TopFans({ rows }) {
  return (
    <Panel title="Top fans" sub="Over predictions, this simulator" action={<Link to="/leaderboard" className="tbtn">Leaderboard</Link>}>
      <ol>
        {rows.slice(0, 4).map((r) => (
          <li key={r.userId} className="lbr">
            <span className="lbr__rk num">{r.rank}</span>
            <Avatar name={r.name} />
            <span className="lbr__n"><b>{r.name}{r.sample && <span className="tag-sample">Sample</span>}</b><small>{r.predictions ? `${r.predictions} calls` : ''}</small></span>
            <b className="lbr__p num">{r.points}<small>pts</small></b>
          </li>
        ))}
        {!rows.length && <li><Empty small title="No scores yet">Points land when an over ends. Make a call to get on the board.</Empty></li>}
      </ol>
    </Panel>
  );
}

export default function Home({ mode, v, views, demoViews, m, real, fresh, openMatch, openDemo, onSwitchMode, teamName }) {
  const list = mode === 'demo' ? demoViews : views;
  const others = list.filter((x) => x.state === 'live' && x.id !== v?.id).slice(0, 8);
  const upcoming = list;
  const scoreTo = mode === 'demo' ? '/scorecard' : v ? `/scorecard/${encodeURIComponent(v.id)}` : '/matches';
  const liveOthers = list.filter((x) => x.state === 'live').length;

  const [lg, setLg] = useState('all');
  const live = list.filter((x) => x.state === 'live');
  const leagues = [...new Set(live.map((x) => x.league || x.series).filter(Boolean))].slice(0, 6);
  const inLg = (x) => lg === 'all' || (x.league || x.series) === lg;
  const cards = [v && v.state === 'live' && inLg(v) ? v : null, ...others.filter(inLg)].filter(Boolean);
  const open = (x) => (x.id === v?.id ? navigate(scoreTo) : mode === 'demo' ? openDemo(x.id) : openMatch(x.id));

  const hero = v ? (
    <div className="stack-s">
      {leagues.length > 1 && (
        <div className="lgchips" role="group" aria-label="Leagues">
          <button type="button" className="lgchip" aria-pressed={lg === 'all'} onClick={() => setLg('all')}>All live · {live.length}</button>
          {leagues.map((l) => <button key={l} type="button" className="lgchip" aria-pressed={lg === l} onClick={() => setLg(l)} style={{ '--lc': leagueOf(l).color }}><i aria-hidden="true" />{l}</button>)}
        </div>
      )}
      {cards.length ? (
        <Slider label="Live matches">
          {cards.map((x) => <LiveCard key={x.id} v={x} to={x.id === v.id ? scoreTo : undefined} onOpen={() => open(x)} viewers={x.id === v.id ? m?.viewers : null} />)}
        </Slider>
      ) : v.state !== 'live' ? <LiveCard v={v} to={scoreTo} onOpen={() => navigate(scoreTo)} /> : <div className="panel"><Empty small title="No live match in this league right now" /></div>}
    </div>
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
        </div>
        <div className="cols__b">
          {mode === 'demo' ? <TopFans rows={m.leaderboard || []} /> : null}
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
