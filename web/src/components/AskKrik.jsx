// Ask Krik: one assistant, used as a sheet from the floating button and as the /ask page.
// Summary, batting pair and the win estimate are worked out on the device from the score;
// other questions go to the server, which answers only from stored match data.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Send, X, Mic, Square, Volume2, Sparkles } from 'lucide-react';
import { api } from '../api.js';
import { summarise, battingAnswer, estimateAnswer } from '../lib/match.js';
import { SourceChips, MatchSwitch } from './match.jsx';

const Speech = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

function promptsFor(v, page) {
  if (!v) return [];
  const live = v.state === 'live';
  const started = v.state !== 'upcoming';
  const all = {
    summary: { q: 'Summarise this match', local: 'summary' },
    batting: { q: 'Who is batting?', local: 'batting' },
    estimate: { q: 'Who is likely to win?', local: 'estimate' },
    top: { q: 'Who is the top scorer?' },
    bowler: { q: 'Who is the best bowler?' },
    rate: { q: 'What is the required rate?' },
    sixes: { q: 'How many sixes so far?' },
    where: { q: 'Where is it being played?' },
    when: { q: 'When does it start?' },
  };
  if (!started) return [all.summary, all.where, all.when];
  const order = page === 'scorecard' ? ['top', 'bowler', 'summary', 'estimate', 'sixes']
    : page === 'predict' ? ['estimate', 'summary', 'rate', 'top']
      : ['summary', live ? 'batting' : 'top', 'estimate', 'top', 'bowler'];
  const list = [...new Set(order)].map((k) => all[k]).filter((p) => p && (live || p.local !== 'batting'));
  if (v.kind === 'demo' && live && !list.includes(all.rate)) list.push(all.rate);
  return list.slice(0, 5);
}

export function AskPanel({ v, page, autoFocus = false, seed = null }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const recRef = useRef(null);
  useEffect(() => { setItems([]); }, [v?.id]);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [items.length, busy]);
  useEffect(() => { if (autoFocus) { const t = setTimeout(() => inputRef.current?.focus(), 280); return () => clearTimeout(t); } return undefined; }, [autoFocus]);
  useEffect(() => () => { recRef.current?.abort(); window.speechSynthesis?.cancel(); }, []);
  useEffect(() => { if (seed?.q) ask(seed.q); }, [seed?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  async function ask(text, local) {
    const question = text.trim();
    if (!question || busy || !v) return;
    setQ('');
    const at = Date.now();
    if (local) {
      const a = local === 'summary' ? summarise(v) : local === 'batting' ? battingAnswer(v) : estimateAnswer(v);
      setItems((xs) => [...xs, { q: question, a, source: local === 'estimate' ? 'estimate' : 'data', asOf: v.asOf, at }]);
      return;
    }
    setItems((xs) => [...xs, { q: question, at }]);
    setBusy(true);
    try {
      const r = v.kind === 'demo'
        ? await api('/matches/demo/ask', { method: 'POST', body: { question } })
        : await api(`/real/${encodeURIComponent(v.id)}/ask`, { method: 'POST', body: { question } });
      const asOf = r.asOf?.overs ? `${r.asOf.overs} overs` : v.asOf;
      setItems((xs) => xs.map((x, i) => (i === xs.length - 1 ? { ...x, a: r.answer, source: r.source, asOf } : x)));
    } catch (e) {
      const a = e.status === 429 ? 'Too many questions in a minute. Try again shortly.' : "Krik couldn't be reached. Try again.";
      setItems((xs) => xs.map((x, i) => (i === xs.length - 1 ? { ...x, a, source: 'error' } : x)));
    } finally { setBusy(false); }
  }

  function toggleMic() {
    if (!Speech) return;
    if (listening) { recRef.current?.stop(); return; }
    const rec = new Speech();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.onresult = (e) => {
      const t = Array.from(e.results).map((r) => r[0].transcript).join('');
      setQ(t);
      if (e.results[e.results.length - 1].isFinal) { rec.stop(); ask(t); }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-IN';
    window.speechSynthesis.speak(u);
  }

  const prompts = promptsFor(v, page);
  const bad = (s) => s === 'refusal' || s === 'error';
  return (
    <div className="ask">
      <div className="ask__list" ref={listRef} aria-live="polite">
        {!items.length && (
          <div className="ask__prompts">
            {prompts.map((p) => <button key={p.q} type="button" className="prompt" onClick={() => ask(p.q, p.local)}>{p.q}</button>)}
          </div>
        )}
        {items.map((it, i) => (
          <div key={i} className="stack">
            <div className="bq">{it.q}</div>
            {it.a ? (
              <div className={`ba ${bad(it.source) ? 'is-refusal' : ''}`}>
                <p>{it.a}</p>
                <div className="ba__foot">
                  <SourceChips source={it.source} asOf={bad(it.source) ? null : it.asOf} />
                  {'speechSynthesis' in window && !bad(it.source) && <button type="button" className="iconbtn" onClick={() => speak(it.a)} aria-label="Read answer aloud"><Volume2 size={16} aria-hidden="true" /></button>}
                </div>
              </div>
            ) : <div className="ba" aria-label="Krik is answering"><span className="typing" aria-hidden="true"><i /><i /><i /></span></div>}
          </div>
        ))}
      </div>
      {items.length > 0 && (
        <div className="ask__prompts ask__prompts--row">
          {prompts.slice(0, 4).map((p) => <button key={p.q} type="button" className="prompt" onClick={() => ask(p.q, p.local)} disabled={busy}>{p.q}</button>)}
        </div>
      )}
      <form className="askform" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <label htmlFor="ask-q" className="sr-only">Ask about this match</label>
        <input id="ask-q" ref={inputRef} className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={listening ? 'Listening…' : 'Ask about this match'} maxLength={300} autoComplete="off" disabled={!v} />
        {Speech && <button type="button" className={`roundbtn ${listening ? 'is-on' : ''}`} onClick={toggleMic} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Ask by voice'}>{listening ? <Square size={16} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}</button>}
        <button className="sendbtn" type="submit" disabled={!q.trim() || busy || !v} aria-label="Send question"><Send size={18} aria-hidden="true" /></button>
      </form>
    </div>
  );
}

export const railVisible = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1200px)').matches;
export const openAsk = () => window.dispatchEvent(new Event(railVisible() ? 'kb:rail-ask' : 'kb:ask'));

/** Floating button + sheet (right panel on desktop). Knows which page it was opened from. */
export function AskFab({ v, page, mode }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener('kb:ask', on);
    return () => window.removeEventListener('kb:ask', on);
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; btnRef.current?.focus(); };
  }, [open]);
  return (
    <>
      <button ref={btnRef} type="button" className="fab" onClick={() => setOpen(true)} aria-label="Ask Krik about this match" aria-haspopup="dialog">
        <Sparkles size={20} aria-hidden="true" /><span className="fab__label">Ask Krik</span>
      </button>
      {open && createPortal(
        <div className="scrim scrim--side" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="ask-title" onClick={(e) => e.stopPropagation()}>
            <span className="sheet__grab" aria-hidden="true" />
            <div className="sheet__head">
              <div><h2 id="ask-title">Ask Krik</h2><p>Answers only from this match's data</p></div>
              <button type="button" className="iconbtn" onClick={() => setOpen(false)} aria-label="Close"><X size={20} aria-hidden="true" /></button>
            </div>
            <div className="sheet__body stack">
              <MatchSwitch v={v} to={mode === 'demo' ? '/scorecard' : '/matches'} />
              <AskPanel v={v} page={page} autoFocus />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
