import { useState } from 'react';
import { ShieldCheck, Pause, Play, StepForward, Zap, Skull } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from './ui.jsx';

export default function AdminPanel({ matchId, paused, intervalMs }) {
  const toast = useToast();
  const [speed, setSpeed] = useState(intervalMs || 2500);
  const [busy, setBusy] = useState(false);

  async function act(body, msg) {
    setBusy(true);
    try { await api(`/matches/${matchId}/simulate`, { method: 'POST', body }); if (msg) toast(msg, 'ok'); }
    catch (e) { toast(e.message, 'err'); }
    finally { setBusy(false); }
  }

  return (
    <section className="card admin" aria-labelledby="admin-heading">
      <div className="card__head">
        <h2 className="card__title" id="admin-heading"><ShieldCheck size={18} aria-hidden="true" />Simulator control</h2>
        <span className="card__sub">Admin only</span>
      </div>
      <div className="card__body" style={{ display: 'grid', gap: 12 }}>
        <div className="admin__row">
          {paused
            ? <button className="btn btn--primary btn--sm" disabled={busy} onClick={() => act({ action: 'resume' }, 'Simulator resumed')}><Play size={15} aria-hidden="true" />Resume</button>
            : <button className="btn btn--sm" disabled={busy} onClick={() => act({ action: 'pause' }, 'Simulator paused')}><Pause size={15} aria-hidden="true" />Pause</button>}
          <button className="btn btn--sm" disabled={busy} onClick={() => act({ action: 'step' })}><StepForward size={15} aria-hidden="true" />Bowl one</button>
          <button className="btn btn--sm" disabled={busy} onClick={() => act({ action: 'boundary', runs: 6 }, 'Next ball: six')}><Zap size={15} aria-hidden="true" />Force six</button>
          <button className="btn btn--sm btn--danger" disabled={busy} onClick={() => act({ action: 'wicket' }, 'Next ball: wicket')}><Skull size={15} aria-hidden="true" />Force wicket</button>
        </div>
        <label className="label">Ball every <b className="num" style={{ color: 'var(--text)' }}>{(speed / 1000).toFixed(1)}s</b>
          <input className="range" type="range" min={500} max={3000} step={100} value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            onPointerUp={() => act({ action: 'speed', intervalMs: speed })}
            onKeyUp={(e) => { if (e.key.startsWith('Arrow')) act({ action: 'speed', intervalMs: speed }); }} />
        </label>
      </div>
    </section>
  );
}
