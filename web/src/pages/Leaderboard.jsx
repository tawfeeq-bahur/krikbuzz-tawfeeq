import { useEffect, useState } from 'react';
import { Trophy, Crown } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { PageHeader, Section, Segmented, Avatar, Empty } from '../components/ui.jsx';
import { Link } from '../router.jsx';

const RULES = {
  picks: [['10', 'Right winner, picked before the start'], ['5', 'Right winner, picked once the match is live'], ['0', 'Wrong pick, tie or no result']],
  demo: [['10', 'Right range: 0-5, 6-10 or 11+'], ['3', 'One range away'], ['0', 'Two ranges away']],
};
const acc = (r, picks) => (picks ? (r.picks ? Math.round((r.won / r.picks) * 100) : 0) : (r.predictions ? Math.round((r.exact / r.predictions) * 100) : 0));

function Podium({ rows, isMe }) {
  const order = [rows[1], rows[0], rows[2]];
  return (
    <div className="podium" role="list" aria-label="Top three">
      {order.map((r, i) => (r ? (
        <div key={r.userId} role="listitem" className={`podium__spot podium__spot--${r.rank} ${isMe(r) ? 'is-me' : ''}`}>
          {r.rank === 1 && <Crown className="podium__crown" size={26} aria-hidden="true" />}
          <Avatar name={r.name} size="lg" />
          <b className="podium__name">{isMe(r) ? `${r.name} (you)` : r.name}</b>
          <span className="podium__pts num">{r.points.toLocaleString()} pts</span>
          <span className="podium__base num" aria-label={`Rank ${r.rank}`}>{r.rank}</span>
        </div>
      ) : <div key={`e${i}`} className="podium__spot podium__spot--empty" aria-hidden="true" />))}
    </div>
  );
}

export default function Leaderboard({ overTick, mode, query, demoId = 'demo' }) {
  const { user, openAuth } = useAuth();
  const [scope, setScope] = useState(mode === 'live' || query?.get('board') === 'picks' ? 'picks' : 'season');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let off = false;
    setData(null);
    api(scope === 'picks' ? '/real/picks/board' : `/matches/${demoId}/leaderboard?limit=50${scope === 'match' ? '&scope=match' : ''}`)
      .then((d) => { if (!off) { setData(d); setErr(''); } })
      .catch((e) => !off && setErr(e.message));
    return () => { off = true; };
  }, [scope, overTick, user?.id, demoId]);

  const picks = scope === 'picks';
  const rows = data?.leaderboard || [];
  const me = data?.me || (user && rows.find((r) => r.userId === Number(user.id)));
  const isMe = (r) => user && r.userId === Number(user.id);

  return (
    <div className="page">
      <PageHeader title="Leaderboard" sub={picks ? 'Winner picks on real matches' : 'Over predictions in the simulator'}
        end={<Segmented label="Leaderboard" value={scope} onChange={setScope} options={[{ id: 'picks', label: 'Real picks' }, { id: 'match', label: 'This match' }, { id: 'season', label: 'All time' }]} />} />

      {!data && !err ? <div className="skel" style={{ height: 420 }} /> : !rows.length ? (
        <div className="group"><Empty icon={Trophy} title={err || 'No scores yet'}>{picks ? 'Pick a winner on any real match. Points land with the result.' : scope === 'match' ? 'Points land when each over ends.' : 'Predict an over to get on the board.'}</Empty></div>
      ) : (
        <>
          <section className="board-hero"><Podium rows={rows} isMe={isMe} /></section>
          <div className="group tbl-wrap">
            <table className="tbl tbl--board">
              <thead><tr><th scope="col" className="w-r">#</th><th scope="col">Fan</th><th scope="col">Points</th><th scope="col">{picks ? 'Right picks' : 'Exact calls'}</th><th scope="col" className="hide-sm">{picks ? 'Picks' : 'Calls'}</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.userId} className={isMe(r) ? 'is-crease' : ''}>
                    <td className="n"><span className={`rank ${r.rank <= 3 ? 'rank--top' : ''}`}>{r.rank}</span></td>
                    <td><span className="tbl__who"><Avatar name={r.name} /><b>{isMe(r) ? `${r.name} (you)` : r.name}</b>{r.sample && <span className="tag-sample" title="A sample fan the simulator plays as">Sample</span>}</span></td>
                    <td className="n">{r.points.toLocaleString()}</td>
                    <td>{acc(r, picks)}%</td>
                    <td className="hide-sm">{picks ? r.picks : r.predictions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {user && me && (
            <div className="mebar">
              <div><small>Your rank</small><b className="num">{me.rank ? `#${me.rank}` : '-'}</b></div>
              <div><small>Your points</small><b className="num">{(me.points ?? 0).toLocaleString()}</b></div>
              <Link to="/predict" className="btn btn--primary">{picks ? 'Pick a winner' : 'Predict the next over'}</Link>
            </div>
          )}
        </>
      )}

      <Section title="How points work">
        <div className="group">
          {RULES[picks ? 'picks' : 'demo'].map(([p, t]) => (
            <div key={p} className="row">
              <span className="row__icon"><b className="num">{p}</b></span>
              <span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>{t}</span></span>
            </div>
          ))}
        </div>
      </Section>
      {!user && (mode === 'demo'
        ? <button type="button" className="btn btn--primary btn--block" onClick={() => window.dispatchEvent(new Event('kb:askname'))}>Add your name to compete</button>
        : <button type="button" className="btn btn--primary btn--block" onClick={() => openAuth('signup')}>Create an account to compete</button>)}
    </div>
  );
}
