import { useMode } from '../hooks/useMode.jsx';
import { useEffect, useState } from 'react';
import { Trophy, Target, Hash, Flame, LineChart } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { PageHeader, Section, Empty, TextLink } from '../components/ui.jsx';
import { PointsTrend, CallsRing } from '../components/charts.jsx';

function Tile({ icon: Icon, value, label }) {
  return <div className="tile"><span className="tile__ic"><Icon size={22} aria-hidden="true" /></span><span><b>{value}</b><small>{label}</small></span></div>;
}

export default function Stats({ mode }) {
  const { user, openAuth } = useAuth();
  const { demoId } = useMode();
  const [s, setS] = useState(null);
  const [picks, setPicks] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!user) return;
    api(`/me/stats?match=${demoId}`).then(setS).catch((e) => setErr(e.message));
    api('/real/picks/me').then(setPicks).catch(() => {});
  }, [user, demoId]);

  if (!user) {
    return (
      <div className="page">
        <PageHeader title="Statistics" sub="Your predictions in numbers" />
        <div className="group"><Empty icon={LineChart} title="Sign in to see your statistics" action={<button type="button" className="btn btn--primary" onClick={() => openAuth('signup')}>Create an account</button>}>Points, accuracy and how your calls landed, over time.</Empty></div>
      </div>
    );
  }
  const missed = s ? Math.max(0, s.settled - s.exact - s.near) : 0;
  const rows = s ? [
    ['Predictions made', s.predictions],
    ['Scored so far', s.settled],
    ['Average points a call', s.settled ? (s.points / s.settled).toFixed(1) : '-'],
    ['Matches played', s.matchesPlayed],
    ['Current streak', s.streak],
    ['Chat messages', s.chats ?? '-'],
  ] : [];

  return (
    <div className="page">
      <PageHeader title="Statistics" sub={mode === 'live' ? 'Your winner picks and over predictions' : 'Your over predictions in the simulator'} />
      {err && <div className="banner banner--err" role="alert">{err}</div>}
      {!s && !err && <div className="skel" style={{ height: 320 }} />}
      {s && (
        <>
          <div className="tiles">
            <Tile icon={Trophy} value={s.points.toLocaleString()} label="Total points" />
            <Tile icon={Target} value={`${s.accuracy}%`} label="Exact-call accuracy" />
            <Tile icon={Hash} value={s.rank ? `#${s.rank}` : '-'} label={s.players ? `Rank of ${s.players} fans` : 'Rank'} />
            <Tile icon={Flame} value={s.bestStreak} label="Best streak" />
          </div>
          {s.settled > 0 ? (
            <div className="vizgrid vizgrid--wide">
              <PointsTrend history={s.history} />
              <CallsRing exact={s.exact} near={s.near} missed={missed} />
            </div>
          ) : (
            <div className="group"><Empty icon={LineChart} title="Charts appear after your first scored call" action={<TextLink to="/predict">Predict the next over</TextLink>} /></div>
          )}
          <div className="vizgrid vizgrid--2">
            <Section title="Your numbers">
              <div className="group">
                {rows.map(([k, val]) => <div key={k} className="row"><span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>{k}</span></span><span className="row__end num" style={{ color: 'var(--c-text)', fontWeight: 600 }}>{val}</span></div>)}
              </div>
            </Section>
            <Section title="Winner picks on real matches">
              <div className="group">
                {picks ? (
                  <>
                    <div className="row"><span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>Pick points</span></span><span className="row__end num" style={{ color: 'var(--c-text)', fontWeight: 600 }}>{picks.points}</span></div>
                    <div className="row"><span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>Picks made</span></span><span className="row__end num" style={{ color: 'var(--c-text)', fontWeight: 600 }}>{picks.picks.length}</span></div>
                    <div className="row"><span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>Right, of those decided</span></span><span className="row__end num" style={{ color: 'var(--c-text)', fontWeight: 600 }}>{picks.won} of {picks.settled}</span></div>
                    <div className="row"><span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>Waiting for a result</span></span><span className="row__end num" style={{ color: 'var(--c-text)', fontWeight: 600 }}>{Math.max(0, (picks.picks || 0) - (picks.settled || 0))}</span></div>
                  </>
                ) : <Empty small title="No picks yet" />}
                <div className="row row--foot"><span className="row__main"><span className="row__meta">10 points for the right winner picked before the start, 5 once it has begun.</span></span><span className="row__end"><TextLink to="/predict">Pick a winner</TextLink></span></div>
              </div>
            </Section>
          </div>
        </>
      )}
    </div>
  );
}
