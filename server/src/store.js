// Domain queries. Everything that touches SQL lives here.
export function createStore(db) {
  const parsePush = (s) => ({ endpoint: s.endpoint, matchId: s.match_id, data: s.data, teams: s.teams ? JSON.parse(s.teams) : [], kinds: s.kinds ? JSON.parse(s.kinds) : null });
  const parseBall = (r) => {
    const b = JSON.parse(r.data);
    b.seq = Number(r.seq);
    if (r.commentary) { b.commentary = r.commentary; b.commentarySource = r.commentary_source; }
    return b;
  };

  return {
    db,
    // ---- users
    async createUser({ email, name, passwordHash, role = 'fan' }) {
      const r = await db.get(
        'INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
        [email, name, passwordHash, role, Date.now()],
      );
      return this.userById(r.id);
    },
    userByEmail: (email) => db.get('SELECT * FROM users WHERE email = ?', [email]),
    userById: (id) => db.get('SELECT * FROM users WHERE id = ?', [id]),
    setRole: (id, role) => db.run('UPDATE users SET role = ? WHERE id = ?', [role, id]),
    setPassword: (id, hash) => db.run('UPDATE users SET password_hash = ? WHERE id = ?', [hash, id]),
    userByGoogle: (sub) => db.get('SELECT * FROM users WHERE google_sub = ?', [sub]),
    setGoogle: (id, sub) => db.run('UPDATE users SET google_sub = ? WHERE id = ?', [sub, id]),
    setPrefs: (id, prefs) => db.run('UPDATE users SET prefs = ? WHERE id = ?', [JSON.stringify(prefs), id]),
    /** Every token signed before this stops working. */
    endSessions: (id) => db.run('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [id]),
    /** A simulator guest becomes a full account and keeps the points already earned. */
    async upgradeGuest(id, { email, name, passwordHash, googleSub = null }) {
      await db.run('UPDATE users SET email = ?, name = ?, password_hash = ?, google_sub = ? WHERE id = ?', [email, name, passwordHash, googleSub, id]);
      return this.userById(id);
    },
    async saveReset(tokenHash, userId, expiresAt) {
      await db.run('DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?', [userId, Date.now()]);
      await db.run('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [tokenHash, userId, expiresAt]);
    },
    /** Uses the token up in the same statement, so it can never work twice. */
    async takeReset(tokenHash) {
      const r = await db.get('DELETE FROM password_resets WHERE token_hash = ? RETURNING user_id, expires_at', [tokenHash]);
      return r && Number(r.expires_at) > Date.now() ? Number(r.user_id) : null;
    },

    setVerifyPending: (id, on) => db.run('UPDATE users SET verify_pending = ? WHERE id = ?', [on ? 1 : 0, id]),
    async saveCode(userId, codeHash, expiresAt) {
      await db.run('DELETE FROM email_codes WHERE user_id = ?', [userId]);
      await db.run('INSERT INTO email_codes (user_id, code_hash, expires_at, tries) VALUES (?, ?, ?, 0)', [userId, codeHash, expiresAt]);
    },
    /** 'ok' uses the code up; a wrong guess counts, and five wrong guesses end the code. */
    async checkCode(userId, codeHash) {
      const r = await db.get('SELECT code_hash, expires_at, tries FROM email_codes WHERE user_id = ?', [userId]);
      if (!r || Number(r.expires_at) < Date.now() || Number(r.tries) >= 5) return 'expired';
      if (r.code_hash !== codeHash) { await db.run('UPDATE email_codes SET tries = tries + 1 WHERE user_id = ?', [userId]); return Number(r.tries) + 1 >= 5 ? 'expired' : 'wrong'; }
      await db.run('DELETE FROM email_codes WHERE user_id = ?', [userId]);
      await db.run('UPDATE users SET verify_pending = 0 WHERE id = ?', [userId]);
      return 'ok';
    },

    // ---- friends leagues
    async createLeague({ code, name, ownerId }) {
      const r = await db.run('INSERT INTO leagues (code, name, owner_id, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', [code, name, ownerId, Date.now()]);
      return r.changes > 0;
    },
    league: (code) => db.get('SELECT l.*, u.name AS owner_name, (SELECT COUNT(*) FROM league_members m WHERE m.code = l.code) AS members FROM leagues l JOIN users u ON u.id = l.owner_id WHERE l.code = ?', [code]),
    userLeagues: (userId) => db.all('SELECT l.*, u.name AS owner_name, (SELECT COUNT(*) FROM league_members x WHERE x.code = l.code) AS members FROM league_members m JOIN leagues l ON l.code = m.code JOIN users u ON u.id = l.owner_id WHERE m.user_id = ? ORDER BY m.joined_at DESC', [userId]),
    joinLeague: (code, userId) => db.run('INSERT INTO league_members (code, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', [code, userId, Date.now()]),
    leaveLeague: (code, userId) => db.run('DELETE FROM league_members WHERE code = ? AND user_id = ?', [code, userId]),
    inLeague: async (code, userId) => !!(await db.get('SELECT 1 AS x FROM league_members WHERE code = ? AND user_id = ?', [code, userId])),
    async deleteLeague(code) {
      await db.run('DELETE FROM league_members WHERE code = ?', [code]);
      await db.run('DELETE FROM leagues WHERE code = ?', [code]);
    },
    /** Over calls in every simulator match plus winner picks, counted from the day the league began. */
    leagueTable: (code, since) => db.all(
      `SELECT m.user_id, u.name, COALESCE(p.points, 0) + COALESCE(r.points, 0) AS points,
              COALESCE(p.n, 0) + COALESCE(r.n, 0) AS calls, COALESCE(p.hit, 0) + COALESCE(r.hit, 0) AS hits
         FROM league_members m JOIN users u ON u.id = m.user_id
         LEFT JOIN (SELECT user_id, SUM(points) AS points, COUNT(*) AS n, SUM(CASE WHEN points = 10 THEN 1 ELSE 0 END) AS hit FROM predictions WHERE created_at >= ? AND user_id IN (SELECT user_id FROM league_members WHERE code = ?) GROUP BY user_id) p ON p.user_id = m.user_id
         LEFT JOIN (SELECT user_id, SUM(points) AS points, COUNT(*) AS n, SUM(CASE WHEN status = 'won' THEN 1 ELSE 0 END) AS hit FROM real_picks WHERE created_at >= ? AND user_id IN (SELECT user_id FROM league_members WHERE code = ?) GROUP BY user_id) r ON r.user_id = m.user_id
        WHERE m.code = ? ORDER BY points DESC, hits DESC, calls ASC, m.joined_at ASC`, [since, code, since, code, code]),

    // ---- matches
    async upsertMatch(m) {
      // Returns true when an existing fixture's settings changed (e.g. longer overs).
      // Returns true too when the fixture's teams changed (the made-up sides became real ones).
      const existing = await db.get('SELECT id, title, team_a, team_b, config FROM matches WHERE id = ?', [m.id]);
      if (existing) {
        const next = JSON.stringify(m.config || {});
        if (existing.config === next && existing.team_a === m.teamA && existing.team_b === m.teamB && existing.title === m.title) return false;
        await db.run('UPDATE matches SET title = ?, team_a = ?, team_b = ?, config = ? WHERE id = ?', [m.title, m.teamA, m.teamB, next, m.id]);
        return existing.config !== next || existing.team_a !== m.teamA || existing.team_b !== m.teamB;
      }
      await db.run(
        'INSERT INTO matches (id, title, team_a, team_b, config, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [m.id, m.title, m.teamA, m.teamB, JSON.stringify(m.config || {}), 'live', Date.now()],
      );
      return false;
    },
    listMatches: () => db.all('SELECT * FROM matches ORDER BY created_at'),
    getMatch: (id) => db.get('SELECT * FROM matches WHERE id = ?', [id]),
    setMatchStatus: (id, status) => db.run('UPDATE matches SET status = ? WHERE id = ?', [status, id]),

    // ---- balls
    async insertBall(b) {
      await db.run(
        'INSERT INTO balls (match_id, seq, cycle, innings, over_no, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [b.matchId, b.seq, b.cycle, b.innings, b.over, JSON.stringify(b), b.ts],
      );
    },
    // The simulator never stops, so only the last few matches of each fixture are kept:
    // 24 of them would otherwise fill a free database in about a day.
    async pruneBalls(matchId, beforeCycle) {
      await db.run('DELETE FROM balls WHERE match_id = ? AND cycle < ?', [matchId, beforeCycle]);
      await db.run('DELETE FROM summaries WHERE match_id = ? AND cycle < ?', [matchId, beforeCycle]);
    },
    setCommentary: (matchId, seq, text, source) =>
      db.run('UPDATE balls SET commentary = ?, commentary_source = ? WHERE match_id = ? AND seq = ?', [text, source, matchId, seq]),
    async ballsSince(matchId, since, limit = 5000) {
      const rows = await db.all('SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq LIMIT ?', [matchId, since, limit]);
      return rows.map(parseBall);
    },
    async lastBall(matchId) {
      const r = await db.get('SELECT * FROM balls WHERE match_id = ? ORDER BY seq DESC LIMIT 1', [matchId]);
      return r ? parseBall(r) : null;
    },
    async recentBalls(matchId, limit) {
      const rows = await db.all('SELECT * FROM balls WHERE match_id = ? ORDER BY seq DESC LIMIT ?', [matchId, limit]);
      return rows.map(parseBall).reverse();
    },
    async cycleBalls(matchId, cycle) {
      const rows = await db.all('SELECT * FROM balls WHERE match_id = ? AND cycle = ? ORDER BY seq', [matchId, cycle]);
      return rows.map(parseBall);
    },
    async overStarted(matchId, cycle, innings, over) {
      return !!(await db.get('SELECT 1 AS x FROM balls WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no = ? LIMIT 1', [matchId, cycle, innings, over]));
    },

    // ---- predictions
    async createPrediction(p) {
      const r = await db.run(
        `INSERT INTO predictions (match_id, user_id, cycle, innings, over_no, bucket, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?) ON CONFLICT DO NOTHING`,
        [p.matchId, p.userId, p.cycle, p.innings, p.over, p.bucket, Date.now()],
      );
      return r.changes > 0;
    },
    openPredictionsForOver: (matchId, cycle, innings, over) =>
      db.all("SELECT * FROM predictions WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no = ? AND status = 'open'", [matchId, cycle, innings, over]),
    stalePredictions: (matchId, cycle) =>
      db.all("SELECT * FROM predictions WHERE match_id = ? AND cycle < ? AND status = 'open'", [matchId, cycle]),
    settlePrediction: (id, points, actualRuns, status = 'scored') =>
      db.run('UPDATE predictions SET points = ?, actual_runs = ?, status = ? WHERE id = ?', [points, actualRuns, status, id]),
    async bucketCounts(matchId, cycle, innings, over) {
      const rows = await db.all('SELECT bucket, COUNT(*) AS n FROM predictions WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no = ? GROUP BY bucket', [matchId, cycle, innings, over]);
      const out = { '0-5': 0, '6-10': 0, '11+': 0 };
      for (const r of rows) out[r.bucket] = Number(r.n);
      return out;
    },
    voidOpenAfter: (matchId, cycle, innings, over) =>
      db.run("UPDATE predictions SET status = 'void', points = 0 WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no > ? AND status = 'open'", [matchId, cycle, innings, over]),
    userPredictions: (matchId, userId, limit = 30) =>
      db.all('SELECT * FROM predictions WHERE match_id = ? AND user_id = ? ORDER BY id DESC LIMIT ?', [matchId, userId, limit]),
    // cycle = null: all-time ("season"); a number: just that match.
    leaderboard: (matchId, limit = 20, cycle = null) =>
      db.all(
        `SELECT p.user_id, u.name, COALESCE(SUM(p.points), 0) AS points,
                COUNT(*) AS predictions,
                SUM(CASE WHEN p.points = 10 THEN 1 ELSE 0 END) AS exact, MIN(p.created_at) AS first_at
           FROM predictions p JOIN users u ON u.id = p.user_id
          WHERE p.match_id = ?${cycle === null ? '' : ' AND p.cycle = ?'}
          GROUP BY p.user_id, u.name
          ORDER BY points DESC, exact DESC, MIN(p.created_at) ASC
          LIMIT ?`,
        cycle === null ? [matchId, limit] : [matchId, cycle, limit],
      ),
    async userRank(matchId, userId, cycle = null) {
      const c = cycle === null ? '' : ' AND cycle = ?';
      const args = (...a) => (cycle === null ? a : [...a.slice(0, 1), cycle, ...a.slice(1)]);
      const me = await db.get(`SELECT COALESCE(SUM(points), 0) AS points, COUNT(*) AS predictions FROM predictions WHERE match_id = ?${c} AND user_id = ?`, args(matchId, userId));
      if (!me || !Number(me.predictions)) return null;
      return { rank: await this.playersAbove(matchId, Number(me.points), cycle, userId) + 1, points: Number(me.points), predictions: Number(me.predictions) };
    },
    // `except`: the fan being ranked, whose own points may rise between the two queries.
    async playersAbove(matchId, points, cycle = null, except = 0) {
      const r = await db.get(
        `SELECT COUNT(*) AS n FROM (SELECT user_id, COALESCE(SUM(points), 0) AS pts FROM predictions WHERE match_id = ?${cycle === null ? '' : ' AND cycle = ?'} AND user_id <> ? GROUP BY user_id) t WHERE t.pts > ?`,
        cycle === null ? [matchId, except, points] : [matchId, cycle, except, points],
      );
      return Number(r.n);
    },
    // ---- used by split-store.js
    predictedCycles: () => db.all('SELECT match_id, MAX(cycle) AS cycle FROM predictions GROUP BY match_id'),
    /** Where each fixture stood in a database that used to hold the simulator's balls too. */
    async ballMarks() {
      const there = await db.get(db.dialect === 'pg' ? "SELECT 1 AS x WHERE to_regclass('balls') IS NOT NULL" : "SELECT 1 AS x FROM sqlite_master WHERE name = 'balls'");
      if (!there) return {};
      const rows = await db.all('SELECT match_id, MAX(cycle) AS cycle, MAX(seq) AS seq FROM balls GROUP BY match_id');
      return Object.fromEntries(rows.map((r) => [r.match_id, { cycle: Number(r.cycle), seq: Number(r.seq) }]));
    },
    async pruneSamples(matchId, beforeCycle) {
      await db.run('DELETE FROM predictions WHERE match_id = ? AND cycle < ?', [matchId, beforeCycle]);
      await db.run('DELETE FROM chat_messages WHERE id < (SELECT MAX(id) FROM chat_messages) - 2000');
    },
    countPlayers: async (matchId) => Number((await db.get('SELECT COUNT(DISTINCT user_id) AS n FROM predictions WHERE match_id = ?', [matchId]))?.n || 0),
    allUserPredictions: (matchId, userId) =>
      db.all('SELECT * FROM predictions WHERE match_id = ? AND user_id = ? ORDER BY id ASC', [matchId, userId]),
    userChatCount: async (matchId, userId) => Number((await db.get('SELECT COUNT(*) AS n FROM chat_messages WHERE match_id = ? AND user_id = ?', [matchId, userId]))?.n || 0),

    // ---- chat
    async insertChat(m) {
      const r = await db.get(
        'INSERT INTO chat_messages (match_id, user_id, user_name, text, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
        [m.matchId, m.userId, m.userName, m.text, m.ts],
      );
      return Number(r.id);
    },
    async recentChat(matchId, limit = 50) {
      const rows = await db.all('SELECT * FROM chat_messages WHERE match_id = ? ORDER BY id DESC LIMIT ?', [matchId, limit]);
      return rows.reverse().map((r) => ({ id: Number(r.id), matchId: r.match_id, userId: Number(r.user_id), name: r.user_name, text: r.text, ts: Number(r.created_at) }));
    },

    // ---- winner picks on real matches
    async upsertPick({ matchId, userId, team, early, label }) {
      await db.run(
        `INSERT INTO real_picks (match_id, user_id, team, early, label, created_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (match_id, user_id) DO UPDATE SET team = excluded.team, early = excluded.early, created_at = excluded.created_at`,
        [matchId, userId, team, early ? 1 : 0, label, Date.now()],
      );
    },
    pickCounts: (matchId) => db.all('SELECT team, COUNT(*) AS n FROM real_picks WHERE match_id = ? GROUP BY team', [matchId]),
    userPick: (matchId, userId) => db.get('SELECT * FROM real_picks WHERE match_id = ? AND user_id = ?', [matchId, userId]),
    userPicks: (userId) => db.all('SELECT * FROM real_picks WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', [userId]),
    openPickMatches: () => db.all("SELECT DISTINCT match_id FROM real_picks WHERE status = 'open'"),
    async settlePicks(matchId, winner) {
      // 10 points for a pick made before the start, 5 for one made while it was live.
      if (!winner) return db.run("UPDATE real_picks SET status = 'void', points = 0 WHERE match_id = ? AND status = 'open'", [matchId]);
      await db.run("UPDATE real_picks SET status = 'won', points = CASE WHEN early = 1 THEN 10 ELSE 5 END WHERE match_id = ? AND status = 'open' AND team = ?", [matchId, winner]);
      await db.run("UPDATE real_picks SET status = 'lost', points = 0 WHERE match_id = ? AND status = 'open'", [matchId]);
    },
    pickBoard: (limit = 20) => db.all(
      `SELECT p.user_id, u.name, SUM(COALESCE(p.points, 0)) AS points, COUNT(*) AS picks, SUM(CASE WHEN p.status = 'won' THEN 1 ELSE 0 END) AS won
       FROM real_picks p JOIN users u ON u.id = p.user_id GROUP BY p.user_id, u.name ORDER BY points DESC, won DESC, picks ASC LIMIT ?`, [limit]),

    // ---- innings summaries (G2)
    saveResult: (matchId, cycle, data, ts = Date.now()) =>
      db.run('INSERT INTO results (match_id, cycle, data, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', [matchId, cycle, JSON.stringify(data), ts]),
    async hasResult(matchId, cycle) {
      return !!(await db.get('SELECT 1 AS x FROM results WHERE match_id = ? AND cycle = ?', [matchId, cycle]));
    },
    async results(limit = 2000) {
      const rows = await db.all('SELECT * FROM results ORDER BY created_at DESC LIMIT ?', [limit]);
      return rows.map((r) => ({ matchId: r.match_id, cycle: r.cycle, ts: Number(r.created_at), ...JSON.parse(r.data) }));
    },
    // Keep the last 60 matches of each fixture: about 1,400 small rows across 24 fixtures.
    async pruneResults(matchId, beforeCycle) {
      await db.run('DELETE FROM results WHERE match_id = ? AND cycle < ?', [matchId, beforeCycle]);
      await db.run('DELETE FROM highlights WHERE match_id = ? AND cycle < ?', [matchId, beforeCycle]);
    },
    async result(matchId, cycle) {
      const r = await db.get('SELECT * FROM results WHERE match_id = ? AND cycle = ?', [matchId, cycle]);
      return r ? { matchId: r.match_id, cycle: r.cycle, ts: Number(r.created_at), ...JSON.parse(r.data) } : null;
    },
    saveHighlights: (matchId, cycle, data) => db.run('INSERT INTO highlights (match_id, cycle, data) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', [matchId, cycle, JSON.stringify(data)]),
    async highlights(matchId, cycle) {
      const r = await db.get('SELECT data FROM highlights WHERE match_id = ? AND cycle = ?', [matchId, cycle]);
      return r ? JSON.parse(r.data) : null;
    },
    saveSummary: (matchId, cycle, innings, data) =>
      db.run('INSERT INTO summaries (match_id, cycle, innings, data, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', [matchId, cycle, innings, JSON.stringify(data), Date.now()]),
    async summaries(matchId, cycle) {
      const rows = await db.all('SELECT * FROM summaries WHERE match_id = ? AND cycle >= ? ORDER BY cycle, innings', [matchId, cycle - 1]);
      return rows.map((r) => ({ cycle: r.cycle, innings: r.innings, ...JSON.parse(r.data) }));
    },

    // ---- push subscriptions (bonus)
    savePush: (endpoint, userId, matchId, data) =>
      db.run(
        `INSERT INTO push_subscriptions (endpoint, user_id, match_id, data, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, match_id = excluded.match_id, data = excluded.data`,
        [endpoint, userId, matchId, JSON.stringify(data), Date.now()],
      ),
    deletePush: (endpoint) => db.run('DELETE FROM push_subscriptions WHERE endpoint = ?', [endpoint]),
    setPushTeams: (endpoint, teams, kinds) => db.run('UPDATE push_subscriptions SET teams = ?, kinds = ? WHERE endpoint = ?', [teams.length ? JSON.stringify(teams) : null, JSON.stringify(kinds), endpoint]),
    async pushFor(matchId) {
      return (await db.all('SELECT * FROM push_subscriptions WHERE match_id = ? OR teams IS NOT NULL', [matchId])).map(parsePush);
    },

    // ---- kv
    async kvGet(k) { const r = await db.get('SELECT v FROM kv WHERE k = ?', [k]); return r ? r.v : null; },
    async kvGetOrCreate(k, make) {
      await db.run('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO NOTHING', [k, make()]);
      return this.kvGet(k);
    },
    kvSet: (k, v) => db.run('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', [k, v]),
  };
}
