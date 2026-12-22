import { useEffect, useState } from 'react';
import { Trophy, Crown, Target, Info } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { PageHead, Segmented } from '../components/kit.jsx';
import { Empty, initials } from '../components/ui.jsx';
import { Link } from '../router.jsx';

export default function Leaderboard({ overTick, mode, query }) {
  const { user, openAuth } = useAuth();
  const [scope, setScope] = useState(mode === 'live' || query?.get('board') === 'picks' ? 'picks' : 'season');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let off = false;
    api(scope === 'picks' ? '/real/picks/board' : `/matches/demo/leaderboard?limit=50${scope === 'match' ? '&scope=match' : ''}`)
      .then((d) => { if (!off) { setData(d); setErr(''); } })
      .catch((e) => !off && setErr(e.message));
    return () => { off = true; };
  }, [scope, overTick, user?.id]);

  const rows = data?.leaderboard || [];
  const podium = [rows[1], rows[0], rows[2]];
  const rest = rows.slice(3);
  const me = data?.me;
  const meInList = user && rows.some((r) => r.userId === user.id);

  return (
    <>
      <PageHead kicker={scope === 'picks' ? 'Winner picks · real matches' : 'Over predictions · demo simulator'} title="Leaderboard">
        <Segmented label="Leaderboard" value={scope} onChange={setScope} options={[{ id: 'picks', label: 'Real picks' }, { id: 'match', label: 'Demo match' }, { id: 'season', label: 'Demo all time' }]} />
      </PageHead>

      <section className="card card--dark board-hero">
        {!rows.length ? (
          <Empty icon={Trophy} title={err || 'No scores yet'}>{scope === 'picks' ? 'Pick a winner on any real match - points land with the result.' : scope === 'match' ? 'Points land when each over ends.' : 'Be the first to predict an over.'}</Empty>
        ) : (
          <div className="podium">
            {podium.map((r, i) => r ? (
              <div key={r.userId} className={`podium__spot podium__spot--${r.rank} ${user && r.userId === user.id ? 'is-me' : ''}`}>
                {r.rank === 1 && <Crown className="podium__crown" size={26} aria-hidden="true" />}
                <span className={`podium__avatar medal--${r.rank}`}>{initials(r.name)}</span>
                <span className={`medal medal--${r.rank}`}>{r.rank}</span>
                <b className="podium__name">{r.name}</b>
                <span className="podium__pts num">{r.points.toLocaleString()} pts</span>
                <span className="podium__block" />
              </div>
            ) : <div key={i} className="podium__spot podium__spot--empty" />)}
          </div>
        )}
      </section>

      {(me && !meInList) && (
        <div className="board-me"><span className="medal">{me.rank}</span><b>You</b><span className="num">{me.points} pts</span><small>{me.predictions} predictions</small></div>
      )}

      {rest.length > 0 && (
        <section className="card">
          <ol className="board2" start={4}>
            {rest.map((r) => (
              <li key={r.userId} className={user && r.userId === user.id ? 'is-me' : ''}>
                <span className="board2__rank num">{r.rank}</span>
                <span className="avatar avatar--sm">{initials(r.name)}</span>
                <span className="board2__name">{user && r.userId === user.id ? 'You' : r.name}<small>{scope === 'picks' ? `${r.won} right · ${r.picks} picks` : `${r.exact} exact · ${r.predictions} calls`}</small></span>
                <span className="board2__pts num">{r.points.toLocaleString()} <small>pts</small></span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="card how">
        <div className="card__head"><h2 className="card__title"><Info size={18} aria-hidden="true" />How points work</h2></div>
        <div className="card__body how__grid">
          {scope === 'picks' ? (
            <>
              <div><b className="num">10</b><span>Right winner, picked before the start</span></div>
              <div><b className="num">5</b><span>Right winner, picked once live</span></div>
              <div><b className="num">0</b><span>Wrong pick, tie or no result</span></div>
            </>
          ) : (
            <>
              <div><b className="num">10</b><span>Right bucket (0-5, 6-10 or 11+)</span></div>
              <div><b className="num">3</b><span>One bucket away</span></div>
              <div><b className="num">0</b><span>Two buckets away</span></div>
            </>
          )}
        </div>
        <div className="card__body center-row">
          {user ? <Link to="/predict" className="btn btn--primary"><Target size={16} aria-hidden="true" />{scope === 'picks' ? 'Pick a winner' : 'Predict the next over'}</Link>
            : <button className="btn btn--primary" onClick={() => openAuth('signup')}>Join free to compete</button>}
        </div>
      </section>
    </>
  );
}
