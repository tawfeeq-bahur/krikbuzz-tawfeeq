import { Globe2, PlayCircle, Lock, Check, ChevronRight } from 'lucide-react';
import { Logo } from '../components/ui.jsx';
import { useAuth, isGuestUser } from '../hooks/useAuth.jsx';

export default function Welcome({ onPick, current, live, expired }) {
  const { user } = useAuth();
  return (
    <main className="welcome">
      <div className="welcome__brand">
        <Logo variant="full" size={132} />
        <h1 className="sr-only">Krikbuzz Live</h1>
        <p>Choose what you want to follow.</p>
      </div>

      <div className="group">
        <button type="button" className={`choice ${current === 'live' ? 'is-on' : ''}`} onClick={() => onPick('live')}>
          <span className="choice__icon"><Globe2 size={22} aria-hidden="true" /></span>
          <span className="choice__body">
            <b>Live data</b>
            <span>Real matches from around the world with official scores, full scorecards, winner picks, fan chat and Ask Krik.</span>
            <span className="choice__meta">
              {user && !isGuestUser(user) ? <span className="ok"><Check size={14} aria-hidden="true" />Signed in as {user.name}</span> : <span className="lock"><Lock size={14} aria-hidden="true" />{user ? 'Needs a free account (name-only guests can only use the simulator)' : 'Needs a free account'}</span>}
              {live !== null && live !== undefined && <span className="livecount"><span className="dot dot--pulse" />{live} live now</span>}
            </span>
          </span>
          <ChevronRight size={20} className="muted" aria-hidden="true" />
        </button>
        <button type="button" className={`choice ${current === 'demo' ? 'is-on' : ''}`} onClick={() => onPick('demo')}>
          <span className="choice__icon"><PlayCircle size={22} aria-hidden="true" /></span>
          <span className="choice__body">
            <b>Demo simulator</b>
            <span>Simulated T20 and 50-over matches that never stop: a ball every few seconds, over-by-over predictions, chat and Ask Krik.</span>
            <span className="choice__meta"><span className="ok"><Check size={14} aria-hidden="true" />No account needed to watch</span></span>
          </span>
          <ChevronRight size={20} className="muted" aria-hidden="true" />
        </button>
      </div>

      {expired && <p className="welcome__warn">Your session ended. Sign in again to follow live data, or watch the demo.</p>}
      <p className="welcome__note">Real scores come from CricketData.org. The simulator uses real team names with made-up players, and is always labelled. You can switch at any time.</p>
    </main>
  );
}
