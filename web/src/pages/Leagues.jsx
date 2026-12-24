// Friends leagues: a private table for people who share a code.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Users } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { Link, navigate } from '../router.jsx';
import { PageHeader, Avatar, Empty, useToast } from '../components/ui.jsx';
import ShareButton from '../components/Share.jsx';
import { fmtDate, plural } from '../lib/format.js';

/** Runs an action now, or right after the fan has given a name. */
function useWithName() {
  const { user } = useAuth();
  const next = useRef(null);
  useEffect(() => { if (user && next.current) { const f = next.current; next.current = null; f(); } }, [user]);
  return (f) => { if (user) { f(); return; } next.current = f; window.dispatchEvent(new Event('kb:askname')); };
}

export default function Leagues() {
  const { user } = useAuth();
  const withName = useWithName();
  const [list, setList] = useState(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!user) { setList([]); return; } api('/leagues').then((r) => setList(r.leagues)).catch((e) => { setList([]); setErr({ list: e.message }); }); }, [user]);

  const make = (e) => {
    e.preventDefault();
    if (name.trim().length < 2) { setErr({ make: 'Enter a name of 2 to 40 characters' }); return; }
    withName(async () => {
      setBusy(true); setErr({});
      try { navigate(`/leagues/${(await api('/leagues', { method: 'POST', body: { name } })).league.code}`); } catch (x) { setErr({ make: x.message }); } finally { setBusy(false); }
    });
  };
  const join = (e) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(c)) { setErr({ join: 'A code has 6 letters and numbers' }); return; }
    navigate(`/leagues/${c}`);
  };
  return (
    <div className="page">
      <PageHeader title="Friends leagues" sub="Your own table, for people you know" />
      <div className="lgx">
        <form className="pdx" onSubmit={make} noValidate>
          <header><h2>Start a league</h2></header>
          <label className="field"><span>League name</span><input className="input" value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setErr({}); }} placeholder="Office XI" aria-invalid={!!err.make || undefined} /></label>
          {err.make && <p className="err" role="alert">{err.make}</p>}
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>Start the league</button>
        </form>
        <form className="pdx" onSubmit={join} noValidate>
          <header><h2>Join with a code</h2></header>
          <label className="field"><span>Code from a friend</span><input className="input lgx__code" value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" onChange={(e) => { setCode(e.target.value); setErr({}); }} placeholder="K7RTXM" aria-invalid={!!err.join || undefined} /></label>
          {err.join && <p className="err" role="alert">{err.join}</p>}
          <button type="submit" className="btn btn--secondary btn--block">Find the league</button>
        </form>
      </div>
      <section className="pdx">
        <header><h2>Your leagues</h2></header>
        {err.list && <p className="err" role="alert">{err.list}</p>}
        {list === null ? <div className="skel" style={{ height: 90 }} /> : list.length ? (
          <ul className="lgl">{list.map((l) => <li key={l.code}><Link to={`/leagues/${l.code}`}><Users size={22} aria-hidden="true" /><span><b>{l.name}</b><small>{plural(l.members, 'fan')}, started by {l.owner}</small></span><ChevronRight size={20} aria-hidden="true" /></Link></li>)}</ul>
        ) : <p className="pdx__none">None yet. Start one and send the code to your friends. Over calls and winner picks made after that count.</p>}
      </section>
    </div>
  );
}

export function League({ code, overTick }) {
  const { user } = useAuth();
  const toast = useToast();
  const withName = useWithName();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api(`/leagues/${encodeURIComponent(code)}`).then((r) => { setD(r); setErr(''); }).catch((e) => setErr(e.message)), [code]);
  useEffect(() => { load(); }, [load, user?.id, overTick]);
  useEffect(() => { const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);

  if (!d) return <div className="page"><PageHeader title="Friends league" />{err ? <div className="panel"><Empty title={err} action={<Link to="/leagues" className="btn btn--primary">Friends leagues</Link>}>Check the code with the friend who sent it.</Empty></div> : <div className="skel" style={{ height: 320 }} />}</div>;
  const { league, member, table } = d;
  const mine = user && Number(user.id) === league.ownerId;
  const join = () => withName(async () => { setBusy(true); try { await api(`/leagues/${league.code}/join`, { method: 'POST', body: {} }); toast(`You're in ${league.name}`, 'ok'); await load(); } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); } });
  const leave = async () => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(mine ? `Close ${league.name} for all ${league.members} fans? This cannot be undone.` : `Leave ${league.name}?`)) return;
    try { await api(`/leagues/${league.code}/leave`, { method: 'POST', body: {} }); toast(mine ? 'League closed' : `You left ${league.name}`, 'info'); navigate('/leagues'); } catch (e) { toast(e.message, 'err'); }
  };
  if (!member) {
    return (
      <div className="page">
        <section className="pdx lgj">
          <h1>{league.name}</h1>
          <p>{league.owner} started this league. {plural(league.members, 'fan')} so far. Call the runs in each over and see who comes out on top.</p>
          <button type="button" className="btn btn--primary" disabled={busy} onClick={join}>Join the league</button>
        </section>
      </div>
    );
  }
  const max = Math.max(1, ...table.map((r) => r.points));
  return (
    <div className="page">
      <PageHeader title={league.name} sub={`${plural(league.members, 'fan')}, counting from ${fmtDate(new Date(league.createdAt).toISOString())}`} end={<Link to="/predict" className="btn btn--primary btn--sm">Call an over</Link>} />
      <section className="pdx lgi">
        <div><p>Code to join</p><b className="num">{league.code}</b></div>
        <ShareButton title="Invite friends" label="Invite friends" className="btn btn--primary" text={`Join my cricket league "${league.name}" on Krikbuzz. Code: ${league.code}`} path={`/leagues/${league.code}`} />
      </section>
      <section className="pdx">
        <header><h2>Table</h2></header>
        <ol className="lgt">
          {table.map((r) => {
            const me = user && Number(user.id) === r.userId;
            return <li key={r.userId} className={me ? 'is-me' : ''}><span className="num">{r.rank}</span><Avatar name={r.name} /><span><b>{r.name}{me ? ' (you)' : ''}</b><small>{r.calls ? `${r.hits} right from ${plural(r.calls, 'call')}` : 'No calls yet'}</small><i aria-hidden="true" style={{ width: `${(Math.max(0, r.points) / max) * 100}%` }} /></span><strong className="num">{r.points}</strong></li>;
          })}
        </ol>
        {table.length < 2 && <p className="pdx__none">Only you so far. Invite someone to play against.</p>}
      </section>
      <p className="note">Calls in any simulator match and winner picks on real matches both count. <button type="button" onClick={leave}>{mine ? 'Close this league' : 'Leave this league'}</button></p>
    </div>
  );
}
