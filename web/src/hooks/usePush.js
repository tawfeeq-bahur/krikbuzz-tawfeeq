// Phone alerts. A phone that follows teams hears about those teams; one that follows none
// gets the wickets of the match it was watching when alerts were turned on.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { usePrefs } from './usePrefs.jsx';

export const pushSupported = import.meta.env.PROD && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const urlB64 = (s) => Uint8Array.from(atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const current = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
const save = (sub, matchId, prefs) => api(`/matches/${matchId}/push`, { method: 'POST', body: { subscription: sub.toJSON(), teams: prefs.follow, kinds: Object.keys(prefs.push).filter((k) => prefs.push[k]) } });

export function usePush(matchId) {
  const { prefs } = usePrefs();
  const [on, setOn] = useState(false);
  useEffect(() => { if (pushSupported) current().then((s) => setOn(!!s)).catch(() => {}); }, []);
  const toggle = useCallback(async () => {
    const existing = await current();
    if (existing) {
      await api('/push/unsubscribe', { method: 'POST', body: { endpoint: existing.endpoint } }).catch(() => {});
      await existing.unsubscribe();
      setOn(false);
      return false;
    }
    if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are blocked in your browser settings');
    const { publicKey } = await api('/push/key');
    const sub = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(publicKey) });
    await save(sub, matchId, prefs);
    setOn(true);
    return true;
  }, [matchId, prefs]);
  return { supported: pushSupported, on, toggle };
}

/** Keeps the server's copy of the followed teams and moments right after a change here. */
export function usePushSync(matchId) {
  const { prefs } = usePrefs();
  const sig = JSON.stringify([prefs.follow, prefs.push]);
  useEffect(() => {
    if (!pushSupported || Notification.permission !== 'granted') return undefined;
    const t = setTimeout(() => current().then((s) => s && save(s, matchId, prefs)).catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
}
