import { Globe2, PlayCircle, Lock, Check, ChevronRight, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/ui.jsx';
import { useAuth } from '../hooks/useAuth.jsx';

export default function Welcome({ onPick, current, live }) {
  const { user } = useAuth();
  return (
    <div className="welcome">
      <div className="welcome__brand">
        <Logo size={64} />
        <div>
          <h1>Krikbuzz <span className="welcome__badge">Live</span></h1>
          <p>Cricket, ball by ball. Choose what you want to follow.</p>
        </div>
      </div>

      <div className="welcome__choices">
        <button type="button" className={`kcard choice ${current === 'live' ? 'is-on' : ''}`} onClick={() => onPick('live')}>
          <span className="choice__icon"><Globe2 size={28} aria-hidden="true" /></span>
          <span className="choice__body">
            <span className="choice__title">Live data</span>
            <span className="choice__text">Real matches from around the world: official scores, full scorecards, winner picks, fan chat and Ask Krik AI.</span>
            <span className="choice__meta">
              {user ? <span className="choice__ok"><Check size={14} aria-hidden="true" />Signed in as {user.name}</span> : <span className="choice__lock"><Lock size={14} aria-hidden="true" />Sign in or create a free account</span>}
              {live !== null && live !== undefined && <span className="choice__live"><span className="kdot" />{live} live now</span>}
            </span>
          </span>
          <ChevronRight size={22} aria-hidden="true" />
        </button>

        <button type="button" className={`kcard choice ${current === 'demo' ? 'is-on' : ''}`} onClick={() => onPick('demo')}>
          <span className="choice__icon choice__icon--demo"><PlayCircle size={28} aria-hidden="true" /></span>
          <span className="choice__body">
            <span className="choice__title">Demo simulator</span>
            <span className="choice__text">A fictional T5 match that never stops: a ball every few seconds, over-by-over predictions, chat and the AI.</span>
            <span className="choice__meta"><span className="choice__ok"><Check size={14} aria-hidden="true" />No sign-in needed to watch</span></span>
          </span>
          <ChevronRight size={22} aria-hidden="true" />
        </button>
      </div>

      <p className="welcome__note"><ShieldCheck size={15} aria-hidden="true" />Real scores come from CricketData.org. The simulator uses made-up teams and is always labelled. You can switch any time from the top bar.</p>
    </div>
  );
}
