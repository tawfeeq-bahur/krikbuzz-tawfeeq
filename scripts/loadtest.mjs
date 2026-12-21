#!/usr/bin/env node
// Fan-out load test: N WebSocket clients on one match, checks that every client gets every
// ball (no gaps, no duplicates, in order) and how fast. Then half the clients drop and
// reconnect with ?since= to prove replay.
//
//   node scripts/loadtest.mjs [baseUrl] [clients] [seconds]
//   node scripts/loadtest.mjs https://your-app.onrender.com 50 30
import WebSocket from 'ws';

const base = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
const N = Number(process.argv[3] || 50);
const SECONDS = Number(process.argv[4] || 20);
const wsBase = base.replace(/^http/, 'ws');

const clients = [];
const arrivals = new Map(); // seq -> [arrival ms]
const sent = new Map(); // seq -> server ts
let skew = 0;

async function clockSkew() {
  // Estimate server-client clock offset from a ping so latency is meaningful against remote hosts.
  return new Promise((resolve) => {
    const ws = new WebSocket(`${wsBase}/ws?matchId=demo`);
    ws.on('open', () => { const t0 = Date.now(); ws.send(JSON.stringify({ type: 'ping', t: t0 })); });
    ws.on('message', (d) => {
      const m = JSON.parse(String(d));
      if (m.type === 'pong') { const t1 = Date.now(); resolve(m.serverTime - (m.t + t1) / 2); ws.close(); }
    });
    ws.on('error', () => resolve(0));
  });
}

function connect(i, since) {
  return new Promise((resolve, reject) => {
    const q = since !== undefined ? `&since=${since}` : '';
    const ws = new WebSocket(`${wsBase}/ws?matchId=demo${q}`);
    const c = clients[i] || { id: i, seqs: [] };
    c.ws = ws;
    clients[i] = c;
    ws.on('message', (d) => {
      const now = Date.now();
      const m = JSON.parse(String(d));
      if (m.type === 'synced') resolve(c);
      if (m.type !== 'ball') return;
      c.seqs.push(m.seq);
      if (!c.replaying) {
        if (!arrivals.has(m.seq)) arrivals.set(m.seq, []);
        arrivals.get(m.seq).push(now);
        sent.set(m.seq, m.ts);
      }
    });
    ws.on('error', reject);
  });
}

const pct = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };

(async () => {
  console.log(`\nKrikbuzz fan-out test -> ${base}  clients=${N}  duration=${SECONDS}s`);
  skew = await clockSkew();
  console.log(`clock offset vs server: ${Math.round(skew)} ms`);
  const t0 = Date.now();
  await Promise.all(Array.from({ length: N }, (_, i) => connect(i)));
  console.log(`connected ${N} clients in ${Date.now() - t0} ms`);

  await new Promise((r) => setTimeout(r, (SECONDS * 1000) / 2));

  // Drop half the clients for ~5 s, then reconnect with since=<last seq they saw>.
  const dropped = clients.filter((_, i) => i % 2 === 0);
  for (const c of dropped) { c.lastBefore = c.seqs.at(-1); c.ws.terminate(); }
  console.log(`dropped ${dropped.length} clients, reconnecting in 5 s with since=<last seq>…`);
  await new Promise((r) => setTimeout(r, 5000));
  await Promise.all(dropped.map((c) => { c.replaying = true; const p = connect(c.id, c.lastBefore); return p.then(() => { c.replaying = false; }); }));

  await new Promise((r) => setTimeout(r, (SECONDS * 1000) / 2));
  for (const c of clients) c.ws.close();

  // ---- verify
  let gaps = 0; let dupes = 0;
  for (const c of clients) {
    for (let k = 1; k < c.seqs.length; k++) {
      if (c.seqs[k] === c.seqs[k - 1]) dupes++;
      else if (c.seqs[k] !== c.seqs[k - 1] + 1) gaps++;
    }
  }
  const lat = []; const spread = []; let late = 0; let complete = 0;
  const liveSeqs = [...arrivals.keys()];
  for (const seq of liveSeqs) {
    const a = arrivals.get(seq);
    const ts = sent.get(seq);
    for (const t of a) { const l = t + skew - ts; lat.push(l); if (l > 1000) late++; }
    spread.push(Math.max(...a) - Math.min(...a));
  }
  // A ball is "complete" if every client that was connected for its whole life saw it.
  const steady = clients.filter((_, i) => i % 2 === 1);
  for (const seq of liveSeqs) if (steady.every((c) => c.seqs.includes(seq))) complete++;

  console.log('\nresults');
  console.log(`  balls observed live          ${liveSeqs.length}`);
  console.log(`  balls every steady client got ${complete}/${liveSeqs.length}`);
  console.log(`  gaps / duplicates (all)       ${gaps} / ${dupes}   (reconnected clients replayed missed balls)`);
  console.log(`  delivery latency p50/p95/max  ${pct(lat, 50)} / ${pct(lat, 95)} / ${Math.max(0, ...lat)} ms`);
  console.log(`  arrival spread p95 / max      ${pct(spread, 95)} / ${Math.max(0, ...spread)} ms`);
  console.log(`  deliveries over 1 s           ${late}`);
  const pass = gaps === 0 && dupes === 0 && complete === liveSeqs.length && late === 0 && liveSeqs.length > 0;
  console.log(`\n${pass ? 'PASS' : 'FAIL'}\n`);
  process.exit(pass ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
