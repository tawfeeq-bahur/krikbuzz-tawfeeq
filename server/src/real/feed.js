// Real cricket from CricketData.org (cricapi.com). The free key allows 100 calls a day,
// shared by every fan, so this module is built around that budget:
//  - list: /cricScore (1 call -> ~200 live, upcoming and recent matches) every LIST_MS
//  - details: /currentMatches (venue, per-innings scores) every DETAILS_MS
//  - scorecard: /match_scorecard on demand; finished matches are cached for good
//  - everything is cached in memory AND in the kv table (restarts / other instances reuse it)
//  - refreshes happen only when someone is looking, concurrent requests share one call
//  - a quota guard (from the API's own hitsToday) stops background refreshes before the
//    limit so a scorecard request still has room; on any error the last good copy is served
const toNum = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const safeImg = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);
const abbreviate = (name) => {
  const words = String(name).replace(/\[.*?\]/g, '').trim().split(/\s+/).filter(Boolean);
  return (words.length === 1 ? words[0].slice(0, 3) : words.map((w) => w[0]).join('').slice(0, 4)).toUpperCase();
};
const gmtIso = (s) => {
  if (!s) return null;
  const t = Date.parse(`${String(s).replace(/Z?$/, '')}Z`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};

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

/** One row of /currentMatches. */
export function normaliseMatch(m) {
  const info = Array.isArray(m.teamInfo) ? m.teamInfo : [];
  const teams = (Array.isArray(m.teams) ? m.teams : []).map((name) => {
    const t = info.find((x) => x?.name === name) || {};
    return { name, short: t.shortname || abbreviate(name), img: safeImg(t.img) };
  });
  const score = assignInnings((Array.isArray(m.score) ? m.score : []).map((s) => ({
    inning: String(s.inning || ''), runs: toNum(s.r), wickets: toNum(s.w), overs: toNum(s.o),
  })), teams.map((t) => t.name), String(m.matchType || ''));
  const name = String(m.name || teams.map((t) => t.name).join(' vs '));
  return {
    id: String(m.id),
    name,
    series: name.includes(',') ? name.slice(name.lastIndexOf(',') + 1).trim() : '',
    format: String(m.matchType || '').toUpperCase(),
    status: String(m.status || ''),
    venue: String(m.venue || ''),
    startsAt: gmtIso(m.dateTimeGMT),
    state: m.matchEnded ? 'result' : m.matchStarted ? 'live' : 'upcoming',
    teams,
    score,
  };
}

// "152/7 (20)", "264 (50)", "250 & 180/4 (45.2)"
export function parseScoreText(text, team) {
  if (!text) return [];
  return String(text).split('&').map((part, i) => {
    const m = part.match(/(\d+)(?:\/(\d+))?\s*(?:\((\d+(?:\.\d+)?)\))?/);
    if (!m) return null;
    return { team, inning: `${team} innings${i > 0 ? ` ${i + 1}` : ''}`, runs: Number(m[1]), wickets: m[2] === undefined ? 10 : Number(m[2]), overs: m[3] === undefined ? null : Number(m[3]) };
  }).filter(Boolean);
}

/** One row of /cricScore (lighter, but covers fixtures too). */
export function normaliseScoreRow(r) {
  const team = (label, img) => {
    const m = String(label || '').match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
    const name = (m ? m[1] : String(label || 'TBC')).trim();
    return { name, short: m ? m[2] : abbreviate(name), img: safeImg(img) };
  };
  const t1 = team(r.t1, r.t1img); const t2 = team(r.t2, r.t2img);
  const state = r.ms === 'result' ? 'result' : r.ms === 'live' ? 'live' : 'upcoming';
  return {
    id: String(r.id),
    name: `${t1.name} vs ${t2.name}`,
    series: String(r.series || ''),
    format: String(r.matchType || '').toUpperCase(),
    status: String(r.status || ''),
    venue: '',
    startsAt: gmtIso(r.dateTimeGMT),
    state,
    teams: [t1, t2],
    score: [...parseScoreText(r.t1s, t1.name), ...parseScoreText(r.t2s, t2.name)],
  };
}

/** The winning team's name from a finished match's status line, or null (tie, no result, unknown). */
export function winnerOf(m) {
  if (!m || m.state !== 'result') return null;
  const st = String(m.status || '').toLowerCase();
  if (!/\bwon\b/.test(st)) return null;
  const hit = (m.teams || []).find((t) => st.startsWith(t.name.toLowerCase()) || (t.short && st.startsWith(`${t.short.toLowerCase()} won`)));
  return hit ? hit.name : null;
}

/** Full scorecard from /match_scorecard. */
export function normaliseScorecard(d) {
  const base = normaliseMatch(d);
  const names = base.teams.map((t) => t.name);
  const innings = assignInnings((d.scorecard || []).map((inn) => ({ inning: String(inn.inning || '') })), names, String(d.matchType || ''))
    .map((label, i) => {
      const inn = d.scorecard[i];
      return {
        team: label.team,
        inning: label.inning,
        total: base.score.find((s) => s.inning === label.inning) || null,
        batting: (inn.batting || []).map((b) => ({ name: b.batsman?.name || '', dismissal: b['dismissal-text'] || (b.dismissal ? String(b.dismissal) : 'not out'), runs: toNum(b.r), balls: toNum(b.b), fours: toNum(b['4s']), sixes: toNum(b['6s']), sr: toNum(b.sr) })),
        bowling: (inn.bowling || []).map((b) => ({ name: b.bowler?.name || '', overs: toNum(b.o), maidens: toNum(b.m), runs: toNum(b.r), wickets: toNum(b.w), wides: toNum(b.wd), noballs: toNum(b.nb), economy: toNum(b.eco) })),
        extras: inn.extras && Object.keys(inn.extras).length ? inn.extras : null,
      };
    });
  return {
    match: base,
    toss: d.tossWinner ? { winner: String(d.tossWinner), choice: String(d.tossChoice || '') } : null,
    winner: d.matchWinner ? String(d.matchWinner) : null,
    innings,
  };
}

const ORDER = { live: 0, upcoming: 1, result: 2 };
export function sortMatches(list) {
  return [...list].sort((a, b) => {
    if (ORDER[a.state] !== ORDER[b.state]) return ORDER[a.state] - ORDER[b.state];
    const ta = Date.parse(a.startsAt || 0); const tb = Date.parse(b.startsAt || 0);
    return a.state === 'upcoming' ? ta - tb : tb - ta;
  });
}

/** Merge the light list with the richer details we have, and keep the list to a useful window. */
export function mergeLists(list, details, now = Date.now()) {
  const byId = new Map(details.map((m) => [m.id, m]));
  const out = [];
  const seen = new Set();
  for (const m of list) {
    const d = byId.get(m.id);
    seen.add(m.id);
    // Details carry venue and innings order; the list is fresher for state/status/score.
    out.push(d ? { ...d, state: m.state, status: m.status || d.status, score: m.score.length && m.state === 'live' ? m.score : d.score, series: m.series || d.series, teams: d.teams.map((t, i) => ({ ...t, img: t.img || m.teams[i]?.img || null })) } : m);
  }
  for (const d of details) if (!seen.has(d.id)) out.push(d);
  const day = 86_400_000;
  return sortMatches(out.filter((m) => {
    const t = Date.parse(m.startsAt || 0);
    if (m.state === 'live') return true;
    if (m.state === 'upcoming') return !t || t - now < 10 * day;
    return !t || now - t < 4 * day;
  })).slice(0, 120);
}

export function createRealFeed({ store, cfg, log = console, fetchImpl = fetch }) {
  const c = { listMs: 30 * 60_000, detailsMs: 120 * 60_000, liveCardMs: 10 * 60_000, reserve: 35, dailyLimit: 100, ...(cfg.cricket || {}) };
  if (cfg.cricket?.refreshMs && !cfg.cricket.listMs) c.listMs = cfg.cricket.refreshMs;
  const configured = !!c.apiKey;
  const mem = new Map();
  const inflight = new Map();
  let quota = { day: '', used: 0, limit: c.dailyLimit };
  let lastError = null;

  const today = () => new Date().toISOString().slice(0, 10);
  const kvRead = async (k) => {
    if (mem.has(k)) return mem.get(k);
    try { const raw = await store.kvGet(k); if (raw) { const v = JSON.parse(raw); mem.set(k, v); return v; } } catch { /* bad cache */ }
    return null;
  };
  const kvWrite = async (k, v) => { mem.set(k, v); await store.kvSet(k, JSON.stringify(v)).catch(() => {}); };
  const used = () => (quota.day === today() ? quota.used : 0);

  async function call(path) {
    const url = `${c.baseUrl.replace(/\/$/, '')}/${path}${path.includes('?') ? '&' : '?'}apikey=${encodeURIComponent(c.apiKey)}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(c.timeoutMs || 8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    if (body?.info) {
      quota = { day: today(), used: toNum(body.info.hitsToday) ?? used() + 1, limit: toNum(body.info.hitsLimit) ?? c.dailyLimit };
      kvWrite('real:quota', quota);
    } else quota = { ...quota, day: today(), used: used() + 1 };
    if (body?.status !== 'success') throw new Error(String(body?.reason || body?.status || 'unexpected response').slice(0, 120));
    return body.data;
  }

  /** Refresh `key` with `load` when it is older than `maxAge` and the budget allows. */
  async function cached(key, maxAge, load, { need = c.reserve } = {}) {
    const hit = await kvRead(key);
    const age = hit ? Date.now() - Date.parse(hit.fetchedAt) : Infinity;
    if (age < maxAge) return hit;
    if (used() >= quota.limit - need) return hit; // keep calls in hand for later
    if (!inflight.has(key)) {
      inflight.set(key, (async () => {
        try {
          const v = { data: await load(), fetchedAt: new Date().toISOString() };
          await kvWrite(key, v);
          lastError = null;
          return v;
        } catch (e) {
          lastError = e.message;
          log.warn(`[real] ${key}: ${e.message}`);
          return null;
        } finally { inflight.delete(key); }
      })());
    }
    return (await inflight.get(key)) || hit;
  }

  async function current({ force = false } = {}) {
    const refreshMinutes = Math.round(c.listMs / 60_000);
    if (!configured) return { configured: false, matches: [], fetchedAt: null, stale: false, error: null, refreshMinutes };
    const q = await kvRead('real:quota');
    if (q && q.day === today() && q.used > quota.used) quota = q;
    const [list, details] = await Promise.all([
      cached('real:list', force ? 0 : c.listMs, async () => (await call('cricScore')).map(normaliseScoreRow)),
      cached('real:details', force ? 0 : c.detailsMs, async () => (await call('currentMatches?offset=0')).map(normaliseMatch)),
    ]);
    const listAt = Date.parse(list?.fetchedAt || 0) || 0;
    // A scorecard someone opened is often newer than the list: let its score win.
    const matches = await Promise.all(mergeLists(list?.data || [], details?.data || []).map(async (m) => {
      if (m.state !== 'live') return m;
      const sc = await kvRead(`real:sc:${m.id}`);
      if (!sc?.data?.match || (Date.parse(sc.fetchedAt) || 0) <= listAt) return m;
      const f = sc.data.match;
      return { ...m, state: f.state || m.state, status: f.status || m.status, score: f.score?.length ? f.score : m.score };
    }));
    const fetchedAt = list?.fetchedAt || details?.fetchedAt || null;
    return {
      configured: true,
      matches,
      fetchedAt,
      quota: { used: used(), limit: quota.limit },
      stale: !!lastError && matches.length > 0,
      error: matches.length ? null : lastError,
      refreshMinutes,
    };
  }

  async function get(id) {
    const r = await current();
    return r.matches.find((m) => m.id === id) || null;
  }

  /** Full scorecard; null with a reason when we cannot (upcoming, or no budget left). */
  async function scorecard(id) {
    const m = await get(id);
    const key = `real:sc:${id}`;
    const hit = await kvRead(key);
    if (hit?.data?.final) return { scorecard: hit.data, fetchedAt: hit.fetchedAt };
    if (m && m.state === 'upcoming') return { scorecard: null, reason: 'not_started' };
    const v = await cached(key, c.liveCardMs, async () => {
      const sc = normaliseScorecard(await call(`match_scorecard?id=${encodeURIComponent(id)}`));
      sc.final = sc.match.state === 'result';
      return sc;
    }, { need: 2 });
    if (!v) return { scorecard: null, reason: used() >= quota.limit - 2 ? 'quota' : 'unavailable' };
    return { scorecard: v.data, fetchedAt: v.fetchedAt };
  }

  /** Scorecard only if we already have it - never spends a call. */
  async function peekScorecard(id) { return (await kvRead(`real:sc:${id}`))?.data || null; }

  return { configured, current, get, scorecard, peekScorecard };
}
