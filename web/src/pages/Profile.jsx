// A fan's page: who they are, what they have scored, every call they made, and their badges.
import { useEffect, useState } from 'react';
import { Trophy, Target, Crosshair, Flame, Medal, Award, User, X } from 'lucide-react';
import { api } from '../api.js';
import { useMode } from '../hooks/useMode.jsx';
import { useAuth, isGuestUser } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Link } from '../router.jsx';
import { PageHeader, Avatar, Empty, TeamLogo } from '../components/ui.jsx';
import { ago, plural } from '../lib/format.js';

const BADGE_ICON = { first: Target, sharp: Crosshair, streak: Flame, century: Trophy, regular: Medal, voice: Award };

export default function Profile({ match }) {
  const { user, openAuth } = useAuth();
  const { demoId } = useMode();
  const { prefs, toggleFollow } = usePrefs();
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');
  const [picks, setPicks] = useState([]);
  useEffect(() => {
    if (!user) return;
    setErr('');
    api(`/me/stats?match=${demoId}`).then(setS).catch((e) => setErr(e.message));
    api('/real/picks/me').then((r) => setPicks(r.picks)).catch(() => {});
  }, [user, demoId]);

  if (!user) {
    return (
      <div className="page page--narrow">
        <PageHeader title="Profile" />
        <div className="pdx">
          <Empty icon={User} title="Sign in to see your profile" action={<div className="stack" style={{ width: '100%', maxWidth: 280 }}><button type="button" className="btn btn--primary btn--block" onClick={() => openAuth('signup')}>Create an account</button><button type="button" className="btn btn--secondary btn--block" onClick={() => openAuth('login')}>Sign in</button></div>}>
            Your points, rank, calls and badges are kept here.
          </Empty>
        </div>
      </div>
    );
  }

  const guest = isGuestUser(user);
  const since = s?.user?.createdAt ? new Date(s.user.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  const where = match && match.id === demoId ? match.teams.map((t) => t.code || t.short).join(' v ') : null;
  const earned = s ? s.achievements.filter((a) => a.earned).length : 0;
  const numbers = s && [
    [s.points.toLocaleString(), 'Points'],
    [s.rank ? `${s.rank}` : '-', s.rank ? `Rank of ${s.players}` : 'No rank yet'],
    [`${s.exact}/${s.settled}`, 'Overs called right'],
    [s.bestStreak, 'Best run of scoring calls'],
  ];

  return (
    <div className="page">
      <section className="pdx pf">
        <Avatar name={user.name} size="xl" />
        <div className="pf__who">
          <h1>{user.name}</h1>
          <p>{guest ? 'Simulator guest' : user.email}{user.role === 'admin' ? ', admin' : ''}</p>
          {since && <p>Joined {since}</p>}
        </div>
        <Link to="/settings" className="btn btn--secondary">Settings</Link>
        {numbers && <dl className="pf__n">{numbers.map(([v, l]) => <div key={l}><dt>{l}</dt><dd className="num">{v}</dd></div>)}</dl>}
        {s && <p className="pf__src">Points, rank and calls are for {where ? `the ${where} simulator match` : 'the simulator match you last opened'}.</p>}
      </section>

      {guest && (
        <section className="pdx pf__up">
          <div><h2>Keep your points safe</h2><p>This name lives in this browser only. An account keeps the points you have, works on every device and opens real matches.</p></div>
          <button type="button" className="btn btn--primary" onClick={() => openAuth('signup')}>Create an account</button>
        </section>
      )}

      {err && <div className="banner banner--err" role="alert">{err}</div>}
      {!s && !err && <div className="skel" style={{ height: 240 }} />}
      {s && (
        <div className="pf__g">
          <div className="pf__c">
            <section className="pdx">
              <header><h2>Your calls</h2>{s.history.length > 0 && <Link to="/predict" className="tbtn">Call an over</Link>}</header>
              {s.history.length ? (
                <table className="pfc">
                  <thead><tr><th scope="col">Over</th><th scope="col">You said</th><th scope="col">Went for</th><th scope="col">Points</th></tr></thead>
                  <tbody>{s.history.map((h) => (
                    <tr key={`${h.cycle}-${h.innings}-${h.over}`} className={h.points ? 'is-hit' : ''}>
                      <th scope="row"><b className="num">{h.over + 1}</b><small>Match {h.cycle}, {h.innings === 1 ? '1st' : '2nd'} innings</small></th>
                      <td className="num">{h.bucket}</td>
                      <td className="num">{h.actualRuns ?? '-'}</td>
                      <td className="num">{h.status === 'scored' ? <b>{h.points}</b> : <small>{h.status === 'void' ? 'Not counted' : 'Waiting'}</small>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : (
                <div className="pf__0">
                  <div className="pf__b" aria-hidden="true"><i>0-5</i><i>6-10</i><i>11+</i></div>
                  <p>Say how many runs the next over will go for. The right range is worth 10 points.</p>
                  <Link to="/predict" className="btn btn--primary">Call your first over</Link>
                </div>
              )}
            </section>
            {picks.length > 0 && (
              <section className="pdx">
                <header><h2>Winner picks</h2></header>
                <ul className="pfp">{picks.map((p) => (
                  <li key={p.matchId}><span><b>{p.team}</b><small>{p.match}, {ago(p.at)}</small></span><em className="num">{p.points ?? (p.status === 'open' ? 'Waiting' : '-')}</em></li>
                ))}</ul>
              </section>
            )}
            <section className="pdx">
              <header><h2>Teams you follow</h2>{prefs.follow.length > 0 && <span className="num">{plural(prefs.follow.length, 'team')}</span>}</header>
              {prefs.follow.length ? (
                <ul className="pft">{prefs.follow.map((t) => (
                  <li key={t}><TeamLogo team={{ name: t, short: t.slice(0, 3).toUpperCase() }} size={36} /><b>{t}</b><button type="button" className="iconbtn" onClick={() => toggleFollow(t)} aria-label={`Unfollow ${t}`}><X size={18} aria-hidden="true" /></button></li>
                ))}</ul>
              ) : <p className="pdx__none">None yet. Open a match and press Follow to see that team's matches first. <Link to="/matches" className="tbtn">Find a match</Link></p>}
            </section>
          </div>
          <div className="pf__c">
            <section className="pdx">
              <header><h2>Badges</h2><span className="num">{earned} of {s.achievements.length}</span></header>
              <ul className="pfb">
                {s.achievements.map((a) => {
                  const I = BADGE_ICON[a.id] || Award;
                  return (
                    <li key={a.id} className={a.earned ? 'is-got' : ''}>
                      <span className="pfb__i"><I size={22} aria-hidden="true" /></span>
                      <span><b>{a.name}</b><small>{a.desc}</small>{!a.earned && <i aria-hidden="true"><i style={{ width: `${(a.progress / a.goal) * 100}%` }} /></i>}</span>
                      <em className="num">{a.earned ? 'Earned' : `${a.progress}/${a.goal}`}</em>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
