// Tiny async storage layer with two drivers:
//  - SQLite (node:sqlite, zero native deps) - default, great for a single box / local dev / tests
//  - Postgres (pg) - set DATABASE_URL, needed when running several instances (G1)
// Queries are written once with `?` placeholders and translated for Postgres.
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = (pg) => {
  const id = pg ? 'BIGSERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  return [
    `CREATE TABLE IF NOT EXISTS users (
      id ${id},
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan',
      created_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      team_a TEXT NOT NULL,
      team_b TEXT NOT NULL,
      config TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'live',
      created_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS balls (
      match_id TEXT NOT NULL,
      seq BIGINT NOT NULL,
      cycle INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      over_no INTEGER NOT NULL,
      data TEXT NOT NULL,
      commentary TEXT,
      commentary_source TEXT,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (match_id, seq)
    )`,
    `CREATE INDEX IF NOT EXISTS balls_over_idx ON balls (match_id, cycle, innings, over_no)`,
    `CREATE TABLE IF NOT EXISTS predictions (
      id ${id},
      match_id TEXT NOT NULL,
      user_id BIGINT NOT NULL,
      cycle INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      over_no INTEGER NOT NULL,
      bucket TEXT NOT NULL,
      points INTEGER,
      status TEXT NOT NULL DEFAULT 'open',
      actual_runs INTEGER,
      created_at BIGINT NOT NULL,
      UNIQUE (match_id, user_id, cycle, innings, over_no)
    )`,
    `CREATE INDEX IF NOT EXISTS predictions_over_idx ON predictions (match_id, cycle, innings, over_no)`,
    `CREATE TABLE IF NOT EXISTS chat_messages (
      id ${id},
      match_id TEXT NOT NULL,
      user_id BIGINT NOT NULL,
      user_name TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS chat_match_idx ON chat_messages (match_id, id)`,
    `CREATE TABLE IF NOT EXISTS summaries (
      match_id TEXT NOT NULL,
      cycle INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      data TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (match_id, cycle, innings)
    )`,
    `CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      user_id BIGINT,
      match_id TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS real_picks (
      match_id TEXT NOT NULL,
      user_id BIGINT NOT NULL,
      team TEXT NOT NULL,
      early INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'open',
      points INTEGER,
      label TEXT,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (match_id, user_id)
    )`,
    // One row per finished simulator match: the compact scorecard behind standings,
    // player stats and records. Balls are pruned after two matches; these stay longer.
    `CREATE TABLE IF NOT EXISTS results (
      match_id TEXT NOT NULL,
      cycle INTEGER NOT NULL,
      data TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (match_id, cycle)
    )`,
    `CREATE TABLE IF NOT EXISTS kv (
      k TEXT PRIMARY KEY,
      v TEXT NOT NULL
    )`,
  ];
};

export async function openDb(cfg) {
  const db = await (cfg.databaseUrl ? openPostgres(cfg.databaseUrl) : openSqlite(cfg.sqlitePath));
  for (const stmt of SCHEMA(db.dialect === 'pg')) await db.run(stmt);
  return db;
}

function openSqlite(file) {
  // Imported lazily so Postgres deployments never touch the experimental module.
  return import('node:sqlite').then(({ DatabaseSync }) => {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    const conn = new DatabaseSync(file);
    if (file !== ':memory:') {
      conn.exec('PRAGMA journal_mode = WAL');
      conn.exec('PRAGMA busy_timeout = 5000');
    }
    conn.exec('PRAGMA synchronous = NORMAL');
    const cache = new Map();
    const prep = (sql) => {
      let s = cache.get(sql);
      if (!s) { s = conn.prepare(sql); cache.set(sql, s); }
      return s;
    };
    const norm = (params) => params.map((p) => (typeof p === 'boolean' ? (p ? 1 : 0) : p === undefined ? null : p));
    return {
      dialect: 'sqlite',
      async all(sql, params = []) { return prep(sql).all(...norm(params)); },
      async get(sql, params = []) { return prep(sql).get(...norm(params)) ?? null; },
      async run(sql, params = []) {
        const r = prep(sql).run(...norm(params));
        return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
      },
      async close() { conn.close(); },
    };
  });
}

async function openPostgres(url) {
  const pg = (await import('pg')).default;
  pg.types.setTypeParser(20, (v) => Number(v)); // int8 -> number
  pg.types.setTypeParser(1700, (v) => Number(v)); // numeric -> number
  // Works with any Postgres: Render, Neon, or Supabase (use Supabase's pooler URL - it is
  // IPv4-reachable; every query here is a single statement, so the transaction pooler on
  // :6543 is fine too). Keep the pool small: free Postgres plans cap connections.
  const local = /@(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url) || /sslmode=disable/.test(url);
  const pool = new pg.Pool({
    connectionString: url.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, ''),
    max: Number(process.env.PG_POOL_MAX || 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
    ssl: local ? false : { rejectUnauthorized: false },
  });
  pool.on('error', (e) => console.warn('[db] idle client error:', e.message)); // never crash on a dropped pooler connection
  const tr = (sql) => { let i = 0; return sql.replace(/\?/g, () => `$${++i}`); };
  return {
    dialect: 'pg',
    async all(sql, params = []) { return (await pool.query(tr(sql), params)).rows; },
    async get(sql, params = []) { return (await pool.query(tr(sql), params)).rows[0] ?? null; },
    async run(sql, params = []) {
      const r = await pool.query(tr(sql), params);
      return { changes: r.rowCount, lastId: r.rows?.[0]?.id };
    },
    async close() { await pool.end(); },
  };
}
