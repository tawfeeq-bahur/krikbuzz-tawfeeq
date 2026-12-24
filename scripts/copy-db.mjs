// Copies people's data from one Postgres database to a new, empty one (Render -> Supabase):
// accounts, predictions, chat, leagues, alerts and settings. Simulated matches and the
// simulator's sample fans stay behind.
// Put both addresses in .env.local (never committed), then: npm run db:copy
// The old database is only read. The new one gets all of that or nothing.
import pg from 'pg';
import { openDb, USER_TABLES } from '../server/src/db.js';

const { OLD_DATABASE_URL: from, NEW_DATABASE_URL: to } = process.env;
const stop = (msg) => { console.error(`\nStopped: ${msg}`); process.exit(1); };
const host = (name, url) => {
  if (!url) stop(`${name} is empty. Fill it in .env.local and save the file.`);
  if (/[[\]]/.test(url)) stop(`${name} still has [ ] in it. Put the password there and remove the brackets.`);
  let u;
  try { u = new URL(url); } catch { stop(`${name} is not a full address. If the password has symbols, reset it to letters and numbers.`); }
  if (/^dpg-[^.]+$/.test(u.hostname)) stop(`${name} is Render's internal address. Copy the "External Database URL" instead.`);
  if (/\.supabase\.co$/.test(u.hostname)) stop(`${name} is not the Session pooler address. In Supabase press Connect, choose Session pooler, and copy the one with "pooler.supabase.com" in it.`);
  if (!/^postgres(ql)?:$/.test(u.protocol) || !u.username || !u.password) stop(`${name} should look like postgresql://user:password@host:5432/postgres`);
  return u.hostname;
};
const [a, b] = [host('OLD_DATABASE_URL', from), host('NEW_DATABASE_URL', to)];
if (from === to) stop('both addresses are the same.');
const client = (url) => new pg.Client({
  connectionString: url.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, ''),
  ssl: /^(localhost|127\.0\.0\.1)$/.test(new URL(url).hostname) ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15_000,
});
const columns = async (c, t) => (await c.query('SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1', [t])).rows.map((r) => r.column_name);

console.log(`From ${a}\nTo   ${b}\n`);
const old = client(from);
const next = client(to);
let writing = false; // a client that never connected would wait forever on a query
try {
  await old.connect().catch((e) => { throw new Error(`could not open the old database (${e.message})`); });
  await (await openDb({ databaseUrl: to, simInMemory: true }).catch((e) => { throw new Error(`could not open the new database (${e.message})`); })).close();
  await next.connect();
  writing = true;
  if ((await next.query('SELECT 1 FROM users LIMIT 1')).rowCount) throw new Error('the new database already has accounts in it, so nothing was changed.');
  await old.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await next.query('BEGIN');
  const samples = (await old.query("SELECT id FROM users WHERE email LIKE '%@sample.krikbuzz.invalid'")).rows.map((r) => r.id);
  const by = { users: 'id', predictions: 'user_id', chat_messages: 'user_id' };
  for (const t of USER_TABLES) {
    const has = await columns(old, t);
    const cols = (await columns(next, t)).filter((c) => has.includes(c));
    if (!cols.length) { console.log(`${t.padEnd(20)} not in the old database`); continue; }
    const list = cols.join(', ');
    const where = by[t] ? ` WHERE NOT (${by[t]} = ANY('{${samples.map(Number).join(',')}}'::bigint[]))` : '';
    const expected = Number((await old.query(`SELECT count(*) AS n FROM ${t}${where}`)).rows[0].n);
    await old.query(`DECLARE c CURSOR FOR SELECT ${list} FROM ${t}${where}`);
    let n = 0;
    for (;;) {
      const { rows } = await old.query('FETCH 500 FROM c');
      if (!rows.length) break;
      n += (await next.query(`INSERT INTO ${t} (${list}) SELECT ${list} FROM jsonb_populate_recordset(NULL::${t}, $1::jsonb)`, [JSON.stringify(rows)])).rowCount;
    }
    await old.query('CLOSE c');
    if (n !== expected) throw new Error(`${t}: copied ${n} of ${expected} rows`);
    if (cols.includes('id') && ['users', 'predictions', 'chat_messages'].includes(t) && n) await next.query(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), (SELECT max(id) FROM ${t}))`);
    console.log(`${t.padEnd(20)} ${n}`);
  }
  // Where each simulated match had got to, so its next one never reuses a number.
  if ((await columns(old, 'balls')).length) {
    const { rows } = await old.query('SELECT match_id, MAX(cycle) AS cycle, MAX(seq) AS seq FROM balls GROUP BY match_id');
    const marks = Object.fromEntries(rows.map((r) => [r.match_id, { cycle: Number(r.cycle), seq: Number(r.seq) }]));
    if (rows.length) await next.query("INSERT INTO kv (k, v) VALUES ('sim_marks', $1) ON CONFLICT (k) DO NOTHING", [JSON.stringify(marks)]);
  }
  await next.query('COMMIT');
  console.log('\nDone. All user data was copied. Now change DATABASE_URL on Render to the new address.');
} catch (e) {
  if (writing) await next.query('ROLLBACK').catch(() => {});
  console.error(`\nStopped: ${e.message}`);
  process.exit(1); // closes both connections; an unfinished copy is undone by the database
}
await old.end();
await next.end();
