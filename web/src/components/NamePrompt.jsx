// The simulator asks one thing: your name. Everything else (points, rank, chat) builds on it.
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { Logo, useToast } from './ui.jsx';

export default function NamePrompt({ onSkip }) {
  const { guest, openAuth } = useAuth();
  const toast = useToast();
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    ref.current?.querySelector('input')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onSkip();
      if (e.key === 'Tab') {
        const f = [...ref.current.querySelectorAll('button, input')].filter((x) => !x.disabled);
        const [a, z] = [f[0], f[f.length - 1]];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onSkip]);

  async function submit(e) {
    e.preventDefault();
    const n = name.trim().replace(/\s+/g, ' ');
    if (n.length < 2 || n.length > 40) { setErr('Enter a name of 2 to 40 characters'); ref.current?.querySelector('input')?.focus(); return; }
    setBusy(true); setErr('');
    try {
      const u = await guest(n);
      toast(`Welcome, ${u.name.split(' ')[0]}. Predict an over to get on the board.`, 'ok');
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }

  return (
    <div className="scrim scrim--center">
      <div className="sheet namep" role="dialog" aria-modal="true" aria-labelledby="namep-title" ref={ref}>
        <div className="sheet__body stack" style={{ gap: 'var(--s-4)' }}>
          <Logo size={36} />
          <div>
            <h2 id="namep-title">What should we call you?</h2>
            <p className="muted">Your name goes on the leaderboard, your predictions and the fan chat. No email or password needed for the simulator.</p>
          </div>
          <form className="stack" onSubmit={submit} noValidate>
            <label className="field"><span>Your name</span>
              <input className="input" name="name" value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} autoComplete="nickname" maxLength={40} placeholder="Chepauk Charlie" aria-invalid={!!err || undefined} aria-describedby={err ? 'namep-err' : undefined} />
              {err && <span className="err" id="namep-err"><AlertCircle size={14} aria-hidden="true" />{err}</span>}
            </label>
            <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : null}Start watching</button>
          </form>
          <div className="namep__alt">
            <button type="button" className="tbtn" onClick={() => openAuth('login')}>I have an account</button>
            <button type="button" className="tbtn" onClick={onSkip}>Just watch</button>
          </div>
        </div>
      </div>
    </div>
  );
}
