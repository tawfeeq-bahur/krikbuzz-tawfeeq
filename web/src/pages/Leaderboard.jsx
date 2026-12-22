import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { PageHeader, Section, Segmented, Avatar, Empty } from '../components/ui.jsx';
import { Link } from '../router.jsx';

const RULES = {
  picks: [['10', 'Right winner, picked before the start'], ['5', 'Right winner, picked once the match is live'], ['0', 'Wrong pick, tie or no result']],
  demo: [['10', 'Right range: 0-5, 6-10 or 11+'], ['3', 'One range away'], ['0', 'Two ranges away']],
};

export default function Leaderboard({ overTick, mode, query }) {
  const { user, openAuth } = useAuth();
  const [scope, setScope] = useState(mode === 'live' || query?.get('board') === 'picks' ? 'picks' : 'season');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let off = false;
    setData(null);
    api(scope === 'picks' ? '/real/picks/board' : `/matches/demo/leaderboard?limit=50${scope === 'match' ? '&scope=match' : ''}`)
      .then((d) => { if (!off) { setData(d); setErr(''); } })
      .catch((e) => !off && setErr(e.message));
    return () => { off = true; };
  }, [scope, overTick, user?.id]);

  const rows = data?.leaderboard || [];
  const me = data?.me;
  const isMe = (r) => user && r.userId === Number(user.id);
  const meInList = rows.some(isMe);

  return (
    <div className="page page--narrow">
      <PageHeader title="Leaderboard" sub={scope === 'picks' ? 'Winner picks on real matches' : 'Over predictions in the simulator'} />
      <Segmented label="Leaderboard" value={scope} onChange={setScope} options={[{ id: 'picks', label: 'Real picks' }, { id: 'match', label: 'This match' }, { id: 'season', label: 'All time' }]} />

      {!data && !err ? <div className="skel" style={{ height: 300 }} /> : (
        <div className="group">
          {rows.length ? rows.map((r) => (
            <div key={r.userId} className={`row ${isMe(r) ? 'is-me' : ''}`}>
              <span className={`rank ${r.rank <= 3 ? 'rank--top' : ''}`}>{r.rank}</span>
              <Avatar name={r.name} />
              <span className="row__main">
                <span className="row__title">{isMe(r) ? `${r.name} (you)` : r.name}</span>
                <span className="row__meta">{scope === 'picks' ? `${r.won} right from ${r.picks} picks` : `${r.exact} exact from ${r.predictions} calls`}</span>
              </span>
              <span className="row__end num"><b style={{ color: 'var(--c-text)' }}>{r.points.toLocaleString()}</b> pts</span>
            </div>
          )) : <Empty icon={Trophy} title={err || 'No scores yet'}>{scope === 'picks' ? 'Pick a winner on any real match. Points land with the result.' : scope === 'match' ? 'Points land when each over ends.' : 'Predict an over to get on the board.'}</Empty>}
          {me && !meInList && (
            <div className="row is-me">
              <span className="rank">{me.rank}</span>
              <Avatar name={user?.name} />
              <span className="row__main"><span className="row__title">You</span><span className="row__meta">{me.predictions} calls</span></span>
              <span className="row__end num">{me.points} pts</span>
            </div>
          )}
        </div>
      )}

      <Section title="How points work">
        <div className="group">
          {RULES[scope === 'picks' ? 'picks' : 'demo'].map(([p, t]) => (
            <div key={p} className="row">
              <span className="row__icon"><b className="num">{p}</b></span>
              <span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>{t}</span></span>
            </div>
          ))}
        </div>
      </Section>
      {user ? <Link to="/predict" className="btn btn--primary btn--block">{scope === 'picks' ? 'Pick a winner' : 'Predict the next over'}</Link>
        : <button type="button" className="btn btn--primary btn--block" onClick={() => openAuth('signup')}>Create an account to compete</button>}
    </div>
  );
}
