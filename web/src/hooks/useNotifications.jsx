// In-app notification centre: match moments collected while the app is open.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'kb.notifications';
const MAX = 60;
const Ctx = createContext(null);

export function NotificationsProvider({ children }) {
  const [items, setItems] = useState(() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } });
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(items)); }, [items]);

  const add = useCallback((n) => setItems((xs) => {
    if (n.key && xs.some((x) => x.key === n.key)) return xs;
    return [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now(), read: false, ...n }, ...xs].slice(0, MAX);
  }), []);
  const markAllRead = useCallback(() => setItems((xs) => (xs.some((x) => !x.read) ? xs.map((x) => ({ ...x, read: true })) : xs)), []);
  const clear = useCallback(() => setItems([]), []);
  const unread = items.filter((x) => !x.read).length;

  const value = useMemo(() => ({ items, unread, add, markAllRead, clear }), [items, unread, add, markAllRead, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useNotifications = () => useContext(Ctx);
