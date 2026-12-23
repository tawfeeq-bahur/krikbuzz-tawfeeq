import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';

/**
 * Every ball of the current simulator match, not just the ones seen since the page opened:
 * the stored balls are fetched once per match and the live ones are merged in by seq.
 */
export function useCycleBalls(matchId, cycle, live = []) {
  const [stored, setStored] = useState({ key: null, balls: [] });
  const key = matchId && cycle ? `${matchId}:${cycle}` : null;
  const anchor = useMemo(() => {
    const own = live.filter((b) => b.cycle === cycle);
    return own.length ? own[0].seq : live.length ? live[live.length - 1].seq : null;
  }, [live, cycle]);

  useEffect(() => {
    if (!key || anchor === null || stored.key === key) return undefined;
    let off = false;
    // A whole match is at most about 140 deliveries, so 300 before the first held ball covers it.
    api(`/matches/${matchId}/balls?since=${Math.max(0, anchor - 300)}&limit=600`)
      .then((r) => { if (!off) setStored({ key, balls: (r.balls || []).filter((b) => b.cycle === cycle) }); })
      .catch(() => { if (!off) setStored({ key, balls: [] }); });
    return () => { off = true; };
  }, [key, anchor, matchId, cycle, stored.key]);

  return useMemo(() => {
    const bySeq = new Map();
    for (const b of stored.key === key ? stored.balls : []) bySeq.set(b.seq, b);
    for (const b of live) if (b.cycle === cycle) bySeq.set(b.seq, { ...bySeq.get(b.seq), ...b });
    return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
  }, [stored, live, key, cycle]);
}
