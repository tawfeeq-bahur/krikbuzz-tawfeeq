import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Target, CheckCircle2, CircleDot, XCircle, Clock, LogIn, Hourglass } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { nextOverFrom } from '../hooks/useMatch.js';
import { Link } from '../router.jsx';
import { PageHeader, Section, TextLink, Avatar, Empty, Stats, TeamLogo, useToast } from '../components/ui.jsx';
import { MatchSwitch } from '../components/match.jsx';
import { ago } from '../lib/format.js';

const BUCKETS = [{ id: '0-5', label: 'Quiet over' }, { id: '6-10', label: 'Steady' }, { id: '11+', label: 'Big over' }];
const keyOf = (p) => `${p.cycle}-${p.innings}-${p.over}`;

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

/** How fans split, as horizontal bars inside one card. */
function Split({ rows, total }) {
  return (
    <Section title="How fans called it" action={<span className="sec__note" style={{ margin: 0 }}>{total.toLocaleString()} fan{total === 1 ? '' : 's'}</span>}>
      <div className="card split">
        {rows.map((r) => {
          const pct = total ? Math.round((r.n / total) * 100) : 0;
          return (
            <div key={r.id} className="split__row">
              <b>{r.id}</b>
              <span className="bar" role="img" aria-label={`${r.id}: ${pct} percent`}><span style={{ width: `${pct}%` }} /></span>
              <span className="num">{pct}%</span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function Board({ rows, user, to, unit = 'pts' }) {
  return (
    <Section title="Leaderboard" action={<TextLink to={to}>See all</TextLink>}>
      <div className="group">
        {rows.length ? rows.slice(0, 5).map((r) => (
          <div key={r.userId} className={`row ${user && Number(user.id) === r.userId ? 'is-me' : ''}`}>
            <span className={`rank ${r.rank <= 3 ? 'rank--top' : ''}`}>{r.rank}</span>
            <Avatar name={r.name} />
            <span className="row__main"><span className="row__title">{r.name}{user && Number(user.id) === r.userId ? ' (you)' : ''}</span></span>
            <span className="row__end num">{r.points.toLocaleString()} {unit}</span>
          </div>
        )) : <Empty small title="No scores yet">Make a call to get on the board.</Empty>}
      </div>
    </Section>
  );
}

/* ------------------------- demo: runs in the next over ------------------------- */
function DemoPredict({ m, v, overTick }) {
  const { user, openAuth } = useAuth();
  const toast = useToast();
  const id = m.match?.id || 'demo';
  const target = useMemo(() => nextOverFrom(m.live), [m.live]);
  const [mine, setMine] = useState({ predictions: [], me: null });
  const [stats, setStats] = useState(null);
  const [counts, setCounts] = useState(null);
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const tKey = target ? keyOf(target) : '';

  const loadMine = useCallback(async () => {
    if (!user) { setMine({ predictions: [], me: null }); setStats(null); return; }
    try { setMine(await api(`/matches/${id}/predictions/me`)); } catch { /* keep last */ }
    try { setStats(await api(`/me/stats?match=${id}`)); } catch { /* keep last */ }
  }, [user, id]);
  useEffect(() => { loadMine(); }, [loadMine, overTick]);
  useEffect(() => { setPick(null); setCounts(null); if (!target) return; api(`/matches/${id}/predictions/open`).then((r) => { if (keyOf(r) === tKey) setCounts(r.counts); }).catch(() => {}); }, [tKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (m.poll?.counts && target && keyOf(m.poll) === tKey) setCounts(m.poll.counts); }, [m.poll, tKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const existing = mine.predictions.find((p) => target && keyOf(p) === tKey);
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0;
  const cur = m.live?.innings[m.live.current - 1];
  const inOver = cur ? cur.legalBalls % 6 : 0;
  const ballsLeft = target && cur && target.innings === cur.number ? (inOver === 0 && cur.legalBalls > 0 ? 0 : 6 - inOver) : null;
  const secs = useSecondsLeft(m.match?.ballIntervalMs, m.balls[m.balls.length - 1]?.ts, ballsLeft);
  const batName = target && cur ? (target.innings === cur.number ? v?.teams[v.batIdx]?.name : v?.teams.find((t) => t.code === cur.bowlingTeam)?.name) : null;

  async function submit() {
    if (!user) { openAuth('signup'); return; }
    if (!pick || existing || !target) return;
    setBusy(true);
    try {
      const r = await api(`/matches/${id}/predictions`, { method: 'POST', body: { innings: target.innings, over: target.over, bucket: pick } });
      setCounts(r.counts);
      toast(`Locked in ${pick} for over ${target.over + 1}`, 'ok');
      loadMine();
    } catch (e) {
      toast(e.status === 423 ? 'That over has started. Try the next one.' : e.message, e.status === 409 ? 'warn' : 'err');
      loadMine();
    } finally { setBusy(false); }
  }
  const chosen = existing?.bucket || pick;
  const points = stats?.points ?? mine.me?.points ?? 0;
  const rank = stats?.rank ?? mine.me?.rank;

  return (
    <div className="cols">
      <div>
      {target ? (
        <section className="card stack" style={{ gap: 'var(--s-4)' }} aria-labelledby="q">
          <div className="qhead">
            <span>Over {target.over + 1}{target.innings === 2 ? ', 2nd innings' : ''}</span>
            {secs !== null && !existing && <span className="num"><Clock size={13} aria-hidden="true" /> closes in {secs} s</span>}
          </div>
          <h2 id="q" className="qtitle">How many runs will {batName || 'the batting side'} score?</h2>
          <div className="buckets" role="group" aria-label="Runs in the over">
            {BUCKETS.map((b) => (
              <button key={b.id} type="button" className="bucket" aria-pressed={chosen === b.id} disabled={!!existing} onClick={() => setPick(b.id)}>
                {chosen === b.id && <span className="bucket__tick"><Check size={12} aria-hidden="true" /></span>}
                <b className="num">{b.id}</b><small>{b.label}</small>
              </button>
            ))}
          </div>
          {existing
            ? <p className="qhint qhint--ok"><CheckCircle2 size={16} aria-hidden="true" />Locked in. Points land when the over ends.</p>
            : user
              ? <button type="button" className="btn btn--primary btn--block" disabled={!pick || busy} onClick={submit}>{busy ? 'Locking in…' : pick ? `Lock in ${pick}` : 'Choose a range'}</button>
              : <button type="button" className="btn btn--primary btn--block" onClick={() => openAuth('signup')}><LogIn size={18} aria-hidden="true" />Sign in to predict</button>}
          <p className="ptsline">10 points for the right range, 3 if you're one range off</p>
        </section>
      ) : (
        <div className="group"><Empty icon={Hourglass} title="Next match starts soon">The simulator restarts with a fresh match in a few seconds. Predictions open for its first over.</Empty></div>
      )}

      {target && <Split total={total} rows={BUCKETS.map((b) => ({ id: b.id, n: counts?.[b.id] || 0 }))} />}
      </div>
      <div className="rail">

      {user && <Stats items={[{ label: 'Points', value: points }, { label: 'Rank', value: rank ? `#${rank}` : '-' }, { label: 'Accuracy', value: `${stats?.accuracy ?? 0}%` }]} />}

      {user && (
        <Section title="Your recent calls" action={mine.predictions.length ? <TextLink to="/profile">See all</TextLink> : null}>
          <div className="group">
            {mine.predictions.length ? mine.predictions.slice(0, 5).map((p) => (
              <div key={keyOf(p)} className="row">
                <span className="row__main"><span className="row__title">Over {p.over + 1}: you said {p.bucket}</span><span className="row__meta">{p.actualRuns !== null && p.actualRuns !== undefined ? `It went for ${p.actualRuns}` : 'Over still to finish'}</span></span>
                <span className="row__end"><Result status={p.status} points={p.points} />{p.status === 'scored' && p.points > 0 && <b className="num" style={{ marginLeft: 8 }}>+{p.points}</b>}</span>
              </div>
            )) : <Empty small title="No calls yet">Your predictions show here.</Empty>}
          </div>
        </Section>
      )}

      <Board rows={m.leaderboard || []} user={user} to="/leaderboard" />
      </div>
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

  const more = views.filter((x) => x.state !== 'result' && x.id !== v?.id).slice(0, 5);
  if (!v) return <div className="group"><Empty icon={Target} title="Choose a match to pick a winner" action={<Link to="/matches" className="btn btn--primary">Browse matches</Link>} /></div>;
  const mine = picks?.mine;
  const chosen = sel || mine?.team;
  const total = picks?.total || 0;
  const closed = v.state === 'result';
  const settled = me ? me.settled : 0;
  const rank = user ? board.find((r) => r.userId === Number(user.id))?.rank : null;

  return (
    <div className="cols">
      <div>
      <section className="card stack" style={{ gap: 'var(--s-4)' }} aria-labelledby="q">
        <div className="qhead"><span>{closed ? 'Match over' : v.state === 'live' ? 'In play: 5 points' : 'Before the start: 10 points'}</span></div>
        <h2 id="q" className="qtitle">{closed ? (picks?.winner ? `${picks.winner} won` : v.status || 'Match over') : 'Who will win?'}</h2>
        <div className="buckets buckets--2" role="group" aria-label="Pick the winner">
          {v.teams.map((t) => (
            <button key={t.name} type="button" className={`bucket ${picks?.winner === t.name ? 'is-winner' : ''}`} aria-pressed={chosen === t.name} disabled={closed} onClick={() => setSel(t.name)}>
              {chosen === t.name && <span className="bucket__tick"><Check size={12} aria-hidden="true" /></span>}
              <TeamLogo team={t} size={36} /><b>{t.short}</b><small>{t.name}</small>
            </button>
          ))}
        </div>
        {mine && !sel && (
          <p className={`qhint ${mine.status === 'won' ? 'qhint--ok' : ''}`}>
            {mine.status === 'won' ? <><CheckCircle2 size={16} aria-hidden="true" />You picked {mine.team}: +{mine.points} points</>
              : mine.status === 'lost' ? <>You picked {mine.team}. No points this time.</>
                : mine.status === 'void' ? <>No result, so your pick is void.</>
                  : <><Clock size={16} aria-hidden="true" />You picked {mine.team}. Waiting for the result.</>}
          </p>
        )}
        {!closed && (user
          ? <button type="button" className="btn btn--primary btn--block" disabled={!sel || busy || sel === mine?.team} onClick={submit}>{busy ? 'Saving…' : sel ? (mine ? `Change pick to ${v.teams.find((t) => t.name === sel)?.short}` : `Pick ${v.teams.find((t) => t.name === sel)?.short}`) : mine ? 'Tap a team to change your pick' : 'Choose a team'}</button>
          : <button type="button" className="btn btn--primary btn--block" onClick={() => openAuth('signup')}><LogIn size={18} aria-hidden="true" />Sign in to pick</button>)}
        <p className="ptsline">You can change your pick until the match ends</p>
      </section>

      <Split total={total} rows={(picks?.counts || v.teams.map((t) => ({ team: t.name, n: 0 }))).map((c) => ({ id: v.teams.find((x) => x.name === c.team)?.short || c.team, n: c.n }))} />
      {more.length > 0 && (
        <Section title="More matches to pick">
          <div className="group">
            {more.map((x) => (
              <button key={x.id} type="button" className="row" onClick={() => openMatch(x.id, '/predict')}>
                <TeamLogo team={x.teams[0]} size={24} />
                <span className="row__main"><span className="row__title">{x.teams[0].short} v {x.teams[1].short}</span><span className="row__meta">{x.state === 'live' ? 'In play, 5 points' : 'Upcoming, 10 points'}</span></span>
                <TeamLogo team={x.teams[1]} size={24} />
              </button>
            ))}
          </div>
        </Section>
      )}

      </div>
      <div className="rail">

      {user && me && <Stats items={[{ label: 'Points', value: me.points }, { label: 'Rank', value: rank ? `#${rank}` : '-' }, { label: 'Accuracy', value: `${settled ? Math.round((me.won / settled) * 100) : 0}%` }]} />}

      {user && me?.picks?.length > 0 && (
        <Section title="Your recent picks">
          <div className="group">
            {me.picks.slice(0, 5).map((p) => (
              <div key={p.matchId} className="row">
                <span className="row__main"><span className="row__title">{p.team}</span><span className="row__meta">{p.match}, {ago(p.at)}</span></span>
                <span className="row__end"><Result status={p.status} points={p.points} />{p.points ? <b className="num" style={{ marginLeft: 8 }}>+{p.points}</b> : null}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Board rows={board} user={user} to="/leaderboard?board=picks" />
      </div>
    </div>
  );
}

export default function Predict({ mode, v, views, m, overTick, openMatch }) {
  return (
    <div className="page">
      <PageHeader title="Predict" sub={mode === 'demo' ? 'Call the runs in each over' : 'Pick the winner of each match'} />
      <MatchSwitch v={v} to="/matches" />
      {mode === 'demo' ? <DemoPredict key={m.match?.id} m={m} v={v} overTick={overTick} /> : <LivePredict v={v} views={views} openMatch={openMatch} />}
    </div>
  );
}
