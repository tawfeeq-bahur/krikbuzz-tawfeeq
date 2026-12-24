// People's data in the main database, the simulator's in memory.
//
// Accounts, predictions, chat, leagues, alerts and settings are worth keeping. The simulated
// matches are not: they never stop, they can always be played again, and they would fill a
// free database. Its sample fans live in memory too, so their calls and chat are merged in here.
const SAMPLE_BASE = 9_000_000_000_000; // far above any real account id
const isSample = (id) => Number(id) >= SAMPLE_BASE;
const MARKS = 'sim_marks';

export function splitStore(main, sim) {
  // Which match number and ball number each fixture reached. Predictions refer to these, so
  // a restart must carry on after them and never use a number twice.
  let marks = null;
  let saving = null;
  let again = false;
  async function writeMarks() {
    if (saving) { again = true; return saving; }
    saving = (async () => {
      try { do { again = false; await main.kvSet(MARKS, JSON.stringify(marks)); } while (again); } finally { saving = null; }
    })();
    return saving;
  }

  return {
    ...main,
    split: true,
    sim,

    // ---- the simulator's own data
    upsertMatch: sim.upsertMatch, listMatches: sim.listMatches, getMatch: sim.getMatch, setMatchStatus: sim.setMatchStatus,
    insertBall: sim.insertBall, setCommentary: sim.setCommentary, ballsSince: sim.ballsSince, lastBall: sim.lastBall,
    recentBalls: sim.recentBalls, cycleBalls: sim.cycleBalls, overStarted: sim.overStarted,
    saveResult: sim.saveResult, hasResult: sim.hasResult, results: sim.results, pruneResults: sim.pruneResults, result: sim.result,
    saveHighlights: sim.saveHighlights, highlights: sim.highlights, saveSummary: sim.saveSummary, summaries: sim.summaries,
    async pruneBalls(matchId, beforeCycle) {
      await sim.pruneBalls(matchId, beforeCycle);
      await sim.pruneSamples(matchId, beforeCycle - 8);
    },

    async simMarks() {
      if (marks) return marks;
      marks = JSON.parse((await main.kvGet(MARKS)) || 'null') || await main.ballMarks();
      for (const r of await main.predictedCycles()) {
        const m = marks[r.match_id] || { cycle: 0, seq: 0 };
        marks[r.match_id] = { ...m, cycle: Math.max(m.cycle, Number(r.cycle)) };
      }
      return marks;
    },
    /** `entries`: { matchId: { cycle, seq } } of matches that have just started. */
    async saveMarks(entries) { Object.assign(marks ||= {}, entries); await writeMarks(); },

    // ---- sample fans
    async sampleFan(i, name) {
      const id = SAMPLE_BASE + i;
      await sim.db.run('INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', [id, `fan${i}@sample.krikbuzz.invalid`, name, '', 'fan', Date.now()]);
      return { id, name };
    },
    createPrediction: (p) => (isSample(p.userId) ? sim : main).createPrediction(p),
    async openPredictionsForOver(...a) {
      const [real, samples] = await Promise.all([main.openPredictionsForOver(...a), sim.openPredictionsForOver(...a)]);
      return [...real, ...samples.map((p) => ({ ...p, id: `s${p.id}` }))];
    },
    settlePrediction: (id, ...a) => (typeof id === 'string' && id[0] === 's' ? sim.settlePrediction(Number(id.slice(1)), ...a) : main.settlePrediction(id, ...a)),
    async voidOpenAfter(...a) { await Promise.all([main.voidOpenAfter(...a), sim.voidOpenAfter(...a)]); },
    async bucketCounts(...a) {
      const [real, samples] = await Promise.all([main.bucketCounts(...a), sim.bucketCounts(...a)]);
      return Object.fromEntries(Object.keys(real).map((k) => [k, real[k] + samples[k]]));
    },
    async leaderboard(matchId, limit = 20, cycle = null) {
      const both = await Promise.all([main.leaderboard(matchId, limit, cycle), sim.leaderboard(matchId, limit, cycle)]);
      return both.flat().sort((a, b) => b.points - a.points || b.exact - a.exact || a.first_at - b.first_at).slice(0, limit);
    },
    async userRank(matchId, userId, cycle = null) {
      const me = await main.userRank(matchId, userId, cycle);
      return me && { ...me, rank: me.rank + await sim.playersAbove(matchId, me.points, cycle) };
    },
    countPlayers: async (matchId) => (await main.countPlayers(matchId)) + (await sim.countPlayers(matchId)),
    // Chat ids from the two places must not clash: fans' apps use them to spot repeats.
    insertChat: async (m) => (isSample(m.userId) ? SAMPLE_BASE + await sim.insertChat(m) : main.insertChat(m)),
    async recentChat(matchId, limit = 50) {
      const [real, samples] = await Promise.all([main.recentChat(matchId, limit), sim.recentChat(matchId, limit)]);
      return [...real, ...samples.map((m) => ({ ...m, id: SAMPLE_BASE + m.id }))].sort((a, b) => a.ts - b.ts).slice(-limit);
    },
  };
}
