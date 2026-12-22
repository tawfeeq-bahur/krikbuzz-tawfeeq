// One real match with its full scorecard. The server caches the API (100 calls a day),
// so polling here costs nothing upstream.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

export function useRealDetail(id, { pollMs = 60_000 } = {}) {
  const [s, setS] = useState({ data: null, error: '', loading: !!id });
  const load = useCallback(async () => {
    if (!id) return;
    try { const data = await api(`/real/${encodeURIComponent(id)}`); setS({ data, error: '', loading: false }); } catch (e) { setS((p) => ({ ...p, error: e.message, loading: false })); }
  }, [id]);
  useEffect(() => {
    setS({ data: null, error: '', loading: !!id });
    if (!id) return undefined;
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), pollMs);
    return () => clearInterval(t);
  }, [id, load, pollMs]);
  return { ...s, reload: load };
}

/** Chat for a real match room ("real-<id>"), refreshed every few seconds. */
export function useRoomChat(roomId, { pollMs = 4000 } = {}) {
  const [messages, setMessages] = useState([]);
  const load = useCallback(async () => {
    if (!roomId) return;
    try { const r = await api(`/matches/${encodeURIComponent(roomId)}/chat?limit=60`); setMessages(r.messages); } catch { /* keep the last copy */ }
  }, [roomId]);
  useEffect(() => {
    setMessages([]);
    if (!roomId) return undefined;
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), pollMs);
    return () => clearInterval(t);
  }, [roomId, load, pollMs]);
  return { messages, reload: load };
}
