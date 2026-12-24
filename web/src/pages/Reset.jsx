// Opened from the password reset email. The token sits after the # so it never leaves the page.
import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth.jsx';
import { navigate } from '../router.jsx';
import { PageHeader, Empty, useToast } from '../components/ui.jsx';

export default function Reset() {
  const { reset, openAuth } = useAuth();
  const toast = useToast();
  const [token] = useState(() => location.hash.slice(1));
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (location.hash) history.replaceState(null, '', location.pathname); }, []);
  async function submit(e) {
    e.preventDefault();
    if (password.length < 8) { setErr('Use at least 8 characters'); return; }
    setBusy(true); setErr('');
    try { await reset(token, password); toast('Password changed. You are signed in.', 'ok'); navigate('/', { replace: true }); } catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <div className="page page--narrow">
      <PageHeader title="Choose a new password" />
      {token ? (
        <form className="pdx rst" onSubmit={submit} noValidate>
          <label className="field"><span>New password</span><input className="input" type="password" autoComplete="new-password" maxLength={128} autoFocus value={password} onChange={(e) => { setPassword(e.target.value); setErr(''); }} aria-invalid={!!err || undefined} /></label>
          {err ? <p className="err" role="alert">{err}</p> : <p className="help">At least 8 characters. This signs you out on every other device.</p>}
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>Save password</button>
        </form>
      ) : <div className="panel"><Empty title="This link is incomplete" action={<button type="button" className="btn btn--primary" onClick={() => openAuth('forgot')}>Send a new link</button>}>Open it again from the email, or ask for a new one.</Empty></div>}
    </div>
  );
}
