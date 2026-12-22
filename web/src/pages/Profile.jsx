import { useEffect, useState } from 'react';
import { Trophy, Target, Crosshair, Flame, Medal, Award, Star, User, Lock, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Link } from '../router.jsx';
import { PageHeader, Section, Stats, Avatar, Empty, TextLink } from '../components/ui.jsx';
import { ago } from '../lib/format.js';

const BADGE_ICON = { first: Target, sharp: Crosshair, streak: Flame, century: Trophy, regular: Medal, voice: Award };

export default function Profile({ mode }) {
  const { user, openAuth } = useAuth();
  const { prefs, toggleFollow } = usePrefs();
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

  const since = s?.user?.createdAt ? new Date(s.user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;
  const demoStats = s ? [
    { label: 'Points', value: s.points.toLocaleString() },
    { label: 'Rank', value: s.rank ? `#${s.rank}` : '-' },
    { label: 'Accuracy', value: `${s.accuracy}%` },
    { label: 'Exact calls', value: s.exact },
    { label: 'Best streak', value: s.bestStreak },
    { label: 'Matches', value: s.matchesPlayed },
  ] : null;
  const pickStats = picks ? [{ label: 'Points', value: picks.points }, { label: 'Right', value: picks.won }, { label: 'Picks', value: picks.picks.length }] : null;
  const first = mode === 'live' ? 'picks' : 'demo';

  const demoBlock = demoStats && <Section key="demo" title="Over predictions" note={`${s.settled} scored calls, ${s.near} one range off. Current streak ${s.streak}.`}><Stats items={demoStats} /></Section>;
  const pickBlock = pickStats && <Section key="picks" title="Winner picks" note={mode === 'live' ? `${picks.settled} decided so far.` : 'Switch to live data to pick winners on real matches.'}><Stats items={pickStats} /></Section>;

  return (
    <div className="page page--narrow">
      <div className="who-head">
        <Avatar name={user.name} size="lg" />
        <div>
          <h1>{user.name}</h1>
          <p>{user.email}</p>
          {(since || user.role === 'admin') && <p>{since ? `Fan since ${since}` : ''}{user.role === 'admin' ? `${since ? ', ' : ''}admin` : ''}</p>}
        </div>
      </div>

      {err && <div className="banner banner--err" role="alert">{err}</div>}
      {!s && !err && <div className="skel" style={{ height: 200 }} />}
      {s && (first === 'picks' ? [pickBlock, demoBlock] : [demoBlock, pickBlock])}

      {s && (
        <Section title="Badges" action={<span className="sec__note" style={{ margin: 0 }}>{s.achievements.filter((a) => a.earned).length} of {s.achievements.length}</span>}>
          <div className="badges">
            {s.achievements.map((a) => {
              const I = BADGE_ICON[a.id] || Award;
              return (
                <div key={a.id} className={`badge ${a.earned ? 'is-earned' : ''}`}>
                  {a.earned ? <I size={20} aria-hidden="true" /> : <Lock size={18} aria-hidden="true" />}
                  <b>{a.name}</b>
                  <small>{a.desc}</small>
                  {!a.earned && <span className="bar" role="img" aria-label={`${a.progress} of ${a.goal}`}><span style={{ width: `${(a.progress / a.goal) * 100}%` }} /></span>}
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {s && (
        <Section title="Recent predictions">
          <div className="group">
            {s.history.length ? s.history.slice(0, 8).map((h, i) => (
              <div key={i} className="row">
                <span className="row__main">
                  <span className="row__title">Over {h.over + 1}: you said {h.bucket}</span>
                  <span className="row__meta">Match {h.cycle}, innings {h.innings}{h.actualRuns !== null && h.actualRuns !== undefined ? `, went for ${h.actualRuns}` : ''}, {ago(h.at)}</span>
                </span>
                <span className="row__end num">{h.status === 'scored' ? <b style={{ color: h.points ? 'var(--c-success)' : 'var(--c-text-3)' }}>+{h.points}</b> : h.status === 'void' ? 'Void' : 'Pending'}</span>
              </div>
            )) : <Empty small title="No predictions yet" action={<TextLink to="/predict">Predict the next over</TextLink>} />}
          </div>
        </Section>
      )}

      <Section title="Teams you follow">
        {prefs.follow.length ? (
          <div className="tags">
            {prefs.follow.map((t) => <button key={t} type="button" className="chip" onClick={() => toggleFollow(t)} aria-label={`Unfollow ${t}`}><Star size={14} fill="currentColor" aria-hidden="true" />{t}<X size={14} aria-hidden="true" /></button>)}
          </div>
        ) : <div className="group"><Empty small title="Not following any team" action={<Link to="/matches" className="tbtn">Find a match</Link>}>Open a scorecard and tap Follow.</Empty></div>}
      </Section>
    </div>
  );
}
