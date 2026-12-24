import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CircleDot, XCircle, Hourglass, Target, UsersRound } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { nextOverFrom } from '../hooks/useMatch.js';
import { Link } from '../router.jsx';
import { PageHeader, TextLink, Avatar, Empty, TeamLogo, Slot, useToast } from '../components/ui.jsx';
import ShareButton from '../components/Share.jsx';
import { MatchSwitch, scoreOf } from '../components/match.jsx';
import { rememberCall } from '../lib/calls.js';
import { teamColors } from '../lib/teamColor.js';
import { ago, fmtDate, plural } from '../lib/format.js';

// Highest range first, so the grid reads like a chart: big overs on top.
const BUCKETS = [{ id: '11+', label: 'Big over' }, { id: '6-10', label: 'Steady' }, { id: '0-5', label: 'Quiet over' }];
const keyOf = (p) => `${p.cycle}-${p.innings}-${p.over}`;
const bucketOf = (runs) => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');
const sum = (a) => a.reduce((x, y) => x + y, 0);
const avg = (a) => (a.length ? (sum(a) / a.length).toFixed(1) : '-');

function useSecondsLeft(intervalMs, lastTs, ballsLeft) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  if (!intervalMs || !lastTs || ballsLeft === null) return null;
  return Math.ceil(Math.max(0, lastTs + intervalMs * ballsLeft - now) / 1000);
}

function Result({ status, points }) {
  if (status === 'open' || status === 'pending') return <span className="res res--open"><CircleDot size={14} aria-hidden="true" />Pending</span>;
  if (status === 'void') return <span className="res res--open">Void</span>;
  if (points >= 10 || status === 'won') return <span className="res res--ok"><CheckCircle2 size={14} aria-hidden="true" />Correct</span>;
  if (points === 3) return <span className="res res--close"><CheckCircle2 size={14} aria-hidden="true" />Close</span>;
  return <span className="res res--no"><XCircle size={14} aria-hidden="true" />{status === 'lost' ? 'Wrong' : 'Missed'}</span>;
}

function Sheet({ title, end, children, className = '' }) {
  return (
    <section className={`pdx ${className}`}>
      <header><h2>{title}</h2>{end}</header>
      {children}
    </section>
  );
}

function Toggle2({ value, onChange, options, label }) {
  return (
    <div className="gf" role="group" aria-label={label}>
      {options.map(([id, text]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  );
}

function BoardRows({ rows, user, note }) {
  if (!rows) return <p className="pdx__none">Loading the table</p>;
  if (!rows.length) return <p className="pdx__none">No scores yet. The first right call goes top.</p>;
  return (
    <ol className="pdb">
      {rows.slice(0, 8).map((r) => {
        const me = user && Number(user.id) === r.userId;
        return (
          <li key={r.userId} className={me ? 'is-me' : ''}>
            <span className="num">{r.rank}</span>
            <Avatar name={r.name} />
            <span className="pdb__n"><b>{r.name}{me ? ' (you)' : ''}{r.sample && <span className="tag-sample" title="A sample fan the simulator plays as">Sample</span>}</b><small>{note(r)}</small></span>
            <strong className="num">{r.points.toLocaleString()}</strong>
          </li>
        );
      })}
    </ol>
  );
}

function Points({ rows }) {
  return <dl className="pdp">{rows.map(([n, t]) => <div key={t}><dt className="num">{n}</dt><dd>{t}</dd></div>)}</dl>;
}

function MyNumbers({ items }) {
  return <dl className="pdm">{items.map(([k, val]) => <div key={k}><dt>{k}</dt><dd className="num">{val}</dd></div>)}</dl>;
}

/* ------------------------- demo: runs in the next over ------------------------- */

/** Every over so far, dropped into its range. The last column is the over to call. */
function OverGrid({ overs, target, crosses, calls, chosen, locked, counts, total, onPick, limit, before }) {
  const done = overs.filter((o) => !o.now);
  const openAt = crosses ? overs.length : target.over;
  const lastCol = crosses ? overs.length + 1 : limit;
  // A 50-over innings shows a 20-over stretch around the open one.
  const width = Math.min(lastCol, 21);
  const left = Math.min(Math.max(0, openAt - 14), lastCol - width);
  const cols = Array.from({ length: width }, (_, i) => left + i);
  const from = Math.max(0, openAt - 5);
  const hide = (i) => (i < from || i > from + 6 ? 'is-far' : ''); // phones show seven overs
  return (
    <div className="pdg" style={{ '--n': width }}>
      {BUCKETS.map((b) => {
        const hits = done.filter((o) => bucketOf(o.runs) === b.id).length;
        const n = counts?.[b.id] || 0;
        const on = chosen === b.id;
        return (
          <div key={b.id} className={`pdg__row ${on ? 'is-on' : ''}`}>
            <div className="pdg__cells" aria-hidden="true">
              {cols.map((i) => {
                const ghost = before && !overs[i] && before.runs[i] !== undefined && bucketOf(before.runs[i]) === b.id ? before.runs[i] : '';
                if (i === openAt) return <span key={i} className={`pdg__open ${on ? 'is-on' : ''}`} title={ghost !== '' ? `${before.team}: ${ghost} in this over` : undefined}>{on ? '' : ghost}</span>;
                const o = overs[i];
                const here = o && bucketOf(o.runs) === b.id;
                const called = o && calls[o.over] === b.id;
                return <span key={i} className={`${hide(i)} ${here ? (o.now ? 'is-now' : 'is-hit') : ''} ${called ? 'is-call' : ''} ${ghost !== '' ? 'is-ghost' : ''}`} title={ghost !== '' ? `${before.team}, over ${i + 1}: ${ghost} runs` : here ? `Over ${o.over + 1}: ${o.runs} runs${o.now ? ' so far' : ''}` : undefined}>{here ? o.runs : ghost}</span>;
              })}
            </div>
            <button type="button" className="pdg__pick" aria-pressed={on} disabled={locked} onClick={() => onPick(b.id)}>
              <b className="num">{b.id}</b>
              <span>{b.label}<small>{done.length ? `${hits} of ${plural(done.length, 'over')} so far` : 'No overs yet'}</small></span>
              <em className="num">{total ? `${Math.round((n / total) * 100)}%` : ''}</em>
            </button>
          </div>
        );
      })}
      <div className="pdg__row pdg__axis" aria-hidden="true">
        <div className="pdg__cells">{cols.map((i) => <span key={i} className={i === openAt ? 'is-open' : hide(i)}>{i === openAt ? (crosses ? 'Next' : target.over + 1) : i + 1}</span>)}</div>
        <p>{total ? `% of ${plural(total, 'fan call')}` : 'No fan calls yet'}{before ? `. Grey: ${before.team}'s overs` : ''}</p>
      </div>
      <p className="sr-only">Runs in each over so far: {overs.map((o) => `over ${o.over + 1}, ${o.runs}${o.now ? ' so far' : ''}`).join('; ') || 'none yet'}.</p>
    </div>
  );
}

function RunningOver({ v, now, call }) {
  const balls = v?.thisOver || [];
  const need = call && now ? (bucketOf(now.runs) === call.bucket ? `You called ${call.bucket}, and it's there now` : `You called ${call.bucket}. It's at ${now.runs}`) : null;
  return (
    <div className="pdo">
      <div className="pdo__balls">{balls.map((b) => <Slot key={b.seq} ball={b} />)}{!balls.length && <span className="pdx__none">Waiting for the first ball</span>}</div>
      <p><b className="num">{now ? now.runs : sum(balls.map((b) => b.totalRuns || 0))}</b> {(now ? now.runs : sum(balls.map((b) => b.totalRuns || 0))) === 1 ? 'run' : 'runs'} {now ? 'so far' : 'off it'}{need && <span>{need}</span>}</p>
    </div>
  );
}

function AtCrease({ v }) {
  const sr = (b) => (b.balls ? Math.round((b.runs / b.balls) * 100) : 0);
  if (!v?.batters?.length) return <p className="pdx__none">New batters come in when the next innings starts.</p>;
  return (
    <table className="pdt">
      <thead><tr><th scope="col">Batter</th><th scope="col">Runs</th><th scope="col">Balls</th><th scope="col">Strike rate</th></tr></thead>
      <tbody>{v.batters.map((b) => <tr key={b.name}><th scope="row">{b.name}{b.striker && <small>On strike</small>}</th><td className="num">{b.runs}</td><td className="num">{b.balls}</td><td className="num">{sr(b)}</td></tr>)}</tbody>
      {v.bowler && (
        <>
          <thead><tr><th scope="col">Bowler</th><th scope="col">Wickets</th><th scope="col">Runs</th><th scope="col">Overs</th></tr></thead>
          <tbody><tr><th scope="row">{v.bowler.name}</th><td className="num">{v.bowler.wickets}</td><td className="num">{v.bowler.runs}</td><td className="num">{v.bowler.overs}</td></tr></tbody>
        </>
      )}
    </table>
  );
}

/** Average runs an over in each part of the innings, both sides, finished overs only. */
function Phases({ v, live, over }) {
  const n = live.oversPerInnings;
  const a = Math.round(n * 0.3); const b = Math.round(n * 0.75);
  const parts = [['First', 0, a], ['Middle', a, b], ['Last', b, n]].filter(([, x, y]) => y > x);
  const sets = v.teams.map((t) => {
    const inn = live.innings.find((i) => i.battingTeam === t.code);
    if (!inn) return [];
    return (inn.overRuns || []).slice(0, inn.complete ? undefined : Math.floor(inn.legalBalls / 6)).map((x) => x ?? 0);
  });
  return (
    <table className="pdt pdt--ph">
      <thead><tr><th scope="col">Runs an over</th>{v.teams.map((t) => <th key={t.code} scope="col"><TeamLogo team={t} size={22} />{t.short}</th>)}</tr></thead>
      <tbody>
        {parts.map(([name, x, y]) => (
          <tr key={name} className={over !== null && over >= x && over < y ? 'is-now' : ''}><th scope="row">{name} {y - x}<small>Overs {x + 1} to {y}</small></th>{sets.map((r, i) => <td key={v.teams[i].code} className="num">{avg(r.slice(x, y))}</td>)}</tr>
        ))}
        <tr><th scope="row">Best over</th>{sets.map((r, i) => <td key={v.teams[i].code} className="num">{r.length ? Math.max(...r) : '-'}</td>)}</tr>
      </tbody>
    </table>
  );
}

function OtherMatches({ rows, onOpen }) {
  if (!rows.length) return null;
  return (
    <Sheet title={rows[0].kind === 'demo' ? 'Call another match' : 'More matches to pick'} end={<TextLink to="/matches">All matches</TextLink>}>
      <ul className="pdo2">
        {rows.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => onOpen(x.id, '/predict')}>
              {x.teams.map((t, i) => (
                <span key={t.short} className={x.batIdx === i ? 'is-bat' : ''}><TeamLogo team={t} size={26} /><b>{t.short}</b><em className="num">{t.score ? scoreOf(t.score) : ''}</em></span>
              ))}
              <small>{x.kind === 'demo' ? `Over ${Math.min(Math.floor(x.balls / 6) + 1, x.limitBalls / 6)} of ${x.limitBalls / 6}` : x.state === 'live' ? 'In play, 5 points' : `${x.startsAt ? `${fmtDate(x.startsAt)}, ` : ''}10 points`}</small>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function DemoPredict({ m, v, overTick, demoViews = [], openDemo }) {
  const { user } = useAuth();
  const toast = useToast();
  const id = m.match?.id || 'demo';
  const next = useMemo(() => nextOverFrom(m.live), [m.live]);
  // The next over and the two after it, in the same innings.
  const targets = useMemo(() => (next ? [0, 1, 2].map((k) => ({ ...next, over: next.over + k })).filter((t) => t.over < m.live.oversPerInnings) : []), [next, m.live?.oversPerInnings]);
  const [want, setWant] = useState(null);
  const target = targets.find((t) => keyOf(t) === want) || targets[0] || null;
  const step = target ? target.over - next.over : 0;
  const [mine, setMine] = useState({ predictions: [], me: null });
  const [stats, setStats] = useState(null);
  const [allCounts, setAllCounts] = useState({});
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const [scope, setScope] = useState('match');
  const [matchBoard, setMatchBoard] = useState(null);
  const tKey = target ? keyOf(target) : '';
  const nextKey = next ? keyOf(next) : '';
  const counts = allCounts[tKey] || null;
  const setCounts = (t, c) => setAllCounts((x) => ({ ...x, [keyOf(t)]: c }));

  const loadMine = useCallback(async () => {
    if (!user) { setMine({ predictions: [], me: null }); setStats(null); return; }
    try { setMine(await api(`/matches/${id}/predictions/me`)); } catch { /* keep last */ }
    try { setStats(await api(`/me/stats?match=${id}`)); } catch { /* keep last */ }
  }, [user, id]);
  useEffect(() => { loadMine(); }, [loadMine, overTick]);
  useEffect(() => { api(`/matches/${id}/leaderboard?scope=match&limit=8`).then((r) => setMatchBoard(r.leaderboard)).catch(() => setMatchBoard((x) => x || [])); }, [id, overTick, m.live?.cycle]);
  useEffect(() => { setPick(null); }, [tKey]);
  useEffect(() => { if (!next) return; api(`/matches/${id}/predictions/open`).then((r) => setAllCounts(Object.fromEntries([r, ...(r.ahead || [])].map((t) => [keyOf(t), t.counts])))).catch(() => {}); }, [nextKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (m.poll?.counts) setCounts(m.poll, m.poll.counts); }, [m.poll]); // eslint-disable-line react-hooks/exhaustive-deps

  const existing = mine.predictions.find((p) => target && keyOf(p) === tKey);
  const total = counts ? sum(Object.values(counts)) : 0;
  const live = m.live;
  const cur = live?.innings[live.current - 1];
  const finished = live?.status === 'complete';
  // The over being bowled: it has runs on the card but fewer than six legal balls.
  const at = cur ? Math.floor(cur.legalBalls / 6) : 0;
  const started = cur && !cur.complete && !finished && cur.overRuns[at] !== undefined && cur.overRuns[at] !== null;
  const overs = cur ? cur.overRuns.slice(0, started ? at + 1 : cur.overRuns.length).map((runs, over) => ({ over, runs: runs ?? 0, now: !!started && over === at })) : [];
  const now = overs.find((o) => o.now) || null;
  const crosses = !!next && !!cur && (next.cycle !== live.cycle || next.innings !== cur.number);
  // It locks on the first ball of the over: the balls left in this one, plus that ball.
  const ballsLeft = next && cur && !crosses ? (started ? 6 - (cur.legalBalls % 6) : 0) + 1 : null;
  const secs0 = useSecondsLeft(m.paused ? null : m.match?.ballIntervalMs, m.balls[m.balls.length - 1]?.ts, ballsLeft);
  const gap = m.match?.ballIntervalMs || 0;
  const secsFor = (k) => (secs0 === null ? null : secs0 + Math.round((k * 6 * gap) / 1000));
  const secs = secsFor(step);
  // Arriving with the next over about to start: begin on the one after, with time to think.
  const settled = useRef(false);
  useEffect(() => { if (settled.current || secs0 === null || !targets.length) return; settled.current = true; if (secs0 < 15 && targets[1]) setWant(keyOf(targets[1])); }, [secs0, targets]);
  const batName = !target || !cur || target.cycle !== live.cycle ? null : target.innings === cur.number ? v?.teams[v.batIdx]?.name : v?.teams.find((t) => t.code === cur.bowlingTeam)?.name;
  const calls = Object.fromEntries(mine.predictions.filter((p) => cur && p.cycle === live.cycle && p.innings === cur.number).map((p) => [p.over, p.bucket]));
  const first = live?.innings[0];
  const before = cur?.number === 2 && !crosses && first ? { team: first.battingTeam, runs: first.overRuns.map((x) => x ?? 0) } : null;
  const runningCall = now ? mine.predictions.find((p) => p.cycle === live.cycle && p.innings === cur.number && p.over === now.over) : null;
  const colors = v ? teamColors(v.teams) : ['#1F55D6', '#C8102E'];
  const others = demoViews.filter((x) => x.id !== id && x.state === 'live').slice(0, 6);

  // A call made before giving a name is locked in once the name is there.
  const waiting = useRef(false);
  useEffect(() => { const no = () => { waiting.current = false; }; window.addEventListener('kb:noname', no); return () => window.removeEventListener('kb:noname', no); }, []);
  useEffect(() => { if (user && waiting.current) { waiting.current = false; submit(); } }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    if (!user) { waiting.current = true; window.dispatchEvent(new Event('kb:askname')); return; }
    if (!pick || existing || !target) return;
    setBusy(true);
    try {
      const r = await api(`/matches/${id}/predictions`, { method: 'POST', body: { innings: target.innings, over: target.over, bucket: pick, ahead: step > 0 || undefined } });
      setCounts(target, r.counts);
      rememberCall(id, target);
      toast(`Locked in ${pick} for over ${target.over + 1}`, 'ok');
    } catch (e) {
      toast(e.status === 423 ? 'That over has started. Try the next one.' : e.message, e.status === 409 ? 'warn' : 'err');
    } finally { setBusy(false); loadMine(); }
  }
  const chosen = existing?.bucket || pick;
  const when = !target ? '' : target.cycle !== live.cycle ? 'over 1 of the next match' : crosses ? 'over 1 of the second innings' : `over ${target.over + 1}`;

  return (
    <div className="pd" style={{ '--tc': colors[v?.batIdx >= 0 ? v.batIdx : 0] }}>
      <section className="pdx pdx--call" aria-labelledby="q">
        {v && (
          <div className="pdh">
            {v.teams.map((t, i) => <span key={t.code} className={v.batIdx === i ? 'is-bat' : ''}><TeamLogo team={t} size={32} /><b>{t.short}</b><em className="num">{t.score ? scoreOf(t.score) : 'Yet to bat'}</em>{t.score && <small className="num">{t.score.overs} ov</small>}</span>)}
            <p>{v.line}</p>
            <TextLink to="/matches">Change match</TextLink>
          </div>
        )}
        {target ? (
          <>
            <div className="pdq">
              <h2 id="q">How many runs will {batName || 'the batting side'} score in {when}?</h2>
              <p>{existing ? 'Your call is in' : secs === 0 ? 'Closing now' : secs !== null ? <><b className="num">{secs}</b> seconds left</> : 'Closes on the first ball'}</p>
            </div>
            {targets.length > 1 && (
              <div className="pdn" role="group" aria-label="Which over to call">
                {targets.map((t, k) => {
                  const made = mine.predictions.find((p) => keyOf(p) === keyOf(t));
                  const s = secsFor(k);
                  return <button key={t.over} type="button" aria-pressed={t === target} onClick={() => setWant(keyOf(t))}><b>Over {t.over + 1}</b><small className="num">{made ? `You called ${made.bucket}` : s === null ? 'Open' : `${s} s left`}</small></button>;
                })}
              </div>
            )}
            <OverGrid overs={overs} target={target} crosses={crosses} calls={calls} chosen={chosen} locked={!!existing} counts={counts} total={total} onPick={setPick} limit={live.oversPerInnings} before={before} />
            <div className="pdc">
              {existing
                ? <p className="pdc__ok"><CheckCircle2 size={20} aria-hidden="true" />You called {existing.bucket}. Points land when the over ends.</p>
                : <button type="button" className="btn btn--primary" disabled={!pick || busy} onClick={submit}>{busy ? 'Locking in' : !pick ? 'Choose a range' : user ? `Lock in ${pick}` : `Add your name to lock in ${pick}`}</button>}
              {existing && v && <ShareButton title="Share your call" label="Share your call" text={`I called ${existing.bucket} runs for over ${target.over + 1} of ${v.teams[0].short} v ${v.teams[1].short} on Krikbuzz. What's yours?`} path={`/matches/${id}`} />}
              <Points rows={[['10', 'Right range'], ['3', 'One range off'], ['0', 'Two off']]} />
            </div>
          </>
        ) : <Empty icon={Hourglass} title="Next match starts soon">Calls open for its first over in a few seconds.</Empty>}
      </section>

      <div className="pd__cols">
        <div>
          <Sheet title={now ? `Over ${now.over + 1}, being bowled` : 'Last over'}><RunningOver v={v} now={now} call={runningCall} /></Sheet>
          <Sheet title="At the crease"><AtCrease v={v} /></Sheet>
          {v && live && <Sheet title="Scoring by phase"><Phases v={v} live={live} over={crosses || !target ? null : target.over} /></Sheet>}
        </div>
        <div>
          <Sheet title="Your calls" end={user && mine.predictions.length ? <TextLink to="/profile">See all</TextLink> : null}>
            {user && <MyNumbers items={[['Points', stats?.points ?? 0], ['Rank', stats?.rank ? stats.rank : '-'], ['On target', `${stats?.exact ?? 0} of ${stats?.settled ?? 0}`], ['Streak', stats?.streak ?? 0]]} />}
            {mine.predictions.length ? (
              <ul className="pdl">
                {mine.predictions.slice(0, 5).map((p) => (
                  <li key={keyOf(p)}><span><b>Over {p.over + 1}: {p.bucket}</b><small>{p.status === 'void' ? 'The innings ended first' : p.actualRuns !== null && p.actualRuns !== undefined ? `It went for ${p.actualRuns}` : 'Not finished yet'}</small></span><Result status={p.status} points={p.points} /><strong className="num">{p.status === 'scored' ? `+${p.points}` : ''}</strong></li>
                ))}
              </ul>
            ) : <p className="pdx__none">{user ? 'Pick a range above. Each call shows here with what the over went for.' : 'Pick a range above and add your name. No email needed.'}</p>}
          </Sheet>
          <Sheet title="Leaderboard" end={<Toggle2 label="Leaderboard for" value={scope} onChange={setScope} options={[['match', 'This match'], ['season', 'Season']]} />}>
            <BoardRows rows={scope === 'match' ? matchBoard : m.leaderboard || []} user={user} note={(r) => `${r.exact} right from ${plural(r.predictions, 'call')}`} />
            <TextLink to="/leaderboard">Full leaderboard</TextLink>
          </Sheet>
        </div>
      </div>
      <OtherMatches rows={others} onOpen={openDemo} />
    </div>
  );
}

/* ------------------------- live: pick the winner ------------------------- */
function LivePredict({ v, views, openMatch }) {
  const { user, openAuth } = useAuth();
  const toast = useToast();
  const [picks, setPicks] = useState(null);
  const [me, setMe] = useState(null);
  const [board, setBoard] = useState([]);
  const [sel, setSel] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!v) return;
    try { setPicks(await api(`/real/${encodeURIComponent(v.id)}/picks`)); } catch { setPicks(null); }
    if (user) { try { setMe(await api('/real/picks/me')); } catch { /* keep last */ } }
    try { setBoard((await api('/real/picks/board')).leaderboard); } catch { /* keep last */ }
  }, [v?.id, user]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel(null); load(); }, [load]);

  async function submit() {
    if (!user) { openAuth('signup'); return; }
    if (!sel) return;
    setBusy(true);
    try {
      await api(`/real/${encodeURIComponent(v.id)}/pick`, { method: 'POST', body: { team: sel } });
      toast(`Picked ${sel}. ${v.state === 'upcoming' ? '10' : '5'} points if they win.`, 'ok');
      setSel(null);
      load();
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  }

  const more = views.filter((x) => x.state !== 'result' && x.id !== v?.id).slice(0, 6);
  if (!v) return <div className="group"><Empty icon={Target} title="Choose a match to pick a winner" action={<Link to="/matches" className="btn btn--primary">Browse matches</Link>} /></div>;
  const mine = picks?.mine;
  const chosen = sel || mine?.team;
  const total = picks?.total || 0;
  const closed = v.state === 'result';
  const settled = me ? me.settled : 0;
  const rank = user ? board.find((r) => r.userId === Number(user.id))?.rank : null;
  const short = (name) => v.teams.find((t) => t.name === name)?.short || name;
  const colors = teamColors(v.teams);
  const share = v.teams.map((t) => (total ? Math.round(((picks?.counts || []).find((c) => c.team === t.name)?.n || 0) / total * 100) : 0));

  return (
    <div className="pd">
      <section className="pdx pdx--call" aria-labelledby="q">
        <div className="pdq">
          <h2 id="q">{closed ? (picks?.winner ? `${picks.winner} won` : v.status || 'Match over') : 'Who will win?'}</h2>
          <p>{closed ? 'Picks are closed' : v.state === 'live' ? 'In play' : v.startsAt ? `Starts ${fmtDate(v.startsAt)}` : 'Not started'}</p>
        </div>
        <div className="pdw" role="group" aria-label="Pick the winner">
          {v.teams.map((t, i) => (
            <button key={t.name} type="button" className={picks?.winner === t.name ? 'is-winner' : ''} style={{ '--tc': colors[i] }} aria-pressed={chosen === t.name} disabled={closed} onClick={() => setSel(t.name)}>
              <TeamLogo team={t} size={56} />
              <span><b>{t.name}</b><small className="num">{t.score ? `${scoreOf(t.score)}${t.score.overs ? ` in ${t.score.overs} overs` : ''}` : 'Yet to bat'}</small></span>
              <em className="num">{total ? `${share[i]}%` : ''}</em>
            </button>
          ))}
        </div>
        {total > 0 && <div className="pdw__bar" role="img" aria-label={v.teams.map((t, i) => `${t.short} ${share[i]}%`).join(', ')}>{v.teams.map((t, i) => <i key={t.name} style={{ flexGrow: share[i], background: colors[i] }} />)}</div>}
        <p className="pdx__none">{total ? `% is how ${plural(total, 'fan')} picked it` : closed ? 'Nobody picked this match.' : 'No picks yet. Yours would be the first.'}</p>
        {mine && !sel && <p className="pdc__ok">{mine.status === 'won' ? <><CheckCircle2 size={20} aria-hidden="true" />You picked {short(mine.team)}: +{mine.points} points</> : mine.status === 'lost' ? `You picked ${short(mine.team)}. No points this time.` : mine.status === 'void' ? 'No result, so your pick is void.' : `You picked ${short(mine.team)}. You can change it until the match ends.`}</p>}
        <div className="pdc">
          {!closed && <button type="button" className="btn btn--primary" disabled={!!user && (!sel || busy || sel === mine?.team)} onClick={submit}>{!user ? 'Sign in to pick' : busy ? 'Saving' : sel && sel !== mine?.team ? (mine ? `Change to ${short(sel)}` : `Pick ${short(sel)}`) : mine ? 'Choose the other team to change' : 'Choose a team'}</button>}
          <Points rows={[['10', 'Right, picked before the start'], ['5', 'Right, picked in play'], ['0', 'Wrong or no result']]} />
        </div>
      </section>

      <OtherMatches rows={more} onOpen={openMatch} />

      <div className="pd__cols">
        <div>
          <Sheet title="Your picks" end={user && me?.picks?.length > 5 ? <TextLink to="/profile">See all</TextLink> : null}>
            {user && me && <MyNumbers items={[['Points', me.points], ['Rank', rank || '-'], ['Right', `${me.won} of ${settled}`]]} />}
            {me?.picks?.length ? (
              <ul className="pdl">{me.picks.slice(0, 5).map((p) => <li key={p.matchId}><span><b>{p.team}</b><small>{p.match}, {ago(p.at)}</small></span><Result status={p.status} points={p.points} /><strong className="num">{p.points ? `+${p.points}` : ''}</strong></li>)}</ul>
            ) : <p className="pdx__none">Your picks and their results show here.</p>}
          </Sheet>
        </div>
        <div>
          <Sheet title="Leaderboard" end={<TextLink to="/leaderboard?board=picks">See all</TextLink>}>
            <BoardRows rows={board} user={user} note={(r) => `${r.won} right from ${plural(r.picks, 'pick')}`} />
          </Sheet>
        </div>
      </div>
    </div>
  );
}

export default function Predict({ mode, v, views, m, overTick, openMatch, demoViews, openDemo }) {
  return (
    <div className="page">
      <PageHeader title="Predict" sub={mode === 'demo' ? 'Call the runs in each over' : 'Pick the winner of each match'} end={<Link to="/leagues" className="btn btn--secondary btn--sm"><UsersRound size={16} aria-hidden="true" />Friends leagues</Link>} />
      {mode === 'demo'
        ? <DemoPredict key={m.match?.id} m={m} v={v} overTick={overTick} demoViews={demoViews} openDemo={openDemo} />
        : <><MatchSwitch v={v} to="/matches" /><LivePredict v={v} views={views} openMatch={openMatch} /></>}
    </div>
  );
}
