import { useEffect, useRef, useState } from 'react';
import { X, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useConfig } from '../hooks/useConfig.js';
import GoogleButton from './GoogleButton.jsx';
import { Link } from '../router.jsx';
import { Logo, useToast } from './ui.jsx';

// Shared with the assignment reviewers so they can try the admin controls.
const REVIEW_ADMIN = { email: 'admin@krikbuzz.com', password: 'Krikbuzz-Admin' };

export default function AuthDialog() {
  const { dialog, closeAuth, openAuth, login, signup, google, user, verify, resendCode } = useAuth();
  const cfg = useConfig(!!dialog);
  const [sent, setSent] = useState('');
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState({ field: null, text: '' });
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const ref = useRef(null);
  const lastFocus = useRef(null);
  const open = !!dialog;
  const isSignup = dialog === 'signup';
  const forgot = dialog === 'forgot';
  const checking = dialog === 'verify';
  const [code, setCode] = useState('');

  useEffect(() => {
    if (!dialog) return undefined;
    if (!ref.current?.contains(document.activeElement)) lastFocus.current = document.activeElement;
    setError({ field: null, text: '' }); setSent('');
    // On a phone the keyboard would cover the Google button, so the window itself takes focus.
    (matchMedia('(pointer: fine)').matches ? ref.current?.querySelector('input') : ref.current)?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') closeAuth();
      if (e.key === 'Tab') {
        const f = [...ref.current.querySelectorAll('button, input, a')].filter((x) => !x.disabled);
        const [a, z] = [f[0], f[f.length - 1]];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [dialog, closeAuth]);
  useEffect(() => (open ? () => lastFocus.current?.focus?.() : undefined), [open]);

  if (!dialog) return null;
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); if (error.field === k) setError({ field: null, text: '' }); };
  const fail = (field, text) => { setError({ field, text }); ref.current?.querySelector(`[name="${field}"]`)?.focus(); };

  async function submit(e) {
    e.preventDefault();
    const email = form.email.trim();
    if (isSignup && form.name.trim().length < 2) return fail('name', 'Enter a display name of 2 to 40 characters');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('email', 'Enter an email address like name@example.com');
    if (!forgot && form.password.length < 8) return fail('password', isSignup ? 'Use at least 8 characters' : 'Enter your password');
    setBusy(true);
    setError({ field: null, text: '' });
    try {
      if (forgot) { await api('/auth/forgot', { method: 'POST', body: { email } }); setSent(email); return; }
      const u = isSignup ? await signup(form.name, form.email, form.password) : await login(form.email, form.password);
      setForm({ name: '', email: '', password: '' });
      if (u.verifyPending) { setCode(''); openAuth('verify'); return; }
      toast(isSignup ? `Account created. Welcome, ${u.name.split(' ')[0]}` : `Signed in as ${u.name.split(' ')[0]}`, 'ok');
      closeAuth();
      setForm({ name: '', email: '', password: '' });
    } catch (err) {
      setError({ field: null, text: err.message });
    } finally { setBusy(false); }
  }

  async function submitCode(e) {
    e.preventDefault();
    if (code.length !== 6) return fail('code', 'Enter the 6 digits from the email');
    setBusy(true); setError({ field: null, text: '' });
    try { const u = await verify(code); toast(`Email confirmed. Welcome, ${u.name.split(' ')[0]}`, 'ok'); closeAuth(); setCode(''); } catch (err) { fail('code', err.message); } finally { setBusy(false); }
  }
  async function again() {
    setBusy(true); setError({ field: null, text: '' });
    try { await resendCode(); setSent('code'); } catch (err) { setError({ field: null, text: err.message }); } finally { setBusy(false); }
  }

  async function asAdmin() {
    setBusy(true); setError({ field: null, text: '' });
    try { await login(REVIEW_ADMIN.email, REVIEW_ADMIN.password); toast('Signed in as admin. The simulator controls are on the match page.', 'ok'); closeAuth(); } catch (err) { setError({ field: null, text: err.message }); } finally { setBusy(false); }
  }

  async function onGoogle(credential) {
    setBusy(true); setError({ field: null, text: '' });
    try { const u = await google(credential); toast(`Signed in as ${u.name.split(' ')[0]}`, 'ok'); closeAuth(); } catch (err) { setError({ field: null, text: err.message }); } finally { setBusy(false); }
  }

  const errFor = (k) => (error.field === k ? { 'aria-invalid': true, 'aria-describedby': `err-${k}` } : {});
  const fieldErr = (k) => (error.field === k ? <span className="err" id={`err-${k}`}><AlertCircle size={14} aria-hidden="true" />{error.text}</span> : null);

  return (
    <div className="scrim scrim--center" onMouseDown={(e) => { if (e.target === e.currentTarget) closeAuth(); }}>
      <div className="sheet auth" role="dialog" aria-modal="true" aria-labelledby="auth-title" ref={ref} tabIndex={-1}>
        <div className="auth__pic">
          <img src="/hero/indwsa-m.webp" alt="" width="900" height="1125" />
          <p><b>Call the next over.</b>10 points when you get the runs right.</p>
        </div>
        <button type="button" className="iconbtn auth__x" onClick={closeAuth} aria-label="Close"><X size={20} aria-hidden="true" /></button>
        <div className="auth__main">
          <div className="auth__h">
            <Logo variant="wide" size={34} />
            <h2 id="auth-title">{checking ? 'Check your email' : forgot ? 'Reset your password' : isSignup ? 'Create your account' : 'Welcome back'}</h2>
            {checking && <p>We sent a 6-digit code to <b>{user?.email}</b>. Enter it to finish making your account. It works for 10 minutes.</p>}
            {forgot && <p>Enter your email and we will send a link to choose a new one.</p>}
          </div>
          {checking && (
            <form className="stack" onSubmit={submitCode} noValidate>
              {error.text && !error.field && <div className="banner banner--err" role="alert"><AlertCircle size={16} aria-hidden="true" />{error.text}</div>}
              {sent === 'code' && <p className="authsent" role="status">A new code is on its way. Check the spam folder too.</p>}
              <label className="field"><span>Code</span>
                <input className="input codein num" name="code" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); if (error.field === 'code') setError({ field: null, text: '' }); }} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" {...errFor('code')} />
                {fieldErr('code')}
              </label>
              <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : null}Confirm email</button>
              <p className="authalt">No email? <button type="button" className="tbtn" onClick={again} disabled={busy}>Send a new code</button></p>
            </form>
          )}
          {!forgot && !checking && (
            <div className="auth__tabs" role="group" aria-label="Sign in or create an account">
              <button type="button" aria-pressed={!isSignup} onClick={() => openAuth('login')}>Sign in</button>
              <button type="button" aria-pressed={isSignup} onClick={() => openAuth('signup')}>New account</button>
            </div>
          )}
          {sent && !checking && <p className="authsent" role="status">If {sent} has an account, the link is on its way. It works for 30 minutes. Check the spam folder too.</p>}
          {!forgot && !checking && cfg.googleClientId && <><GoogleButton clientId={cfg.googleClientId} onCredential={onGoogle} /><p className="author"><span>or use your email</span></p></>}
          {!sent && !checking && <form className="stack" onSubmit={submit} noValidate>
            {error.text && !error.field && <div className="banner banner--err" role="alert"><AlertCircle size={16} aria-hidden="true" />{error.text}</div>}
            {isSignup && (
              <label className="field"><span>Display name</span>
                <input className="input" name="name" value={form.name} onChange={set('name')} autoComplete="nickname" maxLength={40} placeholder="Chepauk Charlie" {...errFor('name')} />
                {fieldErr('name')}
              </label>
            )}
            <label className="field"><span>Email</span>
              <input className="input" name="email" type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" inputMode="email" {...errFor('email')} />
              {fieldErr('email')}
            </label>
            {!forgot && <label className="field"><span>Password</span>
              <span className="pw">
                <input className="input" name="password" type={showPw ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete={isSignup ? 'new-password' : 'current-password'} maxLength={128} {...errFor('password')} aria-describedby={error.field === 'password' ? 'err-password' : isSignup ? 'pw-help' : undefined} />
                <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw}>{showPw ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button>
              </span>
              {fieldErr('password') || (isSignup && <span className="help" id="pw-help">At least 8 characters</span>)}
            </label>}
            {dialog === 'login' && cfg.passwordReset && <button type="button" className="tbtn authfp" onClick={() => openAuth('forgot')}>Forgot password?</button>}
            <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
              {busy && <Loader2 size={16} className="spin" aria-hidden="true" />}{forgot ? 'Send the link' : isSignup ? 'Create account' : 'Sign in'}
            </button>
          </form>}
          {dialog === 'login' && !sent && (
            <div className="revadm">
              <p><b>Reviewing Krikbuzz?</b> Admin login: <span className="num">{REVIEW_ADMIN.email}</span> / <span className="num">{REVIEW_ADMIN.password}</span>. It adds the simulator controls: pause, speed and force a six or a wicket.</p>
              <button type="button" className="btn btn--secondary btn--block" onClick={asAdmin} disabled={busy}>Sign in as admin</button>
            </div>
          )}
          <p className="auth__foot">
            {forgot ? <button type="button" className="tbtn" onClick={() => openAuth('login')}>Back to sign in</button> : <Link to="/privacy" onClick={closeAuth}>What we keep about you</Link>}
          </p>
        </div>
      </div>
    </div>
  );
}
