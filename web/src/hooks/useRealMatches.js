// Shared real-match list (one poll for the whole app; the server caches the API anyway).
import { useEffect, useState } from 'react';
import { api } from '../api.js';

const POLL_MS = 60_000;
let state = { data: null, error: '', loading: true };
const subs = new Set();
let timer = null;
let inflight = null;

function set(next) { state = { ...state, ...next }; subs.forEach((f) => f(state)); }
export async function refreshReal() {
  if (inflight) return inflight;
  set({ loading: true });
  inflight = api('/real/matches')
    .then((data) => set({ data, error: '', loading: false }))
    .catch((e) => set({ error: e.message, loading: false }))
    .finally(() => { inflight = null; });
  return inflight;
}

export function useRealMatches() {
  const [s, setS] = useState(state);
  useEffect(() => {
    subs.add(setS);
    if (!state.data && !inflight) refreshReal();
    if (!timer) timer = setInterval(() => { if (document.visibilityState === 'visible' && subs.size) refreshReal(); }, POLL_MS);
    return () => { subs.delete(setS); if (!subs.size) { clearInterval(timer); timer = null; } };
  }, []);
  return { ...s, refresh: refreshReal };
}
