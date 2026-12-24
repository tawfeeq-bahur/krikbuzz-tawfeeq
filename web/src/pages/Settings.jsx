import { useMode } from '../hooks/useMode.jsx';
import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Star, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { PageHeader, Section, Toggle, useToast } from '../components/ui.jsx';
import { Link } from '../router.jsx';

const urlB64 = (s) => Uint8Array.from(atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function usePush(matchId) {
  const supported = import.meta.env.PROD && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => setOn(!!s)).catch(() => {});
  }, [supported]);
  const toggle = useCallback(async () => {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    if (existing) {
      await api('/push/unsubscribe', { method: 'POST', body: { endpoint: existing.endpoint } }).catch(() => {});
      await existing.unsubscribe();
      setOn(false);
      return 'off';
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications are blocked in your browser settings');
    const { publicKey } = await api('/push/key');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(publicKey) });
    await api(`/matches/${matchId}/push`, { method: 'POST', body: { subscription: sub.toJSON() } });
    setOn(true);
    return 'on';
  }, [matchId]);
  return { supported, on, toggle };
}

export default function Settings({ mode, onSwitchMode }) {
  const { user, openAuth, logout } = useAuth();
  const { prefs, setNotify, setReduceMotion, toggleFollow } = usePrefs();
  const toast = useToast();
  const push = usePush(useMode().demoId);

  async function onPush() {
    try { const r = await push.toggle(); toast(r === 'on' ? 'Wicket alerts turned on' : 'Wicket alerts turned off', 'ok'); } catch (e) { toast(e.message || "Alerts couldn't be changed", 'err'); }
  }

  return (
    <div className="page">
      <PageHeader title="Settings" sub="Alerts, data and your account" />
      <div className="sgrid">

      <Section title="Data">
        <div className="group">
          <button type="button" className="row" onClick={onSwitchMode}>
            <span className="row__main"><span className="row__title">{mode === 'demo' ? 'Demo simulator' : 'Live data'}</span><span className="row__meta">{mode === 'demo' ? 'Real team names, made-up players, a ball every few seconds' : 'Real matches from CricketData.org'}</span></span>
            <span className="row__end">Switch<ChevronRight size={18} aria-hidden="true" /></span>
          </button>
        </div>
      </Section>

      <Section title="In-app alerts" note={mode === 'live' ? 'Wicket, boundary and over alerts come from the demo match. For real matches, tap Notify me on an upcoming fixture.' : null}>
        <div className="group">
          <Toggle id="n-w" label="Wickets" checked={prefs.notify.wickets} onChange={(x) => setNotify('wickets', x)} />
          <Toggle id="n-b" label="Fours and sixes" hint="Can be a lot in a big over" checked={prefs.notify.boundaries} onChange={(x) => setNotify('boundaries', x)} />
          <Toggle id="n-o" label="End of each over" checked={prefs.notify.overs} onChange={(x) => setNotify('overs', x)} />
          <Toggle id="n-i" label="Innings breaks and results" checked={prefs.notify.innings} onChange={(x) => setNotify('innings', x)} />
          <Toggle id="n-p" label="Prediction results" hint="When your points land" checked={prefs.notify.predictions} onChange={(x) => setNotify('predictions', x)} />
        </div>
      </Section>

      <Section title="System alerts" note={push.supported ? null : 'System alerts work on the live site in a browser that supports them, or in the installed app.'}>
        <div className="group">
          {push.supported
            ? <Toggle id="push" label="Wicket alerts" hint="A notification when a wicket falls in the demo match, even with the app closed" checked={push.on} onChange={onPush} />
            : <div className="row"><span className="row__main"><span className="row__title">Wicket alerts</span><span className="row__meta">Not available here</span></span></div>}
        </div>
      </Section>

      <Section title="Accessibility">
        <div className="group">
          <Toggle id="rm" label="Reduce motion" hint="Stops the pulsing live dot and score animations" checked={prefs.reduceMotion} onChange={setReduceMotion} />
        </div>
      </Section>

      <Section title="Teams you follow">
        {prefs.follow.length
          ? <div className="tags">{prefs.follow.map((t) => <button key={t} type="button" className="chip" onClick={() => toggleFollow(t)} aria-label={`Unfollow ${t}`}><Star size={14} fill="currentColor" aria-hidden="true" />{t}<X size={14} aria-hidden="true" /></button>)}</div>
          : <div className="group"><div className="row"><span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>None yet</span><span className="row__meta">Open a scorecard and tap Follow. Their matches show first.</span></span><Link to="/matches" className="tbtn">Find a match</Link></div></div>}
      </Section>

      <Section title="Account">
        <div className="group">
          {user ? (
            <>
              <Link to="/profile" className="row">
                <span className="row__main"><span className="row__title">{user.name}</span><span className="row__meta">{user.email}</span></span>
                <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
              </Link>
              <button type="button" className="row" onClick={() => { logout(); toast('Signed out', 'info'); }}>
                <span className="row__main"><span className="row__title" style={{ color: 'var(--c-live)' }}>Sign out</span></span>
              </button>
            </>
          ) : (
            <button type="button" className="row" onClick={() => openAuth('login')}>
              <span className="row__main"><span className="row__title">Sign in</span><span className="row__meta">To predict, chat and earn badges</span></span>
              <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
            </button>
          )}
        </div>
      </Section>

      <Section title="Help">
        <div className="group">
          <button type="button" className="row" onClick={() => window.dispatchEvent(new Event('kb:tour'))}>
            <span className="row__main"><span className="row__title">Replay the intro tour</span><span className="row__meta">A one-minute walk through every part of Krikbuzz</span></span>
            <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
          </button>
        </div>
      </Section>

      <Section title="About">
        <div className="card stack" style={{ gap: 'var(--s-3)' }}>
          <p className="muted">Real matches use official scores from CricketData.org, refreshed every few minutes and shared by every fan.</p>
          <p className="muted">The simulator uses real team names with made-up players and plays each match ball by ball, so there is always a match on. Ask Krik only states numbers that are in the match data and declines everything else.</p>
        </div>
      </Section>
      </div>
    </div>
  );
}
