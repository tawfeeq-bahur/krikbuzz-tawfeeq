import { useEffect, useMemo, useState } from 'react';
import { Search, RotateCw, Globe2, ChevronRight, KeyRound, X, CalendarDays, MapPin } from 'lucide-react';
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
function MatchTile({ v, onOpen }) {
  const live = v.state === 'live';
  const label = live ? 'Match centre' : v.state === 'upcoming' ? 'Details' : 'Scorecard';
  const side = (t, i) => {
    const sc = t.innings?.length > 1 ? t.innings.map(scoreOf).join(' & ') : t.score ? scoreOf(t.score) : null;
    const ov = t.innings?.length <= 1 && t.score?.overs !== null && t.score?.overs !== undefined ? t.score.overs : null;
    const bat = live && v.batIdx === i;
    return (
      <span className={`mt__team ${bat ? 'is-bat' : ''}`}>
        <TeamLogo team={t} size={36} />
        <span className="mt__name"><b>{t.name}</b><small>{t.short || ''}{bat ? ' · batting' : ''}</small></span>
        {v.state === 'upcoming' ? <span className="mt__score mt__score--none">-</span>
          : sc ? <span className="mt__score num"><b>{sc}</b>{ov !== null && <small>{ov} ov</small>}</span>
            : <span className="mt__score mt__score--none">Yet to bat</span>}
      </span>
    );
  };
  return (
    <article className={`mt mt--${v.state}`}>
      <header className="mt__top">
        <span className="mt__league">{v.league || v.series || v.name}{v.matchNo ? ` · Match ${v.matchNo}` : ''}</span>
        <StatusPill state={v.state} />
      </header>
      <div className="mt__teams">{side(v.teams[0], 0)}{side(v.teams[1], 1)}</div>
      <p className="mt__line">
        {live ? (v.line || (v.batIdx >= 0 ? `${v.teams[v.batIdx].short} batting` : 'In progress'))
          : v.state === 'upcoming' ? startsIn(v.startsAt) : (v.status || 'Match over')}
      </p>
      <footer className="mt__foot">
        <span>{v.state === 'upcoming' ? <><CalendarDays size={13} aria-hidden="true" />{fmtDay(v.startsAt)}, {fmtClock(v.startsAt)}</> : v.venue ? <><MapPin size={13} aria-hidden="true" />{v.venue.split(',')[0]}</> : v.format || ''}</span>
        <button type="button" className={`btn btn--sm ${live ? 'btn--primary' : 'btn--secondary'}`} onClick={() => onOpen(v)} aria-label={`${label}: ${v.teams[0].name} v ${v.teams[1].name}`}>{label}</button>
      </footer>
    </article>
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

  const leagues = demo ? [...new Set(all.map((x) => x.league))] : [];
  const updated = !demo && real.data?.fetchedAt ? `Updated ${ago(real.data.fetchedAt)}` : '';
  const ready = demo ? demoViews.length > 0 : real.data?.configured;

  return (
    <div className="page mx">
      <header className="ph">
        <div className="ph__txt">
          <h1>Matches</h1>
          <p>{demo ? `${demoViews.length || ''} simulated matches across ${leagues.length || 4} leagues` : `Live matches, fixtures and results${updated ? ` · ${updated}` : ''}`}</p>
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
                <header className="mx__sech">
                  {demo && <LeagueMark league={title} size={30} />}
                  <h2>{title}</h2>
                  <small className="num">{list.length} match{list.length === 1 ? '' : 'es'}</small>
                </header>
              )}
              <div className="mx__grid">{list.map((x) => <MatchTile key={x.id} v={x} onOpen={() => open(x)} />)}</div>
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

      <div className="panel">
        <button type="button" className="row" onClick={onSwitchMode}>
          <span className="row__icon"><Globe2 size={16} aria-hidden="true" /></span>
          <span className="row__main"><span className="row__title">{demo ? 'See real matches' : 'Watch the simulator'}</span><span className="row__meta">{demo ? 'Switch to live data for every live game, fixture and result' : 'Fictional leagues with a ball every few seconds'}</span></span>
          <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
        </button>
      </div>
    </div>
  );
}
