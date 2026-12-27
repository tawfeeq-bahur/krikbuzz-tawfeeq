// Ask Krik: one assistant, used as a sheet from the floating button and as the /ask page.
// Summary, batting pair and the win estimate are worked out on the device from the score;
// other questions go to the server, which answers only from stored match data.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Send, X, Mic, Square, Volume2, Sparkles } from 'lucide-react';
import { api } from '../api.js';
import { summarise, battingAnswer, estimateAnswer } from '../lib/match.js';
import { TeamLogo } from './ui.jsx';
import { Link } from '../router.jsx';

const Speech = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

const Q = {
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

/** Questions this match can answer now, under what they are about. */
function questionsFor(v) {
  if (!v) return [];
  if (v.state === 'upcoming') return [['Before the start', [Q.summary, Q.when, Q.where]]];
  const live = v.state === 'live';
  return [
    ['The match', [Q.summary, ...(live ? [Q.estimate] : []), ...(live && v.target ? [Q.rate] : [])]],
    ['The players', [...(live ? [Q.batting] : []), Q.top, Q.bowler, ...(v.kind === 'demo' ? [Q.sixes] : [])]],
  ];
}

/** The score the answers come from, so a fan can check them. */
export function AskScore({ v }) {
  if (!v) return null;
  return (
    <div className="asc">
      {v.teams.map((t, i) => (
        <p key={t.short} className={v.batIdx === i ? 'is-bat' : ''}><TeamLogo team={t} size={28} /><b>{t.short}</b>{t.score ? <><strong className="num">{t.score.runs}/{t.score.wickets}</strong><small className="num">{t.score.overs} ov</small></> : <small>{v.state === 'upcoming' ? '' : 'Yet to bat'}</small>}</p>
      ))}
      <div><span>{v.state === 'live' && <i className="dot" />}{v.state === 'live' ? v.line : v.status || 'Not started'}</span><Link to="/matches" onClick={() => window.dispatchEvent(new Event('kb:ask-close'))}>Change match</Link></div>
    </div>
  );
}

/** Bold the numbers in an answer so scores and counts stand out. */
function marked(text) {
  const parts = String(text).split(/(\d+\/\d+|\d+(?:\.\d+)?\*?(?:\s\(\d+\))?\*?)/g);
  return parts.map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
}

function sourceLabel(source) {
  if (source === 'refusal') return 'Not in the match data';
  if (source === 'error') return 'No answer this time';
  if (source === 'estimate') return 'Run-rate estimate';
  if (source === 'ai') return 'AI answer, checked against the scores';
  return 'Straight from the scores';
}

export function AskPanel({ v, autoFocus = false, seed = null }) {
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
        ? await api(`/matches/${v.id}/ask`, { method: 'POST', body: { question } })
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

  const groups = questionsFor(v);
  const asked = new Set(items.map((x) => x.q));
  const more = groups.flatMap(([, qs]) => qs).filter((x) => !asked.has(x.q)).slice(0, 3);
  const button = (p) => <button key={p.q} type="button" onClick={() => ask(p.q, p.local)} disabled={busy}>{p.q}</button>;
  const bad = (s) => s === 'refusal' || s === 'error';
  return (
    <div className="ask">
      <div className="ask__list" ref={listRef} aria-live="polite">
        {!items.length && groups.map(([h, qs]) => <div key={h} className="askq"><h3>{h}</h3><div>{qs.map(button)}</div></div>)}
        {items.map((it, i) => (
          <div key={i} className="stack">
            <div className="bq">{it.q}</div>
            {it.a ? (
              <div className={`ba ${bad(it.source) ? 'is-refusal' : ''}`}>
                <div className="ba__head">
                  <img className="ba__av" src="/brand/mark.webp" alt="" width="28" height="28" />
                  <b>Krik</b>
                  {!bad(it.source) && it.asOf && <span className="ba__when">As of {it.asOf}</span>}
                </div>
                <p>{bad(it.source) ? it.a : marked(it.a)}</p>
                <div className="ba__foot">
                  <span className={`ba__src ${bad(it.source) ? 'is-warn' : ''}`}>{sourceLabel(it.source)}</span>
                  {'speechSynthesis' in window && !bad(it.source) && <button type="button" className="ba__say" onClick={() => speak(it.a)} aria-label="Read answer aloud"><Volume2 size={15} aria-hidden="true" />Listen</button>}
                </div>
              </div>
            ) : <div className="ba" aria-label="Krik is answering"><span className="typing" aria-hidden="true"><i /><i /><i /></span></div>}
          </div>
        ))}
      </div>
      {items.length > 0 && !busy && more.length > 0 && <div className="askq askq--more"><div>{more.map(button)}</div></div>}
      <form className="askform" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <label htmlFor="ask-q" className="sr-only">Ask about this match</label>
        <input id="ask-q" ref={inputRef} className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={listening ? 'Listening…' : 'Ask about this match'} maxLength={300} autoComplete="off" disabled={!v} />
        {Speech && <button type="button" className={`roundbtn ${listening ? 'is-on' : ''}`} onClick={toggleMic} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Ask by voice'}>{listening ? <Square size={16} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}</button>}
        <button className="sendbtn" type="submit" disabled={!q.trim() || busy || !v} aria-label="Send question"><Send size={18} aria-hidden="true" /></button>
      </form>
    </div>
  );
}


export const openAsk = () => window.dispatchEvent(new Event('kb:ask'));

/** Floating button + sheet (right panel on desktop). Knows which page it was opened from. */
export function AskFab({ v, button = true }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  useEffect(() => {
    const on = () => setOpen(true);
    const off = () => setOpen(false); // following a link in the panel closes it
    window.addEventListener('kb:ask', on);
    window.addEventListener('kb:ask-close', off);
    return () => { window.removeEventListener('kb:ask', on); window.removeEventListener('kb:ask-close', off); };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; (btnRef.current || opener)?.focus?.(); };
  }, [open]);
  return (
    <>
      {button && <button ref={btnRef} type="button" className="fab" onClick={() => setOpen(true)} aria-label="Ask Krik about this match" aria-haspopup="dialog">
        <Sparkles size={20} aria-hidden="true" /><span className="fab__label">Ask Krik</span>
      </button>}
      {open && createPortal(
        <div className="scrim scrim--side asks" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="ask-title" onClick={(e) => e.stopPropagation()}>
            <span className="sheet__grab" aria-hidden="true" />
            <div className="sheet__head">
              <div><h2 id="ask-title">Ask Krik</h2><p>Answers come from this match's scores.</p></div>
              <button type="button" className="iconbtn" onClick={() => setOpen(false)} aria-label="Close"><X size={20} aria-hidden="true" /></button>
            </div>
            <div className="sheet__body">
              <AskScore v={v} />
              <AskPanel v={v} autoFocus={matchMedia('(pointer: fine)').matches} />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
