import { useCallback, useEffect, useMemo, useState } from 'react';
import { Target, Lock, Unlock, Check, Trophy, Medal, LogIn, Users } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { nextOverFrom } from '../hooks/useMatch.js';
import { Avatar, Empty, useToast } from './ui.jsx';

const BUCKETS = [
  { id: '0-5', cls: 'b-low', label: 'Quiet over' },
  { id: '6-10', cls: 'b-mid', label: 'Steady' },
  { id: '11+', cls: 'b-high', label: 'Big over' },
];
const keyOf = (p) => `${p.cycle}-${p.innings}-${p.over}`;

export default function Predict({ matchId, live, poll, leaderboard, overTick }) {
  const { user, openAuth } = useAuth();
  const toast = useToast();
  const target = useMemo(() => nextOverFrom(live), [live]);
  const [mine, setMine] = useState({ predictions: [], me: null });
  const [counts, setCounts] = useState(null);
  const [busy, setBusy] = useState(null);

  const loadMine = useCallback(async () => {
    if (!user) return setMine({ predictions: [], me: null });
    try { setMine(await api(`/matches/${matchId}/predictions/me`)); } catch { /* ignore */ }
  }, [matchId, user]);
  useEffect(() => { loadMine(); }, [loadMine, overTick]);

  const tKey = target ? keyOf(target) : '';
  useEffect(() => {
    if (!target) return;
    api(`/matches/${matchId}/predictions/open`).then((r) => { if (keyOf(r) === tKey) setCounts(r.counts); }).catch(() => {});
  }, [tKey, matchId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (poll?.counts && target && keyOf(poll) === tKey) setCounts(poll.counts); }, [poll, tKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const existing = mine.predictions.find((p) => target && keyOf(p) === tKey);
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0;

  async function submit(bucket) {
    if (!user) { openAuth('signup'); return; }
    if (existing || !target) return;
    setBusy(bucket);
    try {
      const r = await api(`/matches/${matchId}/predictions`, { method: 'POST', body: { innings: target.innings, over: target.over, bucket } });
      setCounts(r.counts);
      toast(`Locked in ${bucket} for over ${target.over + 1}. Good luck!`, 'ok');
      loadMine();
    } catch (e) {
      toast(e.status === 423 ? 'Too late - that over just started. Try the next one!' : e.message, e.status === 409 ? 'warn' : 'err');
      loadMine();
    } finally { setBusy(null); }
  }

  return (
    <div className="panel">
      <div className="card__body" style={{ paddingTop: 2 }}>
        <div className="predict-head">
          <Target size={22} aria-hidden="true" style={{ color: 'var(--brand)', flex: 'none' }} />
          <div>
            <div className="predict-head__over">{target ? `Over ${target.over + 1}` : '—'}</div>
            <div className="predict-head__hint">
              {target ? (target.cycle !== live?.cycle ? 'First over of the next match' : `Innings ${target.innings} · how many runs?`) : 'Waiting for the match'}
            </div>
          </div>
          <span className={`lock ${existing ? 'is-locked' : ''}`}>
            {existing ? <><Lock size={14} aria-hidden="true" />Locked in</> : <><Unlock size={14} aria-hidden="true" />Open till ball 1</>}
          </span>
        </div>

        <div className="buckets" role="group" aria-label={`Predict runs in over ${target ? target.over + 1 : ''}`}>
          {BUCKETS.map((b) => {
            const n = counts?.[b.id] || 0;
            const pct = total ? Math.round((n / total) * 100) : 0;
            const chosen = existing?.bucket === b.id;
            return (
              <button key={b.id} type="button" className={`bucket-btn ${b.cls}`} aria-pressed={chosen} disabled={!!existing || !!busy || !target} onClick={() => submit(b.id)}
                aria-label={`${b.id} runs, ${b.label}. ${total ? `${pct}% of fans` : ''}`}>
                {chosen && <Check size={16} className="check" aria-hidden="true" />}
                <span className="bucket-btn__range">{busy === b.id ? '…' : b.id}</span>
                <span className="bucket-btn__label">{b.label}</span>
                <span className="bucket-btn__pct">{total ? `${pct}%` : '\u00a0'}</span>
                <span className="bucket-btn__fill" style={{ width: `${pct}%` }} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <div className="rules">
          <span><Trophy size={13} aria-hidden="true" />10 pts exact</span>
          <span><Medal size={13} aria-hidden="true" />3 pts next bucket</span>
          <span><Users size={13} aria-hidden="true" />{total} fan{total === 1 ? '' : 's'} predicted</span>
        </div>
        {!user && (
          <button className="btn btn--primary btn--block" style={{ marginTop: 14 }} onClick={() => openAuth('signup')}><LogIn size={16} aria-hidden="true" />Join free to predict</button>
        )}
        {user && mine.predictions.length > 0 && (
          <div className="my-preds" aria-label="Your recent predictions">
            {mine.predictions.slice(0, 8).map((p) => (
              <span key={keyOf(p)} className={`my-pred ${p.points === 10 ? 'p10' : p.points === 3 ? 'p3' : ''}`}>
                Ov {p.over + 1}: {p.bucket} {p.status === 'open' ? '· pending' : p.status === 'void' ? '· void' : `· +${p.points}`}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="card__head" style={{ paddingTop: 4 }}>
        <h3 className="card__title" style={{ fontSize: 15 }}><Trophy size={16} aria-hidden="true" />Leaderboard</h3>
        {mine.me && <span className="card__sub">You: #{mine.me.rank} · {mine.me.points} pts</span>}
      </div>
      <div className="card__body">
        {leaderboard.length ? (
          <ol className="board">
            {leaderboard.slice(0, 10).map((r) => (
              <li key={r.userId} className={`board__row ${user && Number(user.id) === r.userId ? 'is-me' : ''}`}>
                <span className={`board__rank r${r.rank}`}>{r.rank}</span>
                <Avatar name={r.name} />
                <span className="board__name">{r.name}<small>{r.exact} exact · {r.predictions} picks</small></span>
                <span className="board__pts">{r.points}<small>pts</small></span>
              </li>
            ))}
          </ol>
        ) : (
          <Empty icon={Trophy} title="No scores yet">Predict an over - points land when it ends.</Empty>
        )}
      </div>
    </div>
  );
}
