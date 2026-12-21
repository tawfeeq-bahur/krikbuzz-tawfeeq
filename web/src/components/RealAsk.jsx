import { useState } from 'react';
import { Send, ShieldAlert, Database, Sparkles } from 'lucide-react';
import { api } from '../api.js';

const ICON = { data: Database, ai: Sparkles, refusal: ShieldAlert, error: ShieldAlert };
const LABEL = { data: 'From match data', ai: 'AI · checked against data', refusal: "Can't answer", error: 'Error' };

export default function RealAsk({ m, hasScorecard }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const chips = hasScorecard ? ['Who was the top scorer?', 'Best bowler?', 'Who won the toss?', "What's the score?"] : ["What's the score?", 'Who won?', 'Where is it played?', 'Which series?'];
  async function ask(text) {
    const question = text.trim();
    if (!question || busy) return;
    setQ(''); setBusy(true);
    setItems((xs) => [...xs, { q: question }]);
    try {
      const r = await api(`/real/${encodeURIComponent(m.id)}/ask`, { method: 'POST', body: { question } });
      setItems((xs) => xs.map((x, i) => (i === xs.length - 1 ? { ...x, a: r.answer, source: r.source } : x)));
    } catch (e) {
      setItems((xs) => xs.map((x, i) => (i === xs.length - 1 ? { ...x, a: e.message, source: 'error' } : x)));
    } finally { setBusy(false); }
  }
  return (
    <div className="ask2">
      {!items.length && <p className="ask2__intro">Ask anything about this match. Answers come only from the official score data, never from guesses.</p>}
      {items.map((it, i) => {
        const I = ICON[it.source] || Database;
        return (
          <div key={i} className="ask2__qa">
            <div className="bubble bubble--me">{it.q}</div>
            {it.a ? (
              <div className={`bubble bubble--ai is-${it.source}`}>
                {it.a}
                <span className="src"><I size={12} aria-hidden="true" />{LABEL[it.source]}</span>
              </div>
            ) : <div className="bubble bubble--ai"><span className="typing"><i /><i /><i /></span></div>}
          </div>
        );
      })}
      <div className="ask2__chips">
        {chips.map((s) => <button key={s} className="chip-btn" disabled={busy} onClick={() => ask(s)}>{s}</button>)}
      </div>
      <form className="ask2__form" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <label className="sr-only" htmlFor={`rq-${m.id}`}>Ask about {m.name}</label>
        <input id={`rq-${m.id}`} className="input" value={q} maxLength={300} placeholder="Ask about this match…" onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn--primary" disabled={busy || q.trim().length < 2} aria-label="Ask"><Send size={16} aria-hidden="true" /></button>
      </form>
    </div>
  );
}
