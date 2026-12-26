-- Krikbuzz Live tables. Made from server/src/db.js by: npm run db:sql
-- Paste into Supabase -> SQL Editor -> Run. Safe to run more than once.

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'fan',
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS predictions (
  id BIGSERIAL PRIMARY KEY,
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
);

CREATE INDEX IF NOT EXISTS predictions_over_idx ON predictions (match_id, cycle, innings, over_no);

CREATE TABLE IF NOT EXISTS chat_messages (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL,
  user_id BIGINT NOT NULL,
  user_name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS chat_match_idx ON chat_messages (match_id, id);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id BIGINT,
  match_id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS real_picks (
  match_id TEXT NOT NULL,
  user_id BIGINT NOT NULL,
  team TEXT NOT NULL,
  early INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open',
  points INTEGER,
  label TEXT,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (match_id, user_id)
);

CREATE TABLE IF NOT EXISTS leagues (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner_id BIGINT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS league_members (
  code TEXT NOT NULL,
  user_id BIGINT NOT NULL,
  joined_at BIGINT NOT NULL,
  PRIMARY KEY (code, user_id)
);

CREATE INDEX IF NOT EXISTS league_members_user_idx ON league_members (user_id);

CREATE INDEX IF NOT EXISTS predictions_user_idx ON predictions (user_id, created_at);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_codes (
  user_id BIGINT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS kv (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT;

ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

ALTER TABLE users ADD COLUMN IF NOT EXISTS prefs TEXT;

ALTER TABLE users ADD COLUMN IF NOT EXISTS verify_pending INTEGER NOT NULL DEFAULT 0;

ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS teams TEXT;

ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS kinds TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS users_google_idx ON users (google_sub);

-- Closes the tables to Supabase's public web API. Only the app's server can read them.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE real_picks ENABLE ROW LEVEL SECURITY;
ALTER TABLE leagues ENABLE ROW LEVEL SECURITY;
ALTER TABLE league_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_resets ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE kv ENABLE ROW LEVEL SECURITY;
