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
  const [dialog, setDialog] = useState(null); // null | 'login' | 'signup' | 'forgot' | 'verify'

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
  // Each of these answers with a fresh session for this device.
  const session = useCallback(async (path, body) => { const r = await api(path, { method: 'POST', body }); save(r.user, r.token); return r.user; }, []);
  const google = useCallback((credential) => session('/auth/google', { credential }), [session]);
  const reset = useCallback((token, password) => session('/auth/reset', { token, password }), [session]);
  const verify = useCallback((code) => session('/auth/verify', { code }), [session]);
  const resendCode = useCallback(() => api('/auth/verify/resend', { method: 'POST', body: {} }), []);
  const changePassword = useCallback((current, password) => session('/auth/password', { current, password }), [session]);
  const logoutAll = useCallback(async () => { await api('/auth/logout-all', { method: 'POST', body: {} }); save(null, null); }, []);
  const logout = useCallback(() => save(null, null), []);
  const isGuest = isGuestUser(user);

  const value = useMemo(() => ({ user, isGuest, login, signup, guest, google, reset, verify, resendCode, changePassword, logoutAll, logout, dialog, openAuth: (mode = 'login') => setDialog(mode), closeAuth: () => setDialog(null) }), [user, isGuest, login, signup, guest, google, reset, verify, resendCode, changePassword, logoutAll, logout, dialog]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
