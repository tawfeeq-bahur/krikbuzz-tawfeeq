// In-app notification centre. Each item belongs to a data mode ('demo' or 'live'),
// so live-data fans never see simulator moments and the other way round.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'kb.notifications';
const MAX = 60;
const Ctx = createContext(null);
const modeOf = (n) => n.mode || 'demo';

export function NotificationsProvider({ children }) {
  const [items, setItems] = useState(() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } });
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(items)); }, [items]);

  const add = useCallback((n) => setItems((xs) => {
    if (n.key && xs.some((x) => x.key === n.key)) return xs;
    return [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now(), read: false, ...n }, ...xs].slice(0, MAX);
  }), []);
  const markAllRead = useCallback((mode) => setItems((xs) => (xs.some((x) => !x.read && modeOf(x) === mode) ? xs.map((x) => (modeOf(x) === mode ? { ...x, read: true } : x)) : xs)), []);
  const clear = useCallback((mode) => setItems((xs) => xs.filter((x) => modeOf(x) !== mode)), []);
  const forMode = useCallback((mode) => items.filter((x) => modeOf(x) === mode), [items]);

  const value = useMemo(() => ({ items, forMode, add, markAllRead, clear }), [items, forMode, add, markAllRead, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useNotifications = () => useContext(Ctx);
