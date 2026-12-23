import { useEffect, useRef, useState } from 'react';
import { Send, MessagesSquare, ShieldCheck, Users, ArrowDown } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { Avatar, Empty } from './ui.jsx';
import { timeShort } from '../lib/format.js';
import VirtualList from './VirtualList.jsx';

const MAX = 280;

export default function Chat({ matchId, messages, onSent, viewers }) {
  const { user, openAuth } = useAuth();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [unseen, setUnseen] = useState(0);
  const listRef = useRef(null);
  const stick = useRef(true);
  const seen = useRef(messages.length);

  useEffect(() => {
    const el = listRef.current;
    const added = messages.length - seen.current;
    seen.current = messages.length;
    if (!el) return;
    if (stick.current) el.scrollTop = el.scrollHeight;
    else if (added > 0) setUnseen((n) => n + added);
  }, [messages.length]);
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const toBottom = () => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; stick.current = true; setUnseen(0); };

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
      toBottom();
    } catch (err) {
      if (err.status === 429) {
        const s = Math.ceil((err.body.retryAfterMs || 5000) / 1000);
        setCooldown(s);
        setError('');
      } else setError(err.status === 422 ? "That message wasn't posted. Keep it friendly." : err.message);
    } finally { setSending(false); }
  }

  return (
    <section className="chat" aria-label="Fan chat">
      <div className="chat__meta">
        <span><Users size={13} aria-hidden="true" />{viewers ? `${viewers.toLocaleString()} watching` : 'Fans in this match'}</span>
        <span><ShieldCheck size={13} aria-hidden="true" />Moderated</span>
      </div>
      {messages.length === 0 ? (
        <div className="chat__list"><div style={{ margin: 'auto' }}><Empty icon={MessagesSquare} title="No messages yet" small>Start the conversation for this match.</Empty></div></div>
      ) : (
        <VirtualList
          className="chat__list"
          boxRef={listRef}
          items={messages}
          getKey={(m) => m.id}
          estimate={64}
          stickToBottom
          live="polite"
          label="Messages"
          onScrollState={({ atBottom }) => { stick.current = atBottom; if (atBottom) setUnseen(0); }}
          renderItem={(m) => {
            const me = user && Number(user.id) === m.userId;
            return (
              <div className={`msg ${me ? 'is-me' : ''}`}>
                {!me && <Avatar name={m.name} />}
                <div className="msg__b">
                  <div className="msg__n">{me ? 'You' : m.name}<time dateTime={new Date(m.ts).toISOString()}>{timeShort(m.ts)}</time></div>
                  <p className="msg__t">{m.text}</p>
                </div>
              </div>
            );
          }}
        />
      )}
      {unseen > 0 && <button type="button" className="btn btn--secondary btn--sm newpill" style={{ margin: '-52px auto 12px', background: 'var(--c-surface)' }} onClick={toBottom}><ArrowDown size={14} aria-hidden="true" />{unseen} new</button>}
      {user ? (
        <form className="composer" onSubmit={send}>
          <label htmlFor="chat-input" className="sr-only">Message</label>
          <input id="chat-input" className="input" value={text} maxLength={MAX} placeholder="Message the fans"
            onChange={(e) => { setText(e.target.value); if (error) setError(''); }} autoComplete="off" aria-describedby="chat-help" aria-invalid={!!error} disabled={cooldown > 0} />
          <button className="sendbtn" type="submit" disabled={!text.trim() || sending || cooldown > 0} aria-label="Send message"><Send size={18} aria-hidden="true" /></button>
        </form>
      ) : (
        <div className="composer"><button type="button" className="btn btn--primary btn--block" onClick={() => openAuth('signup')}>Sign in to chat</button></div>
      )}
      <div className="composer__foot" id="chat-help">
        {error ? <span className="err" role="alert">{error}</span>
          : cooldown > 0 ? <span className="err" role="status">Slow down: you can send again in {cooldown} s</span>
            : <span />}
        {user && text.length > 200 && <span className="num">{text.length}/{MAX}</span>}
      </div>
    </section>
  );
}
