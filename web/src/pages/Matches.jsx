import { useMemo, useState } from 'react';
import { Search, RotateCw, Globe2, ChevronRight, KeyRound, X, Trophy, Flame, CalendarDays, MapPin } from 'lucide-react';
import { navigate } from '../router.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Empty, TeamLogo, StatusPill } from '../components/ui.jsx';
import { ScoreCard, scoreOf } from '../components/match.jsx';
import { LeagueMark, leagueOf } from '../components/crest.jsx';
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

/** One match as a card: status, the two sides face to face, one clear action. */
function MatchTile({ v, onOpen }) {
  const live = v.state === 'live';
  const corner = v.state === 'upcoming' ? startsIn(v.startsAt) : v.state === 'result' ? (v.startsAt ? fmtDay(v.startsAt) : v.matchNo ? `Match ${v.matchNo}` : '') : (v.matchNo ? `Match ${v.matchNo}` : v.format || '');
  const side = (t, i) => {
    const sc = t.innings?.length > 1 ? t.innings.map(scoreOf).join(' & ') : t.score ? scoreOf(t.score) : null;
    const ov = t.innings?.length <= 1 && t.score?.overs !== null && t.score?.overs !== undefined ? t.score.overs : null;
    const bat = live && v.batIdx === i;
    return (
      <span className={`mt__side ${bat ? 'is-bat' : ''}`}>
        <TeamLogo team={t} size={56} />
        <b className="mt__code">{t.short || t.name}</b>
        {v.state !== 'upcoming' && <span className="mt__score num">{sc || 'Yet to bat'}{sc && ov !== null ? <small> ({ov})</small> : null}</span>}
      </span>
    );
  };
  return (
    <button type="button" className={`mt mt--${v.state}`} onClick={() => onOpen(v)} aria-label={`${v.teams[0].name} v ${v.teams[1].name}. ${live ? 'Watch live' : v.state === 'upcoming' ? 'View details' : 'View scorecard'}`}>
      <span className="mt__top"><StatusPill state={v.state} /><span>{corner}</span></span>
      <span className="mt__league">{v.kind === 'demo' && <LeagueMark league={v.league} size={22} />}<span>{v.league || v.series || v.name}</span></span>
      <span className="mt__face">{side(v.teams[0], 0)}<span className="mt__vs" aria-hidden="true">VS</span>{side(v.teams[1], 1)}</span>
      <span className="mt__line">
        {live ? (v.line || (v.batIdx >= 0 ? `${v.teams[v.batIdx].short} batting` : 'In progress'))
          : v.state === 'upcoming' ? <><CalendarDays size={13} aria-hidden="true" />{fmtDay(v.startsAt)}, {fmtClock(v.startsAt)}{v.venue ? <> <MapPin size={13} aria-hidden="true" />{v.venue.split(',')[0]}</> : null}</>
            : (v.status || 'Match over')}
      </span>
      <span className="mt__btn">{live ? 'Watch Live' : v.state === 'upcoming' ? 'View Details' : 'View Scorecard'}<ChevronRight size={15} aria-hidden="true" /></span>
    </button>
  );
}

/** The closest finishes first: a chase with few runs needed per ball left. */
function popularity(v) {
  if (v.state !== 'live') return 99;
  if (v.target && v.limitBalls) {
    const need = Math.max(0, v.target - (v.runs || 0));
    const left = Math.max(1, v.limitBalls - v.balls);
    return Math.abs(need / left - 1.3);
  }
  return 5 - (v.balls || 0) / 60;
}

export default function Matches({ mode, v: current, views, demoViews, real, query, openMatch, openDemo, onSwitchMode }) {
  const [q, setQ] = useState('');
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

  const featured = !term && (f === 'all' || f === 'live') ? (shown.find((x) => x.id === current?.id && x.state === 'live') || shown.find((x) => x.state === 'live')) : null;
  const rest = shown.filter((x) => x !== featured);
  const top = featured ? rest.slice(0, 2) : [];
  const after = featured ? rest.slice(2) : rest;

  // Demo: group the rest by league, so the league name is what you scan for.
  // Live data: live, then upcoming, then results.
  const groups = demo
    ? [...new Set(after.map((x) => x.league))].map((l) => [l, after.filter((x) => x.league === l)])
    : f === 'all'
      ? [['Live now', after.filter((x) => x.state === 'live')], ['Upcoming', after.filter((x) => x.state === 'upcoming')], ['Completed', after.filter((x) => x.state === 'result')]]
      : [[null, after]];

  const popular = [...all].filter((x) => x.state !== 'result').sort((a, b) => popularity(a) - popularity(b)).slice(0, 4);
  const leagues = demo ? [...new Set(all.map((x) => x.league))] : [];
  const bigLeague = demo
    ? leagues.map((l) => ({ name: l, n: all.filter((x) => x.league === l && x.state === 'live').length })).sort((a, b) => b.n - a.n)[0]
    : (() => { const by = {}; for (const x of all) by[x.series] = (by[x.series] || 0) + 1; const name = Object.keys(by).sort((a, b) => by[b] - by[a])[0]; return name ? { name, n: by[name] } : null; })();
  const updated = !demo && real.data?.fetchedAt ? `Updated ${ago(real.data.fetchedAt)}` : '';
  const ready = demo ? demoViews.length > 0 : real.data?.configured;

  return (
    <div className="page mx">
      <header className="mx__head">
        <span className="mx__cup" aria-hidden="true"><Trophy size={30} strokeWidth={2} /></span>
        <div className="mx__title">
          <h1>Matches</h1>
          <p>{demo ? `${demoViews.length || ''} simulated matches across ${leagues.length || 4} leagues. Tap one to open its match centre.` : `Live matches, upcoming fixtures and results${updated ? `. ${updated}` : ''}`}</p>
        </div>
        {!demo && real.data?.configured && <button type="button" className="iconbtn" onClick={() => real.refresh()} aria-label="Refresh matches"><RotateCw size={18} className={real.loading ? 'spin' : ''} aria-hidden="true" /></button>}
      </header>

      <div className="mx__bar">
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={demo ? 'Search teams, league or ground' : 'Search teams or series'} aria-label="Search matches" />
          {q && <button type="button" className="iconbtn" style={{ width: 32, height: 32, marginRight: -8 }} onClick={() => setQ('')} aria-label="Clear search"><X size={16} aria-hidden="true" /></button>}
        </label>
        <div className="mx__filters" role="tablist" aria-label="Filter matches">
          {FILTERS.filter((x) => (x.id !== 'following' || counts.following > 0 || f === 'following') && (x.id === 'all' || counts[x.id] > 0 || f === x.id || !demo)).map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={f === x.id} className={`mx__f mx__f--${x.id}`} onClick={() => setF(x.id)}>
              {x.id !== 'all' && x.id !== 'following' && <i aria-hidden="true" />}{x.label}<span className="num">{counts[x.id]}</span>
            </button>
          ))}
        </div>
      </div>

      {!demo && !real.data && real.loading && <div className="skel" style={{ height: 320 }} />}
      {demo && !demoViews.length && <div className="skel" style={{ height: 320 }} />}
      {!demo && real.data && !real.data.configured && <div className="group"><Empty icon={KeyRound} title="Live scores are switched off" action={<button type="button" className="btn btn--primary" onClick={onSwitchMode}>Watch the demo</button>}>The server needs a CricketData.org key.</Empty></div>}

      {ready && (
        <>
          {featured && (
            <div className="mx__top">
              <ScoreCard v={featured} variant="hero" detail={false}>
                <div className="score__actions">
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => open(featured)}>Open match centre</button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => open(featured, '/predict')}>{demo ? 'Predict the next over' : 'Pick the winner'}</button>
                </div>
              </ScoreCard>
              {top.map((x) => <MatchTile key={x.id} v={x} onOpen={() => open(x)} />)}
            </div>
          )}

          {groups.filter(([, list]) => list.length).map(([title, list]) => (
            <section key={title || 'all'} className="mx__sec" aria-label={title || 'Matches'}>
              {title && (
                <h2 className="mx__sech">
                  {demo && <LeagueMark league={title} size={34} />}
                  <span>{title}</span>
                  <small className="num">{list.length} match{list.length === 1 ? '' : 'es'}</small>
                </h2>
              )}
              <div className="mx__grid">{list.map((x) => <MatchTile key={x.id} v={x} onOpen={() => open(x)} />)}</div>
            </section>
          ))}

          {!shown.length && (
            <div className="group">
              <Empty icon={Search} title={q ? `No matches for "${q}"` : f === 'following' ? 'No matches for teams you follow' : 'Nothing here right now'}>
                {f === 'following' ? 'Open a scorecard and follow a team to see its matches here.' : 'Try another filter.'}
              </Empty>
            </div>
          )}

          {(bigLeague || popular.length > 0) && !term && f === 'all' && (
            <div className="mx__foot">
              {bigLeague && (
                <div className="mx__promo" style={{ '--lc': demo ? leagueOf(bigLeague.name).color : '#F7B93C' }}>
                  {demo ? <LeagueMark league={bigLeague.name} size={88} /> : <span className="mx__cup mx__cup--lg" aria-hidden="true"><Trophy size={48} /></span>}
                  <div>
                    <b>{bigLeague.name}</b>
                    <p>{demo ? `${bigLeague.n} match${bigLeague.n === 1 ? '' : 'es'} live right now` : `${bigLeague.n} match${bigLeague.n === 1 ? '' : 'es'} in the feed`}</p>
                    <button type="button" className="btn btn--primary btn--sm" onClick={() => setQ(bigLeague.name)}>See its matches</button>
                  </div>
                </div>
              )}
              {popular.length > 0 && (
                <div className="mx__pop">
                  <h2><Flame size={18} aria-hidden="true" />Closest contests</h2>
                  <ul>
                    {popular.map((x) => (
                      <li key={x.id}>
                        <button type="button" onClick={() => open(x)}>
                          <span className="mx__popteams"><TeamLogo team={x.teams[0]} size={26} /><b>{x.teams[0].short}</b><small>vs</small><b>{x.teams[1].short}</b><TeamLogo team={x.teams[1]} size={26} /></span>
                          <small className="mx__popline">{x.state === 'upcoming' ? startsIn(x.startsAt) : x.line || 'In progress'}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {!demo && <p className="note">Scores from CricketData.org, shared by every fan and refreshed every few minutes.</p>}
        </>
      )}

      <div className="group">
        <button type="button" className="row" onClick={onSwitchMode}>
          <span className="row__icon"><Globe2 size={16} aria-hidden="true" /></span>
          <span className="row__main"><span className="row__title">{demo ? 'See real matches' : 'Watch the simulator'}</span><span className="row__meta">{demo ? 'Switch to live data for every live game, fixture and result' : 'Fictional leagues with a ball every few seconds'}</span></span>
          <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
        </button>
      </div>
    </div>
  );
}
