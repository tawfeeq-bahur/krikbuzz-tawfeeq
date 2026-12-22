import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, RotateCw, Globe2, ChevronRight, KeyRound } from 'lucide-react';
import { navigate } from '../router.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { ago } from '../components/kit.jsx';
import { Empty } from '../components/ui.jsx';
import { MatchRow, PageTitle } from '../components/match-ui.jsx';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'result', label: 'Results' },
  { id: 'following', label: 'Following' },
];

export default function Matches({ mode, views, demo, real, query, openMatch, onSwitchMode }) {
  const [q, setQ] = useState('');
  const [showFollow, setShowFollow] = useState(false);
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
      <div className="page">
        <PageTitle title="Live Matches" sub="The simulator runs one match that never stops" />
        {demo ? <MatchRow v={demo} onOpen={() => navigate('/scorecard')} /> : <div className="kcard skeleton" style={{ height: 160 }} />}
        <button type="button" className="kcard switchcta" onClick={onSwitchMode}>
          <Globe2 size={26} aria-hidden="true" />
          <span><b>Real matches from around the world</b><small>Switch to live data to see every live game, fixture and result</small></span>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>
    );
  }

  const liveNow = shown.filter((x) => x.state === 'live');
  const rest = shown.filter((x) => x.state !== 'live');
  return (
    <div className="page">
      <PageTitle title="Live Matches" sub="Choose a match to follow" />
      <div className="msearch">
        <label className="ksearch">
          <Search size={22} aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search teams, series or matches" aria-label="Search matches" />
        </label>
        <button type="button" className={`roundbtn roundbtn--gold ${showFollow ? 'is-on' : ''}`} aria-pressed={showFollow} aria-label="More filters" onClick={() => setShowFollow((s) => !s)}><SlidersHorizontal size={22} aria-hidden="true" /></button>
      </div>
      <div className="chips2" role="tablist" aria-label="Filter matches">
        {FILTERS.filter((x) => x.id !== 'following' || showFollow || f === 'following').map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={f === x.id} className="chip2" onClick={() => setF(x.id)}>
            {x.id === 'live' && <span className="kdot" />}{x.label} ({counts[x.id]})
          </button>
        ))}
      </div>

      {!real.data && real.loading && <div className="mlist">{[0, 1, 2].map((i) => <div key={i} className="kcard skeleton" style={{ height: 150 }} />)}</div>}
      {real.data && !real.data.configured && <div className="kcard"><Empty icon={KeyRound} title="Real scores are not switched on yet">The server needs a CricketData.org key in <code>CRICKET_API_KEY</code>.</Empty></div>}

      {real.data?.configured && (
        <>
          {liveNow.length > 0 && (
            <div className="livehead">
              <span><span className="kdot kdot--lg" />Live now · {liveNow.length} match{liveNow.length === 1 ? '' : 'es'}</span>
              <button type="button" className="livehead__upd" onClick={() => real.refresh()} aria-label="Refresh">Updated {real.data.fetchedAt ? ago(real.data.fetchedAt) : 'just now'}<RotateCw size={18} className={real.loading ? 'spin' : ''} aria-hidden="true" /></button>
            </div>
          )}
          <div className="mlist">
            {liveNow.map((x) => <MatchRow key={x.id} v={x} onOpen={() => openMatch(x.id)} />)}
          </div>
          {rest.length > 0 && (
            <>
              {liveNow.length > 0 && <div className="livehead"><span>{f === 'result' ? 'Results' : f === 'upcoming' ? 'Upcoming' : 'Upcoming & results'}</span></div>}
              {!liveNow.length && <div className="livehead"><span>{shown.length} match{shown.length === 1 ? '' : 'es'}</span><button type="button" className="livehead__upd" onClick={() => real.refresh()}>Updated {real.data.fetchedAt ? ago(real.data.fetchedAt) : 'just now'}<RotateCw size={18} className={real.loading ? 'spin' : ''} aria-hidden="true" /></button></div>}
              <div className="mlist">{rest.map((x) => <MatchRow key={x.id} v={x} onOpen={() => openMatch(x.id)} />)}</div>
            </>
          )}
          {!shown.length && <div className="kcard"><Empty icon={Search} title={q ? `Nothing matches "${q}"` : f === 'following' ? 'No matches for the teams you follow' : 'Nothing here right now'}>{f === 'following' ? 'Open a match scorecard and tap the star next to a team.' : 'Try another filter.'}</Empty></div>}
          <p className="source-line">Official scores from CricketData.org, refreshed every few minutes for every fan.</p>
        </>
      )}
    </div>
  );
}
