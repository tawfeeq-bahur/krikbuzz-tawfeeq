import { useMemo, useState } from 'react';
import { Globe2, RefreshCw, KeyRound, ShieldAlert, Search, Star, CircleDot } from 'lucide-react';
import { useRealMatches } from '../hooks/useRealMatches.js';
import { usePrefs } from '../hooks/usePrefs.jsx';
import MatchCard from '../components/MatchCard.jsx';
import { PageHead, Segmented, ago } from '../components/kit.jsx';
import { Empty } from '../components/ui.jsx';
import { navigate } from '../router.jsx';

const FILTERS = ['all', 'live', 'upcoming', 'result', 'following'];

export default function Matches({ query }) {
  const { data, error, loading, refresh } = useRealMatches();
  const { isFollowing, prefs } = usePrefs();
  const f = FILTERS.includes(query.get('f')) ? query.get('f') : 'all';
  const [q, setQ] = useState('');
  const setF = (v) => navigate(v === 'all' ? '/matches' : `/matches?f=${v}`, { replace: true });

  const all = data?.matches || [];
  const followed = (m) => m.teams.some((t) => isFollowing(t.name));
  const counts = useMemo(() => ({
    all: all.length,
    live: all.filter((m) => m.state === 'live').length,
    upcoming: all.filter((m) => m.state === 'upcoming').length,
    result: all.filter((m) => m.state === 'result').length,
    following: all.filter(followed).length,
  }), [all, prefs.follow]); // eslint-disable-line react-hooks/exhaustive-deps
  const needle = q.trim().toLowerCase();
  const list = all
    .filter((m) => (f === 'all' ? true : f === 'following' ? followed(m) : m.state === f))
    .filter((m) => !needle || `${m.name} ${m.series} ${m.venue} ${m.teams.map((t) => `${t.name} ${t.short}`).join(' ')}`.toLowerCase().includes(needle))
    .sort((a, b) => (followed(a) ? 0 : 1) - (followed(b) ? 0 : 1));

  return (
    <>
      <PageHead kicker="Official scores · CricketData.org" title="Real" accent="matches">
        <span className="updated">{data?.fetchedAt ? `Updated ${ago(data.fetchedAt)}${data.stale ? ' · offline copy' : ''}` : ''}</span>
        <button className="icon-btn" onClick={refresh} disabled={loading} aria-label="Refresh"><RefreshCw size={17} className={loading ? 'spin' : ''} aria-hidden="true" /></button>
      </PageHead>

      {data && !data.configured ? (
        <section className="card"><Empty icon={KeyRound} title="Real scores are not switched on yet">The server needs a CricketData.org key in <code>CRICKET_API_KEY</code>.</Empty></section>
      ) : error && !data ? (
        <section className="card"><Empty icon={ShieldAlert} title="Couldn't load matches">{error}</Empty></section>
      ) : (
        <>
          <div className="toolbar">
            <Segmented
              label="Filter matches"
              value={f}
              onChange={setF}
              className="seg--scroll"
              options={[
                { id: 'all', label: 'All', count: counts.all },
                { id: 'live', label: 'Live', icon: CircleDot, count: counts.live },
                { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
                { id: 'result', label: 'Results', count: counts.result },
                { id: 'following', label: 'Following', icon: Star, count: counts.following },
              ]}
            />
            <label className="search">
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">Search teams, series or venues</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search team, series, venue" />
            </label>
          </div>
          {data?.error && <div className="banner banner--err"><ShieldAlert size={16} aria-hidden="true" />{data.error}</div>}
          <div className="mgrid">
            {!data && loading && [0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" style={{ height: 168, borderRadius: 20 }} />)}
            {data && !list.length && (
              <section className="card mgrid__empty">
                {f === 'following' && !prefs.follow.length
                  ? <Empty icon={Star} title="You're not following any team yet">Open a match and tap ☆ next to a team to see their games here first.</Empty>
                  : <Empty icon={Globe2} title={f === 'live' ? 'No match is live right now' : 'Nothing matches that'}>The list refreshes every {data.refreshMinutes} minutes.</Empty>}
              </section>
            )}
            {list.map((m) => <MatchCard key={m.id} m={m} />)}
          </div>
          {data?.configured && <p className="source-line">Official scores from CricketData.org · refreshed every {data.refreshMinutes} min{data.quota?.limit ? ` · data calls today ${data.quota.used}/${data.quota.limit}` : ''}</p>}
        </>
      )}
    </>
  );
}
