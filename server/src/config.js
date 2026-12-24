// Central configuration. Every value can be overridden with an environment variable.
import crypto from 'node:crypto';

export const randomSecret = () => crypto.randomBytes(32).toString('hex');

const env = process.env;
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));
const bool = (v, d) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

export function loadConfig(overrides = {}) {
  const cfg = {
    port: num(env.PORT, 8080),
    // SQLite file path (default) or a Postgres URL in DATABASE_URL.
    databaseUrl: env.DATABASE_URL || '',
    sqlitePath: env.SQLITE_PATH || './data/krikbuzz.db',
    // Optional Redis for cross-instance fan-out (G1).
    redisUrl: env.REDIS_URL || '',
    jwtSecret: env.JWT_SECRET || '',
    jwtTtl: env.JWT_TTL || '7d',
    // Admin bootstrap: this account is created / promoted at boot.
    adminEmail: (env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
    adminPassword: env.ADMIN_PASSWORD || 'admin12345',
    // In production the admin is never created with a password published in this repo.
    production: env.NODE_ENV === 'production' || !!env.RENDER,
    // The site's own address, used in reset emails and link previews. Render sets it.
    publicUrl: (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || '').replace(/\/$/, ''),
    // Reverse proxies in front of the app that add to X-Forwarded-For. Behind Render the
    // visitor's address comes from Cloudflare's own header instead.
    trustProxy: num(env.TRUST_PROXY, 0),
    behindCloudflare: bool(env.BEHIND_CLOUDFLARE, !!env.RENDER),
    socketsPerIp: num(env.SOCKETS_PER_IP, 300),
    // "Continue with Google": the OAuth client id. Empty hides the button.
    googleClientId: env.GOOGLE_CLIENT_ID || '',
    // Shown on the privacy page for people who want their data or account removed.
    contactEmail: env.CONTACT_EMAIL || '',
    // With a real database, the simulator's matches stay in this server's memory and only
    // people's data is stored. Several instances (Redis) have to share them, so there they are stored.
    simInMemory: bool(env.SIM_IN_MEMORY, !!env.DATABASE_URL && !env.REDIS_URL),
    // Finished matches played instantly at start, so the season tables are not empty.
    simBackfill: num(env.SIM_BACKFILL, 2),
    // Password reset emails (brevo.com). Empty hides "Forgot password".
    mail: { apiKey: env.BREVO_API_KEY || '', from: env.MAIL_FROM || '' },
    // Ball simulator.
    simulator: bool(env.SIMULATOR, true),
    // The headline "demo" match keeps a ball at least every 3 s. The others go at a
    // broadcast pace, a few seconds between balls.
    ballIntervalMs: num(env.BALL_INTERVAL_MS, 2900),
    otherBallMs: num(env.OTHER_BALL_MS, 4500),
    // T20 by default; some fixtures are 50-over games.
    oversPerInnings: num(env.OVERS_PER_INNINGS, 20),
    // How many simulated matches run side by side (1-24).
    demoMatches: num(env.DEMO_MATCHES, 24),
    // Five featured matches with real team names for the Home carousel (fictional players).
    featuredMatches: bool(env.FEATURED_MATCHES, true),
    simSeed: env.SIM_SEED || '',
    // Sample fans the simulator plays as: they predict overs on watched demo matches so the
    // leaderboard, top fans and crowd split are never empty. 0 turns them off.
    sampleFans: num(env.SAMPLE_FANS, 10),
    // LLM: any OpenAI-compatible chat completions endpoint (Groq, Gemini, OpenRouter...).
    llm: {
      provider: env.LLM_PROVIDER || '',
      apiKey: env.LLM_API_KEY || env.GROQ_API_KEY || env.GEMINI_API_KEY || env.OPENROUTER_API_KEY || '',
      baseUrl: env.LLM_BASE_URL || '',
      model: env.LLM_MODEL || '',
      timeoutMs: num(env.LLM_TIMEOUT_MS, 6000),
      // Requests per minute budget shared by commentary, moderation, ask and summaries.
      rpm: num(env.LLM_RPM, 28),
    },
    // Real cricket (CricketData.org / cricapi). Free key = 100 calls a day, so the server
    // refreshes at most every CRICKET_REFRESH_MIN minutes and shares one cached copy.
    cricket: {
      apiKey: env.CRICKET_API_KEY || env.CRICAPI_KEY || '',
      baseUrl: env.CRICKET_API_BASE || 'https://api.cricapi.com/v1',
      listMs: num(env.CRICKET_REFRESH_MIN, 30) * 60_000,
      detailsMs: num(env.CRICKET_DETAILS_MIN, 120) * 60_000,
      liveCardMs: num(env.CRICKET_SCORECARD_MIN, 10) * 60_000,
      reserve: num(env.CRICKET_RESERVE, 35),
      timeoutMs: num(env.CRICKET_TIMEOUT_MS, 8000),
    },
    chat: { limit: num(env.CHAT_LIMIT, 5), windowMs: num(env.CHAT_WINDOW_MS, 10_000), maxLen: 280 },
    ask: { limit: num(env.ASK_LIMIT, 8), windowMs: num(env.ASK_WINDOW_MS, 60_000) },
    replayBuffer: num(env.REPLAY_BUFFER, 1000),
    webDist: env.WEB_DIST || '',
    vapid: { publicKey: env.VAPID_PUBLIC_KEY || '', privateKey: env.VAPID_PRIVATE_KEY || '', subject: env.VAPID_SUBJECT || 'mailto:admin@krikbuzz.live' },
    instanceId: env.INSTANCE_ID || crypto.randomBytes(3).toString('hex'),
    logLevel: env.LOG_LEVEL || 'info',
    ...overrides,
  };
  // No JWT_SECRET: app.js generates one and stores it in the database, so every instance
  // and every restart signs tokens with the same key.
  cfg.llm = resolveLlm(cfg.llm);
  return cfg;
}

// Pick sensible defaults per provider so only LLM_API_KEY (+ LLM_PROVIDER) is needed.
function resolveLlm(llm) {
  const presets = {
    // `prefer` is tried in order against the provider's live /models list, so a retired
    // model id never takes the AI down (Groq retires models every few months).
    groq: { baseUrl: 'https://api.groq.com/openai/v1', prefer: ['llama-3.3-70b-versatile', 'meta-llama/llama-4-scout-17b-16e-instruct', 'llama-3.1-8b-instant', 'openai/gpt-oss-20b', 'qwen/qwen3-32b'] },
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', prefer: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'] },
    openrouter: { baseUrl: 'https://openrouter.ai/api/v1', prefer: ['meta-llama/llama-3.3-70b-instruct:free', 'meta-llama/llama-3.3-70b-instruct', 'openai/gpt-4o-mini'] },
    openai: { baseUrl: 'https://api.openai.com/v1', prefer: ['gpt-4o-mini', 'gpt-4.1-mini'] },
  };
  let provider = llm.provider.toLowerCase();
  if (!provider && llm.apiKey) {
    if (process.env.GROQ_API_KEY || llm.apiKey.startsWith('gsk_')) provider = 'groq';
    else if (process.env.GEMINI_API_KEY || llm.apiKey.startsWith('AIza')) provider = 'gemini';
    else if (process.env.OPENROUTER_API_KEY || llm.apiKey.startsWith('sk-or-')) provider = 'openrouter';
    else provider = 'openai';
  }
  const p = presets[provider] || {};
  const prefer = p.prefer || [];
  return { ...llm, provider, baseUrl: llm.baseUrl || p.baseUrl || '', model: llm.model || prefer[0] || '', prefer, pinned: !!llm.model };
}
