import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Database, ShieldAlert, Sparkles, Volume2, VolumeX, Bot } from 'lucide-react';
import { api } from '../api.js';
import { Empty } from './ui.jsx';

const SUGGESTIONS = ['Who is the top scorer?', "What's the score?", 'Best bowler so far?', 'How many sixes?', 'What is the required rate?', 'Who will win?'];

const SpeechRecognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

export default function Ask({ matchId }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  const recRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [items.length, busy]);
  useEffect(() => () => recRef.current?.abort(), []);

  async function ask(question) {
    const text = question.trim();
    if (!text || busy) return;
    setQ('');
    setItems((xs) => [...xs, { q: text }]);
    setBusy(true);
    try {
      const r = await api(`/matches/${matchId}/ask`, { method: 'POST', body: { question: text } });
      setItems((xs) => xs.map((x, i) => (i === xs.length - 1 ? { ...x, a: r.answer, source: r.source } : x)));
      if (speak && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(r.answer);
        u.lang = 'en-IN';
        window.speechSynthesis.speak(u);
      }
    } catch (e) {
      setItems((xs) => xs.map((x, i) => (i === xs.length - 1 ? { ...x, a: e.message, source: 'error' } : x)));
    } finally { setBusy(false); }
  }

  function toggleMic() {
    if (!SpeechRecognition) return;
    if (listening) { recRef.current?.stop(); return; }
    const rec = new SpeechRecognition();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map((r) => r[0].transcript).join('');
      setQ(transcript);
      if (e.results[e.results.length - 1].isFinal) { rec.stop(); setSpeak(true); ask(transcript); }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  return (
    <div className="panel" style={{ flex: 1, minHeight: 0 }}>
      <ul className="qa" ref={listRef} aria-live="polite" aria-label="Questions and answers">
        {items.length === 0 && (
          <li><Empty icon={Bot} title="Ask the match anything">Answers come only from this match's live data - no made-up stats.</Empty></li>
        )}
        {items.map((it, i) => (
          <li key={i} style={{ display: 'contents' }}>
            <div className="qa__q">{it.q}</div>
            {it.a ? (
              <div className="qa__a">
                {it.a}
                <div className={`qa__src ${it.source === 'refusal' || it.source === 'error' ? 'refusal' : ''}`}>
                  {it.source === 'data' && <><Database size={12} aria-hidden="true" />From match data</>}
                  {it.source === 'ai' && <><Sparkles size={12} aria-hidden="true" />AI · checked against match data</>}
                  {it.source === 'refusal' && <><ShieldAlert size={12} aria-hidden="true" />Outside the match data</>}
                  {it.source === 'error' && <><ShieldAlert size={12} aria-hidden="true" />Error</>}
                </div>
              </div>
            ) : (
              <div className="qa__a" aria-label="Thinking"><span className="typing" aria-hidden="true"><i /><i /><i /></span></div>
            )}
          </li>
        ))}
      </ul>
      <div className="suggestions" style={{ paddingTop: 12 }}>
        {SUGGESTIONS.map((s) => <button key={s} className="suggestion" onClick={() => ask(s)} disabled={busy}>{s}</button>)}
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <label htmlFor="ask-input" className="sr-only">Ask a question about the match</label>
        <input id="ask-input" className="input" value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder={listening ? 'Listening…' : 'e.g. How many runs has Kabir Shah scored?'} autoComplete="off" />
        {SpeechRecognition && (
          <button type="button" className={`icon-btn mic ${listening ? 'is-on' : ''}`} onClick={toggleMic} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Ask by voice'} style={{ width: 44, height: 44 }}>
            {listening ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
          </button>
        )}
        <button type="button" className="icon-btn" onClick={() => { setSpeak((s) => !s); window.speechSynthesis?.cancel(); }} aria-pressed={speak} aria-label="Read answers aloud" style={{ width: 44, height: 44 }}>
          {speak ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
        </button>
        <button className="btn btn--primary" type="submit" disabled={!q.trim() || busy} aria-label="Ask" style={{ width: 46, padding: 0 }}><Send size={18} aria-hidden="true" /></button>
      </form>
    </div>
  );
}
