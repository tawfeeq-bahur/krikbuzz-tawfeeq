// The bell in the top bar opens a small box of recent moments under it, no separate page.
import { useEffect, useRef, useState } from 'react';
import { Bell, Swords, Zap, Flag, Trophy, Target } from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications.jsx';
import { navigate, Link } from '../router.jsx';
import { ago } from '../lib/format.js';

const ICON = { wicket: Swords, six: Zap, four: Zap, over: Flag, innings: Trophy, prediction: Target };

export function NotificationList({ items, onPick, mode }) {
  if (!items.length) {
    return (
      <div className="ntf__empty">
        <Bell size={20} aria-hidden="true" />
        <b>Nothing yet</b>
        <p>{mode === 'demo' ? 'Wickets, innings breaks and your prediction points show here while the app is open.' : 'Tap Notify me on an upcoming match and you will see it here when play starts.'}</p>
      </div>
    );
  }
  return (
    <ul className="ntf__list">
      {items.map((n) => {
        const I = ICON[n.type] || Bell;
        return (
          <li key={n.id}>
            <button type="button" className={`ntf__row ${n.read ? '' : 'is-unread'}`} onClick={() => onPick(n)}>
              <span className={`ntf__ic ${n.type === 'wicket' ? 'is-w' : ''}`}><I size={15} aria-hidden="true" /></span>
              <span className="ntf__txt"><b>{n.title}</b>{n.body && <small>{n.body}</small>}</span>
              <time className="ntf__at">{ago(n.at)}</time>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function BellBox({ mode, path }) {
  const { forMode, markAllRead, clear } = useNotifications();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const items = forMode(mode);
  const unread = items.filter((n) => !n.read).length;

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => markAllRead(mode), 1200);
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('.iconbtn')?.focus(); } };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key);
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key); };
  }, [open, mode, markAllRead]);

  return (
    <div className="ntf" ref={box}>
      <button type="button" className="iconbtn" aria-expanded={open} aria-haspopup="dialog" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={() => setOpen((x) => !x)}>
        <Bell size={19} aria-hidden="true" />
        {unread > 0 && <span className="unread" aria-hidden="true" />}
      </button>
      {open && (
        <div className="ntf__box" role="dialog" aria-label="Notifications">
          <div className="ntf__head">
            <b>Notifications</b>
            {items.length > 0 && <button type="button" className="tbtn" onClick={() => clear(mode)}>Clear</button>}
          </div>
          <NotificationList items={items.slice(0, 20)} mode={mode} onPick={(n) => { setOpen(false); navigate(n.to || '/'); }} />
          <p className="ntf__foot">Choose which moments you hear about in <Link to="/settings" onClick={() => setOpen(false)}>Settings</Link>.</p>
        </div>
      )}
    </div>
  );
}
