import { useEffect } from 'react';
import { Bell, Trash2, Swords, Zap, Flag, Trophy, Target, Settings as Gear } from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications.jsx';
import { Link } from '../router.jsx';
import { PageHead, ago } from '../components/kit.jsx';
import { Empty } from '../components/ui.jsx';

const ICON = { wicket: Swords, six: Zap, four: Zap, over: Flag, innings: Trophy, prediction: Target };

export default function Notifications() {
  const { items, markAllRead, clear } = useNotifications();
  useEffect(() => { const t = setTimeout(markAllRead, 1500); return () => clearTimeout(t); }, [items.length, markAllRead]);
  return (
    <>
      <PageHead kicker="Match moments" title="Your" accent="alerts">
        <Link to="/settings" className="btn btn--outline btn--sm"><Gear size={15} aria-hidden="true" />Choose alerts</Link>
      </PageHead>
      <section className="card">
        {!items.length ? (
          <Empty icon={Bell} title="All quiet">Wickets, over results, innings breaks and your prediction points will appear here while the app is open.</Empty>
        ) : (
          <ul className="notes">
            {items.map((n) => {
              const I = ICON[n.type] || Bell;
              return (
                <li key={n.id} className={`note-item note-item--${n.type} ${n.read ? '' : 'is-unread'}`}>
                  <span className="note-item__icon"><I size={18} aria-hidden="true" /></span>
                  <Link to={n.to || '/live'} className="note-item__main"><b>{n.title}</b>{n.body && <span>{n.body}</span>}</Link>
                  <small>{ago(n.at)}</small>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {items.length > 0 && <div className="center-row"><button className="btn btn--primary" onClick={clear}><Trash2 size={16} aria-hidden="true" />Clear all</button></div>}
    </>
  );
}
