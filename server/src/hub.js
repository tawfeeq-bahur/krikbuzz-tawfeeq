// WebSocket hub: /ws?matchId=<id>&since=<seq>
//
// Reconnect replay without gaps or duplicates:
//   1. the socket is registered FIRST, in "catching up" mode - live messages are queued;
//   2. missed balls (seq > since) are read from the in-memory ring buffer, or Postgres/SQLite
//      if the gap is older than the buffer, and sent in seq order;
//   3. the queue is flushed, skipping any ball with seq <= the last one sent;
//   4. the socket switches to live mode. Every ball after that is sent as it is published.
import { WebSocketServer } from 'ws';

const HEARTBEAT_MS = 25_000;
const MAX_BUFFERED = 4 * 1024 * 1024; // drop clients that cannot keep up instead of blowing memory

export function createHub({ server, store, pubsub, cfg, ipOf, log = console }) {
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 16 * 1024 });
  /** matchId -> { clients:Set, buffer: ball[], latestSeq } */
  const rooms = new Map();
  const presence = new Map(); // instanceId -> { count, at }

  const room = (matchId) => {
    let r = rooms.get(matchId);
    if (!r) { r = { clients: new Set(), buffer: [], bySeq: new Map(), latestSeq: 0 }; rooms.set(matchId, r); }
    return r;
  };

  async function warm(matchId) {
    const r = room(matchId);
    const recent = await store.recentBalls(matchId, cfg.replayBuffer);
    for (const b of recent) remember(r, b);
  }

  function remember(r, ball) {
    if (ball.seq <= r.latestSeq && r.bySeq.has(ball.seq)) return;
    r.buffer.push(ball);
    r.bySeq.set(ball.seq, ball);
    r.latestSeq = Math.max(r.latestSeq, ball.seq);
    while (r.buffer.length > cfg.replayBuffer) r.bySeq.delete(r.buffer.shift().seq);
  }

  // ---- pub/sub -> local sockets
  pubsub.subscribe((matchId, raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === 'presence') {
      presence.set(msg.instance, { count: msg.count, at: Date.now() });
      return;
    }
    const r = room(matchId);
    if (msg.type === 'ball') remember(r, msg);
    if (msg.type === 'commentary') {
      const b = r.bySeq.get(msg.seq);
      if (b) { b.commentary = msg.text; b.commentarySource = msg.source; }
    }
    if (msg.type === 'reset') { r.buffer = []; r.bySeq.clear(); }
    for (const c of r.clients) deliver(c, msg, raw);
  });

  function deliver(c, msg, raw) {
    if (!c.live) { c.queue.push(msg); return; }
    if (msg.type === 'ball') {
      if (msg.seq <= c.lastSeq) return; // already replayed
      c.lastSeq = msg.seq;
    }
    send(c, raw);
  }

  function send(c, data) {
    const ws = c.ws;
    if (ws.readyState !== 1) return;
    if (ws.bufferedAmount > MAX_BUFFERED) { ws.terminate(); return; }
    ws.send(typeof data === 'string' ? data : JSON.stringify(data));
  }

  async function missedBalls(matchId, since) {
    const r = room(matchId);
    const first = r.buffer[0];
    if (first && first.seq <= since + 1) {
      // Entire gap is in memory - no database hit (matters during reconnect storms).
      return r.buffer.filter((b) => b.seq > since);
    }
    const out = [];
    let cursor = since;
    for (;;) {
      const page = await store.ballsSince(matchId, cursor, 5000);
      out.push(...page);
      if (page.length < 5000) break;
      cursor = page[page.length - 1].seq;
    }
    return out;
  }

  const perIp = new Map();
  const LOCAL = /^(::1|127\.|::ffff:127\.)/; // the load test runs from this machine
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== '/ws') { socket.destroy(); return; }
    // One address cannot hold the server's memory with endless sockets.
    const ip = ipOf(req);
    if ((perIp.get(ip) || 0) >= (cfg.socketsPerIp || 300) && !LOCAL.test(ip)) { socket.end('HTTP/1.1 429 Too Many Requests\r\n\r\n'); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      perIp.set(ip, (perIp.get(ip) || 0) + 1);
      ws.on('close', () => { const n = perIp.get(ip) - 1; if (n > 0) perIp.set(ip, n); else perIp.delete(ip); });
      onConnection(ws, url).catch((e) => { log.error('[ws]', e.message); ws.terminate(); });
    });
  });

  async function onConnection(ws, url) {
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceRaw = url.searchParams.get('since');
    const since = sinceRaw !== null && sinceRaw !== '' && Number.isFinite(Number(sinceRaw)) ? Math.max(0, Math.floor(Number(sinceRaw))) : null;
    const match = await store.getMatch(matchId).catch(() => null);
    if (!match) {
      ws.send(JSON.stringify({ type: 'error', error: 'match_not_found', matchId }));
      ws.close(4404, 'match not found');
      return;
    }
    const r = room(matchId);
    const c = { ws, matchId, live: false, queue: [], lastSeq: since ?? r.latestSeq, alive: true };
    r.clients.add(c);
    ws.on('pong', () => { c.alive = true; });
    ws.on('close', () => r.clients.delete(c));
    ws.on('error', () => r.clients.delete(c));
    ws.on('message', (data) => {
      try {
        const m = JSON.parse(String(data));
        if (m.type === 'ping') send(c, { type: 'pong', t: m.t ?? null, serverTime: Date.now() });
      } catch { /* ignore junk */ }
    });

    send(c, { type: 'hello', matchId, since, latestSeq: r.latestSeq, instance: cfg.instanceId, serverTime: Date.now() });
    try {
      if (since !== null) {
        const missed = await missedBalls(matchId, since);
        for (const b of missed) {
          if (b.seq <= c.lastSeq) continue;
          send(c, b);
          c.lastSeq = b.seq;
        }
      }
      // Flush what arrived while we were reading the backlog, preserving order and skipping dupes.
      for (const msg of c.queue) {
        if (msg.type === 'ball') {
          if (msg.seq <= c.lastSeq) continue;
          c.lastSeq = msg.seq;
        }
        send(c, msg);
      }
      c.queue = [];
      c.live = true;
      send(c, { type: 'synced', lastSeq: c.lastSeq, replayed: since !== null });
    } catch (e) {
      log.error('[hub] replay failed', e);
      ws.close(1011, 'replay failed');
    }
  }

  // Heartbeat: kill dead TCP connections so the client count stays honest.
  const hb = setInterval(() => {
    for (const r of rooms.values()) {
      for (const c of r.clients) {
        if (!c.alive) { c.ws.terminate(); r.clients.delete(c); continue; }
        c.alive = false;
        try { c.ws.ping(); } catch { /* noop */ }
      }
    }
  }, HEARTBEAT_MS);

  // Presence: each instance announces its local count; everyone sums the fresh ones.
  const pres = setInterval(async () => {
    const local = [...rooms.values()].reduce((s, r) => s + r.clients.size, 0);
    presence.set(cfg.instanceId, { count: local, at: Date.now() });
    if (pubsub.kind === 'redis') await pubsub.publish('_presence', { type: 'presence', instance: cfg.instanceId, count: local }).catch(() => {});
    let total = 0;
    for (const [id, p] of presence) { if (Date.now() - p.at > 15_000) presence.delete(id); else total += p.count; }
    for (const r of rooms.values()) for (const c of r.clients) if (c.live) send(c, { type: 'viewers', count: total });
  }, 5_000);

  return {
    warm,
    latestSeq: (matchId) => room(matchId).latestSeq,
    watching: (matchId) => (rooms.get(matchId)?.clients.size || 0) > 0,
    stats: () => ({ rooms: [...rooms].map(([id, r]) => ({ matchId: id, clients: r.clients.size, buffered: r.buffer.length, latestSeq: r.latestSeq })) }),
    viewers: () => [...presence.values()].reduce((s, p) => s + p.count, 0) || [...rooms.values()].reduce((s, r) => s + r.clients.size, 0),
    close() {
      clearInterval(hb); clearInterval(pres);
      for (const r of rooms.values()) for (const c of r.clients) c.ws.terminate();
      wss.close();
    },
  };
}
