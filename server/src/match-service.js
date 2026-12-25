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
import { resultRecord, buildStats } from './stats.js';
import { randomOutcome, makeRng } from './engine/outcomes.js';
import { TEAMS, demoMatches, featuredMatches, isFeatured } from './engine/teams.js';
import { buildFacts } from './ai/ask.js';
import { templateCommentary } from './ai/commentary.js';
import { hashPassword } from './auth.js';
import { pickHighlights } from './highlights.js';
import crypto from 'node:crypto';

// Sample fans the simulator plays as. Their picks follow the run rate with some noise,
// so they score like real fans: some right, some one range off.
const SAMPLE_NAMES = ['Arjun Iyer', 'Meera Pillai', 'Rohan Das', 'Kavya Menon', 'Sameer Khan', 'Priya Nair', 'Vikram Rao', 'Ananya Bose', 'Farhan Ali', 'Divya Krishnan', 'Rahul Verma', 'Sneha Kulkarni', 'Karthik Raja', 'Nisha Sharma', 'Aditya Joshi', 'Lakshmi Suresh'];


export function createMatchService({ store, pubsub, cfg, ai, push, log = console }) {
  const matches = new Map(); // id -> { meta, state, seq, timer, paused, intervalMs, forced: [] }
  let leaderTimer = null;
  let isLeader = false;
  const LOCK_TTL = cfg.leaderTtlMs || 10_000;
  const LOCK_KEY = 'kb:sim:leader';

  const publish = (matchId, msg) => pubsub.publish(matchId, msg);
  const sampleIds = new Set();
  let sampleFans = [];

  async function ensureSampleFans() {
    const n = Math.max(0, Math.min(cfg.sampleFans || 0, SAMPLE_NAMES.length));
    for (let i = 0; i < n; i++) {
      if (store.split) {
        const f = await store.sampleFan(i + 1, SAMPLE_NAMES[i]);
        sampleIds.add(f.id); sampleFans.push({ ...f, skill: 0.45 + ((i * 37) % 40) / 100 });
        continue;
      }
      const email = `fan${i + 1}@sample.krikbuzz.invalid`;
      let u = await store.userByEmail(email);
      // A random password nobody knows: these accounts can never be signed in to.
      if (!u) u = await store.createUser({ email, name: SAMPLE_NAMES[i], passwordHash: await hashPassword(crypto.randomBytes(24).toString('hex')), role: 'fan' }).catch(() => store.userByEmail(email));
      if (u) { sampleIds.add(Number(u.id)); sampleFans.push({ id: Number(u.id), name: u.name, skill: 0.45 + ((i * 37) % 40) / 100 }); }
    }
  }

  // Sample fans react in the fan chat to the big moments of a watched match, at most one
  // line every 15 seconds per match, so the room is never silent but never spammed.
  const LINES = {
    six: ['What a hit from {bat}! That has gone miles', 'Six! {bowl} will not want to see that again', '{bat} is in the mood today'],
    four: ['Shot! {bat} finds the gap', 'Lovely timing from {bat}', 'Four more, {bat} is cruising'],
    wicket: ['Big wicket! {bowl} strikes', '{out} had to go there. Game on now', 'Could not believe {out} played that'],
    innings: ['{runs} on the board. Over to the chase', 'Innings break. Who is backing the chase?'],
  };
  const lastChat = new Map();
  async function sampleChat(m, ball) {
    if (!sampleFans.length || !(ai?.lively ? ai.lively(m.meta.id) : m.meta.id === 'demo')) return;
    const kind = ball.endOfInnings && !ball.endOfMatch ? 'innings' : ball.isWicket ? 'wicket' : ball.isSix ? 'six' : ball.isFour ? 'four' : null;
    if (!kind || Math.random() > 0.5 || Date.now() - (lastChat.get(m.meta.id) || 0) < 15_000) return;
    lastChat.set(m.meta.id, Date.now());
    const f = sampleFans[Math.floor(Math.random() * sampleFans.length)];
    const pool = LINES[kind];
    const text = pool[Math.floor(Math.random() * pool.length)]
      .replace('{bat}', ball.batter || 'the batter').replace('{bowl}', ball.bowler || 'the bowler')
      .replace('{out}', ball.dismissed || 'the batter').replace('{runs}', `${ball.score?.runs ?? ''}/${ball.score?.wickets ?? ''}`);
    const message = { matchId: m.meta.id, userId: f.id, name: f.name, text, ts: Date.now() };
    message.id = await store.insertChat({ ...message, userName: f.name });
    await publish(m.meta.id, { type: 'chat', matchId: m.meta.id, message });
  }

  /** Sample fans call the next over on matches someone is watching (and the main demo). */
  async function samplePicks(m) {
    if (!sampleFans.length || !(ai?.lively ? ai.lively(m.meta.id) : m.meta.id === 'demo')) return;
    if (m.state.status === 'complete') return;
    const next = nextPredictableOver(m.state);
    if (next.cycle !== m.state.cycle) return;
    if (await store.overStarted(m.meta.id, next.cycle, next.innings, next.over)) return;
    const inn = currentInnings(m.state);
    const rr = inn.legalBalls ? (inn.runs / inn.legalBalls) * 6 : 7.5;
    let made = 0;
    for (const f of sampleFans) {
      if (Math.random() > 0.7) continue; // not everyone plays every over
      // A sharper fan guesses near the run rate; others guess wider.
      const guess = rr + (Math.random() - 0.5) * 12 * (1.2 - f.skill);
      const bucket = guess <= 5 ? '0-5' : guess <= 10 ? '6-10' : '11+';
      if (await store.createPrediction({ matchId: m.meta.id, userId: f.id, cycle: next.cycle, innings: next.innings, over: next.over, bucket })) made++;
    }
    if (made) {
      const counts = await store.bucketCounts(m.meta.id, next.cycle, next.innings, next.over);
      await publish(m.meta.id, { type: 'poll', matchId: m.meta.id, cycle: next.cycle, innings: next.innings, over: next.over, counts });
    }
  }

  async function load(meta, restart = false) {
    const last = await store.lastBall(meta.id);
    const mark = !last && marks?.[meta.id];
    if (mark) {
      // The simulator's memory is new: carry on after every number fans may have seen. A match
      // is under 1,000 balls, so this clears the one that was cut short.
      const fresh = newMatchState(meta, mark.cycle + 1, meta.oversPerInnings);
      fresh.lastSeq = mark.seq + 1000;
      return fresh;
    }
    // New settings (say 5 overs became 20) start a fresh match rather than stretch a half-played
    // one. The mark stays on meta so a later reload (becoming leader) keeps the fresh match.
    if (restart && last && !last.endOfMatch) meta.freshFrom = last.cycle + 1;
    let state;
    if (!last) state = newMatchState(meta, 1, meta.oversPerInnings);
    else if (last.endOfMatch || (meta.freshFrom && last.cycle < meta.freshFrom)) state = newMatchState(meta, Math.max(last.cycle + 1, meta.freshFrom || 0), meta.oversPerInnings);
    else state = replay(meta, last.cycle, meta.oversPerInnings, await store.cycleBalls(meta.id, last.cycle));
    state.lastSeq = last ? last.seq : 0;
    return state;
  }

  // Balls of the match in progress (and the one before), kept by the leader so an innings
  // break or result does not read hundreds of rows back from the database.
  function remember(m, ball, first) {
    if (first) { m.memPrev = m.mem; m.mem = { cycle: ball.cycle, balls: [] }; }
    if (m.mem?.cycle === ball.cycle) m.mem.balls.push(ball);
  }
  async function ballsOf(m, cycle) {
    const hit = isLeader && [m.mem, m.memPrev].find((x) => x?.cycle === cycle);
    return hit ? [...hit.balls] : store.cycleBalls(m.meta.id, cycle);
  }

  let marks = null;
  let started = false; // true once the first marks are saved; before that they are saved together
  async function init() {
    await ensureSampleFans();
    if (store.split) marks = { ...(await store.simMarks()) };
    const fixtures = [...demoMatches(cfg.demoMatches), ...(cfg.featuredMatches ? featuredMatches() : [])];
    const changed = new Set();
    for (const f of fixtures) if (await store.upsertMatch({ ...f, config: { oversPerInnings: f.oversPerInnings || cfg.oversPerInnings, venue: f.venue } })) changed.add(f.id);
    const rows = new Map((await store.listMatches()).map((r) => [r.id, r]));
    // Fixture order, so the list always reads demo, d02, d03...
    for (const [index, { id }] of fixtures.entries()) {
      const row = rows.get(id);
      const conf = JSON.parse(row.config || '{}');
      const meta = { id: row.id, title: row.title, teamA: row.team_a, teamB: row.team_b, venue: conf.venue, oversPerInnings: conf.oversPerInnings || cfg.oversPerInnings };
      const state = await load(meta, changed.has(row.id));
      // Every match has its own random stream, clock and controls. The others run at
      // slightly different speeds so they never tick in step.
      const seed = cfg.simSeed && (index ? `${cfg.simSeed}:${id}` : cfg.simSeed);
      matches.set(row.id, {
        meta, state, index, rng: makeRng(seed), timer: null, paused: row.status === 'paused',
        intervalMs: index ? Math.round((cfg.otherBallMs || cfg.ballIntervalMs) * (0.9 + ((index * 7) % 10) / 50)) : cfg.ballIntervalMs, forced: [],
      });
      // Predictions left open by an old cycle (e.g. server restarted mid-match) are void.
      for (const p of await store.stalePredictions(row.id, state.cycle)) await store.settlePrediction(p.id, 0, null, 'void');
    }

    // Matches finished before results were kept still have their balls for two cycles.
    for (const m of matches.values()) {
      for (const c of [m.state.cycle - 2, m.state.cycle - 1]) await recordResult(m, c).catch(() => {});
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

  // With the simulator in memory a restart would empty the season tables, so each fixture
  // plays a couple of matches at once first. Only their scorecards and highlights are kept.
  async function backfill(m) {
    const n = store.split ? cfg.simBackfill : 0;
    for (let i = n; i > 0; i--) {
      const start = Date.now() - i * m.meta.oversPerInnings * 14 * m.intervalMs;
      let ball;
      for (let b = 0; !ball?.endOfMatch; b++) ball = produce(m, null, start + b * m.intervalMs);
      await recordResult(m, ball.cycle);
      await new Promise((r) => setImmediate(r)); // let requests in between matches
    }
    if (!n) return;
    const { cycle, lastSeq } = m.state;
    m.state = newMatchState(m.meta, cycle + 1, m.meta.oversPerInnings);
    m.state.lastSeq = lastSeq;
  }

  // A brand-new side match starts part-way through (some early, some mid-chase), so the
  // match list has something different to show from the first second.
  async function headStart(m) {
    if (!m.index || (store.split ? await store.lastBall(m.meta.id) : m.state.lastSeq)) return;
    const maxBalls = m.meta.oversPerInnings * 6;
    const balls = 3 + ((m.index * 17) % (maxBalls * 2 - 9));
    const now = Date.now();
    for (let i = balls; i > 0 && m.state.status !== 'complete'; i--) {
      const ball = produce(m, null, now - i * m.intervalMs);
      await store.insertBall(ball);
      const c = templateCommentary(ball);
      await store.setCommentary(m.meta.id, ball.seq, c, 'template');
      if (ball.endOfInnings) await summariseInnings(m, ball);
      if (ball.endOfMatch) await recordResult(m, ball.cycle).catch((e) => log.error('[results]', e.message));
    }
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
          for (const m of matches.values()) { m.state = await load(m.meta); await backfill(m); await headStart(m); schedule(m, Math.random() * m.intervalMs); }
          if (store.split) await store.saveMarks(Object.fromEntries([...matches].map(([id, m]) => [id, { cycle: m.state.cycle, seq: m.state.lastSeq }])));
          started = true;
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

  function schedule(m, delay = m.intervalMs) {
    clearTimeout(m.timer);
    if (!isLeader) return;
    m.timer = setTimeout(async () => {
      if (!m.paused) await bowl(m).catch((e) => log.error('[sim] ball failed', e));
      schedule(m);
    }, delay);
  }

  // ---------------- produce one ball ----------------
  function produce(m, forcedOutcome, ts = Date.now()) {
    if (m.state.status === 'complete') {
      const carry = m.state.lastSeq;
      m.state = newMatchState(m.meta, m.state.cycle + 1, m.meta.oversPerInnings);
      m.state.lastSeq = carry; // seq never resets: reconnecting fans can always use `since`
      if (store.split && isLeader && started) store.saveMarks({ [m.meta.id]: { cycle: m.state.cycle, seq: carry } }).catch((e) => log.error('[sim] marks', e.message));
      store.pruneBalls(m.meta.id, m.state.cycle - 2).catch((e) => log.error('[sim] prune', e.message));
    }
    const seq = m.state.lastSeq + 1;
    const fielders = TEAMS[currentInnings(m.state).bowling].players;
    const first = m.state.current === 1 && !currentInnings(m.state).overRuns.length;
    const outcome = forcedOutcome || m.forced.shift() || randomOutcome(m.state, m.rng, fielders);
    const ball = applyDelivery(m.state, outcome, { seq, ts });
    m.state.lastSeq = seq;
    remember(m, ball, first);
    ball.first = first || undefined;
    return ball;
  }

  async function bowl(m, forcedOutcome) {
    const ball = produce(m, forcedOutcome);
    await store.insertBall(ball);
    await publish(m.meta.id, ball);
    afterBall(m, ball).catch((e) => log.error('[sim] afterBall', e));
    return ball;
  }

  // Everything slow happens here, after the ball is already on the wire.
  async function afterBall(m, ball) {
    ai.commentator.enqueue(ball);
    if (ball.endOfMatch) await recordResult(m, ball.cycle).catch((e) => log.error('[results]', e.message));
    if (ball.endOfOver || ball.endOfInnings) await settleOver(m, ball);
    if (ball.endOfInnings) await summariseInnings(m, ball);
    sampleChat(m, ball).catch((e) => log.error('[sample chat]', e.message));
    const sides = [ball.battingTeam, ball.bowlingTeam].map((c) => TEAMS[c]);
    const names = sides.map((t) => t.name);
    if (push && (ball.first || ball.endOfMatch)) {
      const kind = ball.first ? 'start' : 'result';
      push.notify(m.meta.id, {
        title: ball.first ? `${names[0]} v ${names[1]}` : ball.result,
        body: ball.first ? `${m.meta.title}: the match has started, ${sides[0].short} batting` : `${m.meta.title}, ${names[0]} v ${names[1]}`,
        tag: `${kind}-${m.meta.id}-${ball.cycle}`,
        url: ball.first ? `/matches/${m.meta.id}` : `/results/${m.meta.id}/${ball.cycle}`,
      }, { kind, teams: names }).catch(() => {});
    }
    if (ball.isWicket && push) {
      push.notify(m.meta.id, {
        title: `WICKET! ${ball.dismissed}`,
        body: `${TEAMS[ball.battingTeam].short} ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs}) - ${ball.wicketKind}, ${ball.bowler}`,
        tag: `wicket-${ball.seq}`,
        url: `/matches/${m.meta.id}`,
      }, { kind: 'wicket', teams: names }).catch(() => {});
    }
  }

  // Save a finished match's compact scorecard for standings, player stats and records.
  async function recordResult(m, cycle) {
    if (cycle < 1 || await store.hasResult(m.meta.id, cycle)) return;
    const balls = await ballsOf(m, cycle);
    if (!balls.length || !balls[balls.length - 1].endOfMatch) return;
    const st = replay(m.meta, cycle, m.meta.oversPerInnings, balls);
    const record = resultRecord(m.meta, st);
    const { ts } = balls[balls.length - 1];
    await store.saveResult(m.meta.id, cycle, record, ts);
    await store.saveHighlights(m.meta.id, cycle, pickHighlights(balls, m.meta.oversPerInnings));
    if (season) season.rows = [...season.rows.filter((r) => r.matchId !== m.meta.id || (r.cycle >= cycle - 60 && r.cycle !== cycle)), { matchId: m.meta.id, cycle, ts, ...record }];
    await store.pruneResults(m.meta.id, cycle - 60);
    statsCache = null;
  }

  let statsCache = null;
  // Finished matches stay in memory: the leader adds each new one itself, other instances
  // read the table again every few minutes.
  let season = null;
  async function seasonRows() {
    if (!season || (!isLeader && Date.now() - season.at > 5 * 60_000)) season = { at: Date.now(), rows: await store.results(3000) };
    return season.rows;
  }
  async function stats() {
    if (statsCache && Date.now() - statsCache.at < 15000) return statsCache.data;
    // Season tables cover the league fixtures; the carousel's featured matches stand alone.
    const fixtures = [...matches.values()].map((m) => m.meta).filter((f) => !isFeatured(f.id));
    // Results played by the old made-up sides (before the real franchise names) stay out.
    const current = new Set(fixtures.flatMap((f) => [f.teamA, f.teamB]));
    const sameTeams = (r) => (r.innings || []).every((inn) => current.has(inn.batting));
    const data = buildStats({ fixtures, teams: TEAMS, results: (await seasonRows()).filter((r) => !isFeatured(r.matchId) && sameTeams(r)) });
    statsCache = { at: Date.now(), data };
    return data;
  }

  async function settleOver(m, ball) {
    const { matchId, cycle, innings, over } = ball;
    const runs = ball.overRuns;
    const preds = await store.openPredictionsForOver(matchId, cycle, innings, over);
    for (const p of preds) await store.settlePrediction(p.id, scorePrediction(p.bucket, runs), runs);
    if (ball.endOfInnings) await store.voidOpenAfter(matchId, cycle, innings, over);
    await publish(matchId, { type: 'over', matchId, cycle, innings, over, runs, bucket: bucketFor(runs), settled: preds.length });
    await publish(matchId, { type: 'leaderboard', matchId, leaderboard: await leaderboard(matchId) });
    if (!ball.endOfMatch) await samplePicks(m).catch((e) => log.error('[sample fans]', e.message));
  }

  async function summariseInnings(m, ball) {
    // Build the facts from storage (the cycle's balls), not from mutable live state.
    const balls = (await ballsOf(m, ball.cycle)).filter((b) => b.seq <= ball.seq);
    const st = replay(m.meta, ball.cycle, m.meta.oversPerInnings, balls);
    const facts = buildFacts(m.meta, scorecard(st), balls);
    const inn = facts.innings[ball.innings - 1];
    const summary = await ai.summarise(inn, ball.endOfMatch ? ball.result : null, { useAi: ai.useAi(ball.matchId) });
    const data = { ...summary, battingTeam: inn.battingTeam, score: inn.score, overs: inn.overs };
    await store.saveSummary(ball.matchId, ball.cycle, ball.innings, data);
    await publish(ball.matchId, { type: 'summary', matchId: ball.matchId, cycle: ball.cycle, innings: ball.innings, ...data });
  }

  async function leaderboard(matchId, limit = 20, cycle = null) {
    const rows = await store.leaderboard(matchId, limit, cycle);
    return rows.map((r, i) => ({ rank: i + 1, userId: Number(r.user_id), name: r.name, points: Number(r.points), predictions: Number(r.predictions), exact: Number(r.exact), ...(sampleIds.has(Number(r.user_id)) ? { sample: true } : {}) }));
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
      teams: [m.meta.teamA, m.meta.teamB].map((c) => ({ code: c, name: TEAMS[c].name, short: TEAMS[c].short, color: TEAMS[c].color, img: TEAMS[c].img })),
      status: m.paused ? 'paused' : 'live',
      cycle: m.state.cycle,
      oversPerInnings: m.meta.oversPerInnings,
      ballIntervalMs: m.intervalMs,
      lastSeq: m.state.lastSeq,
      result: card.result,
      score: { battingTeam: inn.battingTeam, runs: inn.runs, wickets: inn.wickets, overs: inn.overs, runRate: inn.runRate, target: inn.target },
      innings: card.innings.map((i) => ({ battingTeam: i.battingTeam, runs: i.runs, wickets: i.wickets, overs: i.overs, legalBalls: i.legalBalls })),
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
    const balls = await ballsOf(m, m.state.cycle);
    // Rebuild from storage so answers come from persisted data, not just memory.
    const st = balls.length ? replay(m.meta, m.state.cycle, m.meta.oversPerInnings, balls) : newMatchState(m.meta, m.state.cycle, m.meta.oversPerInnings);
    return buildFacts(m.meta, scorecard(st), balls);
  }

  /** Moments so far in the match being played. */
  async function highlights(id) {
    const m = get(id);
    const { cycle } = m.state;
    return { cycle, moments: pickHighlights(await ballsOf(m, cycle), m.meta.oversPerInnings) };
  }

  /** One finished match: its card and the moments worth replaying. */
  async function finished(id, cycle) {
    const m = get(id);
    const r = m && await store.result(id, cycle);
    if (!r || !r.innings.every((i) => TEAMS[i.batting])) return null;
    const moments = await store.highlights(id, cycle) || pickHighlights(await store.cycleBalls(id, cycle), r.oversPerInnings);
    const team = (c) => ({ code: c, name: TEAMS[c].name, short: TEAMS[c].short, color: TEAMS[c].color, img: TEAMS[c].img });
    return { ...r, teams: r.innings.map((i) => team(i.batting)), moments };
  }

  return {
    init,
    highlights,
    finished,
    get,
    list: () => [...matches.values()].map(matchInfo),
    snapshot,
    control,
    leaderboard,
    factsFor,
    stats,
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
