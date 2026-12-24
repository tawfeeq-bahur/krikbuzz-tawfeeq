import { useEffect, useMemo, useState } from 'react';
import { Search, RotateCw, Globe2, ChevronRight, ChevronDown, KeyRound, X, CalendarDays, MapPin, Trophy, Radio } from 'lucide-react';
import { createPortal } from 'react-dom';
import { api } from '../api.js';
import { Avatar } from '../components/ui.jsx';
import { winEstimate, projectedTotal } from '../lib/match.js';
import { teamColors } from '../lib/teamColor.js';
import { navigate } from '../router.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Empty, TeamLogo, StatusPill } from '../components/ui.jsx';
import { scoreOf } from '../components/match.jsx';
import { LeagueMark } from '../components/crest.jsx';
import { ago, fmtDay, fmtClock } from '../lib/format.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'result', label: 'Completed' },
  { id: 'following', label: 'Following' },
];

function startsIn(at) {
  const ms = Date.parse(at || 0) - Date.now();
  if (!(ms > 0)) return at ? `${fmtDay(at)}, ${fmtClock(at)}` : '';
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h >= 48) return fmtDay(at);
  return `Starts in ${h ? `${h}h ` : ''}${m}m`;
}

/** One match as a card: league and number, both sides with scores, the state of play, one action. */
function MatchTile({ v, onOpen, selected }) {
  const live = v.state === 'live';
  const label = 'View';
  const side = (t, i) => {
    const sc = t.innings?.length > 1 ? t.innings.map(scoreOf).join(' & ') : t.score ? scoreOf(t.score) : null;
    const ov = t.innings?.length <= 1 && t.score?.overs !== null && t.score?.overs !== undefined ? t.score.overs : null;
    const bat = live && v.batIdx === i;
    return (
      <span className={`mt__team ${bat ? 'is-bat' : ''}`}>
        <TeamLogo team={t} size={36} />
        <span className="mt__name"><b>{t.name}</b><small>{t.short || ''}{bat ? ', batting' : ''}</small></span>
        {v.state === 'upcoming' ? <span className="mt__score mt__score--none">-</span>
          : sc ? <span className="mt__score num"><b>{sc}</b>{ov !== null && <small>{ov} ov</small>}</span>
            : <span className="mt__score mt__score--none">Yet to bat</span>}
      </span>
    );
  };
  return (
    <article className={`mt mt--${v.state} ${selected ? 'is-sel' : ''}`} onClick={(e) => { if (!e.target.closest('button')) onOpen(v); }}>
      <header className="mt__top">
        <span className="mt__league">{v.league || v.series || v.name}{v.matchNo ? `, Match ${v.matchNo}` : ''}</span>
        <StatusPill state={v.state} />
      </header>
      <div className="mt__teams">{side(v.teams[0], 0)}{side(v.teams[1], 1)}</div>
      <p className="mt__line">
        {live ? (v.line || (v.batIdx >= 0 ? `${v.teams[v.batIdx].short} batting` : 'In progress'))
          : v.state === 'upcoming' ? startsIn(v.startsAt) : (v.status || 'Match over')}
      </p>
      <footer className="mt__foot">
        <span>{v.state === 'upcoming' ? <><CalendarDays size={13} aria-hidden="true" />{fmtDay(v.startsAt)}, {fmtClock(v.startsAt)}</> : v.venue ? <><MapPin size={13} aria-hidden="true" />{v.venue.split(',')[0]}</> : v.format || ''}</span>
        <button type="button" className="btn btn--sm btn--secondary" onClick={() => onOpen(v)} aria-label={`${label}: ${v.teams[0].name} v ${v.teams[1].name}`}>{label}</button>
      </footer>
    </article>
  );
}

/** Top fans for one simulator match, from the season board. */
function useTopFans(id) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    setRows(null);
    api(`/matches/${encodeURIComponent(id)}/leaderboard?limit=5`).then((d) => live && setRows(d.leaderboard || [])).catch(() => live && setRows([]));
    return () => { live = false; };
  }, [id]);
  return rows;
}

/** The side panel a match card opens: the score, what's likely, a call to make, the best fans. */
function MatchDrawer({ v, demo, onClose, onOpen }) {
  const fans = useTopFans(demo ? v.id : null);
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  const cols = teamColors(v.teams);
  const est = winEstimate(v);
  const proj = v.state === 'live' && !v.target ? projectedTotal(v) : null;
  const live = v.state === 'live';
  const bat = live && v.batIdx >= 0 ? v.teams[v.batIdx] : null;
  const pctA = est ? (est.team.short === v.teams[0].short ? est.pct : 100 - est.pct) : null;
  return createPortal(
    <>
      <div className="drw__scrim" onClick={onClose} aria-hidden="true" />
      <aside className="drw" role="dialog" aria-modal="true" aria-label={`${v.teams[0].name} v ${v.teams[1].name}`}>
        <header className="drw__h">
          <div><p className="drw__lg">{v.league || v.series}{v.matchNo ? `, match ${v.matchNo}` : ''}</p><h2>{v.teams[0].short} v {v.teams[1].short}</h2></div>
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Close" autoFocus><X size={20} aria-hidden="true" /></button>
        </header>
        <div className="drw__body">
          <section className="drw__sc">
            {v.teams.map((t, i) => (
              <div key={t.short} className={`drw__t ${live && v.batIdx === i ? 'is-bat' : ''}`} style={{ '--tc': cols[i] }}>
                <TeamLogo team={t} size={40} />
                <span className="drw__tn"><b>{t.name}</b><small>{live && v.batIdx === i ? 'Batting' : t.score ? `${t.score.overs} overs` : v.state === 'upcoming' ? '' : 'Yet to bat'}</small></span>
                <b className="drw__ts num">{t.score ? `${t.score.runs}/${t.score.wickets}` : '-'}</b>
              </div>
            ))}
            <p className="drw__line">{live ? (v.line || (bat ? `${bat.short} batting` : 'In progress')) : v.state === 'upcoming' ? startsIn(v.startsAt) : (v.status || 'Match over')}</p>
          </section>

          {(est || proj) && (
            <section className="drw__box">
              <h3>How it's going</h3>
              {proj && <p className="drw__kv"><span>Projected score</span><b className="num">{proj}</b><small>{bat ? `${bat.short} at ${v.crr?.toFixed(2) ?? '-'} an over` : ''}</small></p>}
              {est && (
                <div className="drw__win">
                  <p><span style={{ color: cols[0] }}>{v.teams[0].short} {pctA}%</span><small>Win chance</small><span style={{ color: cols[1] }}>{v.teams[1].short} {100 - pctA}%</span></p>
                  <div className="drw__bar"><i style={{ width: `${pctA}%`, background: cols[0] }} /><i style={{ width: `${100 - pctA}%`, background: cols[1] }} /></div>
                </div>
              )}
            </section>
          )}

          {demo && live && (
            <section className="drw__box">
              <h3>Predict the next over</h3>
              <div className="buckets">
                {[['0-5', 'Quiet over'], ['6-10', 'Steady'], ['11+', 'Big over']].map(([b, s]) => (
                  <button key={b} type="button" className="bucket" onClick={() => onOpen(v, '/predict')}><b>{b}</b><small>{s}</small></button>
                ))}
              </div>
              <p className="hint">10 points for the right range, 3 if you're one off.</p>
            </section>
          )}
          {!demo && v.state !== 'result' && (
            <section className="drw__box">
              <h3>Pick the winner</h3>
              <button type="button" className="row" onClick={() => navigate('/predict')}>
                <span className="row__icon"><Trophy size={16} aria-hidden="true" /></span>
                <span className="row__main"><span className="row__title">{v.state === 'upcoming' ? '10 points before the start' : '5 points while it\'s live'}</span></span>
                <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
              </button>
            </section>
          )}

          {demo && (
            <section className="drw__box">
              <h3>Top fans</h3>
              {fans === null ? <div className="skel" style={{ height: 120 }} />
                : fans.length ? (
                  <ol className="drw__fans">
                    {fans.map((r) => (
                      <li key={r.userId} className="lbr">
                        <span className="lbr__rk num">{r.rank}</span>
                        <Avatar name={r.name} />
                        <span className="lbr__n"><b>{r.name}</b><small>{r.predictions ? `${r.predictions} calls` : ''}</small></span>
                        <b className="lbr__p num">{r.points}<small>pts</small></b>
                      </li>
                    ))}
                  </ol>
                ) : <p className="hint">No points yet. They land when an over ends.</p>}
            </section>
          )}
        </div>
        <footer className="drw__f">
          <button type="button" className="btn btn--primary btn--block" onClick={() => onOpen(v)}><Radio size={16} aria-hidden="true" />{live ? 'Watch this match' : 'Open this match'}</button>
        </footer>
      </aside>
    </>,
    document.body,
  );
}

export default function Matches({ mode, views, demoViews, real, query, openMatch, openDemo, onSwitchMode }) {
  const [q, setQ] = useState(() => query?.get('q') || '');
  useEffect(() => { const x = query?.get('q'); if (x !== null && x !== undefined) setQ(x); }, [query?.get('q')]); // eslint-disable-line react-hooks/exhaustive-deps
  const { isFollowing } = usePrefs();
  const demo = mode === 'demo';
  const all = demo ? demoViews : views;
  const f = FILTERS.some((x) => x.id === query.get('f')) ? query.get('f') : 'all';
  const setF = (id) => navigate(id === 'all' ? '/matches' : `/matches?f=${id}`, { replace: true });
  const open = (x, to) => (demo ? openDemo(x.id, to) : openMatch(x.id, to));
  const [selId, setSelId] = useState(null);
  const sel = all.find((x) => x.id === selId) || null;

  const counts = useMemo(() => ({
    all: all.length,
    live: all.filter((x) => x.state === 'live').length,
    upcoming: all.filter((x) => x.state === 'upcoming').length,
    result: all.filter((x) => x.state === 'result').length,
    following: all.filter((x) => x.teams.some((t) => isFollowing(t.name))).length,
  }), [all, isFollowing]);

  const term = q.trim().toLowerCase();
  const found = (x) => !term || `${x.name} ${x.series} ${x.league || ''} ${x.venue} ${x.teams.map((t) => `${t.name} ${t.short}`).join(' ')}`.toLowerCase().includes(term);
  const shown = useMemo(() => all.filter((x) => (f === 'all' ? true : f === 'following' ? x.teams.some((t) => isFollowing(t.name)) : x.state === f)).filter(found), [all, f, q, isFollowing]); // eslint-disable-line react-hooks/exhaustive-deps

  const after = shown;

  // Demo: group the rest by league, so the league name is what you scan for.
  // Live data: live, then upcoming, then results.
  const groups = demo
    ? [...new Set(after.map((x) => x.league))].map((l) => [l, after.filter((x) => x.league === l)])
    : f === 'all'
      ? [['Live now', after.filter((x) => x.state === 'live')], ['Upcoming', after.filter((x) => x.state === 'upcoming')], ['Completed', after.filter((x) => x.state === 'result')]]
      : [[null, after]];

  // Phones start with one section open, so the page is a list of leagues and not an endless scroll.
  const [flip, setFlip] = useState({});
  const phone = useMemo(() => window.matchMedia('(max-width: 760px)').matches, []);
  const withFollowed = groups.filter(([, list]) => list.some((x) => x.teams.some((t) => isFollowing(t.name)))).map(([t]) => t);
  const firstFull = groups.find(([, list]) => list.length)?.[0];
  const isOpen = (title) => (!title || term ? true : flip[title] ?? (!phone || (withFollowed.length ? withFollowed.includes(title) : title === firstFull)));

  const leagues = demo ? [...new Set(all.map((x) => x.league))] : [];
  const updated = !demo && real.data?.fetchedAt ? `Updated ${ago(real.data.fetchedAt)}` : '';
  const ready = demo ? demoViews.length > 0 : real.data?.configured;

  return (
    <div className="page mx">
      <header className="ph">
        <div className="ph__txt">
          <h1>Pick a match</h1>
          <p>{demo ? `${demoViews.length || ''} simulated matches across ${leagues.length || 4} leagues. Open one to see the score, make a call, then watch it.` : `Live matches, fixtures and results${updated ? `, ${updated}` : ''}`}</p>
        </div>
        {!demo && real.data?.configured && <div className="ph__end"><button type="button" className="btn btn--secondary btn--sm" onClick={() => real.refresh()}><RotateCw size={15} className={real.loading ? 'spin' : ''} aria-hidden="true" />Refresh</button></div>}
      </header>

      <div className="mx__bar">
        <label className="search">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={demo ? 'Team, league or ground' : 'Team or series'} aria-label="Search matches" />
          {q && <button type="button" className="iconbtn iconbtn--sm" onClick={() => setQ('')} aria-label="Clear search"><X size={16} aria-hidden="true" /></button>}
        </label>
        <div className="utabs" role="tablist" aria-label="Filter matches">
          {FILTERS.filter((x) => (x.id !== 'following' || counts.following > 0 || f === 'following') && (x.id === 'all' || counts[x.id] > 0 || f === x.id || !demo)).map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={f === x.id} className="utabs__t" onClick={() => setF(x.id)}>
              {x.label}<span className="utabs__n num">{counts[x.id]}</span>
            </button>
          ))}
        </div>
      </div>

      {!demo && !real.data && real.loading && <div className="skel" style={{ height: 320 }} />}
      {demo && !demoViews.length && <div className="skel" style={{ height: 320 }} />}
      {!demo && real.data && !real.data.configured && <div className="panel"><Empty icon={KeyRound} title="Live scores are switched off" action={<button type="button" className="btn btn--primary" onClick={onSwitchMode}>Watch the simulator</button>}>The server needs a CricketData.org key.</Empty></div>}

      {ready && (
        <>
          {groups.filter(([, list]) => list.length).map(([title, list]) => (
            <section key={title || 'all'} className="mx__sec" aria-label={title || 'Matches'}>
              {title && (
                <header className="mx__sech"><button type="button" aria-expanded={isOpen(title)} onClick={() => { const was = isOpen(title); setFlip((x) => ({ ...x, [title]: !was })); }}>
                  {demo && <LeagueMark league={title} size={30} />}
                  <h2>{title}</h2>
                  <small className="num">{list.length} match{list.length === 1 ? '' : 'es'}</small>
                  <ChevronDown size={22} aria-hidden="true" />
                </button></header>
              )}
              {isOpen(title) && <div className="mx__grid">{list.map((x) => <MatchTile key={x.id} v={x} selected={x.id === selId} onOpen={() => setSelId(x.id)} />)}</div>}
            </section>
          ))}

          {!shown.length && (
            <div className="panel">
              <Empty icon={Search} title={q ? `No matches for "${q}"` : f === 'following' ? 'No matches for teams you follow' : 'Nothing here right now'}>
                {f === 'following' ? 'Open a match and follow a team to see its matches here.' : 'Try another filter or clear the search.'}
              </Empty>
            </div>
          )}

          {!demo && <p className="note">Scores from CricketData.org, shared by every fan and refreshed every few minutes.</p>}
        </>
      )}

      {sel && <MatchDrawer v={sel} demo={demo} onClose={() => setSelId(null)} onOpen={(x, to) => { setSelId(null); open(x, to); }} />}

      <div className="panel">
        <button type="button" className="row" onClick={onSwitchMode}>
          <span className="row__icon"><Globe2 size={16} aria-hidden="true" /></span>
          <span className="row__main"><span className="row__title">{demo ? 'See real matches' : 'Watch the simulator'}</span><span className="row__meta">{demo ? 'Switch to live data for every live game, fixture and result' : 'Simulated leagues with a ball every few seconds'}</span></span>
          <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
        </button>
      </div>
    </div>
  );
}
