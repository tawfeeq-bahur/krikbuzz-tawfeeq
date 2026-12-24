import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, UsersRound } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { nextOverFrom } from '../hooks/useMatch.js';
import { PageHeader, Avatar, TeamLogo } from '../components/ui.jsx';
import { Link } from '../router.jsx';
import { scoreOf } from '../components/match.jsx';
import { fmtDate, initials, plural } from '../lib/format.js';

const RANGES = ['0-5', '6-10', '11+'];
const SCOPES = [['picks', 'Real picks'], ['match', 'This match'], ['season', 'All time']];
const nth = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;

/** One shape for both boards. Points only come in two sizes, so the split follows from the total. */
function shape(r, picks) {
  const calls = picks ? r.picks : r.predictions;
  const right = picks ? r.won : r.exact;
  const small = picks ? 5 : 3;
  const big = picks ? Math.max(0, (r.points - 5 * right) / 5) : right; // picks: right ones made before the start
  const near = Math.max(0, Math.round((r.points - 10 * big) / small));
  return { ...r, calls, right, big, near, bigPts: big * 10, nearPts: near * small, pct: calls ? Math.round((right / calls) * 100) : 0, per: calls ? r.points / calls : 0 };
}

// Rim, face, inner ring and number for each metal.
const METAL = { 1: ['#A87400', '#F6C62F', '#FFE58A', '#8A2B06'], 2: ['#7C8797', '#C6CEDA', '#F1F4F8', '#24406F'], 3: ['#7E4319', '#CE8A57', '#F0C09A', '#5A2C0C'] };

function Coin({ place }) {
  const [edge, face, shine, ink] = METAL[place];
  const id = `coin${place}`;
  return (
    <svg className="pod__coin" viewBox="0 0 100 100" aria-hidden="true">
      <defs><linearGradient id={id} x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stopColor={shine} /><stop offset=".45" stopColor={face} /><stop offset="1" stopColor={edge} /></linearGradient></defs>
      <circle cx="53" cy="50" r="46" fill={edge} />
      <circle cx="47" cy="50" r="46" fill={`url(#${id})`} />
      <circle cx="47" cy="50" r="39" fill="none" stroke={edge} strokeOpacity=".55" strokeWidth="9" strokeDasharray="10.2 10.2" />
      <circle cx="47" cy="50" r="29" fill={shine} stroke={edge} strokeWidth="2" />
      <text x="47" y="62" textAnchor="middle" fontSize="35" fontWeight="800" fill={ink}>{place}</text>
    </svg>
  );
}

/** The top three on a solid podium. Drawn with CSS and SVG only, so it costs nothing to keep on screen. */
function Podium({ rows, isMe, picks }) {
  return (
    <ol className="pod">
      {[0, 1, 2].map((i) => [rows[i], i]).map(([r, i]) => (!r ? (
        <li key={i} className={`pod__p pod__p--${i + 1} is-open`}>
          <div className="pod__who"><span className="pod__face" aria-hidden="true"><i>?</i></span><b>Open</b></div>
          <div className="pod__stand"><Coin place={i + 1} /><span className="pod__cap" /><span className="pod__body" /></div>
        </li>
      ) : (
        <li key={i} className={`pod__p pod__p--${i + 1} ${isMe(r) ? 'is-me' : ''}`}>
          <div className="pod__who">
            <span className="pod__face" aria-hidden="true"><i>{initials(r.name)}</i></span>
            <b>{isMe(r) ? `${r.name} (you)` : r.name}</b>
            <strong className="num">{r.points.toLocaleString()}<small>points</small></strong>
            <span className="pod__n">{r.right} right from {plural(r.calls, picks ? 'pick' : 'call')}</span>
          </div>
          <div className="pod__stand"><Coin place={i + 1} /><span className="pod__cap" /><span className="pod__body" /></div>
        </li>
      )))}
    </ol>
  );
}

function headline(rows, picks) {
  const [a, b] = rows;
  if (!a) return picks ? ['Nobody is on the board yet', 'Pick the winner of a real match. The first right pick takes first place.'] : ['Nobody is on the board yet', 'Points land when each over ends. The first right call takes first place.'];
  if (!b) return [`${a.name} is the only one on the board`, picks ? 'One right pick puts you next to them.' : 'One right call puts you next to them.'];
  const gap = a.points - b.points;
  const need = Math.floor(gap / 10) + 1;
  const thing = picks ? 'pick' : 'call';
  if (!gap) return [`${a.name} and ${b.name} are level on ${a.points.toLocaleString()}`, `The next right ${thing} decides it.`];
  return [`${a.name} leads by ${gap.toLocaleString()}`, `${b.name} needs ${plural(need, `right ${thing}`)} to go past.`];
}

function Table({ rows, isMe, picks, other, otherLabel }) {
  const [sort, setSort] = useState('points');
  const sorted = useMemo(() => (sort === 'points' ? rows : [...rows].sort((a, b) => b[sort] - a[sort] || a.rank - b.rank)), [rows, sort]);
  const max = Math.max(1, ...rows.map((r) => r.points));
  const head = (id, text) => <th scope="col" aria-sort={sort === id ? 'descending' : 'none'}><button type="button" onClick={() => setSort(id)}>{text}</button></th>;
  const word = picks ? 'pick' : 'call';
  return (
    <section className="pdx lbt">
      <header>
        <h2>{plural(rows.length, 'fan')}</h2>
        <p className="lbt__key"><i />{picks ? 'Picked before the start, 10 each' : 'Right range, 10 each'}<i />{picks ? 'Picked in play, 5 each' : 'One range off, 3 each'}</p>
      </header>
      <div className="fill"><table>
        <thead><tr><th scope="col">Rank</th><th scope="col">Fan</th><th scope="col" className="lbt__bar">Points from</th>{head('pct', 'Right')}{head('per', `Per ${word}`)}{other && <th scope="col" className="lbt__o">{otherLabel}</th>}{head('points', 'Points')}</tr></thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.userId} className={isMe(r) ? 'is-me' : ''}>
              <td className="num">{r.rank}</td>
              <th scope="row"><span><Avatar name={r.name} /><span><b>{isMe(r) ? `${r.name} (you)` : r.name}{r.sample && <span className="tag-sample" title="A sample fan the simulator plays as">Sample</span>}</b><small>{plural(r.calls, word)}</small></span></span></th>
              <td className="lbt__bar"><div role="img" aria-label={`${r.bigPts} points at 10 each, ${r.nearPts} at ${picks ? 5 : 3} each`} title={`${r.big} at 10, ${r.near} at ${picks ? 5 : 3}`}><i style={{ width: `${(r.bigPts / max) * 100}%` }} /><i style={{ width: `${(r.nearPts / max) * 100}%` }} /></div></td>
              <td className="num">{r.pct}%</td>
              <td className="num">{r.per.toFixed(1)}</td>
              {other && <td className="num lbt__o">{other.get(r.userId)?.toLocaleString() ?? '-'}</td>}
              <td className="num"><strong>{r.points.toLocaleString()}</strong></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}

/** Real matches still open for picks. */
function OpenMatches({ views, onOpen }) {
  const rows = views.filter((x) => x.state !== 'result').slice(0, 3);
  return (
    <section className="pdx">
      <header><h2>Open for picks</h2></header>
      {rows.length ? (
        <ul className="pdo2 pdo2--one">
          {rows.map((x) => (
            <li key={x.id}><button type="button" onClick={() => onOpen(x.id)}>{x.teams.map((t) => <span key={t.name}><TeamLogo team={t} size={26} /><b>{t.name}</b><em className="num">{t.score ? scoreOf(t.score) : ''}</em></span>)}<small>{x.state === 'live' ? 'In play, 5 points' : `${x.startsAt ? `${fmtDate(x.startsAt)}, ` : ''}10 points`}</small></button></li>
          ))}
        </ul>
      ) : <p className="pdx__none">No real match is open right now. The simulator always has an over to call. <Link to="/predict" className="tbtn">Go to Predict</Link></p>}
    </section>
  );
}

function YourPlace({ rows, me, user, picks, scope, open, onJoin }) {
  const word = picks ? 'pick' : 'call';
  const i = me ? rows.findIndex((r) => r.userId === me.userId) : -1;
  const above = i > 0 ? rows[i - 1] : null;
  const below = i >= 0 ? rows[i + 1] : null;
  const would = 1 + rows.filter((r) => r.points > 10).length;
  const go = picks ? 'Pick a winner' : open ? `Call over ${open.over + 1}` : 'Make a call';
  return (
    <section className="pdx lby">
      <header><h2>Your place</h2></header>
      {me ? (
        <>
          <p className="lby__r"><b className="num">{nth(me.rank)}</b><span className="num">{me.points.toLocaleString()} points from {plural(me.calls, word)}</span></p>
          {above && <p>{above.points === me.points ? `Level with ${above.name}.` : `${above.name} is ${above.points - me.points} ahead. ${plural(Math.floor((above.points - me.points) / 10) + 1, `right ${word}`)} would take you past.`}</p>}
          {below && <p>{below.name} is {me.points - below.points ? `${me.points - below.points} behind` : 'level with you'}.</p>}
        </>
      ) : <p>{user ? `You have no ${word}s ${scope === 'match' ? 'in this match' : 'here'} yet.` : 'You are not on the board yet.'} {rows.length > 0 && `One right ${word}${picks ? ' before the start' : ''} is 10 points, enough for ${nth(would)}.`}</p>}
      {user ? <Link to="/predict" className="btn btn--primary">{go}</Link> : <button type="button" className="btn btn--primary" onClick={onJoin}>{picks ? 'Create an account' : 'Add your name'}</button>}
    </section>
  );
}

function Bests({ rows, picks }) {
  const word = picks ? 'pick' : 'call';
  // A fan with one lucky call shouldn't top the percentages.
  const min = Math.max(1, Math.round(Math.max(...rows.map((r) => r.calls)) / 3));
  const pool = rows.filter((r) => r.calls >= min);
  const top = (list, k) => list.reduce((a, b) => (b[k] > a[k] ? b : a));
  const items = [
    ['Most right', top(rows, 'right'), (r) => r.right],
    [`Most ${word}s made`, top(rows, 'calls'), (r) => r.calls],
    ['Highest share right', top(pool, 'pct'), (r) => `${r.pct}%`],
    [`Most points per ${word}`, top(pool, 'per'), (r) => r.per.toFixed(1)],
  ];
  return (
    <section className="pdx">
      <header><h2>Who's best at what</h2></header>
      <dl className="lbb">{items.map(([k, r, val]) => <div key={k}><dt>{k}</dt><dd>{r.name}</dd><dd className="num">{val(r)}</dd></div>)}</dl>
      {min > 1 && <p className="lbb__n">Shares and averages count fans with {min} or more {word}s.</p>}
    </section>
  );
}

function PointsGuide({ picks }) {
  return (
    <section className="pdx">
      <header><h2>How points work</h2></header>
      {picks ? (
        <dl className="lbb lbb--pts"><div><dt>Right winner, picked before the start</dt><dd className="num">10</dd></div><div><dt>Right winner, picked in play</dt><dd className="num">5</dd></div><div><dt>Wrong pick, tie or no result</dt><dd className="num">0</dd></div></dl>
      ) : (
        <table className="lbg">
          <thead><tr><td /><th scope="colgroup" colSpan={3}>The over goes for</th></tr><tr><th scope="col">You call</th>{RANGES.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>{RANGES.map((a, i) => <tr key={a}><th scope="row">{a}</th>{RANGES.map((b, j) => { const d = Math.abs(i - j); return <td key={b} className={`num d${d}`}>{[10, 3, 0][d]}</td>; })}</tr>)}</tbody>
        </table>
      )}
    </section>
  );
}

export default function Leaderboard({ overTick, mode, query, demoId = 'demo', m, views = [], openMatch, onSwitchMode }) {
  const { user, openAuth } = useAuth();
  const [scope, setScope] = useState(mode === 'live' || query?.get('board') === 'picks' ? 'picks' : 'season');
  const [got, setGot] = useState({ key: null });
  const [err, setErr] = useState('');
  const picks = scope === 'picks';
  const key = picks ? 'picks' : demoId;
  // The last table stays up while the next one loads, so nothing blinks after each over.
  useEffect(() => {
    let off = false;
    const load = picks
      ? api('/real/picks/board').then((d) => ({ picks: d.leaderboard }))
      : Promise.all([api(`/matches/${demoId}/leaderboard?limit=50`), api(`/matches/${demoId}/leaderboard?limit=50&scope=match`)]).then(([s, t]) => ({ season: s.leaderboard, match: t.leaderboard }));
    load.then((d) => { if (!off) { setGot({ key, ...d }); setErr(''); } }).catch((e) => !off && setErr(e.message));
    return () => { off = true; };
  }, [picks, key, overTick, user?.id, demoId]);

  const raw = got.key === key ? got[scope] : null;
  const rows = useMemo(() => (raw || []).map((r) => shape(r, picks)), [raw, picks]);
  const isMe = (r) => !!user && r.userId === Number(user.id);
  const me = rows.find(isMe);
  const other = useMemo(() => (picks || got.key !== key ? null : new Map((scope === 'season' ? got.match : got.season).map((r) => [r.userId, r.points]))), [got, scope, picks, key]);
  const open = !picks && m?.live ? nextOverFrom(m.live) : null;
  const teams = m?.match?.teams;
  const [title, sub] = headline(rows, picks);
  const join = () => (picks || mode !== 'demo' ? openAuth('signup') : window.dispatchEvent(new Event('kb:askname')));

  return (
    <div className="page">
      <PageHeader title="Leaderboard" sub={picks ? 'Winner picks on real matches' : `Over calls in the simulator${teams ? `, ${teams[0].code} v ${teams[1].code}` : ''}`}
        end={<div className="gf" role="group" aria-label="Leaderboard">{SCOPES.map(([id, text]) => <button key={id} type="button" aria-pressed={scope === id} onClick={() => setScope(id)}>{text}</button>)}</div>} />
      <Link to="/leagues" className="lgb"><UsersRound size={24} aria-hidden="true" /><span><b>Friends leagues</b><small>Play against people you know</small></span><ChevronRight size={20} aria-hidden="true" /></Link>
      {!raw && !err ? <div className="skel" style={{ height: 420 }} /> : (
        <div className="pd">
          <section className="pdx lbh">
              <h2>{err || title}</h2><p>{sub}</p>
              <Podium key={scope} rows={rows} isMe={isMe} picks={picks} />
          </section>
          <div className={`lbc ${rows.length < 8 ? 'lbc--short' : ''}`}>
            {rows.length > 0 && <Table key={scope} rows={rows} isMe={isMe} picks={picks} other={other} otherLabel={scope === 'season' ? 'This match' : 'All time'} />}
            <div className="lbc__side">
              <YourPlace rows={rows} me={me} user={user} picks={picks} scope={scope} open={open} onJoin={join} />
              {rows.length > 1 && <Bests rows={rows} picks={picks} />}
              <PointsGuide picks={picks} />
              {picks && rows.length < 8 && <OpenMatches views={views} onOpen={(id) => (mode === 'live' ? openMatch(id, '/predict') : onSwitchMode())} />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
