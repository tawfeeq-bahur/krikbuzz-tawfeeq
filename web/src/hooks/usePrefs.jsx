// Per-device preferences: followed teams, which alerts to show, motion. Stored locally.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'kb.prefs';
const DEFAULTS = {
  follow: [], // team names
  watch: [], // real match ids to alert on when they go live
  notify: { wickets: true, boundaries: false, overs: false, innings: true, predictions: true },
  reduceMotion: false,
};
const Ctx = createContext(null);

export function PrefsProvider({ children }) {
  const [prefs, setPrefs] = useState(() => {
    try { const p = JSON.parse(localStorage.getItem(KEY)); return { ...DEFAULTS, ...p, notify: { ...DEFAULTS.notify, ...(p?.notify || {}) } }; } catch { return DEFAULTS; }
  });
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(prefs));
    document.documentElement.dataset.motion = prefs.reduceMotion ? 'reduce' : 'full';
  }, [prefs]);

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
  const setReduceMotion = useCallback((v) => setPrefs((p) => ({ ...p, reduceMotion: v })), []);

  const value = useMemo(() => ({ prefs, isFollowing, toggleFollow, isWatching, toggleWatch, setNotify, setReduceMotion }), [prefs, isFollowing, toggleFollow, isWatching, toggleWatch, setNotify, setReduceMotion]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const usePrefs = () => useContext(Ctx);
