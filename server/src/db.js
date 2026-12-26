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
    // The moments worth replaying from a finished match (balls themselves are pruned).
    `CREATE TABLE IF NOT EXISTS highlights (
      match_id TEXT NOT NULL,
      cycle INTEGER NOT NULL,
      data TEXT NOT NULL,
      PRIMARY KEY (match_id, cycle)
    )`,
    // Friends leagues: a private table for people who have the code.
    `CREATE TABLE IF NOT EXISTS leagues (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_id BIGINT NOT NULL,
      created_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS league_members (
      code TEXT NOT NULL,
      user_id BIGINT NOT NULL,
      joined_at BIGINT NOT NULL,
      PRIMARY KEY (code, user_id)
    )`,
    `CREATE INDEX IF NOT EXISTS league_members_user_idx ON league_members (user_id)`,
    `CREATE INDEX IF NOT EXISTS predictions_user_idx ON predictions (user_id, created_at)`,
    // Only a hash of the reset token is kept, so reading this table opens no account.
    `CREATE TABLE IF NOT EXISTS password_resets (
      token_hash TEXT PRIMARY KEY,
      user_id BIGINT NOT NULL,
      expires_at BIGINT NOT NULL
    )`,
    // The 6-digit code that proves a new account owns its email. Only a hash is kept.
    `CREATE TABLE IF NOT EXISTS email_codes (
      user_id BIGINT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      expires_at BIGINT NOT NULL,
      tries INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS kv (
      k TEXT PRIMARY KEY,
      v TEXT NOT NULL
    )`,
  ];
};

// Columns added after the first release. Each runs once on an older database.
const COLUMNS = [
  ['users', 'google_sub', 'TEXT'],
  ['users', 'token_version', 'INTEGER NOT NULL DEFAULT 0'],
  ['users', 'prefs', 'TEXT'], // followed teams and alert choices, so they follow the account
  ['users', 'verify_pending', 'INTEGER NOT NULL DEFAULT 0'], // 1 until the emailed code is entered
  ['push_subscriptions', 'teams', 'TEXT'],
  ['push_subscriptions', 'kinds', 'TEXT'],
];
async function addColumns(db) {
  for (const [table, col, type] of COLUMNS) {
    if (db.dialect === 'pg') await db.run(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${col} ${type}`);
    else if (!(await db.all(`PRAGMA table_info(${table})`)).some((c) => c.name === col)) await db.run(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
  }
  await db.run(GOOGLE_INDEX);
}
const GOOGLE_INDEX = 'CREATE UNIQUE INDEX IF NOT EXISTS users_google_idx ON users (google_sub)';

const tableOf = (stmt) => /^CREATE TABLE IF NOT EXISTS (\w+)/.exec(stmt)?.[1] || / ON (\w+) \(/.exec(stmt)[1];
export const TABLES = [...new Set(SCHEMA(true).map(tableOf))];
/** The simulator's own tables. They stay in the server's memory when people's data has a real database. */
export const SIM_TABLES = ['matches', 'balls', 'summaries', 'results', 'highlights'];
export const USER_TABLES = TABLES.filter((t) => !SIM_TABLES.includes(t));
/**
 * Supabase serves the public schema over its own web API. Row level security with no
 * policies closes that door; this server connects as the tables' owner, so it is not affected.
 */
async function lockTables(db) {
  const open = await db.all(`SELECT relname FROM pg_class WHERE relnamespace = current_schema()::regnamespace AND relkind = 'r' AND NOT relrowsecurity AND pg_get_userbyid(relowner) = current_user`);
  for (const { relname } of open) if (TABLES.includes(relname)) await db.run(`ALTER TABLE ${relname} ENABLE ROW LEVEL SECURITY`);
}

/** The tables that hold people's data as one Postgres script: docs/supabase.sql. Safe to run more than once. */
export const schemaSql = () => [
  '-- Krikbuzz Live tables. Made from server/src/db.js by: npm run db:sql\n-- Paste into Supabase -> SQL Editor -> Run. Safe to run more than once.',
  ...SCHEMA(true).filter((s) => !SIM_TABLES.includes(tableOf(s))).map((s) => s.replace(/\n    /g, '\n')),
  ...COLUMNS.map(([t, c, type]) => `ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS ${c} ${type}`),
  GOOGLE_INDEX,
  '-- Closes the tables to Supabase\'s public web API. Only the app\'s server can read them.\n' + USER_TABLES.map((t) => `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`).join(';\n'),
].join(';\n\n').replace('more than once.;', 'more than once.') + ';\n';

export async function openDb(cfg) {
  const db = await (cfg.databaseUrl ? openPostgres(cfg.databaseUrl) : openSqlite(cfg.sqlitePath));
  for (const stmt of SCHEMA(db.dialect === 'pg')) if (!cfg.simInMemory || !SIM_TABLES.includes(tableOf(stmt))) await db.run(stmt);
  await addColumns(db);
  if (db.dialect === 'pg') await lockTables(db);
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
  // Always encrypted. The certificate is also checked where the provider uses a public one
  // (Neon), or when PG_SSL_CA holds the provider's certificate (Supabase: Database settings).
  const ca = process.env.PG_SSL_CA ? process.env.PG_SSL_CA.replace(/\\n/g, '\n') : undefined;
  const ssl = { rejectUnauthorized: !!ca || /\.neon\.tech(:|\/)/.test(url), ...(ca ? { ca } : {}) };
  const pool = new pg.Pool({
    connectionString: url.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, ''),
    max: Number(process.env.PG_POOL_MAX || 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
    ssl: local ? false : ssl,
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
