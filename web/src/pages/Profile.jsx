import { useMode } from '../hooks/useMode.jsx';
import { useEffect, useState } from 'react';
import { Trophy, Target, Crosshair, Flame, Medal, Award, Star, User, Lock, X, Hash, CalendarDays, Settings as Gear } from 'lucide-react';
import { api } from '../api.js';
import { useAuth, isGuestUser } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Link } from '../router.jsx';
import { PageHeader, Section, Segmented, Avatar, Empty, TextLink, TeamLogo } from '../components/ui.jsx';
import { ago } from '../lib/format.js';

const BADGE_ICON = { first: Target, sharp: Crosshair, streak: Flame, century: Trophy, regular: Medal, voice: Award };

function Strip({ items }) {
  return (
    <div className="pstrip">
      {items.map(({ icon: I, value, label }) => <div key={label}><I size={22} aria-hidden="true" /><span><b className="num">{value}</b><small>{label}</small></span></div>)}
    </div>
  );
}

export default function Profile() {
  const { user, openAuth } = useAuth();
  const { demoId } = useMode();
  const { prefs, toggleFollow } = usePrefs();
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');
  const [picks, setPicks] = useState(null);
  const [tab, setTab] = useState('overview');
  useEffect(() => {
    if (!user) return;
    api(`/me/stats?match=${demoId}`).then(setS).catch((e) => setErr(e.message));
    api('/real/picks/me').then(setPicks).catch(() => {});
  }, [user, demoId]);

  if (!user) {
    return (
      <div className="page page--narrow">
        <PageHeader title="Profile" />
        <div className="group">
          <Empty icon={User} title="Sign in to see your profile" action={<div className="stack" style={{ width: '100%', maxWidth: 280 }}><button type="button" className="btn btn--primary btn--block" onClick={() => openAuth('signup')}>Create an account</button><button type="button" className="btn btn--secondary btn--block" onClick={() => openAuth('login')}>Sign in</button></div>}>
            Track your points, rank, accuracy, streaks and badges.
          </Empty>
        </div>
      </div>
    );
  }

  const since = s?.user?.createdAt ? new Date(s.user.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  const earned = s ? s.achievements.filter((a) => a.earned).length : 0;

  const badges = s && (
    <div className="badges">
      {s.achievements.map((a) => {
        const I = BADGE_ICON[a.id] || Award;
        return (
          <div key={a.id} className={`badge ${a.earned ? 'is-earned' : ''}`}>
            {a.earned ? <I size={22} aria-hidden="true" /> : <Lock size={18} aria-hidden="true" />}
            <b>{a.name}</b>
            <small>{a.desc}</small>
            {!a.earned && <span className="bar" role="img" aria-label={`${a.progress} of ${a.goal}`}><span style={{ width: `${(a.progress / a.goal) * 100}%` }} /></span>}
          </div>
        );
      })}
    </div>
  );
  const history = s && (
    <div className="group">
      {s.history.length ? s.history.map((h, i) => (
        <div key={i} className="row">
          <span className="row__main">
            <span className="row__title">Over {h.over + 1}: you said {h.bucket}</span>
            <span className="row__meta">Match {h.cycle}, innings {h.innings}{h.actualRuns !== null && h.actualRuns !== undefined ? `, went for ${h.actualRuns}` : ''}, {ago(h.at)}</span>
          </span>
          <span className="row__end num">{h.status === 'scored' ? <b style={{ color: h.points ? 'var(--c-success)' : 'var(--c-text-3)' }}>+{h.points}</b> : h.status === 'void' ? 'Void' : 'Pending'}</span>
        </div>
      )) : <Empty small title="No predictions yet" action={<TextLink to="/predict">Predict the next over</TextLink>} />}
    </div>
  );

  return (
    <div className="page">
      <section className="phead">
        <Avatar name={user.name} size="xl" />
        <div className="phead__who">
          <h1>{user.name}</h1>
          <p>{isGuestUser(user) ? 'Simulator guest' : user.email}</p>
          {(since || user.role === 'admin') && <p className="phead__meta"><CalendarDays size={14} aria-hidden="true" />{since ? `Fan since ${since}` : ''}{user.role === 'admin' ? `${since ? ', ' : ''}admin` : ''}</p>}
        </div>
        <Link to="/settings" className="btn btn--secondary btn--sm phead__act"><Gear size={16} aria-hidden="true" />Settings</Link>
        {s && <Strip items={[
          { icon: Trophy, value: s.points.toLocaleString(), label: 'Total points' },
          { icon: Target, value: `${s.accuracy}%`, label: 'Exact-call accuracy' },
          { icon: Hash, value: s.rank ? `#${s.rank}` : '-', label: 'Leaderboard rank' },
          { icon: CalendarDays, value: s.matchesPlayed, label: 'Matches played' },
        ]} />}
      </section>

      {err && <div className="banner banner--err" role="alert">{err}</div>}
      {!s && !err && <div className="skel" style={{ height: 240 }} />}
      {s && (
        <>
          <Segmented label="Profile section" value={tab} onChange={setTab} options={[{ id: 'overview', label: 'Overview' }, { id: 'calls', label: 'History' }, { id: 'badges', label: `Badges ${earned}/${s.achievements.length}` }]} />
          {tab === 'overview' && (
            <div className="vizgrid vizgrid--2">
              <Section title="Account">
                <div className="group">
                  <div className="row"><span className="row__main"><span className="row__meta">Name</span><span className="row__title">{user.name}</span></span></div>
                  {!isGuestUser(user) && <div className="row"><span className="row__main"><span className="row__meta">Email</span><span className="row__title">{user.email}</span></span></div>}
                  <div className="row"><span className="row__main"><span className="row__meta">Joined</span><span className="row__title">{since || '-'}</span></span></div>
                </div>
              </Section>
              <Section title="Badges" action={<button type="button" className="tbtn" onClick={() => setTab('badges')}>See all</button>}>
                <div className="badges badges--row">
                  {s.achievements.slice(0, 4).map((a) => {
                    const I = BADGE_ICON[a.id] || Award;
                    return <div key={a.id} className={`badge ${a.earned ? 'is-earned' : ''}`}>{a.earned ? <I size={22} aria-hidden="true" /> : <Lock size={18} aria-hidden="true" />}<b>{a.name}</b></div>;
                  })}
                </div>
              </Section>
              <Section title="Teams you follow">
                {prefs.follow.length ? (
                  <div className="teams">
                    {prefs.follow.map((t) => (
                      <button key={t} type="button" className="teams__item" onClick={() => toggleFollow(t)} aria-label={`Unfollow ${t}`}>
                        <TeamLogo team={{ name: t, short: t.slice(0, 3).toUpperCase() }} size={48} /><span>{t}</span><X size={14} aria-hidden="true" className="teams__x" />
                      </button>
                    ))}
                  </div>
                ) : <div className="group"><Empty small title="Not following any team" action={<Link to="/matches" className="tbtn">Find a match</Link>}>Open a scorecard and tap Follow.</Empty></div>}
              </Section>
              <Section title="Recent activity" action={<button type="button" className="tbtn" onClick={() => setTab('calls')}>See all</button>}>
                <div className="group">
                  {[...s.history.slice(0, 3).map((h) => ({ at: h.at, text: `Predicted ${h.bucket} for over ${h.over + 1}` })), ...(picks?.picks || []).slice(0, 3).map((p) => ({ at: p.at, text: `Picked ${p.team} in ${p.match}` }))]
                    .sort((a, b) => b.at - a.at).slice(0, 4).map((x, i) => (
                      <div key={i} className="row"><span className="row__icon"><Star size={14} aria-hidden="true" /></span><span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>{x.text}</span><span className="row__meta">{ago(x.at)}</span></span></div>
                    ))}
                  {!s.history.length && !(picks?.picks || []).length && <Empty small title="Nothing yet" />}
                </div>
              </Section>
            </div>
          )}
          {tab === 'calls' && history}
          {tab === 'badges' && badges}
        </>
      )}
    </div>
  );
}
