// Live match state for one match:
//  1. paint instantly from the last cached snapshot (works offline - PWA bonus),
//  2. fetch the REST snapshot (scorecard + recent balls + lastSeq),
//  3. open the WebSocket with since=lastSeq, so nothing between 2 and 3 is lost,
//  4. on disconnect, reconnect with backoff and since=<last seq we applied>: the server
//     replays every missed ball in order before live ones.
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { api, wsUrl } from '../api.js';

const MAX_BALLS = 180;
const cacheKey = (id) => `kb.snapshot.${id}`;

// ---------- pure helpers (shared with components) ----------
export function liveFromScorecard(card) {
  return {
    cycle: card.cycle,
    status: card.status,
    result: card.result,
    oversPerInnings: card.oversPerInnings,
    current: card.currentInnings,
    innings: card.innings.map((i) => ({
      number: i.number, battingTeam: i.battingTeam, bowlingTeam: i.bowlingTeam, runs: i.runs, wickets: i.wickets,
      overs: i.overs, legalBalls: i.legalBalls, runRate: i.runRate, target: i.target, requiredRunRate: i.requiredRunRate,
      complete: i.complete, overRuns: i.overRuns, fours: i.fours, sixes: i.sixes,
    })),
    crease: null,
  };
}

function crease(card) {
  const inn = card.innings[card.currentInnings - 1];
  if (!inn || inn.complete) return null;
  const bat = (n) => inn.batting.find((b) => b.name === n);
  const bw = inn.bowling.find((b) => b.name === inn.currentBowler);
  return {
    striker: inn.striker ? bat(inn.striker) : null,
    nonStriker: inn.nonStriker ? bat(inn.nonStriker) : null,
    bowler: bw ? { name: bw.name, overs: bw.overs, runs: bw.runs, wickets: bw.wickets } : null,
  };
}

export function applyBallToLive(live, b) {
  let l = live;
  if (!l || b.cycle !== l.cycle) {
    l = { cycle: b.cycle, status: 'live', result: null, oversPerInnings: l?.oversPerInnings || 5, current: 1, innings: [], crease: null };
  }
  const innings = l.innings.map((i) => ({ ...i, overRuns: [...(i.overRuns || [])] }));
  let entry = innings[b.innings - 1];
  if (!entry) {
    entry = { number: b.innings, battingTeam: b.battingTeam, bowlingTeam: b.bowlingTeam, runs: 0, wickets: 0, overs: '0.0', legalBalls: 0, runRate: 0, target: b.score.target, requiredRunRate: null, complete: false, overRuns: [], fours: 0, sixes: 0 };
    innings[b.innings - 1] = entry;
  }
  Object.assign(entry, {
    runs: b.score.runs, wickets: b.score.wickets, overs: b.score.overs, legalBalls: b.score.legalBalls, runRate: b.score.runRate,
    target: b.score.target, requiredRunRate: b.score.requiredRunRate,
    fours: (entry.fours || 0) + (b.isFour ? 1 : 0), sixes: (entry.sixes || 0) + (b.isSix ? 1 : 0),
  });
  entry.overRuns[b.over] = b.overRuns;
  let { status, result, current } = l;
  let cr = b.crease;
  current = b.innings;
  if (b.endOfInnings) {
    entry.complete = true;
    cr = null;
    if (b.innings === 1) {
      innings[1] = { number: 2, battingTeam: b.bowlingTeam, bowlingTeam: b.battingTeam, runs: 0, wickets: 0, overs: '0.0', legalBalls: 0, runRate: 0, target: b.score.runs + 1, requiredRunRate: null, complete: false, overRuns: [], fours: 0, sixes: 0 };
      current = 2;
    }
  }
  if (b.endOfMatch) { status = 'complete'; result = b.result; }
  return { ...l, innings, current, status, result, crease: cr };
}

/** Same rule as the server: the over after the one in progress, or the next innings. */
export function nextOverFrom(live) {
  if (!live) return null;
  if (live.status === 'complete') return { cycle: live.cycle + 1, innings: 1, over: 0 };
  const inn = live.innings[live.current - 1];
  if (!inn) return null;
  const overNo = Math.floor(inn.legalBalls / 6);
  const started = inn.overRuns[overNo] !== undefined && inn.overRuns[overNo] !== null;
  const next = started ? overNo + 1 : overNo;
  if (next >= live.oversPerInnings) return inn.number === 1 ? { cycle: live.cycle, innings: 2, over: 0 } : { cycle: live.cycle + 1, innings: 1, over: 0 };
  return { cycle: live.cycle, innings: inn.number, over: next };
}

// ---------- reducer ----------
const initial = {
  matchId: null,
  phase: 'loading', // loading | ready | error
  error: null,
  conn: 'connecting', // connecting | live | reconnecting | offline
  match: null,
  live: null,
  balls: [],
  lastSeq: null,
  summaries: [],
  chat: [],
  leaderboard: [],
  poll: null,
  viewers: 0,
  paused: false,
  event: null, // last big moment (for the burst animation)
  caughtUp: 0,
  fromCache: false,
  scorecard: null,
};

function reducer(s, a) {
  switch (a.type) {
    case 'reset': return { ...initial, matchId: a.matchId };
    case 'cache': return { ...s, ...a.data, phase: 'ready', fromCache: true };
    case 'snapshot': {
      const snap = a.snap;
      const live = { ...liveFromScorecard(snap.scorecard), crease: crease(snap.scorecard) };
      return {
        ...s, phase: 'ready', error: null, fromCache: false, match: snap.match, scorecard: snap.scorecard, live,
        balls: snap.recentBalls.slice(-MAX_BALLS), lastSeq: snap.lastSeq, summaries: snap.summaries || [],
        paused: snap.match.status === 'paused', poll: snap.prediction ? { ...snap.prediction, counts: null } : s.poll,
      };
    }
    case 'scorecard': return { ...s, scorecard: a.card };
    case 'error': return { ...s, phase: s.phase === 'ready' ? 'ready' : 'error', error: a.error };
    case 'conn': return { ...s, conn: a.conn };
    case 'ball': {
      const b = a.ball;
      if (s.lastSeq !== null && b.seq <= s.lastSeq) return s; // duplicate (already applied)
      const balls = [...s.balls, b];
      if (balls.length > MAX_BALLS) balls.splice(0, balls.length - MAX_BALLS);
      const big = b.isWicket ? 'wicket' : b.isSix ? 'six' : b.isFour ? 'four' : b.endOfMatch ? 'result' : null;
      return {
        ...s, balls, lastSeq: b.seq, live: applyBallToLive(s.live, b),
        event: big && !a.replay ? { kind: big, ball: b, id: b.seq } : s.event,
        caughtUp: a.replay ? s.caughtUp + 1 : s.caughtUp,
      };
    }
    case 'commentary': {
      const i = s.balls.findIndex((b) => b.seq === a.seq);
      if (i < 0) return s;
      const balls = s.balls.slice();
      balls[i] = { ...balls[i], commentary: a.text, commentarySource: a.source };
      return { ...s, balls };
    }
    case 'chat': {
      if (s.chat.some((m) => m.id === a.message.id)) return s;
      return { ...s, chat: [...s.chat, a.message].slice(-150) };
    }
    case 'chatHistory': return { ...s, chat: a.messages };
    case 'leaderboard': return { ...s, leaderboard: a.leaderboard };
    case 'poll': return { ...s, poll: { cycle: a.cycle, innings: a.innings, over: a.over, counts: a.counts } };
    case 'summary': {
      const others = s.summaries.filter((x) => !(x.cycle === a.summary.cycle && x.innings === a.summary.innings));
      return { ...s, summaries: [...others, a.summary] };
    }
    case 'viewers': return { ...s, viewers: a.count };
    case 'control': return { ...s, paused: a.paused, match: s.match ? { ...s.match, ballIntervalMs: a.intervalMs } : s.match };
    case 'caughtUpReset': return { ...s, caughtUp: 0 };
    default: return s;
  }
}

export function useMatch(matchId, { onOver, onCaughtUp } = {}) {
  const [state, dispatch] = useReducer(reducer, initial);
  const lastSeqRef = useRef(null);
  const wsRef = useRef(null);
  const retryRef = useRef(0);
  const timerRef = useRef(null);
  const cbRef = useRef({ onOver, onCaughtUp });
  cbRef.current = { onOver, onCaughtUp };
  // Right after a switch the state still belongs to the previous match: never show or reuse it.
  const own = state.matchId === matchId;
  const view = own ? state : initial;
  lastSeqRef.current = view.lastSeq;

  const refreshScorecard = useCallback(async () => {
    try {
      const r = await api(`/matches/${matchId}/scorecard`);
      dispatch({ type: 'scorecard', card: r.scorecard });
    } catch { /* keep the old one */ }
  }, [matchId]);

  useEffect(() => {
    if (!matchId) return undefined; // no match wanted (e.g. live-data mode): stay disconnected
    let stopped = false; // belongs to this match only, so an old socket can never reconnect
    dispatch({ type: 'reset', matchId });
    lastSeqRef.current = null;
    retryRef.current = 0;
    // 1. cached paint
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey(matchId)));
      if (cached) dispatch({ type: 'cache', data: cached });
    } catch { /* ignore */ }

    let replaying = false;
    let replayCount = 0;
    let wasLive = false; // only a socket that dropped after going live is a reconnect

    const connect = () => {
      if (stopped) return;
      dispatch({ type: 'conn', conn: retryRef.current ? 'reconnecting' : 'connecting' });
      const ws = new WebSocket(wsUrl(matchId, lastSeqRef.current));
      wsRef.current = ws;
      replaying = lastSeqRef.current !== null;
      replayCount = 0;
      ws.onmessage = (ev) => {
        if (stopped) return;
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        switch (m.type) {
          case 'ball':
            if (replaying) replayCount++;
            dispatch({ type: 'ball', ball: m, replay: replaying });
            lastSeqRef.current = Math.max(lastSeqRef.current ?? 0, m.seq);
            if (!replaying && (m.endOfOver || m.isWicket)) setTimeout(refreshScorecard, 400 + Math.random() * 2500); // jitter: no thundering herd
            break;
          case 'synced':
            if (wasLive && replaying && replayCount > 0) cbRef.current.onCaughtUp?.(replayCount);
            wasLive = true;
            replaying = false;
            retryRef.current = 0;
            dispatch({ type: 'conn', conn: 'live' });
            break;
          case 'commentary': dispatch({ type: 'commentary', seq: m.seq, text: m.text, source: m.source }); break;
          case 'chat': dispatch({ type: 'chat', message: m.message }); break;
          case 'leaderboard': dispatch({ type: 'leaderboard', leaderboard: m.leaderboard }); break;
          case 'poll': dispatch({ type: 'poll', ...m }); break;
          case 'over': cbRef.current.onOver?.(m); break;
          case 'summary': dispatch({ type: 'summary', summary: m }); break;
          case 'viewers': dispatch({ type: 'viewers', count: m.count }); break;
          case 'control': dispatch({ type: 'control', paused: m.paused, intervalMs: m.intervalMs }); break;
          default: break;
        }
      };
      ws.onclose = () => {
        if (stopped) return;
        const attempt = ++retryRef.current;
        dispatch({ type: 'conn', conn: navigator.onLine ? 'reconnecting' : 'offline' });
        const delay = Math.min(8000, 400 * 2 ** Math.min(attempt, 5)) * (0.6 + Math.random() * 0.8);
        timerRef.current = setTimeout(connect, delay);
      };
      ws.onerror = () => ws.close();
    };

    // 2 + 3. snapshot, then socket from its seq
    (async () => {
      try {
        const [snap, chat, lb] = await Promise.all([
          api(`/matches/${matchId}`),
          api(`/matches/${matchId}/chat`).catch(() => ({ messages: [] })),
          api(`/matches/${matchId}/leaderboard`).catch(() => ({ leaderboard: [] })),
        ]);
        if (stopped) return;
        dispatch({ type: 'snapshot', snap });
        lastSeqRef.current = snap.lastSeq;
        dispatch({ type: 'chatHistory', messages: chat.messages });
        dispatch({ type: 'leaderboard', leaderboard: lb.leaderboard });
      } catch (e) {
        if (stopped) return;
        dispatch({ type: 'error', error: e.message || 'Could not load the match' });
      }
      connect();
    })();

    const online = () => { if (wsRef.current?.readyState !== 1) { clearTimeout(timerRef.current); retryRef.current = 0; connect(); } };
    const offline = () => dispatch({ type: 'conn', conn: 'offline' });
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    // Keep-alive ping so mobile networks don't silently drop an idle socket.
    const ping = setInterval(() => { if (wsRef.current?.readyState === 1) wsRef.current.send(JSON.stringify({ type: 'ping', t: Date.now() })); }, 20_000);

    return () => {
      stopped = true;
      clearTimeout(timerRef.current);
      clearInterval(ping);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      wsRef.current?.close();
    };
  }, [matchId, refreshScorecard]);

  // Persist a compact snapshot for offline use (throttled by seq changes).
  useEffect(() => {
    if (!matchId || !own || state.phase !== 'ready' || state.fromCache || !state.live) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(cacheKey(matchId), JSON.stringify({
          match: state.match, live: state.live, scorecard: state.scorecard, balls: state.balls.slice(-40), summaries: state.summaries, lastSeq: state.lastSeq, savedAt: Date.now(),
        }));
      } catch { /* quota */ }
    }, 1500);
    return () => clearTimeout(t);
  }, [state.lastSeq, state.phase, state.fromCache, matchId]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...view, refreshScorecard, dispatch };
}
