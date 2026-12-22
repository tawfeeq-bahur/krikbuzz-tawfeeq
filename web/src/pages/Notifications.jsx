import { useEffect } from 'react';
import { Bell, Swords, Zap, Flag, Trophy, Target } from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications.jsx';
import { navigate } from '../router.jsx';
import { PageHeader, Empty, TextLink } from '../components/ui.jsx';
import { ago } from '../lib/format.js';

const ICON = { wicket: Swords, six: Zap, four: Zap, over: Flag, innings: Trophy, prediction: Target };

export default function Notifications({ mode }) {
  const { forMode, markAllRead, clear } = useNotifications();
  const items = forMode(mode);
  useEffect(() => { const t = setTimeout(() => markAllRead(mode), 1500); return () => clearTimeout(t); }, [items.length, markAllRead, mode]);
  return (
    <div className="page page--narrow">
      <PageHeader title="Notifications" sub={mode === 'demo' ? 'Moments from the demo match' : 'Alerts for real matches'} end={items.length ? <button type="button" className="tbtn" onClick={() => clear(mode)}>Clear</button> : null} />
      <div className="group">
        {items.length ? items.map((n) => {
          const I = ICON[n.type] || Bell;
          return (
            <button key={n.id} type="button" className={`row ${n.read ? '' : 'is-unread'}`} onClick={() => navigate(n.to || '/')}>
              <span className={`row__icon ${n.type === 'wicket' ? 'row__icon--live' : ''}`}><I size={16} aria-hidden="true" /></span>
              <span className="row__main"><span className="row__title">{n.title}</span>{n.body && <span className="row__meta">{n.body}</span>}</span>
              <span className="row__end"><small>{ago(n.at)}</small></span>
            </button>
          );
        }) : (
          <Empty icon={Bell} title="Nothing yet">
            {mode === 'demo' ? 'Wickets, innings breaks and your prediction points show here while the app is open.' : 'Tap Notify me on an upcoming match and you will see it here when play starts.'}
          </Empty>
        )}
      </div>
      <p className="note">Choose which moments you hear about in <TextLink to="/settings">Settings</TextLink>.</p>
    </div>
  );
}
