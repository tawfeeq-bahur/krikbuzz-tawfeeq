// Bonus: Web Push notifications for wickets.
// VAPID keys come from env, or are generated once and stored in the kv table so every
// instance (and every restart) shares the same keys.
import * as webpush from 'web-push';

// The server posts to this address later, so only browsers' own push services are accepted.
const SERVICES = /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
function realPushService(endpoint) {
  try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && SERVICES.test(u.hostname); } catch { return false; }
}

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
      if (!realPushService(sub?.endpoint)) throw new Error('invalid subscription');
      await store.savePush(sub.endpoint, userId ?? null, matchId, sub);
    },
    unsubscribe: (endpoint) => store.deletePush(endpoint),
    /** Teams to be told about, and which moments: start, wicket, result. */
    follow: (endpoint, teams, kinds) => store.setPushTeams(endpoint, teams, kinds),
    /**
     * kind: 'start' | 'wicket' | 'result'. teams: names of the two sides. A phone that follows
     * teams hears about those teams; one that follows none gets wickets of the match it chose.
     */
    async notify(matchId, payload, { kind = 'wicket', teams = [] } = {}) {
      const names = teams.map((t) => t.toLowerCase());
      const subs = (await store.pushFor(matchId)).filter((s) => (s.teams.length
        ? s.teams.some((t) => names.includes(t.toLowerCase())) && (!s.kinds || s.kinds.includes(kind))
        : kind === 'wicket' && s.matchId === matchId));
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
