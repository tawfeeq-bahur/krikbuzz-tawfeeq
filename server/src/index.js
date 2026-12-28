import { loadConfig } from './config.js';
import { createApp } from './app.js';

const cfg = loadConfig();
const log = {
  info: (...a) => console.log(new Date().toISOString(), ...a),
  warn: (...a) => console.warn(new Date().toISOString(), ...a),
  error: (...a) => console.error(new Date().toISOString(), ...a),
  debug: (...a) => { if (cfg.logLevel === 'debug') console.log(new Date().toISOString(), ...a); },
};

const kb = await createApp(cfg, log);
kb.server.listen(cfg.port, () => {
  log.info(`Krikbuzz Live on http://localhost:${cfg.port}  (instance ${cfg.instanceId}, db ${cfg.databaseUrl ? 'postgres' : 'sqlite'}, pubsub ${cfg.redisUrl ? 'redis' : 'memory'}, llm ${kb.llm.stats().enabled ? `${cfg.llm.provider}/${cfg.llm.model}` : 'off (template fallback)'})`);
});

// Keep-awake for Render's free plan: it sleeps after 15 minutes with no inbound traffic,
// which would pause the always-live demo match. The app pings its own public URL (that
// goes out through Render's edge and back in, so it counts as traffic) every
// KEEPALIVE_MIN minutes (off by default). Render sets RENDER_EXTERNAL_URL automatically.
const publicUrl = process.env.KEEPALIVE_URL || process.env.RENDER_EXTERNAL_URL || '';
const keepMin = Number(process.env.KEEPALIVE_MIN ?? 0); // off unless set: an always-awake free service uses up the month's free hours
if (publicUrl && keepMin > 0) {
  const ping = () => fetch(`${publicUrl.replace(/\/$/, '')}/api/health`, { signal: AbortSignal.timeout(15_000) })
    .then((r) => log.debug(`[keepalive] ${r.status}`))
    .catch((e) => log.warn(`[keepalive] ${e.message}`));
  setInterval(ping, keepMin * 60_000).unref();
  log.info(`[keepalive] pinging ${publicUrl}/api/health every ${keepMin} min`);
}

const shutdown = async (sig) => {
  log.info(`${sig} received, shutting down`);
  setTimeout(() => process.exit(0), 5000).unref();
  await kb.close().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
