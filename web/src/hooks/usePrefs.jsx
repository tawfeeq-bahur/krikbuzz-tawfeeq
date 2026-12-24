// Preferences: followed teams, which alerts to show, motion. Kept on the device, and in the
// database for anyone with an account.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from './useAuth.jsx';

const KEY = 'kb.prefs';
const DEFAULTS = {
  follow: [], // team names
  watch: [], // real match ids to alert on when they go live
  notify: { wickets: true, boundaries: false, overs: false, innings: true, predictions: true },
  push: { start: true, wicket: true, result: true }, // phone alerts for followed teams
  reduceMotion: false,
};
const fill = (p) => ({ ...DEFAULTS, ...p, notify: { ...DEFAULTS.notify, ...(p?.notify || {}) }, push: { ...DEFAULTS.push, ...(p?.push || {}) } });
const both = (a = [], b = []) => [...new Set([...a, ...b])];
const Ctx = createContext(null);

export function PrefsProvider({ children }) {
  const [prefs, setPrefs] = useState(() => {
    try { return fill(JSON.parse(localStorage.getItem(KEY))); } catch { return DEFAULTS; }
  });
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(prefs));
    document.documentElement.dataset.motion = prefs.reduceMotion ? 'reduce' : 'full';
  }, [prefs]);

  const userId = useAuth().user?.id ?? null;
  const now = useRef(prefs);
  now.current = prefs;
  const synced = useRef({ id: null, prefs: null }); // whose settings the database already has
  const lastUser = useRef(userId);
  useEffect(() => {
    const joined = lastUser.current === null; // signed in just now: keep what they followed before
    const left = lastUser.current !== null && userId === null;
    lastUser.current = userId;
    synced.current = { id: null, prefs: null };
    if (left) setPrefs((p) => ({ ...DEFAULTS, reduceMotion: p.reduceMotion }));
    if (userId === null) return undefined;
    let live = true;
    const before = now.current;
    api('/me/prefs').then(({ prefs: saved }) => {
      if (!live) return;
      const mine = now.current;
      if (!saved || mine !== before) { synced.current = { id: userId, prefs: null }; setPrefs({ ...mine }); return; }
      const next = fill(joined ? { ...saved, follow: both(saved.follow, mine.follow), watch: both(saved.watch, mine.watch) } : saved);
      const same = next.follow.length === saved.follow.length && next.watch.length === saved.watch.length;
      synced.current = { id: userId, prefs: same ? next : null };
      setPrefs(next);
    }).catch(() => { /* offline: the device copy still works */ });
    return () => { live = false; };
  }, [userId]);
  useEffect(() => {
    if (userId === null || synced.current.id !== userId || synced.current.prefs === prefs) return undefined;
    const t = setTimeout(() => {
      api('/me/prefs', { method: 'PUT', body: prefs }).then(() => { if (synced.current.id === userId) synced.current.prefs = prefs; }).catch(() => { /* sent with the next change */ });
    }, 300);
    return () => clearTimeout(t);
  }, [prefs, userId]);

  const isFollowing = useCallback((team) => prefs.follow.some((t) => t.toLowerCase() === String(team).toLowerCase()), [prefs.follow]);
  const toggleFollow = useCallback((team) => setPrefs((p) => {
    const has = p.follow.some((t) => t.toLowerCase() === team.toLowerCase());
    return { ...p, follow: has ? p.follow.filter((t) => t.toLowerCase() !== team.toLowerCase()) : [...p.follow, team].slice(-30) };
  }), []);
  const isWatching = useCallback((id) => (prefs.watch || []).includes(id), [prefs.watch]);
  const toggleWatch = useCallback((id) => setPrefs((p) => {
    const w = p.watch || [];
    return { ...p, watch: w.includes(id) ? w.filter((x) => x !== id) : [...w, id].slice(-40) };
  }), []);
  const setNotify = useCallback((k, v) => setPrefs((p) => ({ ...p, notify: { ...p.notify, [k]: v } })), []);
  const setPush = useCallback((k, v) => setPrefs((p) => ({ ...p, push: { ...p.push, [k]: v } })), []);
  const setReduceMotion = useCallback((v) => setPrefs((p) => ({ ...p, reduceMotion: v })), []);

  const value = useMemo(() => ({ prefs, isFollowing, toggleFollow, isWatching, toggleWatch, setNotify, setPush, setReduceMotion }), [prefs, isFollowing, toggleFollow, isWatching, toggleWatch, setNotify, setPush, setReduceMotion]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const usePrefs = () => useContext(Ctx);
