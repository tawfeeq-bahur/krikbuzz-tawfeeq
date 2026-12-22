// "Ask Krik AI": the same assistant as a bottom sheet (floating button) or a full page.
// Summary, "who is batting" and the win estimate are worked out on the device from the
// match data; everything else goes to the server, which answers only from stored data.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Send, X, FileText, BarChart3, Users, Info, Trophy, Target } from 'lucide-react';
import { api } from '../api.js';
import { summarise, battingAnswer, estimateAnswer } from '../lib/match.js';
import { SourceChips } from './match-ui.jsx';
import { timeShort } from './ui.jsx';

export function SparkIcon({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10 2.5l1.9 5.6 5.6 1.9-5.6 1.9L10 17.5l-1.9-5.6L2.5 10l5.6-1.9z" fill="currentColor" />
      <path d="M18 13l.95 2.55L21.5 16.5l-2.55.95L18 20l-.95-2.55L14.5 16.5l2.55-.95z" fill="currentColor" />
    </svg>
  );
}

function promptsFor(v) {
  const p = [{ q: 'Summarise this match', icon: FileText, local: 'summary' }];
  if (v?.state === 'live') p.push({ q: 'Who is batting?', icon: Users, local: 'batting' });
  if (v?.state !== 'upcoming') p.push({ q: 'Who is likely to win?', icon: BarChart3, local: 'estimate' });
  if (v?.state !== 'upcoming') p.push({ q: 'Who is the top scorer?', icon: Trophy });
  if (v?.state !== 'upcoming') p.push({ q: 'Best bowler so far?', icon: Target });
  if (v?.kind === 'demo') p.push({ q: 'What is the required rate?', icon: Info });
  if (v?.state === 'upcoming') p.push({ q: 'Where is it being played?', icon: Info }, { q: 'When does it start?', icon: Info });
  return p;
}

export function AskPanel({ v, autoFocus = false }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  useEffect(() => { setItems([]); }, [v?.id]);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [items.length, busy]);
  useEffect(() => { if (autoFocus) setTimeout(() => inputRef.current?.focus(), 250); }, [autoFocus]);

  async function ask(text, local) {
    const question = text.trim();
    if (!question || busy || !v) return;
    setQ('');
    const at = Date.now();
    if (local) {
      const answer = local === 'summary' ? summarise(v) : local === 'batting' ? battingAnswer(v) : estimateAnswer(v);
      setItems((xs) => [...xs, { q: question, a: answer, source: local === 'estimate' ? 'estimate' : 'data', asOf: v.asOf, at }]);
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
      setItems((xs) => xs.map((x, i) => (i === xs.length - 1 ? { ...x, a: e.status === 429 ? 'Too many questions - give it a moment.' : 'The assistant is unavailable right now.', source: 'error' } : x)));
    } finally { setBusy(false); }
  }

  const prompts = promptsFor(v);
  return (
    <div className="askp">
      <div className="askp__list" ref={listRef} aria-live="polite">
        {!items.length && (
          <div className="askp__intro">
            <span className="askp__try">Try asking:</span>
            <div className="askp__prompts">
              {prompts.map((p) => (
                <button key={p.q} type="button" className="askp__prompt" onClick={() => ask(p.q, p.local)} disabled={!v}>
                  <p.icon size={16} aria-hidden="true" />{p.q}
                </button>
              ))}
            </div>
          </div>
        )}
        {items.map((it, i) => (
          <div key={i} className="askp__qa">
            <div className="askp__q"><span>{it.q}</span><small>{timeShort(it.at)}</small></div>
            {it.a ? (
              <div className={`askp__a ${it.source === 'refusal' || it.source === 'error' ? 'is-refusal' : ''}`}>
                <span className="askp__ai"><SparkIcon size={18} /></span>
                <div><p>{it.a}</p><SourceChips source={it.source} asOf={it.source === 'refusal' || it.source === 'error' ? null : it.asOf} /></div>
              </div>
            ) : <div className="askp__a"><span className="askp__ai"><SparkIcon size={18} /></span><div className="typing" aria-label="Thinking"><i /><i /><i /></div></div>}
          </div>
        ))}
      </div>
      {items.length > 0 && (
        <div className="askp__chips">
          {prompts.slice(0, 4).map((p) => <button key={p.q} type="button" className="askp__chip" onClick={() => ask(p.q, p.local)} disabled={busy}>{p.q}</button>)}
        </div>
      )}
      <form className="askp__form" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <input ref={inputRef} className="kinput" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything about this match..." maxLength={300} aria-label="Ask about this match" disabled={!v} />
        <button className="kfab-send" type="submit" disabled={!q.trim() || busy || !v} aria-label="Ask"><Send size={20} aria-hidden="true" /></button>
      </form>
    </div>
  );
}

/** Floating gold button + bottom sheet. Closing keeps the page and its scroll position. */
export function AskFab({ v }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('kb:ask', onOpen);
    return () => window.removeEventListener('kb:ask', onOpen);
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      <button type="button" className="askfab" onClick={() => setOpen(true)} aria-label="Ask Krik AI" aria-haspopup="dialog">
        <span className="askfab__label">Ask Krik AI</span>
        <span className="askfab__btn"><SparkIcon size={26} /></span>
      </button>
      {open && createPortal(
        <div className="sheet-wrap" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Ask Krik AI" onClick={(e) => e.stopPropagation()}>
            <span className="sheet__grab" aria-hidden="true" />
            <div className="sheet__head">
              <span className="sheet__icon"><SparkIcon size={24} /></span>
              <div><h2>Ask Krik AI</h2><p>{v ? `${v.teams[0].short} vs ${v.teams[1].short} · answers from match data` : 'Pick a match first'}</p></div>
              <button type="button" className="sheet__x" onClick={() => setOpen(false)} aria-label="Close"><X size={24} aria-hidden="true" /></button>
            </div>
            <AskPanel v={v} autoFocus />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

export const openAsk = () => window.dispatchEvent(new Event('kb:ask'));
