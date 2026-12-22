import { useState } from 'react';
import { ShieldCheck, Pause, Play, StepForward, Zap, Swords } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { PageHeader, Section, Empty, Stats, useToast } from '../components/ui.jsx';
import { ScoreCard } from '../components/match.jsx';
import { demoView, realView } from '../lib/match.js';
import { ago } from '../lib/format.js';

export default function Admin({ m, real }) {
  const { user } = useAuth();
  const toast = useToast();
  const [speed, setSpeed] = useState(m.match?.ballIntervalMs || 2500);
  const [busy, setBusy] = useState(false);

  if (!user || user.role !== 'admin') {
    return (
      <div className="page page--narrow">
        <PageHeader title="Admin" />
        <div className="group"><Empty icon={ShieldCheck} title="Admins only">Sign in with an admin account to control the simulator.</Empty></div>
      </div>
    );
  }

  async function act(body, msg) {
    setBusy(true);
    try { await api(`/matches/${m.match?.id || 'demo'}/simulate`, { method: 'POST', body }); if (msg) toast(msg, 'ok'); } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  const v = demoView(m);
  const matches = real.data?.matches || [];

  return (
    <div className="page">
      <PageHeader title="Admin" sub="Simulator control and data status" />
      <div className="cols">
        <div>
          <ScoreCard v={v} fresh={{ kind: 'socket', conn: m.conn }} />
          <Section title="Simulator" note="Forced events apply to the next ball. The demo keeps bowling at least every 3 seconds.">
            <div className="card stack" style={{ gap: 'var(--s-4)' }}>
              <div className="admin-grid">
                {m.paused
                  ? <button type="button" className="btn btn--primary" disabled={busy} onClick={() => act({ action: 'resume' }, 'Simulator resumed')}><Play size={16} aria-hidden="true" />Resume</button>
                  : <button type="button" className="btn btn--secondary" disabled={busy} onClick={() => act({ action: 'pause' }, 'Simulator paused')}><Pause size={16} aria-hidden="true" />Pause</button>}
                <button type="button" className="btn btn--secondary" disabled={busy} onClick={() => act({ action: 'step' }, 'Bowled one ball')}><StepForward size={16} aria-hidden="true" />Bowl one ball</button>
                <button type="button" className="btn btn--secondary" disabled={busy} onClick={() => act({ action: 'boundary', runs: 6 }, 'Next ball will be a six')}><Zap size={16} aria-hidden="true" />Next ball six</button>
                <button type="button" className="btn btn--danger" disabled={busy} onClick={() => act({ action: 'wicket' }, 'Next ball will be a wicket')}><Swords size={16} aria-hidden="true" />Next ball wicket</button>
              </div>
              <label className="field">
                <span>A ball every <b className="num" style={{ color: 'var(--c-text)' }}>{(speed / 1000).toFixed(1)} s</b></span>
                <input className="range" type="range" min={500} max={3000} step={100} value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  onPointerUp={() => act({ action: 'speed', intervalMs: speed }, `Speed set to ${(speed / 1000).toFixed(1)} s`)}
                  onKeyUp={(e) => { if (e.key.startsWith('Arrow')) act({ action: 'speed', intervalMs: speed }); }} />
              </label>
            </div>
          </Section>
        </div>
        <div>
          <Section title="Status">
            <Stats items={[
              { label: 'Watching', value: m.viewers ?? '-' },
              { label: 'Balls', value: m.lastSeq ?? '-' },
              { label: 'Real matches', value: real.data?.configured ? matches.length : 'Off' },
            ]} />
          </Section>
          <Section title="Live data feed" note="CricketData.org allows 100 calls a day on the free plan.">
            <div className="group">
              <div className="row"><span className="row__main"><span className="row__title">Feed</span></span><span className="row__end">{real.data?.configured ? 'Connected' : 'No key set'}</span></div>
              <div className="row"><span className="row__main"><span className="row__title">Last refresh</span></span><span className="row__end">{real.data?.fetchedAt ? ago(real.data.fetchedAt) : '-'}</span></div>
              <div className="row"><span className="row__main"><span className="row__title">Live now</span></span><span className="row__end num">{matches.map((x) => realView(x)).filter((x) => x.state === 'live').length}</span></div>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
