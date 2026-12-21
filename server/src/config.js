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
    // Ball simulator.
    simulator: bool(env.SIMULATOR, true),
    ballIntervalMs: num(env.BALL_INTERVAL_MS, 2500),
    oversPerInnings: num(env.OVERS_PER_INNINGS, 5),
    simSeed: env.SIM_SEED || '',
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
    groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.1-8b-instant' },
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash' },
    openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.1-8b-instruct' },
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  };
  let provider = llm.provider.toLowerCase();
  if (!provider && llm.apiKey) {
    if (process.env.GROQ_API_KEY || llm.apiKey.startsWith('gsk_')) provider = 'groq';
    else if (process.env.GEMINI_API_KEY || llm.apiKey.startsWith('AIza')) provider = 'gemini';
    else if (process.env.OPENROUTER_API_KEY || llm.apiKey.startsWith('sk-or-')) provider = 'openrouter';
    else provider = 'openai';
  }
  const p = presets[provider] || {};
  return { ...llm, provider, baseUrl: llm.baseUrl || p.baseUrl || '', model: llm.model || p.model || '' };
}
