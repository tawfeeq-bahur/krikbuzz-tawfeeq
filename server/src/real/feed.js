// Real cricket from CricketData.org (cricapi.com). One call to /currentMatches returns
// every current international and major domestic match with scores and status.
//
// The free key allows 100 calls a day, so:
//  - the result is cached in memory AND in the kv table (restarts and other instances reuse it),
//  - a refresh happens only when someone asks and the copy is older than refreshMs,
//  - concurrent requests share one in-flight call,
//  - on any API error the last good copy is served, marked stale.
const KV_KEY = 'real:currentMatches';

export function normaliseMatch(m) {
  const info = Array.isArray(m.teamInfo) ? m.teamInfo : [];
  const teams = (Array.isArray(m.teams) ? m.teams : []).map((name) => {
    const t = info.find((x) => x?.name === name) || {};
    return { name, short: t.shortname || abbreviate(name), img: safeImg(t.img) };
  });
  const score = assignInnings((Array.isArray(m.score) ? m.score : []).map((s) => ({
    inning: String(s.inning || ''),
    runs: toNum(s.r), wickets: toNum(s.w), overs: toNum(s.o),
  })), teams.map((t) => t.name), String(m.matchType || ''));
  const state = m.matchEnded ? 'result' : m.matchStarted ? 'live' : 'upcoming';
  const gmt = m.dateTimeGMT ? `${String(m.dateTimeGMT).replace(/Z?$/, '')}Z` : null;
  return {
    id: String(m.id),
    name: String(m.name || teams.map((t) => t.name).join(' vs ')),
    format: String(m.matchType || '').toUpperCase(),
    status: String(m.status || ''),
    venue: String(m.venue || ''),
    startsAt: gmt && !Number.isNaN(Date.parse(gmt)) ? new Date(gmt).toISOString() : null,
    state,
    teams,
    score,
  };
}

// The API's innings labels are messy: "tamil nadu Inning 1", and the chasing side is
// sometimes labelled "Tamil Nadu,Andhra Inning 1". Work out which team actually batted.
export function assignInnings(score, teamNames, matchType) {
  const lower = teamNames.map((n) => n.toLowerCase());
  const limited = !/test/i.test(matchType);
  let prev = null;
  return score.map((s, i) => {
    const label = s.inning.replace(/\s+inning\s*\d*\s*$/i, '').trim();
    const num = Number((s.inning.match(/inning\s*(\d+)/i) || [])[1]) || 1;
    const part = label.includes(',') ? label.slice(label.lastIndexOf(',') + 1).trim() : label;
    let idx = lower.findIndex((n) => n === part.toLowerCase());
    if (idx < 0) idx = lower.findIndex((n) => part.toLowerCase().startsWith(n) || n.startsWith(part.toLowerCase()));
    if (limited && lower.length === 2 && i === 1 && prev !== null && (idx === prev || idx < 0)) idx = 1 - prev;
    prev = idx;
    const team = idx >= 0 ? teamNames[idx] : label;
    return { ...s, team, inning: `${team} innings${num > 1 || !limited ? ` ${num}` : ''}` };
  });
}

const toNum = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const abbreviate = (name) => {
  const words = String(name).replace(/\[.*?\]/g, '').trim().split(/\s+/).filter(Boolean);
  return (words.length === 1 ? words[0].slice(0, 3) : words.map((w) => w[0]).join('').slice(0, 4)).toUpperCase();
};
const safeImg = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);

const ORDER = { live: 0, result: 1, upcoming: 2 };
export function sortMatches(list) {
  return [...list].sort((a, b) => {
    if (ORDER[a.state] !== ORDER[b.state]) return ORDER[a.state] - ORDER[b.state];
    const ta = Date.parse(a.startsAt || 0); const tb = Date.parse(b.startsAt || 0);
    return a.state === 'upcoming' ? ta - tb : tb - ta;
  });
}

export function createRealFeed({ store, cfg, log = console, fetchImpl = fetch }) {
  const c = cfg.cricket || {};
  const configured = !!c.apiKey;
  let cache = null; // { matches, fetchedAt, quota }
  let lastError = null;
  let inflight = null;

  async function load() {
    if (cache) return cache;
    try {
      const raw = await store.kvGet(KV_KEY);
      if (raw) cache = JSON.parse(raw);
    } catch { /* ignore a bad cached copy */ }
    return cache;
  }

  async function refresh() {
    const url = `${c.baseUrl.replace(/\/$/, '')}/currentMatches?apikey=${encodeURIComponent(c.apiKey)}&offset=0`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(c.timeoutMs || 8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    if (body?.status !== 'success' || !Array.isArray(body.data)) {
      throw new Error(String(body?.reason || body?.status || 'unexpected response').slice(0, 120));
    }
    const next = {
      matches: sortMatches(body.data.map(normaliseMatch)),
      fetchedAt: new Date().toISOString(),
      quota: body.info ? { used: toNum(body.info.hitsToday), limit: toNum(body.info.hitsLimit) } : null,
    };
    cache = next;
    lastError = null;
    await store.kvSet(KV_KEY, JSON.stringify(next)).catch(() => {});
    return next;
  }

  async function current({ force = false } = {}) {
    if (!configured) return { configured: false, matches: [], fetchedAt: null, stale: false, error: null, refreshMinutes: c.refreshMs / 60_000 };
    await load();
    const age = cache ? Date.now() - Date.parse(cache.fetchedAt) : Infinity;
    if (force || age >= c.refreshMs) {
      inflight ||= refresh()
        .catch((e) => { lastError = e.message; log.warn(`[real] ${e.message}`); return null; })
        .finally(() => { inflight = null; });
      await inflight;
    }
    return {
      configured: true,
      matches: cache?.matches || [],
      fetchedAt: cache?.fetchedAt || null,
      quota: cache?.quota || null,
      stale: !!lastError && !!cache,
      error: cache ? null : lastError,
      refreshMinutes: c.refreshMs / 60_000,
    };
  }

  async function get(id) {
    const r = await current();
    return r.matches.find((m) => m.id === id) || null;
  }

  return { configured, current, get };
}
