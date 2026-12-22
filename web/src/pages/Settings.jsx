import { useCallback, useEffect, useState } from 'react';
import { Palette, Bell, BellRing, Star, Info, User, LogOut, Moon, Sun, ShieldCheck, Database } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { PageHead, Toggle, Segmented } from '../components/kit.jsx';
import { useToast } from '../components/ui.jsx';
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
  const push = usePush('demo');

  async function onPush() {
    try { const r = await push.toggle(); toast(r === 'on' ? "Wicket alerts on - we'll ping you when one falls" : 'Wicket alerts off', 'ok'); } catch (e) { toast(e.message || 'Could not change alerts', 'err'); }
  }

  return (
    <>
      <PageHead kicker="Make it yours" title="Settings" />
      <div className="settings">
        <section className="card">
          <div className="card__head"><h2 className="card__title"><Palette size={18} aria-hidden="true" />Appearance</h2></div>
          <div className="card__body">
            <div className="setting">
              <span className="setting__text"><b>Data</b><small>{mode === 'demo' ? 'Demo simulator: fictional teams, a ball every few seconds' : 'Live data: real matches from CricketData.org'}</small></span>
              <button type="button" className="btn btn--outline btn--sm" onClick={onSwitchMode}>Switch</button>
            </div>
            <Toggle id="rm" label="Reduce motion" hint="Turns off the FOUR / SIX / WICKET bursts and slide-ins" checked={prefs.reduceMotion} onChange={setReduceMotion} />
          </div>
        </section>

        <section className="card">
          <div className="card__head"><h2 className="card__title"><Bell size={18} aria-hidden="true" />In-app notifications</h2></div>
          <div className="card__body">
            <Toggle id="n-w" label="Wickets" checked={prefs.notify.wickets} onChange={(v) => setNotify('wickets', v)} />
            <Toggle id="n-b" label="Fours and sixes" hint="Can be a lot in a big over" checked={prefs.notify.boundaries} onChange={(v) => setNotify('boundaries', v)} />
            <Toggle id="n-o" label="End of each over" checked={prefs.notify.overs} onChange={(v) => setNotify('overs', v)} />
            <Toggle id="n-i" label="Innings breaks and results" checked={prefs.notify.innings} onChange={(v) => setNotify('innings', v)} />
            <Toggle id="n-p" label="Prediction results" hint="When your points land" checked={prefs.notify.predictions} onChange={(v) => setNotify('predictions', v)} />
          </div>
        </section>

        <section className="card">
          <div className="card__head"><h2 className="card__title"><BellRing size={18} aria-hidden="true" />Phone and desktop alerts</h2></div>
          <div className="card__body">
            {push.supported
              ? <Toggle id="push" label="Wicket alerts" hint="A system notification when a wicket falls, even with the app closed" checked={push.on} onChange={onPush} />
              : <p className="muted">System alerts work in the installed app or a supported browser on the live site.</p>}
          </div>
        </section>

        <section className="card">
          <div className="card__head"><h2 className="card__title"><Star size={18} aria-hidden="true" />Teams you follow</h2></div>
          <div className="card__body">
            {!prefs.follow.length ? <p className="muted">Open a <Link to="/matches" className="link">match</Link> and tap ☆ next to a team. Their games show first everywhere.</p> : (
              <div className="follow-list">{prefs.follow.map((t) => <button key={t} className="follow-chip" onClick={() => toggleFollow(t)} aria-label={`Unfollow ${t}`}>★ {t}<span aria-hidden="true">×</span></button>)}</div>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card__head"><h2 className="card__title"><User size={18} aria-hidden="true" />Account</h2></div>
          <div className="card__body">
            {user ? (
              <div className="setting">
                <span className="setting__text"><b>{user.name}</b><small>{user.email} · {user.role}</small></span>
                <button className="btn btn--outline btn--sm" onClick={() => { logout(); toast('Signed out', 'info'); }}><LogOut size={15} aria-hidden="true" />Sign out</button>
              </div>
            ) : (
              <div className="setting">
                <span className="setting__text"><b>Not signed in</b><small>Sign in to predict, chat and earn badges</small></span>
                <button className="btn btn--primary btn--sm" onClick={() => openAuth('login')}>Sign in</button>
              </div>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card__head"><h2 className="card__title"><Info size={18} aria-hidden="true" />About Krikbuzz</h2></div>
          <div className="card__body about">
            <p><Database size={15} aria-hidden="true" /><span><b>Real matches</b> use official scores from CricketData.org, refreshed every few minutes and shared by every fan.</span></p>
            <p><ShieldCheck size={15} aria-hidden="true" /><span><b>The live demo match</b> uses fictional teams and is simulated ball by ball, so there is always a match on. The AI only states numbers that exist in the match data and refuses everything else.</span></p>
          </div>
        </section>
      </div>
    </>
  );
}
