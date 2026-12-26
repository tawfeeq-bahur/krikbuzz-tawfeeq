import { useMode } from '../hooks/useMode.jsx';
import { useState } from 'react';
import { ChevronRight, Star, X } from 'lucide-react';
import { usePush } from '../hooks/usePush.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { PageHeader, Section, Toggle, useToast } from '../components/ui.jsx';
import { Link } from '../router.jsx';

function Password() {
  const { changePassword } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ current: '', next: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErr(''); };
  async function submit(e) {
    e.preventDefault();
    if (form.next.length < 8) { setErr('Use at least 8 characters for the new password'); return; }
    setBusy(true);
    try { await changePassword(form.current, form.next); toast('Password changed. Other devices are signed out.', 'ok'); setForm({ current: '', next: '' }); setOpen(false); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <>
      <button type="button" className="row" aria-expanded={open} onClick={() => setOpen(!open)}><span className="row__main"><span className="row__title">Change password</span></span><span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span></button>
      {open && (
        <form className="pwf" onSubmit={submit} noValidate>
          <label className="field"><span>Current password</span><input className="input" type="password" autoComplete="current-password" maxLength={128} value={form.current} onChange={set('current')} /></label>
          <label className="field"><span>New password</span><input className="input" type="password" autoComplete="new-password" maxLength={128} value={form.next} onChange={set('next')} /></label>
          {err && <p className="err" role="alert">{err}</p>}
          <button type="submit" className="btn btn--primary" disabled={busy}>Save password</button>
        </form>
      )}
    </>
  );
}

export default function Settings({ mode, onSwitchMode }) {
  const { user, isGuest, openAuth, logout, logoutAll } = useAuth();
  const { prefs, setNotify, setPush, setReduceMotion, toggleFollow } = usePrefs();
  const toast = useToast();
  const push = usePush(useMode().demoId);

  async function onPush() {
    try { const r = await push.toggle(); toast(r ? 'Phone alerts are on' : 'Phone alerts are off', 'ok'); } catch (e) { toast(e.message || "Alerts couldn't be changed", 'err'); }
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
      <Section title="Teams you follow">
        {prefs.follow.length
          ? <div className="tags">{prefs.follow.map((t) => <button key={t} type="button" className="chip" onClick={() => toggleFollow(t)} aria-label={`Unfollow ${t}`}><Star size={14} fill="currentColor" aria-hidden="true" />{t}<X size={14} aria-hidden="true" /></button>)}</div>
          : <div className="group"><div className="row"><span className="row__main"><span className="row__title" style={{ fontWeight: 500 }}>None yet</span><span className="row__meta">Open a match and tap Follow. Their matches show first.</span></span><Link to="/matches" className="tbtn">Find a match</Link></div></div>}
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
      <Section title="Account">
        <div className="group">
          {user ? (
            <>
              <Link to="/profile" className="row">
                <span className="row__main"><span className="row__title">{user.name}</span><span className="row__meta">{isGuest ? 'Name only. Create an account to keep your points on other devices.' : user.email}</span></span>
                <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
              </Link>
              {isGuest && <button type="button" className="row" onClick={() => openAuth('signup')}><span className="row__main"><span className="row__title">Create an account</span><span className="row__meta">Your points move with you</span></span><span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span></button>}
              {!isGuest && user.hasPassword && <Password />}
              {!isGuest && <button type="button" className="row" onClick={() => logoutAll().then(() => toast('Signed out on every device', 'info')).catch((e) => toast(e.message, 'err'))}><span className="row__main"><span className="row__title">Sign out everywhere</span><span className="row__meta">Ends every session, this one too</span></span></button>}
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
      <div className="sgrid__stack">
      <Section title="Phone alerts" note={push.supported ? null : 'Phone alerts work on the live site in a browser that supports them, or in the installed app.'}>
        <div className="group">
          {push.supported
            ? <Toggle id="push" label="Send alerts to this device" hint={prefs.follow.length ? `For ${prefs.follow.length === 1 ? prefs.follow[0] : `the ${prefs.follow.length} teams you follow`}, even with the app closed` : 'Follow a team to choose whose matches you hear about. Until then you get wickets from the match you watched last.'} checked={push.on} onChange={onPush} />
            : <div className="row"><span className="row__main"><span className="row__title">Phone alerts</span><span className="row__meta">Not available here</span></span></div>}
          {push.on && prefs.follow.length > 0 && (
            <>
              <Toggle id="p-s" label="Match starts" checked={prefs.push.start} onChange={(x) => setPush('start', x)} />
              <Toggle id="p-w" label="Wickets" hint="Simulated matches only" checked={prefs.push.wicket} onChange={(x) => setPush('wicket', x)} />
              <Toggle id="p-r" label="Results" checked={prefs.push.result} onChange={(x) => setPush('result', x)} />
            </>
          )}
        </div>
      </Section>
      <Section title="Accessibility">
        <div className="group">
          <Toggle id="rm" label="Reduce motion" hint="Stops the pulsing live dot and score animations" checked={prefs.reduceMotion} onChange={setReduceMotion} />
        </div>
      </Section>
      </div>
      <Section title="Help">
        <div className="group">
          <button type="button" className="row" onClick={() => window.dispatchEvent(new Event('kb:tour'))}>
            <span className="row__main"><span className="row__title">Replay the intro tour</span><span className="row__meta">A one-minute walk through every part of Krikbuzz</span></span>
            <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
          </button>
          <Link to="/privacy" className="row">
            <span className="row__main"><span className="row__title">Privacy policy</span><span className="row__meta">What we keep, who sees it and how to delete it</span></span>
            <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
          </Link>
        </div>
      </Section>
      <Section title="About" id="about">
        <div className="card stack" style={{ gap: 'var(--s-3)' }}>
          <p className="muted">Real matches use official scores from CricketData.org, refreshed every few minutes and shared by every fan.</p>
          <p className="muted">The simulator uses real team names with made-up players and plays each match ball by ball, so there is always a match on. Ask Krik only states numbers that are in the match data and declines everything else.</p>
        </div>
      </Section>








      </div>
    </div>
  );
}
