import { useEffect, useRef, useState } from 'react';
import { Send, MessagesSquare, LogIn, ShieldCheck } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { Avatar, Empty, timeShort } from './ui.jsx';

const MAX = 280;

export default function Chat({ matchId, messages, onSent }) {
  const { user, openAuth } = useAuth();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const listRef = useRef(null);
  const stick = useRef(true);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages.length]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t || sending) return;
    if (!user) { openAuth('signup'); return; }
    setSending(true);
    setError('');
    try {
      await api(`/matches/${encodeURIComponent(matchId)}/chat`, { method: 'POST', body: { text: t } });
      onSent?.();
      setText('');
      stick.current = true;
    } catch (err) {
      if (err.status === 429) setCooldown(Math.ceil((err.body.retryAfterMs || 5000) / 1000));
      setError(err.status === 422 ? `${err.message}. Keep it friendly!` : err.message);
    } finally { setSending(false); }
  }

  return (
    <div className="chat">
      <ul className="chat__list" ref={listRef} aria-live="polite" aria-label="Fan chat messages"
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}>
        {messages.length === 0 && <li><Empty icon={MessagesSquare} title="Quiet in the stands">Be the first to cheer!</Empty></li>}
        {messages.map((m) => {
          const me = user && Number(user.id) === m.userId;
          return (
            <li key={m.id} className={`msg ${me ? 'is-me' : ''}`}>
              <Avatar name={m.name} />
              <div className="msg__bubble">
                <div className="msg__name">{me ? 'You' : m.name}<time dateTime={new Date(m.ts).toISOString()}>{timeShort(m.ts)}</time></div>
                <p className="msg__text">{m.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {user ? (
        <form className="composer" onSubmit={send}>
          <label htmlFor="chat-input" className="sr-only">Message</label>
          <input id="chat-input" className="input" value={text} maxLength={MAX} placeholder={cooldown ? `Slow down - ${cooldown}s` : 'Message the fans...'}
            onChange={(e) => { setText(e.target.value); if (error) setError(''); }} autoComplete="off" aria-describedby="chat-hint" disabled={cooldown > 0} />
          <button className="btn btn--primary" type="submit" disabled={!text.trim() || sending || cooldown > 0} aria-label="Send message" style={{ width: 46, padding: 0 }}><Send size={18} aria-hidden="true" /></button>
        </form>
      ) : (
        <div className="composer"><button className="btn btn--primary btn--block" onClick={() => openAuth('signup')}><LogIn size={16} aria-hidden="true" />Join the chat</button></div>
      )}
      <div className="field-hint" id="chat-hint">
        {error ? <span className="err" role="alert">{error}</span> : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><ShieldCheck size={12} aria-hidden="true" />Be respectful · Messages are moderated</span>}
        {user && <span className="num">{text.length}/{MAX}</span>}
      </div>
    </div>
  );
}
