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

const shutdown = async (sig) => {
  log.info(`${sig} received, shutting down`);
  setTimeout(() => process.exit(0), 5000).unref();
  await kb.close().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
