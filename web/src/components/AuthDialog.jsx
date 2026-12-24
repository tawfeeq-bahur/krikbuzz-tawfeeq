import { useEffect, useRef, useState } from 'react';
import { X, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useConfig } from '../hooks/useConfig.js';
import GoogleButton from './GoogleButton.jsx';
import { Link } from '../router.jsx';
import { Logo, useToast } from './ui.jsx';

export default function AuthDialog() {
  const { dialog, closeAuth, openAuth, login, signup, google } = useAuth();
  const cfg = useConfig(!!dialog);
  const [sent, setSent] = useState('');
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState({ field: null, text: '' });
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const ref = useRef(null);
  const lastFocus = useRef(null);
  const isSignup = dialog === 'signup';
  const forgot = dialog === 'forgot';

  useEffect(() => {
    if (!dialog) return undefined;
    lastFocus.current = document.activeElement;
    setError({ field: null, text: '' }); setSent('');
    ref.current?.querySelector('input')?.focus();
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
    return () => { document.removeEventListener('keydown', onKey); lastFocus.current?.focus?.(); };
  }, [dialog, closeAuth]);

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
      toast(isSignup ? `Account created. Welcome, ${u.name.split(' ')[0]}` : `Signed in as ${u.name.split(' ')[0]}`, 'ok');
      closeAuth();
      setForm({ name: '', email: '', password: '' });
    } catch (err) {
      setError({ field: null, text: err.message });
    } finally { setBusy(false); }
  }

  async function onGoogle(credential) {
    setBusy(true); setError({ field: null, text: '' });
    try { const u = await google(credential); toast(`Signed in as ${u.name.split(' ')[0]}`, 'ok'); closeAuth(); } catch (err) { setError({ field: null, text: err.message }); } finally { setBusy(false); }
  }

  const errFor = (k) => (error.field === k ? { 'aria-invalid': true, 'aria-describedby': `err-${k}` } : {});
  const fieldErr = (k) => (error.field === k ? <span className="err" id={`err-${k}`}><AlertCircle size={14} aria-hidden="true" />{error.text}</span> : null);

  return (
    <div className="scrim scrim--center" onMouseDown={(e) => { if (e.target === e.currentTarget) closeAuth(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="auth-title" ref={ref}>
        <span className="sheet__grab" aria-hidden="true" />
        <div className="sheet__head">
          <Logo size={28} />
          <div />
          <button type="button" className="iconbtn" onClick={closeAuth} aria-label="Close"><X size={20} aria-hidden="true" /></button>
        </div>
        <div className="sheet__body stack" style={{ gap: 'var(--s-4)' }}>
          <div>
            <h2 id="auth-title" style={{ fontSize: 'var(--t-page)', lineHeight: '28px', fontWeight: 700, letterSpacing: '-.02em' }}>{forgot ? 'Reset your password' : isSignup ? 'Create your account' : 'Sign in'}</h2>
            <p className="muted" style={{ marginTop: 4 }}>{forgot ? 'Enter your email and we will send a link to choose a new one.' : isSignup ? 'Follow live matches, predict and chat with other fans.' : 'Welcome back. Pick up where you left off.'}</p>
          </div>
          {sent && <p className="authsent" role="status">If {sent} has an account, the link is on its way. It works for 30 minutes. Check the spam folder too.</p>}
          {!forgot && cfg.googleClientId && <><GoogleButton clientId={cfg.googleClientId} onCredential={onGoogle} /><p className="author"><span>or use your email</span></p></>}
          {!sent && <form className="stack" onSubmit={submit} noValidate>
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
          <p className="muted" style={{ textAlign: 'center' }}>
            {forgot ? 'Remembered it? ' : isSignup ? 'Already have an account? ' : 'New to Krikbuzz? '}
            <button type="button" className="tbtn" onClick={() => openAuth(isSignup || forgot ? 'login' : 'signup')}>{isSignup || forgot ? 'Sign in' : 'Create an account'}</button>
          </p>
          {!forgot && <p className="help" style={{ textAlign: 'center' }}><Link to="/privacy" onClick={closeAuth}>What we keep about you</Link></p>}
        </div>
      </div>
    </div>
  );
}
