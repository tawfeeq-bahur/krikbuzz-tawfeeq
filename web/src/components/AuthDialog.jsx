import { useEffect, useRef, useState } from 'react';
import { X, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { Logo, useToast } from './ui.jsx';

export default function AuthDialog() {
  const { dialog, closeAuth, openAuth, login, signup } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const ref = useRef(null);
  const lastFocus = useRef(null);
  const isSignup = dialog === 'signup';

  useEffect(() => {
    if (!dialog) return;
    lastFocus.current = document.activeElement;
    setError('');
    const first = ref.current?.querySelector('input');
    first?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') closeAuth();
      if (e.key === 'Tab') { // focus trap
        const f = [...ref.current.querySelectorAll('button, input')].filter((x) => !x.disabled);
        const [a, z] = [f[0], f[f.length - 1]];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); lastFocus.current?.focus?.(); };
  }, [dialog, closeAuth]);

  if (!dialog) return null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    const email = form.email.trim();
    if (isSignup && form.name.trim().length < 2) return setError('Enter a display name (2-40 characters)');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Enter a valid email address');
    if (form.password.length < 8) return setError(isSignup ? 'Password must be at least 8 characters' : 'Enter your password');
    setBusy(true);
    setError('');
    try {
      const u = isSignup ? await signup(form.name, form.email, form.password) : await login(form.email, form.password);
      toast(`Welcome${isSignup ? '' : ' back'}, ${u.name.split(' ')[0]}!`, 'ok');
      closeAuth();
      setForm({ name: '', email: '', password: '' });
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  }

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) closeAuth(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title" ref={ref}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <Logo size={36} className="" />
          <button className="icon-btn" style={{ marginLeft: 'auto' }} onClick={closeAuth} aria-label="Close"><X size={18} aria-hidden="true" /></button>
        </div>
        <h2 id="auth-title">{isSignup ? 'Join the stands' : 'Welcome back'}</h2>
        <p className="lead">{isSignup ? 'Predict overs, climb the leaderboard and chat with fans.' : 'Sign in to predict and chat.'}</p>
        <form className="form" onSubmit={submit} noValidate>
          {error && <div className="form-error" role="alert"><AlertCircle size={16} aria-hidden="true" />{error}</div>}
          {isSignup && (
            <label className="label">Display name
              <input className="input" value={form.name} onChange={set('name')} autoComplete="nickname" required minLength={2} maxLength={40} placeholder="e.g. Chepauk Charlie" />
            </label>
          )}
          <label className="label">Email
            <input className="input" type="email" value={form.email} onChange={set('email')} autoComplete="email" required placeholder="you@example.com" inputMode="email" />
          </label>
          <label className="label">Password
            <span className="pw-wrap">
              <input className="input" type={showPw ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete={isSignup ? 'new-password' : 'current-password'} required minLength={8} maxLength={128} placeholder={isSignup ? 'At least 8 characters' : ''} />
              <button type="button" className="pw-toggle" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw}>
                {showPw ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              </button>
            </span>
          </label>
          <button className="btn btn--primary btn--block" type="submit" disabled={busy} style={{ height: 46, marginTop: 4 }}>
            {busy && <Loader2 size={16} className="spin" aria-hidden="true" />}{isSignup ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <div className="switch-auth">
          {isSignup ? 'Already have an account? ' : 'New to Krikbuzz? '}
          <button className="link" onClick={() => openAuth(isSignup ? 'login' : 'signup')}>{isSignup ? 'Sign in' : 'Create one'}</button>
        </div>
      </div>
    </div>
  );
}
