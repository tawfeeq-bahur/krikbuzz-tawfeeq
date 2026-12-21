// Fan-out bus. In-process by default; with REDIS_URL every instance subscribes to the
// same channels, so a ball produced on instance A reaches fans connected to instance B (G1).
import { EventEmitter } from 'node:events';

const PREFIX = 'kb:match:';

export async function createPubSub(cfg, log = console) {
  if (!cfg.redisUrl) {
    const ee = new EventEmitter();
    ee.setMaxListeners(0);
    return {
      kind: 'memory',
      redis: null,
      async publish(matchId, msg) { ee.emit('msg', matchId, typeof msg === 'string' ? msg : JSON.stringify(msg)); },
      subscribe(fn) { ee.on('msg', fn); },
      async close() {},
    };
  }
  // `redisFactory` lets tests inject an in-process Redis; production always uses ioredis.
  const Redis = cfg.redisFactory || (await import('ioredis')).default;
  const pub = new Redis(cfg.redisUrl, { maxRetriesPerRequest: 3 });
  const sub = new Redis(cfg.redisUrl, { maxRetriesPerRequest: 3 });
  const handlers = [];
  await sub.psubscribe(`${PREFIX}*`);
  sub.on('pmessage', (_p, channel, raw) => {
    const matchId = channel.slice(PREFIX.length);
    for (const h of handlers) h(matchId, raw);
  });
  pub.on('error', (e) => log.error('[redis pub]', e.message));
  sub.on('error', (e) => log.error('[redis sub]', e.message));
  log.info(`[pubsub] redis connected`);
  return {
    kind: 'redis',
    redis: pub,
    async publish(matchId, msg) { await pub.publish(PREFIX + matchId, typeof msg === 'string' ? msg : JSON.stringify(msg)); },
    subscribe(fn) { handlers.push(fn); },
    async close() { sub.disconnect(); pub.disconnect(); },
  };
}
