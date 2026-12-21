import { useCallback, useEffect, useMemo, useState } from 'react';
import { Globe2, RefreshCw, MapPin, CalendarClock, Trophy, KeyRound, Send, ShieldAlert, Database, Sparkles, CircleDot, ChevronDown } from 'lucide-react';
import { api } from '../api.js';
import { Empty } from './ui.jsx';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'result', label: 'Results' },
  { id: 'upcoming', label: 'Upcoming' },
];
const POLL_MS = 60_000;

const ago = (iso) => {
  if (!iso) return '';
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
};
const when = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const fmtOv = (o) => (o === null || o === undefined ? '' : ` (${o})`);

function scoreFor(m, team) {
  const key = team.name.toLowerCase();
  return m.score.filter((s) => s.inning.toLowerCase().startsWith(key));
}

function TeamRow({ m, team }) {
  const inns = scoreFor(m, team);
  return (
    <div className="rm-team">
      {team.img ? <img src={team.img} alt="" width="26" height="26" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <span className="rm-team__ph" aria-hidden="true">{team.short.slice(0, 3)}</span>}
      <span className="rm-team__name">{team.name}</span>
      <span className="rm-team__score num">
        {inns.length ? inns.map((s, i) => (
          <span key={i}>{i > 0 && <span className="rm-amp"> & </span>}{s.runs ?? '-'}{s.wickets !== null && s.wickets < 10 ? `/${s.wickets}` : ''}<small>{fmtOv(s.overs)}</small></span>
        )) : <small className="rm-yet">{m.state === 'upcoming' ? '' : 'Yet to bat'}</small>}
      </span>
    </div>
  );
}

function RealAsk({ m }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  async function ask(text) {
    const question = text.trim();
    if (!question || busy) return;
    setQ(''); setBusy(true);
    try {
      const r = await api(`/real/${encodeURIComponent(m.id)}/ask`, { method: 'POST', body: { question } });
      setItems((xs) => [...xs, { q: question, a: r.answer, source: r.source }]);
    } catch (e) {
      setItems((xs) => [...xs, { q: question, a: e.message, source: 'error' }]);
    } finally { setBusy(false); }
  }
  const Icon = { data: Database, ai: Sparkles, refusal: ShieldAlert, error: ShieldAlert };
  return (
    <div className="rm-ask">
      {items.map((it, i) => {
        const I = Icon[it.source] || Database;
        return (
          <div key={i} className="rm-ask__qa">
            <div className="rm-ask__q">{it.q}</div>
            <div className={`rm-ask__a rm-ask__a--${it.source}`}><I size={14} aria-hidden="true" />{it.a}</div>
          </div>
        );
      })}
      <div className="rm-ask__chips">
        {["What's the score?", 'Who won?', 'Where is it played?'].map((s) => <button key={s} className="btn btn--sm" disabled={busy} onClick={() => ask(s)}>{s}</button>)}
      </div>
      <form className="rm-ask__form" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <label className="sr-only" htmlFor={`rq-${m.id}`}>Ask about {m.name}</label>
        <input id={`rq-${m.id}`} className="input" value={q} maxLength={300} placeholder="Ask about this match…" onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn--primary btn--sm" disabled={busy || q.trim().length < 2} aria-label="Ask"><Send size={15} aria-hidden="true" /></button>
      </form>
      <p className="rm-note">Answers come only from the official score data above.</p>
    </div>
  );
}

function MatchCard({ m, open, onToggle }) {
  return (
    <article className={`rm-card ${m.state === 'live' ? 'is-live' : ''}`} aria-label={m.name}>
      <button className="rm-card__btn" onClick={onToggle} aria-expanded={open}>
        <div className="rm-card__top">
          {m.state === 'live' && <span className="pill pill--live" style={{ height: 20, fontSize: 10.5 }}><span className="pulse" />Live</span>}
          {m.state === 'result' && <span className="rm-tag"><Trophy size={11} aria-hidden="true" />Result</span>}
          {m.state === 'upcoming' && <span className="rm-tag"><CalendarClock size={11} aria-hidden="true" />Upcoming</span>}
          {m.format && <span className="rm-tag rm-tag--fmt">{m.format}</span>}
          <span className="rm-card__name">{m.name}</span>
          <ChevronDown size={16} className="rm-chev" aria-hidden="true" />
        </div>
        {m.teams.map((t) => <TeamRow key={t.name} m={m} team={t} />)}
        <div className="rm-status">{m.status}</div>
        <div className="rm-meta">
          {m.venue && <span><MapPin size={12} aria-hidden="true" />{m.venue}</span>}
          {m.startsAt && <span><CalendarClock size={12} aria-hidden="true" />{when(m.startsAt)}</span>}
        </div>
      </button>
      {open && <RealAsk m={m} />}
    </article>
  );
}

export default function RealMatches() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await api('/real/matches')); setErr(''); } catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, POLL_MS);
    const c = setInterval(() => tick((x) => x + 1), 30_000);
    return () => { clearInterval(t); clearInterval(c); };
  }, [load]);

  const counts = useMemo(() => {
    const c = { all: 0, live: 0, result: 0, upcoming: 0 };
    for (const m of data?.matches || []) { c.all++; c[m.state]++; }
    return c;
  }, [data]);
  const list = (data?.matches || []).filter((m) => filter === 'all' || m.state === filter);

  return (
    <section className="card rm" aria-labelledby="rm-title">
      <div className="card__head">
        <h2 className="card__title" id="rm-title"><Globe2 size={18} aria-hidden="true" />Real cricket</h2>
        <span className="card__sub">{data?.fetchedAt ? `Updated ${ago(data.fetchedAt)}${data.stale ? ' · offline copy' : ''}` : ''}</span>
        <button className="icon-btn" onClick={load} disabled={loading} aria-label="Refresh"><RefreshCw size={16} className={loading ? 'spin' : ''} aria-hidden="true" /></button>
      </div>

      {data && !data.configured ? (
        <Empty icon={KeyRound} title="Real scores are not switched on yet">
          The server needs a free CricketData.org key in <code>CRICKET_API_KEY</code>. Until then, enjoy the simulated live match.
        </Empty>
      ) : err && !data ? (
        <Empty icon={ShieldAlert} title="Couldn't load real matches">{err}</Empty>
      ) : (
        <>
          <div className="tabs rm-filters" role="tablist" aria-label="Filter matches">
            {FILTERS.map((f) => (
              <button key={f.id} role="tab" aria-selected={filter === f.id} className="tab" onClick={() => setFilter(f.id)}>
                {f.id === 'live' && <CircleDot size={13} aria-hidden="true" />}{f.label}<span className="rm-count">{counts[f.id]}</span>
              </button>
            ))}
          </div>
          {data?.error && <div className="banner banner--err" style={{ margin: '0 16px 12px' }}><ShieldAlert size={16} aria-hidden="true" />{data.error}</div>}
          <div className="rm-grid">
            {!data && loading && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 150, borderRadius: 18 }} />)}
            {data && !list.length && <Empty icon={Globe2} title={filter === 'live' ? 'No match is live right now' : 'Nothing here right now'}>Check back soon. The list updates every {data.refreshMinutes} minutes.</Empty>}
            {list.map((m) => <MatchCard key={m.id} m={m} open={open === m.id} onToggle={() => setOpen((o) => (o === m.id ? null : m.id))} />)}
          </div>
          <p className="rm-source">Official scores from CricketData.org · refreshed every {data?.refreshMinutes ?? 15} min{data?.quota?.limit ? ` · API ${data.quota.used}/${data.quota.limit} today` : ''}</p>
        </>
      )}
    </section>
  );
}
