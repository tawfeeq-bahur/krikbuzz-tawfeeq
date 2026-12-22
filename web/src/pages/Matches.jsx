import { useMemo, useState } from 'react';
import { Search, RotateCw, Globe2, ChevronRight, KeyRound, X } from 'lucide-react';
import { navigate } from '../router.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { PageHeader, Section, Empty } from '../components/ui.jsx';
import { MatchRow, ScoreCard } from '../components/match.jsx';
import { ago } from '../lib/format.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'result', label: 'Results' },
  { id: 'following', label: 'Following' },
];

export default function Matches({ mode, views, demo, real, query, openMatch, onSwitchMode, fresh }) {
  const [q, setQ] = useState('');
  const { isFollowing } = usePrefs();
  const f = FILTERS.some((x) => x.id === query.get('f')) ? query.get('f') : 'all';
  const setF = (id) => navigate(id === 'all' ? '/matches' : `/matches?f=${id}`, { replace: true });

  const counts = useMemo(() => ({
    all: views.length,
    live: views.filter((x) => x.state === 'live').length,
    upcoming: views.filter((x) => x.state === 'upcoming').length,
    result: views.filter((x) => x.state === 'result').length,
    following: views.filter((x) => x.teams.some((t) => isFollowing(t.name))).length,
  }), [views, isFollowing]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return views.filter((x) => (f === 'all' ? true : f === 'following' ? x.teams.some((t) => isFollowing(t.name)) : x.state === f))
      .filter((x) => !term || `${x.name} ${x.series} ${x.venue} ${x.teams.map((t) => `${t.name} ${t.short}`).join(' ')}`.toLowerCase().includes(term));
  }, [views, f, q, isFollowing]);

  if (mode === 'demo') {
    return (
      <div className="page page--narrow">
        <PageHeader title="Matches" sub="The simulator runs one match on repeat" />
        <div className="group">{demo ? <MatchRow v={demo} onOpen={() => navigate('/scorecard')} /> : <div className="skel" style={{ height: 120 }} />}</div>
        <div className="group">
          <button type="button" className="row" onClick={onSwitchMode}>
            <span className="row__icon"><Globe2 size={16} aria-hidden="true" /></span>
            <span className="row__main"><span className="row__title">See real matches</span><span className="row__meta">Switch to live data for every live game, fixture and result</span></span>
            <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
          </button>
        </div>
      </div>
    );
  }

  const featured = (f === 'all' || f === 'live') && !q ? shown.find((x) => x.state === 'live') : null;
  const groups = f === 'all'
    ? [['Live now', shown.filter((x) => x.state === 'live' && x !== featured)], ['Upcoming', shown.filter((x) => x.state === 'upcoming')], ['Results', shown.filter((x) => x.state === 'result')]]
    : [[null, shown.filter((x) => x !== featured)]];
  const updated = real.data?.fetchedAt ? `Updated ${ago(real.data.fetchedAt)}` : '';

  return (
    <div className="page">
      <PageHeader title="Pick a match" sub={`Tap any match to open its live centre${updated ? `. ${updated}` : ''}`} end={real.data?.configured ? <button type="button" className="iconbtn" onClick={() => real.refresh()} aria-label="Refresh matches"><RotateCw size={18} className={real.loading ? 'spin' : ''} aria-hidden="true" /></button> : null} />
      <div className="stack">
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search teams or series" aria-label="Search matches" />
          {q && <button type="button" className="iconbtn" style={{ width: 32, height: 32, marginRight: -8 }} onClick={() => setQ('')} aria-label="Clear search"><X size={16} aria-hidden="true" /></button>}
        </label>
        <div className="chips" role="tablist" aria-label="Filter matches">
          {FILTERS.filter((x) => x.id !== 'following' || counts.following > 0 || f === 'following').map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={f === x.id} className="chip" onClick={() => setF(x.id)}>
              {x.label} <span className="num">{counts[x.id]}</span>
            </button>
          ))}
        </div>
      </div>

      {!real.data && real.loading && <div className="skel" style={{ height: 320 }} />}
      {real.data && !real.data.configured && <div className="group"><Empty icon={KeyRound} title="Live scores are switched off" action={<button type="button" className="btn btn--primary" onClick={onSwitchMode}>Watch the demo</button>}>The server needs a CricketData.org key.</Empty></div>}

      {real.data?.configured && (
        <>
          {featured && (
            <ScoreCard v={featured} variant="hero" detail={false}>
              <div className="score__actions">
                <button type="button" className="btn btn--primary btn--sm" onClick={() => openMatch(featured.id)}>Open match centre</button>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => openMatch(featured.id, '/predict')}>Pick the winner</button>
              </div>
            </ScoreCard>
          )}
          {groups.filter(([, list]) => list.length).map(([title, list]) => (
            <Section key={title || 'all'} title={title}>
              <div className="group mgrid">{list.map((x) => <MatchRow key={x.id} v={x} onOpen={() => openMatch(x.id)} />)}</div>
            </Section>
          ))}
          {!shown.length && (
            <div className="group">
              <Empty icon={Search} title={q ? `No matches for "${q}"` : f === 'following' ? 'No matches for teams you follow' : 'Nothing here right now'}>
                {f === 'following' ? 'Open a scorecard and follow a team to see its matches here.' : 'Try another filter.'}
              </Empty>
            </div>
          )}
          <p className="note">Scores from CricketData.org, shared by every fan and refreshed every few minutes.</p>
        </>
      )}
    </div>
  );
}
