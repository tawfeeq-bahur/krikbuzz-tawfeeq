import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from '../api.js';

const AuthCtx = createContext(null);
const USER_KEY = 'kb.user';
/** Simulator guests signed up with a name only; their address is a reserved placeholder. */
export const isGuestUser = (u) => !!u?.email?.endsWith('@guest.krikbuzz.invalid');

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
  });
  const [dialog, setDialog] = useState(null); // null | 'login' | 'signup'

  const save = (u, token) => {
    setUser(u);
    if (u) localStorage.setItem(USER_KEY, JSON.stringify(u)); else localStorage.removeItem(USER_KEY);
    if (token !== undefined) tokenStore.set(token);
  };

  // Validate the stored token once; drop it if the server says it is no good.
  useEffect(() => {
    if (!tokenStore.get()) return;
    api('/auth/me').then((r) => save(r.user)).catch((e) => { if (e.status === 401) save(null, null); });
  }, []);

  const login = useCallback(async (email, password) => {
    const r = await api('/auth/login', { method: 'POST', body: { email, password } });
    save(r.user, r.token);
    return r.user;
  }, []);
  const signup = useCallback(async (name, email, password) => {
    const r = await api('/auth/signup', { method: 'POST', body: { name, email, password } });
    save(r.user, r.token);
    return r.user;
  }, []);
  const guest = useCallback(async (name) => {
    const r = await api('/auth/guest', { method: 'POST', body: { name } });
    save(r.user, r.token);
    return r.user;
  }, []);
  const logout = useCallback(() => save(null, null), []);
  const isGuest = isGuestUser(user);

  const value = useMemo(() => ({ user, isGuest, login, signup, guest, logout, dialog, openAuth: (mode = 'login') => setDialog(mode), closeAuth: () => setDialog(null) }), [user, isGuest, login, signup, guest, logout, dialog]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
