import { useEffect, useState } from 'react';
import { Trophy, Crown } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { PageHeader, Section, Segmented, Avatar, Empty } from '../components/ui.jsx';
import { Link } from '../router.jsx';
import VirtualList from '../components/VirtualList.jsx';

const RULES = {
  picks: [['10', 'Right winner, picked before the start'], ['5', 'Right winner, picked once the match is live'], ['0', 'Wrong pick, tie or no result']],
  demo: [['10', 'Right range: 0-5, 6-10 or 11+'], ['3', 'One range away'], ['0', 'Two ranges away']],
};
const acc = (r, picks) => (picks ? (r.picks ? Math.round((r.won / r.picks) * 100) : 0) : (r.predictions ? Math.round((r.exact / r.predictions) * 100) : 0));

function Podium({ rows, isMe, picks }) {
  const order = [rows[1], rows[0], rows[2]];
  return (
    <div className="podium" role="list" aria-label="Top three">
      {order.map((r, i) => (r ? (
        <div key={r.userId} role="listitem" className={`podium__p ${isMe(r) ? 'is-me' : ''}`}>
          {r.rank === 1 && <Crown className="podium__crown" size={24} aria-hidden="true" />}
          <Avatar name={r.name} size="lg" />
          <b className="podium__n">{isMe(r) ? `${r.name} (you)` : r.name}</b>
          <div className="podium__b" aria-label={`Rank ${r.rank}, ${r.points} points`}>
            <b className="num">{r.points.toLocaleString()}</b>
            <small>{`#${r.rank} · ${acc(r, picks)}% ${picks ? 'right' : 'exact'}`}</small>
          </div>
        </div>
      ) : <div key={`e${i}`} className="podium__p" aria-hidden="true" />))}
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
          <section className="board-hero"><Podium rows={rows} isMe={isMe} picks={picks} /></section>
          <VirtualList
            className="lbv"
            height={Math.min(rows.length * 72, 576)}
            label={`Leaderboard, ${rows.length} fans`}
            items={rows}
            getKey={(r) => r.userId}
            estimate={72}
            renderItem={(r) => (
              <div className={`lbr ${isMe(r) ? 'is-me' : ''}`}>
                <span className="lbr__rk num">{r.rank}</span>
                <Avatar name={r.name} />
                <span className="lbr__n"><b>{isMe(r) ? `${r.name} (you)` : r.name}{r.sample && <span className="tag-sample" title="A sample fan the simulator plays as">Sample</span>}</b><small>{acc(r, picks)}% {picks ? 'right picks' : 'exact'} · {picks ? r.picks : r.predictions} {picks ? 'picks' : 'calls'}</small></span>
                <b className="lbr__p num">{r.points.toLocaleString()}<small>pts</small></b>
              </div>
            )}
          />
          {user && me && (
            <section className="stack-s" aria-label="Your season">
              <header className="sec__h"><h2>{picks ? 'Your picks' : scope === 'match' ? 'Your match' : 'Your season'}</h2><Link to="/predict" className="tbtn">{picks ? 'Pick a winner' : 'Predict the next over'}</Link></header>
              <div className="tiles num">
                <div className="tile tile--gold tile--wide"><small>Points</small><b>{(me.points ?? 0).toLocaleString()}</b></div>
                <div className="tile"><small>Rank</small><b>{me.rank ? `#${me.rank}` : '-'}<span>{rows.length ? `of ${rows.length}+` : ''}</span></b></div>
                <div className="tile"><small>{picks ? 'Right picks' : 'Exact calls'}</small><b>{acc(me, picks)}<span>%</span></b></div>
                <div className="tile tile--wide"><small>{picks ? 'Picks made' : 'Calls made'}</small><b>{(picks ? me.picks : me.predictions) ?? 0}</b></div>
                <div className="tile tile--wide"><small>{picks ? 'Won' : 'Exact'}</small><b>{(picks ? me.won : me.exact) ?? 0}</b></div>
              </div>
            </section>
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
