// Owns the live state of each match on this instance.
//
// Leader (runs the simulator): produces a ball every BALL_INTERVAL_MS, stores it with the
//   next seq, publishes it, then (asynchronously, never blocking the feed) asks for
//   commentary, settles predictions at the end of an over and writes innings summaries.
// Follower (any other instance): applies balls it receives over pub/sub to its own copy of
//   the state, so predictions/ask/scoreboard work identically on every instance.
// With Redis, leadership is a lock (SET NX PX) so if the leader dies another instance takes
//   over within a few seconds and continues from the last stored seq.
import { applyDelivery, newMatchState, replay, nextPredictableOver, scorecard, bucketFor, scorePrediction, currentInnings } from './engine/cricket.js';
import { randomOutcome, makeRng } from './engine/outcomes.js';
import { TEAMS, DEMO_MATCH } from './engine/teams.js';
import { buildFacts } from './ai/ask.js';


export function createMatchService({ store, pubsub, cfg, ai, push, log = console }) {
  const matches = new Map(); // id -> { meta, state, seq, timer, paused, intervalMs, forced: [] }
  const rng = makeRng(cfg.simSeed);
  let leaderTimer = null;
  let isLeader = false;
  const LOCK_TTL = cfg.leaderTtlMs || 10_000;
  const LOCK_KEY = 'kb:sim:leader';

  const publish = (matchId, msg) => pubsub.publish(matchId, msg);

  async function load(meta) {
    const last = await store.lastBall(meta.id);
    let state;
    if (!last) state = newMatchState(meta, 1, meta.oversPerInnings);
    else if (last.endOfMatch) state = newMatchState(meta, last.cycle + 1, meta.oversPerInnings);
    else state = replay(meta, last.cycle, meta.oversPerInnings, await store.cycleBalls(meta.id, last.cycle));
    state.lastSeq = last ? last.seq : 0;
    return state;
  }

  async function init() {
    await store.upsertMatch({ ...DEMO_MATCH, config: { oversPerInnings: cfg.oversPerInnings, venue: DEMO_MATCH.venue } });
    for (const row of await store.listMatches()) {
      const conf = JSON.parse(row.config || '{}');
      const meta = { id: row.id, title: row.title, teamA: row.team_a, teamB: row.team_b, venue: conf.venue, oversPerInnings: conf.oversPerInnings || cfg.oversPerInnings };
      const state = await load(meta);
      matches.set(row.id, { meta, state, timer: null, paused: row.status === 'paused', intervalMs: cfg.ballIntervalMs, forced: [] });
      // Predictions left open by an old cycle (e.g. server restarted mid-match) are void.
      for (const p of await store.stalePredictions(row.id, state.cycle)) await store.settlePrediction(p.id, 0, null, 'void');
    }

    // Followers keep their state in sync from the bus.
    pubsub.subscribe((matchId, raw) => {
      if (isLeader) return;
      const m = matches.get(matchId);
      if (!m) return;
      let msg; try { msg = JSON.parse(raw); } catch { return; }
      if (msg.type === 'ball') followBall(m, msg).catch((e) => log.error('[follow]', e));
      if (msg.type === 'control') { m.paused = msg.paused; m.intervalMs = msg.intervalMs; }
    });

    if (cfg.simulator) await campaignForLeadership();
  }

  async function followBall(m, ball) {
    const st = m.state;
    if (ball.seq <= st.lastSeq) return;
    const resync = async () => { m.state = await load(m.meta); };
    if (ball.seq !== st.lastSeq + 1) return resync(); // gap: rebuild from storage
    if (st.status === 'complete') {
      if (ball.cycle !== st.cycle + 1) return resync();
      m.state = newMatchState(m.meta, ball.cycle, m.meta.oversPerInnings);
    } else if (ball.cycle !== st.cycle) return resync();
    applyDelivery(m.state, ball, { seq: ball.seq, ts: ball.ts });
    m.state.lastSeq = ball.seq;
  }

  // ---------------- leadership ----------------
  async function campaignForLeadership() {
    const redis = pubsub.redis;
    const tryLead = async () => {
      if (!redis) return true;
      const key = LOCK_KEY;
      if (isLeader) {
        // renew only if we still own it
        const ok = await redis.eval(
          "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], ARGV[2]) else return 0 end",
          1, key, cfg.instanceId, LOCK_TTL,
        );
        return ok === 1;
      }
      return (await redis.set(key, cfg.instanceId, 'PX', LOCK_TTL, 'NX')) === 'OK';
    };
    const tick = async () => {
      try {
        const lead = await tryLead();
        if (lead && !isLeader) {
          isLeader = true;
          log.info(`[sim] instance ${cfg.instanceId} is now the simulator leader`);
          for (const m of matches.values()) { m.state = await load(m.meta); schedule(m); }
        } else if (!lead && isLeader) {
          isLeader = false;
          log.warn(`[sim] instance ${cfg.instanceId} lost leadership`);
          for (const m of matches.values()) clearTimeout(m.timer);
        }
      } catch (e) { log.error('[sim] leadership', e.message); }
    };
    await tick();
    if (redis) leaderTimer = setInterval(tick, LOCK_TTL / 3);
  }

  function schedule(m) {
    clearTimeout(m.timer);
    if (!isLeader) return;
    m.timer = setTimeout(async () => {
      if (!m.paused) await bowl(m).catch((e) => log.error('[sim] ball failed', e));
      schedule(m);
    }, m.intervalMs);
  }

  // ---------------- produce one ball ----------------
  async function bowl(m, forcedOutcome) {
    if (m.state.status === 'complete') {
      const carry = m.state.lastSeq;
      m.state = newMatchState(m.meta, m.state.cycle + 1, m.meta.oversPerInnings);
      m.state.lastSeq = carry; // seq never resets: reconnecting fans can always use `since`
    }
    const seq = m.state.lastSeq + 1;
    const fielders = TEAMS[currentInnings(m.state).bowling].players;
    const outcome = forcedOutcome || m.forced.shift() || randomOutcome(m.state, rng, fielders);
    const ball = applyDelivery(m.state, outcome, { seq, ts: Date.now() });
    m.state.lastSeq = seq;
    await store.insertBall(ball);
    await publish(m.meta.id, ball);
    afterBall(m, ball).catch((e) => log.error('[sim] afterBall', e));
    return ball;
  }

  // Everything slow happens here, after the ball is already on the wire.
  async function afterBall(m, ball) {
    ai.commentator.enqueue(ball);
    if (ball.endOfOver || ball.endOfInnings) await settleOver(m, ball);
    if (ball.endOfInnings) await summariseInnings(m, ball);
    if (ball.isWicket && push) {
      push.notify(m.meta.id, {
        title: `WICKET! ${ball.dismissed}`,
        body: `${TEAMS[ball.battingTeam].short} ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs}) - ${ball.wicketKind}, ${ball.bowler}`,
        tag: `wicket-${ball.seq}`,
        url: `/?match=${m.meta.id}`,
      }).catch(() => {});
    }
  }

  async function settleOver(m, ball) {
    const { matchId, cycle, innings, over } = ball;
    const runs = ball.overRuns;
    const preds = await store.openPredictionsForOver(matchId, cycle, innings, over);
    for (const p of preds) await store.settlePrediction(p.id, scorePrediction(p.bucket, runs), runs);
    if (ball.endOfInnings) await store.voidOpenAfter(matchId, cycle, innings, over);
    await publish(matchId, { type: 'over', matchId, cycle, innings, over, runs, bucket: bucketFor(runs), settled: preds.length });
    await publish(matchId, { type: 'leaderboard', matchId, leaderboard: await leaderboard(matchId) });
  }

  async function summariseInnings(m, ball) {
    // Build the facts from storage (the cycle's balls), not from mutable live state.
    const balls = await store.cycleBalls(ball.matchId, ball.cycle);
    const st = replay(m.meta, ball.cycle, m.meta.oversPerInnings, balls);
    const facts = buildFacts(m.meta, scorecard(st), balls);
    const inn = facts.innings[ball.innings - 1];
    const summary = await ai.summarise(inn, ball.endOfMatch ? ball.result : null);
    const data = { ...summary, battingTeam: inn.battingTeam, score: inn.score, overs: inn.overs };
    await store.saveSummary(ball.matchId, ball.cycle, ball.innings, data);
    await publish(ball.matchId, { type: 'summary', matchId: ball.matchId, cycle: ball.cycle, innings: ball.innings, ...data });
  }

  async function leaderboard(matchId, limit = 20, cycle = null) {
    const rows = await store.leaderboard(matchId, limit, cycle);
    return rows.map((r, i) => ({ rank: i + 1, userId: Number(r.user_id), name: r.name, points: Number(r.points), predictions: Number(r.predictions), exact: Number(r.exact) }));
  }

  // ---------------- public API ----------------
  const get = (id) => matches.get(id);

  async function snapshot(id) {
    const m = get(id);
    if (!m) return null;
    // Capture state + seq synchronously, then read stored balls up to that seq. The client
    // opens its socket with since=lastSeq, so the snapshot and the stream line up exactly.
    const card = scorecard(m.state);
    const stateSeq = m.state.lastSeq;
    const recent = (await store.recentBalls(id, 36)).filter((b) => b.seq <= stateSeq);
    return {
      match: matchInfo(m),
      scorecard: card,
      lastSeq: recent.length ? recent[recent.length - 1].seq : stateSeq,
      recentBalls: recent,
      prediction: { ...nextPredictableOver(m.state) },
      summaries: await store.summaries(id, m.state.cycle),
    };
  }

  function matchInfo(m) {
    const card = scorecard(m.state);
    const inn = card.innings[card.currentInnings - 1];
    return {
      id: m.meta.id,
      title: m.meta.title,
      venue: m.meta.venue,
      teams: [m.meta.teamA, m.meta.teamB].map((c) => ({ code: c, name: TEAMS[c].name, short: TEAMS[c].short, color: TEAMS[c].color })),
      status: m.paused ? 'paused' : 'live',
      cycle: m.state.cycle,
      oversPerInnings: m.meta.oversPerInnings,
      ballIntervalMs: m.intervalMs,
      lastSeq: m.state.lastSeq,
      score: { battingTeam: inn.battingTeam, runs: inn.runs, wickets: inn.wickets, overs: inn.overs, runRate: inn.runRate, target: inn.target },
    };
  }

  async function control(id, body) {
    const m = get(id);
    const action = body?.action || 'status';
    if (!isLeader && ['step', 'wicket', 'boundary'].includes(action)) {
      const err = new Error('this instance is not the simulator leader'); err.status = 409; throw err;
    }
    switch (action) {
      case 'pause': m.paused = true; await store.setMatchStatus(id, 'paused'); break;
      case 'resume': case 'start': m.paused = false; await store.setMatchStatus(id, 'live'); break;
      case 'speed': {
        const ms = Number(body.intervalMs);
        if (!Number.isFinite(ms) || ms < 300 || ms > 3000) { const e = new Error('intervalMs must be between 300 and 3000'); e.status = 400; throw e; }
        m.intervalMs = ms;
        break;
      }
      case 'step': await bowl(m); break;
      case 'wicket': m.forced.push({ runs: 0, extraType: null, isWicket: true, wicketKind: 'bowled' }); break;
      case 'boundary': m.forced.push({ runs: Number(body.runs) === 4 ? 4 : 6, extraType: null, isWicket: false }); break;
      case 'status': break;
      default: { const e = new Error(`unknown action "${action}"`); e.status = 400; throw e; }
    }
    if (isLeader && ['resume', 'start', 'speed'].includes(action)) schedule(m);
    await publish(id, { type: 'control', matchId: id, paused: m.paused, intervalMs: m.intervalMs });
    return { ok: true, action, paused: m.paused, intervalMs: m.intervalMs, leader: isLeader ? cfg.instanceId : null, lastSeq: m.state.lastSeq };
  }

  async function factsFor(id) {
    const m = get(id);
    const balls = await store.cycleBalls(id, m.state.cycle);
    // Rebuild from storage so answers come from persisted data, not just memory.
    const st = balls.length ? replay(m.meta, m.state.cycle, m.meta.oversPerInnings, balls) : newMatchState(m.meta, m.state.cycle, m.meta.oversPerInnings);
    return buildFacts(m.meta, scorecard(st), balls);
  }

  return {
    init,
    get,
    list: () => [...matches.values()].map(matchInfo),
    snapshot,
    control,
    leaderboard,
    factsFor,
    bowl: (id, outcome) => bowl(get(id), outcome),
    nextOver: (id) => nextPredictableOver(get(id).state),
    isLeader: () => isLeader,
    async stop({ crash = false } = {}) {
      clearInterval(leaderTimer);
      for (const m of matches.values()) clearTimeout(m.timer);
      // Graceful shutdown hands leadership over immediately instead of waiting for the TTL.
      if (isLeader && pubsub.redis && !crash) {
        await pubsub.redis.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", 1, LOCK_KEY, cfg.instanceId).catch(() => {});
      }
      isLeader = false;
    },
  };
}
