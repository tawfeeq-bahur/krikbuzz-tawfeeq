// Which address a request really came from. Rate limits depend on it, so it must not be
// something the visitor can choose: the left end of X-Forwarded-For is, a header our own
// proxy sets is not.
import net from 'node:net';

export function createIpOf(cfg) {
  return (req) => {
    const socket = req.socket?.remoteAddress || 'unknown';
    if (cfg.behindCloudflare) {
      const cf = String(req.headers['cf-connecting-ip'] || '').trim();
      if (net.isIP(cf)) return cf;
    }
    const hops = cfg.trustProxy || (cfg.behindCloudflare ? 1 : 0);
    if (!hops) return socket;
    const chain = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean);
    const ip = chain[chain.length - hops];
    return net.isIP(ip || '') ? ip : socket;
  };
}
