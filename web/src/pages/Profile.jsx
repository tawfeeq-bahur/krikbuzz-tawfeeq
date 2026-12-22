import { useEffect, useState } from 'react';
import { Trophy, Hash, Target, Crosshair, Flame, Medal, Award, Star, Settings as Gear, LogOut, History, User, Lock } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Link } from '../router.jsx';
import { StatTile, ago } from '../components/kit.jsx';
import { Empty, initials, useToast } from '../components/ui.jsx';

const BADGE_ICON = { first: Target, sharp: Crosshair, streak: Flame, century: Trophy, regular: Medal, voice: Award };

export default function Profile({ mode }) {
  const { user, openAuth, logout } = useAuth();
  const { prefs, toggleFollow } = usePrefs();
  const toast = useToast();
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');
  const [picks, setPicks] = useState(null);
  useEffect(() => {
    if (!user) return;
    api('/me/stats').then(setS).catch((e) => setErr(e.message));
    api('/real/picks/me').then(setPicks).catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <section className="card card--dark signin-cta">
        <span className="signin-cta__icon"><User size={30} aria-hidden="true" /></span>
        <h1 className="display display--sm">Your cricket <em>journey</em></h1>
        <p>Sign in to track your points, rank, accuracy, streaks and achievements.</p>
        <div className="center-row">
          <button className="btn btn--primary" onClick={() => openAuth('signup')}>Create free account</button>
          <button className="btn btn--outline" onClick={() => openAuth('login')}>Sign in</button>
        </div>
      </section>
    );
  }

  const since = s?.user?.createdAt ? new Date(s.user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;
  return (
    <>
      <section className="card card--dark profile-head">
        <span className="profile-head__avatar">{initials(user.name)}</span>
        <div className="profile-head__who">
          <h1>{user.name}</h1>
          <p>{user.email}</p>
          <p className="profile-head__since">{since ? `Fan since ${since}` : ' '}{user.role === 'admin' && <span className="role-tag">admin</span>}</p>
        </div>
        <div className="profile-head__actions">
          <Link to="/settings" className="btn btn--outline btn--sm"><Gear size={15} aria-hidden="true" />Settings</Link>
          <button className="btn btn--outline btn--sm" onClick={() => { logout(); toast('Signed out', 'info'); }}><LogOut size={15} aria-hidden="true" />Sign out</button>
        </div>
      </section>

      {err && <div className="banner banner--err">{err}</div>}
      {!s && !err && <div className="skeleton" style={{ height: 120, borderRadius: 20 }} />}
      {s && (
        <>
          <h2 className="subhead">{mode === 'live' ? 'Demo simulator predictions' : 'Over predictions'}</h2>
          <div className="stiles stiles--6">
            <StatTile icon={Trophy} label="Points" value={s.points.toLocaleString()} />
            <StatTile icon={Hash} label="Rank" value={s.rank ? `#${s.rank}` : '-'} sub={s.players ? `of ${s.players} fans` : ''} />
            <StatTile icon={Target} label="Accuracy" value={`${s.accuracy}%`} sub={`${s.settled} scored calls`} />
            <StatTile icon={Crosshair} label="Exact hits" value={s.exact} sub={`${s.near} close`} />
            <StatTile icon={Flame} label="Streak" value={s.streak} sub={`Best ${s.bestStreak}`} />
            <StatTile icon={Medal} label="Matches" value={s.matchesPlayed} sub={`${s.predictions} predictions`} />
          </div>

          {picks && (
            <section className="card">
              <div className="card__head"><h2 className="card__title"><Trophy size={18} aria-hidden="true" />Real match winner picks</h2><span className="card__sub">{mode === 'live' ? 'Live data' : 'Switch to live data to pick'}</span></div>
              <div className="card__body stiles">
                <StatTile icon={Trophy} label="Pick points" value={picks.points} />
                <StatTile icon={Target} label="Right" value={picks.won} sub={`${picks.settled} decided`} />
                <StatTile icon={Hash} label="Picks made" value={picks.picks.length} />
              </div>
            </section>
          )}

          <section className="card">
            <div className="card__head"><h2 className="card__title"><Award size={18} aria-hidden="true" />Achievements</h2><span className="card__sub">{s.achievements.filter((a) => a.earned).length} of {s.achievements.length}</span></div>
            <div className="card__body badges">
              {s.achievements.map((a) => {
                const I = BADGE_ICON[a.id] || Award;
                return (
                  <div key={a.id} className={`badge ${a.earned ? 'is-earned' : ''}`}>
                    <span className="badge__icon">{a.earned ? <I size={24} aria-hidden="true" /> : <Lock size={20} aria-hidden="true" />}</span>
                    <b>{a.name}</b>
                    <small>{a.desc}</small>
                    {!a.earned && <span className="badge__bar" aria-label={`${a.progress} of ${a.goal}`}><span style={{ width: `${(a.progress / a.goal) * 100}%` }} /></span>}
                  </div>
                );
              })}
            </div>
          </section>

          <div className="two-col">
            <section className="card">
              <div className="card__head"><h2 className="card__title"><History size={18} aria-hidden="true" />Recent predictions</h2></div>
              <div className="card__body">
                {!s.history.length ? <Empty icon={Target} title="No predictions yet"><Link to="/live?tab=predict" className="link">Predict the next over</Link></Empty> : (
                  <ul className="hist">
                    {s.history.map((h, i) => (
                      <li key={i}>
                        <span className="hist__over">M{h.cycle} · Inns {h.innings} · Over {h.over + 1}</span>
                        <span className="hist__pick">You: <b>{h.bucket}</b>{h.actualRuns !== null && h.actualRuns !== undefined && <> · went for <b className="num">{h.actualRuns}</b></>}</span>
                        <span className={`hist__pts ${h.status === 'scored' ? `p${h.points}` : ''}`}>{h.status === 'scored' ? `+${h.points}` : h.status === 'void' ? 'void' : 'live'}</span>
                        <small className="hist__ago">{ago(h.at)}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
            <section className="card">
              <div className="card__head"><h2 className="card__title"><Star size={18} aria-hidden="true" />Teams you follow</h2></div>
              <div className="card__body">
                {!prefs.follow.length ? <Empty icon={Star} title="Not following anyone yet"><Link to="/matches" className="link">Find a match</Link> and tap ☆ next to a team.</Empty> : (
                  <div className="follow-list">
                    {prefs.follow.map((t) => <button key={t} className="follow-chip" onClick={() => toggleFollow(t)} aria-label={`Unfollow ${t}`}>★ {t}<span aria-hidden="true">×</span></button>)}
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
