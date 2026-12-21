// Bonus: Web Push notifications for wickets.
// VAPID keys come from env, or are generated once and stored in the kv table so every
// instance (and every restart) shares the same keys.
import * as webpush from 'web-push';

export async function createPush({ store, cfg, log = console }) {
  let { publicKey, privateKey } = cfg.vapid;
  if (!publicKey || !privateKey) {
    const saved = await store.kvGet('vapid');
    if (saved) ({ publicKey, privateKey } = JSON.parse(saved));
    else {
      ({ publicKey, privateKey } = webpush.generateVAPIDKeys());
      await store.kvSet('vapid', JSON.stringify({ publicKey, privateKey }));
    }
  }
  webpush.setVapidDetails(cfg.vapid.subject, publicKey, privateKey);

  return {
    publicKey,
    async subscribe(matchId, userId, sub) {
      if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint)) throw new Error('invalid subscription');
      await store.savePush(sub.endpoint, userId ?? null, matchId, sub);
    },
    unsubscribe: (endpoint) => store.deletePush(endpoint),
    async notify(matchId, payload) {
      const subs = await store.pushSubscriptions(matchId);
      await Promise.allSettled(subs.map(async (s) => {
        try {
          await webpush.sendNotification(JSON.parse(s.data), JSON.stringify(payload), { TTL: 60, urgency: 'high' });
        } catch (e) {
          if (e.statusCode === 404 || e.statusCode === 410) await store.deletePush(s.endpoint);
          else log.warn('[push]', e.statusCode || e.message);
        }
      }));
    },
  };
}
