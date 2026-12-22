import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, Check, Trophy, BarChart3, Star, Target, History, ArrowRight, CheckCircle2, CircleDot, XCircle, Clock, LogIn } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { nextOverFrom } from '../hooks/useMatch.js';
import { Link } from '../router.jsx';
import { Avatar, Empty, useToast } from '../components/ui.jsx';
import { TeamBadge, ago } from '../components/kit.jsx';
import { MatchSwitch, PageTitle } from '../components/match-ui.jsx';

const BUCKETS = [{ id: '0-5', label: 'Quiet' }, { id: '6-10', label: 'Steady' }, { id: '11+', label: 'Big' }];
const keyOf = (p) => `${p.cycle}-${p.innings}-${p.over}`;

function useCountdown(intervalMs, lastTs, ballsLeftInOver) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  if (!intervalMs || !lastTs || ballsLeftInOver === null) return null;
  const ms = Math.max(0, lastTs + intervalMs * ballsLeftInOver - now);
  const s = Math.ceil(ms / 1000);
  return `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function Stats({ points, rank, accuracy }) {
  return (
    <div className="kcard stats3">
      <div><Star size={26} aria-hidden="true" fill="currentColor" /><b className="num">{points ?? 0}</b><small>Points</small></div>
      <div><Trophy size={26} aria-hidden="true" /><b className="num">{rank ? `Rank #${rank}` : 'Unranked'}</b></div>
      <div><Target size={26} aria-hidden="true" /><b className="num">{accuracy ?? 0}%</b><small>Accuracy</small></div>
    </div>
  );
}

function Board({ rows, user, to = '/leaderboard', unit = 'pts' }) {
  return (
    <section className="kcard bprev">
      <div className="bprev__h"><h2><Trophy size={22} aria-hidden="true" />Leaderboard preview</h2><Link to={to} className="sechead__link">View full leaderboard <ArrowRight size={16} aria-hidden="true" /></Link></div>
      {rows.length ? (
        <ol>{rows.slice(0, 5).map((r) => (
          <li key={r.userId} className={user && Number(user.id) === r.userId ? 'is-me' : ''}>
            <span className="num bprev__r">{r.rank}</span><span className={`medal medal--${r.rank}`}>{r.rank}</span><Avatar name={r.name} /><span className="bprev__n">{r.name}</span><b className="num">{r.points.toLocaleString()} {unit}</b>
          </li>
        ))}</ol>
      ) : <p className="muted pad">No scores yet - be the first.</p>}
    </section>
  );
}

/* ------------------------- demo: next-over runs ------------------------- */
function DemoPredict({ m, v, overTick }) {
  const { user, openAuth } = useAuth();
  const toast = useToast();
  const target = useMemo(() => nextOverFrom(m.live), [m.live]);
  const [mine, setMine] = useState({ predictions: [], me: null });
  const [stats, setStats] = useState(null);
  const [counts, setCounts] = useState(null);
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const tKey = target ? keyOf(target) : '';

  const loadMine = useCallback(async () => {
    if (!user) { setMine({ predictions: [], me: null }); setStats(null); return; }
    try { setMine(await api('/matches/demo/predictions/me')); } catch { /* ignore */ }
    try { setStats(await api('/me/stats')); } catch { /* ignore */ }
  }, [user]);
  useEffect(() => { loadMine(); }, [loadMine, overTick]);
  useEffect(() => { setPick(null); if (!target) return; api('/matches/demo/predictions/open').then((r) => { if (keyOf(r) === tKey) setCounts(r.counts); }).catch(() => {}); }, [tKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (m.poll?.counts && target && keyOf(m.poll) === tKey) setCounts(m.poll.counts); }, [m.poll, tKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const existing = mine.predictions.find((p) => target && keyOf(p) === tKey);
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0;
  const cur = m.live?.innings[m.live.current - 1];
  const inOver = cur ? cur.legalBalls % 6 : 0;
  const ballsLeft = target && cur && target.innings === cur.number ? (inOver === 0 && cur.legalBalls > 0 ? 0 : 6 - inOver) : null;
  const lastTs = m.balls[m.balls.length - 1]?.ts;
  const countdown = useCountdown(m.match?.ballIntervalMs, lastTs, ballsLeft);
  const batName = target && cur ? (target.innings === cur.number ? v?.teams[v.batIdx]?.name : v?.teams.find((t) => t.code === cur.bowlingTeam)?.name) : null;

  async function submit() {
    if (!user) { openAuth('signup'); return; }
    if (!pick || existing || !target) return;
    setBusy(true);
    try {
      const r = await api('/matches/demo/predictions', { method: 'POST', body: { innings: target.innings, over: target.over, bucket: pick } });
      setCounts(r.counts);
      toast(`Locked in ${pick} for over ${target.over + 1}. Good luck!`, 'ok');
      loadMine();
    } catch (e) {
      toast(e.status === 423 ? 'Too late - that over just started. Try the next one!' : e.message, e.status === 409 ? 'warn' : 'err');
      loadMine();
    } finally { setBusy(false); }
  }
  const chosen = existing?.bucket || pick;

  return (
    <>
      <section className="kcard predict2">
        <div className="predict2__over"><span className="predict2__ball" aria-hidden="true" />Next over · Over {target ? target.over + 1 : '-'}</div>
        <h2>How many runs will {batName || 'they'} score?</h2>
        <p className="predict2__hint"><Lock size={15} aria-hidden="true" />{existing ? 'Locked in - points land when the over ends' : 'Prediction closes when the over starts'}</p>
        <div className="predict2__buckets" role="group" aria-label="Runs in the next over">
          {BUCKETS.map((b) => (
            <button key={b.id} type="button" className="pbucket" aria-pressed={chosen === b.id} disabled={!!existing || !target} onClick={() => setPick(b.id)}>
              {chosen === b.id && <span className="pbucket__tick"><Check size={14} aria-hidden="true" /></span>}
              <b>{b.id}</b><small>{b.label}</small>
            </button>
          ))}
        </div>
        {!existing && (user
          ? <button type="button" className="btn btn--primary btn--block btn--lg" disabled={!pick || busy || !target} onClick={submit}>{busy ? 'Submitting...' : 'Submit prediction'}</button>
          : <button type="button" className="btn btn--primary btn--block btn--lg" onClick={() => openAuth('signup')}><LogIn size={18} aria-hidden="true" />Sign in to predict</button>)}
        <p className="predict2__rules"><Trophy size={16} aria-hidden="true" />10 pts exact · 3 pts adjacent bucket</p>
      </section>

      {(existing || pick) && (
        <div className="kcard yourpick">
          <span><Target size={20} aria-hidden="true" />Your pick: <b>{chosen}</b> · {BUCKETS.find((b) => b.id === chosen)?.label}</span>
          <span className="yourpick__sep" />
          <span><Clock size={18} aria-hidden="true" />Open until over starts {countdown && <b className="timer num">{countdown}</b>}</span>
        </div>
      )}

      <section className="kcard fanp">
        <div className="fanp__h"><h2><BarChart3 size={22} aria-hidden="true" />Fan predictions</h2><span>{total.toLocaleString()} fan{total === 1 ? '' : 's'}</span></div>
        {BUCKETS.map((b) => {
          const pct = total ? Math.round(((counts?.[b.id] || 0) / total) * 100) : 0;
          return <div key={b.id} className="fanp__row"><b>{b.id}</b><span>{b.label}</span><span className="fanp__bar"><span style={{ width: `${pct}%` }} /></span><b className="num">{pct}%</b></div>;
        })}
      </section>

      {user && <Stats points={stats?.points ?? mine.me?.points} rank={stats?.rank ?? mine.me?.rank} accuracy={stats?.accuracy} />}

      {user && (
        <section className="kcard recent">
          <div className="bprev__h"><h2><History size={22} aria-hidden="true" />Recent predictions</h2><Link to="/profile" className="sechead__link">View all <ArrowRight size={16} aria-hidden="true" /></Link></div>
          {mine.predictions.length ? (
            <ul>{mine.predictions.slice(0, 5).map((p) => (
              <li key={keyOf(p)}>
                <span>Over {p.over + 1} · {p.actualRuns !== null && p.actualRuns !== undefined ? `${p.actualRuns} runs` : p.bucket}</span>
                {p.status === 'open' ? <span className="res res--open"><CircleDot size={14} aria-hidden="true" />Pending</span>
                  : p.points === 10 ? <span className="res res--ok"><CheckCircle2 size={14} aria-hidden="true" />Correct</span>
                    : p.points === 3 ? <span className="res res--close"><CheckCircle2 size={14} aria-hidden="true" />Close</span>
                      : <span className="res res--no"><XCircle size={14} aria-hidden="true" />{p.status === 'void' ? 'Void' : 'Missed'}</span>}
                <b className="num">{p.status === 'scored' ? `+${p.points} pts` : ''}</b>
              </li>
            ))}</ul>
          ) : <p className="muted pad">Your calls show here once you predict.</p>}
        </section>
      )}

      <Board rows={m.leaderboard || []} user={user} />
    </>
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
    if (user) { try { setMe(await api('/real/picks/me')); } catch { /* ignore */ } }
    try { setBoard((await api('/real/picks/board')).leaderboard); } catch { /* ignore */ }
  }, [v?.id, user]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel(null); load(); }, [load]);

  async function submit() {
    if (!user) { openAuth('signup'); return; }
    if (!sel) return;
    setBusy(true);
    try {
      await api(`/real/${encodeURIComponent(v.id)}/pick`, { method: 'POST', body: { team: sel } });
      toast(`Locked in ${sel}. ${v.state === 'upcoming' ? '10' : '5'} points if they win.`, 'ok');
      setSel(null);
      load();
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  }

  const open = views.filter((x) => x.state !== 'result' && x.id !== v?.id).slice(0, 6);
  if (!v) return <div className="kcard"><Empty icon={Target} title="Pick a match first"><Link to="/matches" className="link">Browse matches</Link></Empty></div>;
  const mine = picks?.mine;
  const chosen = sel || mine?.team;
  const total = picks?.total || 0;
  const closed = v.state === 'result';
  const settled = me ? me.settled : 0;

  return (
    <>
      <section className="kcard predict2">
        <div className="predict2__over"><span className="predict2__ball" aria-hidden="true" />{closed ? 'Match over' : v.state === 'live' ? 'Live now · late pick' : 'Before the start'}</div>
        <h2>{closed ? (picks?.winner ? `${picks.winner} won` : v.status) : 'Who will win this match?'}</h2>
        <p className="predict2__hint"><Lock size={15} aria-hidden="true" />{closed ? 'Picks are closed for this match' : v.state === 'live' ? 'Picks made during the match score 5 points' : 'Picks before the start score 10 points'}</p>
        <div className="predict2__buckets predict2__buckets--2" role="group" aria-label="Pick the winner">
          {v.teams.map((t) => (
            <button key={t.name} type="button" className={`pbucket pbucket--team ${picks?.winner === t.name ? 'is-winner' : ''}`} aria-pressed={chosen === t.name} disabled={closed} onClick={() => setSel(t.name)}>
              {chosen === t.name && <span className="pbucket__tick"><Check size={14} aria-hidden="true" /></span>}
              <TeamBadge team={t} size={44} /><b>{t.short}</b><small>{t.name}</small>
            </button>
          ))}
        </div>
        {!closed && (user
          ? <button type="button" className="btn btn--primary btn--block btn--lg" disabled={!sel || busy || sel === mine?.team} onClick={submit}>{busy ? 'Submitting...' : mine ? 'Change my pick' : 'Submit prediction'}</button>
          : <button type="button" className="btn btn--primary btn--block btn--lg" onClick={() => openAuth('signup')}><LogIn size={18} aria-hidden="true" />Sign in to pick</button>)}
        <p className="predict2__rules"><Trophy size={16} aria-hidden="true" />10 pts before the start · 5 pts once live</p>
      </section>

      {mine && (
        <div className="kcard yourpick">
          <span><Target size={20} aria-hidden="true" />Your pick: <b>{mine.team}</b></span>
          <span className="yourpick__sep" />
          <span>{mine.status === 'won' ? <span className="res res--ok"><CheckCircle2 size={14} aria-hidden="true" />+{mine.points} pts</span> : mine.status === 'lost' ? <span className="res res--no"><XCircle size={14} aria-hidden="true" />No points</span> : mine.status === 'void' ? 'Void (no result)' : <><Clock size={18} aria-hidden="true" />Waiting for the result</>}</span>
        </div>
      )}

      <section className="kcard fanp">
        <div className="fanp__h"><h2><BarChart3 size={22} aria-hidden="true" />Fan predictions</h2><span>{total.toLocaleString()} fan{total === 1 ? '' : 's'}</span></div>
        {(picks?.counts || v.teams.map((t) => ({ team: t.name, n: 0 }))).map((c) => {
          const pct = total ? Math.round((c.n / total) * 100) : 0;
          const t = v.teams.find((x) => x.name === c.team);
          return <div key={c.team} className="fanp__row"><b>{t?.short || c.team}</b><span>{c.team}</span><span className="fanp__bar"><span style={{ width: `${pct}%` }} /></span><b className="num">{pct}%</b></div>;
        })}
      </section>

      {user && me && <Stats points={me.points} rank={board.find((r) => r.userId === Number(user.id))?.rank} accuracy={settled ? Math.round((me.won / settled) * 100) : 0} />}

      {user && me?.picks?.length > 0 && (
        <section className="kcard recent">
          <div className="bprev__h"><h2><History size={22} aria-hidden="true" />Recent predictions</h2></div>
          <ul>{me.picks.slice(0, 5).map((p) => (
            <li key={p.matchId}>
              <span>{p.match} · <b>{p.team}</b><small> {ago(p.at)}</small></span>
              {p.status === 'won' ? <span className="res res--ok"><CheckCircle2 size={14} aria-hidden="true" />Correct</span> : p.status === 'lost' ? <span className="res res--no"><XCircle size={14} aria-hidden="true" />Wrong</span> : p.status === 'void' ? <span className="res res--open">Void</span> : <span className="res res--open"><CircleDot size={14} aria-hidden="true" />Pending</span>}
              <b className="num">{p.points ? `+${p.points} pts` : ''}</b>
            </li>
          ))}</ul>
        </section>
      )}

      {open.length > 0 && (
        <section className="kcard list2">
          <div className="bprev__h pad"><h2><Target size={22} aria-hidden="true" />More matches to pick</h2></div>
          {open.map((x) => (
            <button key={x.id} type="button" className="list2__row" onClick={() => openMatch(x.id, '/predict')}>
              <TeamBadge team={x.teams[0]} size={28} /><span className="list2__name"><span><b>{x.teams[0].short}</b> vs <b>{x.teams[1].short}</b></span><small>{x.state === 'live' ? 'Live · 5 pts' : 'Upcoming · 10 pts'}</small></span><TeamBadge team={x.teams[1]} size={28} />
            </button>
          ))}
        </section>
      )}

      <Board rows={board} user={user} to="/leaderboard?board=picks" />
    </>
  );
}

export default function Predict({ mode, v, views, m, overTick, openMatch }) {
  return (
    <div className="page page--narrow">
      <PageTitle title="Predictions" sub="Make your call. Earn points." />
      <MatchSwitch v={v} to={mode === 'demo' ? '/scorecard' : '/matches'} />
      {mode === 'demo' ? <DemoPredict m={m} v={v} overTick={overTick} /> : <LivePredict v={v} views={views} openMatch={openMatch} />}
    </div>
  );
}
