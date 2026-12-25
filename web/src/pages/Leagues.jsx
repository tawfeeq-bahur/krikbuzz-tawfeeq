// Friends leagues: a private table for people who share a code.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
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
    if (code.length !== 6) { setErr({ join: 'A code has 6 letters and numbers' }); return; }
    navigate(`/leagues/${code}`);
  };
  // A pasted invite link works as well as the code.
  const typeCode = (v) => { setErr({}); setCode((/leagues\/([a-z0-9]{6})/i.exec(v)?.[1] || v).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)); };

  const mine = (
    <section className="lgm" aria-label="Your leagues">
      <h2>Your leagues</h2>
      {err.list && <p className="err" role="alert">{err.list}</p>}
      {list === null ? <div className="skel" style={{ height: 120 }} /> : (
        <ul>{list.map((l) => (
          <li key={l.code}><Link to={`/leagues/${l.code}`}>
            <span className="lgm__rk num"><b>{l.rank || '-'}</b><small>of {l.members}</small></span>
            <span className="lgm__n"><b>{l.name}</b><small>{plural(l.points, 'point')}, started by {Number(user?.id) === l.ownerId ? 'you' : l.owner}</small></span>
            <ChevronRight size={20} aria-hidden="true" />
          </Link></li>
        ))}</ul>
      )}
    </section>
  );
  return (
    <div className="page">
      <PageHeader title="Friends leagues" sub="Your own table, for people you know" />
      {(list?.length > 0 || err.list) && mine}
      <div className="lgx">
        <form className="pdx lgn" onSubmit={make} noValidate>
          <div className="lgn__f">
            <h2>Start a league</h2>
            <p>Name it, then send the ticket to your friends.</p>
            <label className="field"><span>League name</span><input className="input" value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setErr({}); }} placeholder="Office XI" aria-invalid={!!err.make || undefined} /></label>
            {err.make && <p className="err" role="alert">{err.make}</p>}
            <button type="submit" className="btn btn--primary" disabled={busy}>Start the league</button>
          </div>
          <Ticket name={name.trim() || 'Office XI'} faint={!name.trim()} owner={user?.name || 'you'} />
        </form>
        <form className="pdx lgc" onSubmit={join} noValidate>
          <h2>Join with a code</h2>
          <p>Six letters and numbers, printed on your friend's ticket.</p>
          <label className="lgc__in">
            <span className="sr-only">Code from a friend</span>
            <input value={code} autoCapitalize="characters" autoComplete="off" spellCheck="false" onChange={(e) => typeCode(e.target.value)} aria-invalid={!!err.join || undefined} />
            {Array.from({ length: 6 }, (_, i) => <i key={i} aria-hidden="true" className={i === Math.min(code.length, 5) ? 'is-next' : ''}>{code[i] || ''}</i>)}
          </label>
          {err.join && <p className="err" role="alert">{err.join}</p>}
          <button type="submit" className="btn btn--secondary">Find the league</button>
        </form>
      </div>
      <section className="pdx lgs">
        <h2>What scores points</h2>
        <dl>
          <div><dt className="num">10</dt><dd>Right range for an over</dd></div>
          <div><dt className="num">3</dt><dd>One range off</dd></div>
          <div><dt className="num">10</dt><dd>Winner picked before a real match starts</dd></div>
          <div><dt className="num">5</dt><dd>Winner picked while it is live</dd></div>
        </dl>
        <p>Only calls made after the league starts count, so everyone begins level.</p>
      </section>
    </div>
  );
}

/** The invite, drawn as a match ticket. Without a code it shows where the code will be. */
function Ticket({ name, owner, code, faint }) {
  return (
    <div className="tkt" aria-hidden={code ? undefined : true}>
      <div className="tkt__a"><small>Friends league</small><b className={faint ? 'is-faint' : ''}>{name}</b><small>Started by {owner}</small></div>
      <div className="tkt__b"><small>{code ? 'Code to join' : 'Your code goes here'}</small><span className="num">{Array.from({ length: 6 }, (_, i) => <i key={i}>{code?.[i] || ''}</i>)}</span></div>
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
      <div className="lgd">
      <section className="pdx lgi">
        <Ticket name={league.name} owner={mine ? 'you' : league.owner} code={league.code} />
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
      </div>
      <p className="note">Calls in any simulator match and winner picks on real matches both count. <button type="button" onClick={leave}>{mine ? 'Close this league' : 'Leave this league'}</button></p>
    </div>
  );
}
