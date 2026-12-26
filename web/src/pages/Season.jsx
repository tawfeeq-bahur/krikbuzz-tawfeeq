// Season pages for the simulator leagues: standings, players, teams, records, results.
// Every number comes from finished simulator matches (GET /api/sim/stats).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Trophy, Shield, ArrowUpDown, Radio, X } from 'lucide-react';
import { api } from '../api.js';
import { Link, navigate } from '../router.jsx';
import { PageHeader, Empty } from '../components/ui.jsx';
import FollowButton from '../components/Follow.jsx';
import { Crest, LeagueMark } from '../components/crest.jsx';
import { ago, plural } from '../lib/format.js';
import { ink } from '../lib/teamColor.js';

let cache = null;
export function useSimStats() {
  const [state, setState] = useState(() => ({ data: cache, error: null }));
  useEffect(() => {
    let off = false;
    const load = () => api('/sim/stats').then((d) => { cache = d; if (!off) setState({ data: d, error: null }); }).catch((e) => { if (!off) setState((s) => ({ ...s, error: e.message || 'Could not load' })); });
    load();
    const t = setInterval(load, 30000);
    return () => { off = true; clearInterval(t); };
  }, []);
  return state;
}

function Frame({ title, sub, children, state, end }) {
  const { data, error } = state;
  return (
    <div className="page page--season">
      <PageHeader title={title} sub={sub || (data ? `${data.matches} finished simulator matches${data.since ? `, since ${ago(data.since)}` : ''}` : 'Simulator leagues')} end={end} />
      {!data ? (
        <div className="panel"><Empty icon={Trophy} title={error ? 'Season numbers are not available' : 'Loading the season'}>{error || 'Adding up every finished match.'}</Empty></div>
      ) : !data.matches ? (
        <div className="panel"><Empty icon={Trophy} title="No finished matches yet">Tables fill in as soon as the first simulator match ends.</Empty></div>
      ) : children(data)}
    </div>
  );
}

const teamOf = (data, code) => data.teams.find((t) => t.code === code) || { code, name: code, color: '#5F6B80' };
const TeamLink = ({ t, size = 28, short }) => (
  <Link to={`/teams/${t.code}`} className="tlink"><Crest team={t} size={size} /><span>{short ? t.code : t.name}</span></Link>
);
const Form = ({ form }) => (
  <span className="form" aria-label={`Last ${form.length}: ${form.join(' ')}`}>
    {form.map((f, i) => <i key={i} className={`form__${f}`}>{f}</i>)}
  </span>
);
const nrr = (x) => `${x > 0 ? '+' : ''}${x.toFixed(3)}`;

/** One row of leagues, used by the pages that show one league at a time. */
function LeaguePicker({ data, value, onChange, all }) {
  return (
    <div className="lgp" role="group" aria-label="League">
      {all && <button type="button" aria-pressed={value === 'all'} onClick={() => onChange('all')}>All leagues</button>}
      {data.leagues.map((l) => <button key={l.name} type="button" aria-pressed={l.name === value} onClick={() => onChange(l.name)}>{l.name}</button>)}
    </div>
  );
}

// ---------------------------------------------------------------- Standings
function race(table) {
  const [a, b] = table;
  if (!table.some((t) => t.played)) return ['No finished match yet', 'The table fills in when the first match in this league ends.'];
  if (!b) return [`${a.name} lead`, ''];
  const gap = a.points - b.points;
  if (gap) return [`${a.name} lead by ${plural(gap, 'point')}`, `${b.name} are next. A win is 2 points, a tie is 1.`];
  return [`${a.name} lead on net run rate`, `Level with ${b.name} on ${plural(a.points, 'point')}. A win is 2 points, a tie is 1.`];
}

export function Standings({ demoViews = [], openDemo }) {
  const state = useSimStats();
  const [league, setLeague] = useState(null);
  return (
    <Frame title="Standings" state={state}>
      {(data) => {
        const cur = data.leagues.find((l) => l.name === league) || data.leagues[0];
        const live = demoViews.filter((x) => x.league === cur.name && x.state === 'live');
        const results = data.recent.filter((r) => r.league === cur.name);
        const [title, sub] = race(cur.table);
        const best = cur.table.reduce((m, t) => (t.highest && (!m || t.highest.runs > m.highest.runs) ? t : m), null);
        const small = cur.table.length < 5; // short tables share their column with the chart
        const most = Math.max(1, ...cur.table.map((t) => t.points));
        return (
          <>
            <LeaguePicker data={data} value={cur.name} onChange={setLeague} />
            <section className="pdx sth">
              <div><h2>{title}</h2><p>{sub}</p></div>
              <dl>
                <div><dt>Matches finished</dt><dd className="num">{cur.table.reduce((n, t) => n + t.played, 0) / 2}</dd></div>
                <div><dt>Playing now</dt><dd className="num">{live.length}</dd></div>
                <div><dt>Highest total</dt><dd className="num">{best ? `${best.highest.runs}/${best.highest.wickets}` : '-'}{best && <small>{best.code}</small>}</dd></div>
              </dl>
            </section>
            <div className="sx">
              <div className="sx__side">
              <section className="pdx pdx--fill">
                <header><h2>{cur.name}</h2></header>
                <div className="fill">
                  <table className="stx">
                    <thead><tr><th scope="col">#</th><th scope="col">Team</th><th scope="col">Played</th><th scope="col">Won</th><th scope="col">Lost</th><th scope="col" className="stx__m">Tied</th><th scope="col" className="stx__m">Last 5</th><th scope="col">Run rate</th><th scope="col" className="stx__p">Points</th></tr></thead>
                    <tbody>
                      {cur.table.map((t, i) => (
                        <tr key={t.code} className={i === 3 && cur.table.length > 4 ? 'is-cut' : ''}>
                          <td className="num">{i + 1}</td>
                          <th scope="row"><TeamLink t={t} size={34} /></th>
                          <td className="num">{t.played}</td><td className="num">{t.won}</td><td className="num">{t.lost}</td><td className="num stx__m">{t.tied}</td>
                          <td className="stx__m">{t.form.length ? <Form form={t.form} /> : '-'}</td>
                          <td className={`num ${t.nrr > 0 ? 'is-plus' : t.nrr < 0 ? 'is-minus' : ''}`}>{t.played ? nrr(t.nrr) : '-'}</td>
                          <td className="stx__p"><span><i style={{ width: `calc((100% - 38px) * ${t.points / most})`, background: ink(t.color) }} /><b className="num">{t.points}</b></span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="stx__note">Teams level on points are split by net run rate.{cur.table.length > 4 ? ' The line marks the top four.' : ''}</p>
              </section>
              {small && <RateChart table={cur.table} />}
              </div>
              <div className="sx__side">
                <PlayingNow rows={live} onOpen={openDemo} />
                <LeagueBests data={data} league={cur.name} />
              </div>
            </div>
            {small ? <LatestResults data={data} rows={results.slice(0, 3)} wide /> : (
              <div className="sx">
                <RateChart table={cur.table} />
                <LatestResults data={data} rows={results.slice(0, Math.round(cur.table.length / 2.5))} />
              </div>
            )}
          </>
        );
      }}
    </Frame>
  );
}

function PlayingNow({ rows, onOpen }) {
  return (
    <section className="pdx">
      <header><h2>Playing now</h2></header>
      {rows.length ? (
        <ul className="pdo2 pdo2--one">
          {rows.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => onOpen(x.id)}>
                {x.teams.map((t, i) => <span key={t.code} className={x.batIdx === i ? 'is-bat' : ''}><Crest team={t} size={26} /><b>{t.name}</b><em className="num">{t.score ? `${t.score.runs}/${t.score.wickets}` : ''}</em></span>)}
                <small>{x.line}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="pdx__none">Between matches. The next one starts in a few seconds.</p>}
    </section>
  );
}

function LeagueBests({ data, league }) {
  const own = new Set(data.teams.filter((t) => t.league === league).map((t) => t.code));
  const all = data.players.filter((p) => own.has(p.team));
  const top = (list, f) => list.reduce((m, p) => (!m || f(p) > f(m) ? p : m), null);
  const bat = all.filter((p) => p.bat.inns); const bowl = all.filter((p) => p.bowl.wickets);
  const rows = [
    ['Most runs', top(bat, (p) => p.bat.runs), (p) => p.bat.runs],
    ['Best innings', top(bat, (p) => p.bat.best?.runs ?? -1), (p) => `${p.bat.best.runs}${p.bat.best.out ? '' : '*'}`],
    ['Most sixes', top(bat, (p) => p.bat.sixes), (p) => p.bat.sixes],
    ['Most wickets', top(bowl, (p) => p.bowl.wickets * 1000 - p.bowl.runs), (p) => p.bowl.wickets],
  ].filter(([, p]) => p);
  return (
    <section className="pdx pdx--fill">
      <header><h2>Leading players</h2><Link to="/players" className="tbtn">All players</Link></header>
      {rows.length ? <dl className="lbb">{rows.map(([k, p, val]) => <div key={k}><dt>{k}</dt><dd>{p.name}, {p.team}</dd><dd className="num">{val(p)}</dd></div>)}</dl> : <p className="pdx__none">Names show here after the first finished match.</p>}
    </section>
  );
}

/** Runs an over each side scores against what it gives away. The gap is the net run rate. */
function RateChart({ table }) {
  const rows = table.filter((t) => t.ballsFor && t.ballsAgainst).map((t) => ({ t, f: (t.runsFor * 6) / t.ballsFor, a: (t.runsAgainst * 6) / t.ballsAgainst }));
  const vals = rows.flatMap((r) => [r.f, r.a]);
  const lo = Math.floor(Math.min(...vals) - 0.2); const hi = Math.ceil(Math.max(...vals) + 0.2);
  const x = (v) => ((v - lo) / (hi - lo)) * 100;
  return (
    <section className="pdx pdx--fill">
      <header><h2>Runs an over</h2><p className="rtc__key"><i />Scored<i />Given away</p></header>
      {rows.length ? (
        <div className="rtc">
          {rows.map(({ t, f, a }) => (
            <div key={t.code} className="rtc__r" title={`${t.name}: scored ${f.toFixed(2)}, gave away ${a.toFixed(2)}`}>
              <span><Crest team={t} size={24} />{t.code}</span>
              <div role="img" aria-label={`${t.name} scored ${f.toFixed(1)} an over and gave away ${a.toFixed(1)}`}>
                <i style={{ left: `${x(Math.min(f, a))}%`, width: `${Math.abs(x(f) - x(a))}%`, background: f >= a ? 'var(--c-success)' : 'var(--c-live)' }} />
                <b style={{ left: `${x(a)}%` }} /><b style={{ left: `${x(f)}%`, background: ink(t.color), borderColor: ink(t.color) }} />
              </div>
              <em className="num">{f.toFixed(1)}</em><em className="num">{a.toFixed(1)}</em>
            </div>
          ))}
          <div className="rtc__r rtc__ax" aria-hidden="true"><span /><div>{Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((v) => hi - lo <= 8 || (v - lo) % 2 === 0).map((v) => <small key={v} style={{ left: `${x(v)}%` }}>{v}</small>)}</div><em>For</em><em>Against</em></div>
        </div>
      ) : <p className="pdx__none">This fills in after the first finished match.</p>}
    </section>
  );
}

function LatestResults({ data, rows, wide }) {
  return (
    <section className="pdx pdx--fill">
      <header><h2>Latest results</h2><Link to="/results" className="tbtn">All results</Link></header>
      {rows.length ? (
        <ul className={`pdo2 pdo2--res ${wide ? '' : 'pdo2--one'}`}>
          {rows.map((r) => (
            <li key={`${r.matchId}:${r.cycle}`}>
              <Link to={`/results/${r.matchId}/${r.cycle}`}>
              {r.innings.map((i) => { const t = teamOf(data, i.team); return <span key={i.team} className={r.winner === i.team ? 'is-bat' : ''}><Crest team={t} size={26} /><b>{t.name}</b><em className="num">{i.runs}/{i.wickets}</em></span>; })}
              <small>{r.result}, {ago(r.ts)}</small>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="pdx__none">No match in this league has finished yet.</p>}
    </section>
  );
}

function ResultsList({ data, rows, title, full }) {
  return (
    <section className={`panel ${full ? 'panel--flush' : ''}`}>
      <header className="panel__head"><div><h2>{title}</h2>{full && <p>Newest first</p>}</div></header>
      {!rows.length ? <p className="muted pad">No results in this league yet.</p> : (
        <ul className="rl">
          {rows.map((r) => (
            <li key={`${r.matchId}:${r.cycle}`} className="rl__i">
              <div className="rl__meta">{full ? `${r.league}, match ${r.cycle}` : `Match ${r.cycle}`}<span>{ago(r.ts)}</span></div>
              {r.innings.map((i) => {
                const t = teamOf(data, i.team);
                return (
                  <div key={i.team} className={`rl__row ${r.winner === i.team ? 'is-win' : ''}`}>
                    <TeamLink t={t} size={22} short={!full} />
                    <b className="num">{i.runs}/{i.wickets}</b><small className="num">({i.overs})</small>
                  </div>
                );
              })}
              <Link to={`/results/${r.matchId}/${r.cycle}`} className="rl__res rl__go">{r.result}<span>Scorecard and highlights</span></Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Results
export function Results() {
  const state = useSimStats();
  const [league, setLeague] = useState('all');
  return (
    <Frame title="Results" state={state}>
      {(data) => (
        <>
          <LeaguePicker data={data} value={league} onChange={setLeague} all />
          <div className="rgrid">
            <ResultsList data={data} full title={league === 'all' ? 'All results' : league} rows={data.recent.filter((r) => league === 'all' || r.league === league)} />
          </div>
        </>
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------- Players
const BAT_COLS = [
  ['matches', 'M'], ['inns', 'Inns'], ['runs', 'Runs'], ['best', 'Best'], ['avg', 'Avg'], ['sr', 'SR'], ['fours', '4s'], ['sixes', '6s'], ['fifties', '50s'],
];
const BOWL_COLS = [
  ['matches', 'M'], ['overs', 'Overs'], ['wickets', 'Wkts'], ['best', 'Best'], ['econ', 'Econ'], ['avg', 'Avg'], ['dots', 'Dots'],
];
function sortVal(p, kind, key) {
  if (key === 'matches') return p.matches;
  const s = p[kind];
  if (key === 'best') return kind === 'bat' ? (s.best?.runs ?? -1) : s.best ? s.best.wickets * 1000 - s.best.runs : -1;
  if (key === 'overs') return s.balls;
  if (key === 'econ' || (kind === 'bowl' && key === 'avg')) return s[key] === null || !s.balls ? Infinity : s[key];
  return s[key] ?? -1;
}

export function Players() {
  const state = useSimStats();
  const [kind, setKind] = useState('bat');
  const [q, setQ] = useState('');
  const [league, setLeague] = useState('all');
  const [sort, setSort] = useState({ bat: 'runs', bowl: 'wickets' });
  const [limit, setLimit] = useState(50);
  return (
    <Frame title="Players" state={state}>
      {(data) => {
        const leagueOfTeam = Object.fromEntries(data.teams.map((t) => [t.code, t.league]));
        const key = sort[kind];
        const asc = kind === 'bowl' && (key === 'econ' || key === 'avg');
        const list = data.players
          .filter((p) => (kind === 'bat' ? p.bat.inns > 0 : p.bowl.balls > 0))
          .filter((p) => league === 'all' || leagueOfTeam[p.team] === league)
          .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.team.toLowerCase() === q.toLowerCase())
          .sort((a, b) => (asc ? sortVal(a, kind, key) - sortVal(b, kind, key) : sortVal(b, kind, key) - sortVal(a, kind, key)) || a.name.localeCompare(b.name));
        const cols = kind === 'bat' ? BAT_COLS : BOWL_COLS;
        return (
          <>
            <Leaders data={data} />
            <section className="panel panel--flush">
              <header className="ptool">
                <div className="gf" role="group" aria-label="Table">
                  <button type="button" aria-pressed={kind === 'bat'} onClick={() => setKind('bat')}>Batting</button>
                  <button type="button" aria-pressed={kind === 'bowl'} onClick={() => setKind('bowl')}>Bowling</button>
                </div>
                <label className="ptool__q"><Search size={16} aria-hidden="true" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Player or team code" aria-label="Search players" /></label>
                <label className="gsel">League
                  <select value={league} onChange={(e) => setLeague(e.target.value)}><option value="all">All leagues</option>{data.leagues.map((l) => <option key={l.name}>{l.name}</option>)}</select>
                </label>
                <span className="ptool__n">{list.length} players</span>
              </header>
              <div className="tblwrap">
                <table className="st st--players">
                  <thead>
                    <tr>
                      <th>#</th><th className="l">Player</th><th className="l">Team</th>
                      {cols.map(([k, label]) => (
                        <th key={k} aria-sort={key === k ? (asc ? 'ascending' : 'descending') : undefined}>
                          <button type="button" className={`sortb ${key === k ? 'is-on' : ''}`} onClick={() => setSort((s) => ({ ...s, [kind]: k }))}>{label}{key === k && <ArrowUpDown size={12} aria-hidden="true" />}</button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {list.slice(0, limit).map((p, i) => {
                      const s = p[kind];
                      return (
                        <tr key={p.name}>
                          <td className="num">{i + 1}</td>
                          <td className="l st__name">{p.name}</td>
                          <td className="l"><TeamLink t={teamOf(data, p.team)} size={22} short /></td>
                          <td className="num">{p.matches}</td>
                          {kind === 'bat' ? (
                            <>
                              <td className="num">{s.inns}</td><td className={`num ${key === 'runs' ? 'st__pts' : ''}`}>{s.runs}</td>
                              <td className="num">{s.best ? `${s.best.runs}${s.best.out ? '' : '*'}` : '-'}</td>
                              <td className="num">{s.avg ?? '-'}</td><td className="num">{s.sr.toFixed(1)}</td>
                              <td className="num">{s.fours}</td><td className="num">{s.sixes}</td><td className="num">{s.fifties}</td>
                            </>
                          ) : (
                            <>
                              <td className="num">{s.overs}</td><td className={`num ${key === 'wickets' ? 'st__pts' : ''}`}>{s.wickets}</td>
                              <td className="num">{s.best ? `${s.best.wickets}/${s.best.runs}` : '-'}</td>
                              <td className="num">{s.econ.toFixed(2)}</td><td className="num">{s.avg ?? '-'}</td><td className="num">{s.dots}</td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {list.length > limit && <div className="more"><button type="button" className="btn btn--secondary" onClick={() => setLimit((n) => n + 100)}>Show {Math.min(100, list.length - limit)} more</button></div>}
            </section>
          </>
        );
      }}
    </Frame>
  );
}

function Leaders({ data }) {
  const bat = data.players.filter((p) => p.bat.inns);
  const bowl = data.players.filter((p) => p.bowl.balls);
  const top = (arr, f, n = 5) => [...arr].sort((a, b) => f(b) - f(a)).slice(0, n);
  const boards = [
    { title: 'Most runs', rows: top(bat, (p) => p.bat.runs), val: (p) => p.bat.runs, sub: (p) => `${p.bat.inns} inns, SR ${p.bat.sr.toFixed(0)}` },
    { title: 'Most wickets', rows: top(bowl, (p) => p.bowl.wickets * 1000 - p.bowl.runs), val: (p) => p.bowl.wickets, sub: (p) => `${p.bowl.overs} ov, econ ${p.bowl.econ.toFixed(1)}` },
    { title: 'Fastest scoring', note: '20 balls or more', rows: top(bat.filter((p) => p.bat.balls >= 20), (p) => p.bat.sr), val: (p) => p.bat.sr.toFixed(0), sub: (p) => `${p.bat.runs} off ${p.bat.balls}` },
    { title: 'Most sixes', rows: top(bat, (p) => p.bat.sixes), val: (p) => p.bat.sixes, sub: (p) => `${p.bat.fours} fours` },
  ];
  return (
    <div className="leaders">
      {boards.map((b) => (
        <section key={b.title} className="panel leaders__b">
          <header className="panel__head"><div><h2>{b.title}</h2>{b.note && <p>{b.note}</p>}</div></header>
          <ol>
            {b.rows.map((p, i) => (
              <li key={p.name} className={i === 0 ? 'is-first' : ''}>
                <Crest team={teamOf(data, p.team)} size={i === 0 ? 34 : 24} />
                <span className="leaders__n"><b>{p.name}</b><small>{p.team}, {b.sub(p)}</small></span>
                <b className="num leaders__v">{b.val(p)}</b>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Teams
/** Shading shared by every shirt and ball on a page. */
const Shades = () => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
    <defs>
      <linearGradient id="kt-body" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#000" stopOpacity=".34" /><stop offset=".2" stopColor="#000" stopOpacity=".05" /><stop offset=".42" stopColor="#fff" stopOpacity=".2" /><stop offset=".7" stopColor="#000" stopOpacity=".04" /><stop offset="1" stopColor="#000" stopOpacity=".42" /></linearGradient>
      <linearGradient id="kt-sleeve" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset="1" stopColor="#000" stopOpacity=".32" /></linearGradient>
      <radialGradient id="bw-ball" cx=".34" cy=".28" r=".8"><stop offset="0" stopColor="#F0655C" /><stop offset=".4" stopColor="#C4202B" /><stop offset="1" stopColor="#5E0A14" /></radialGradient>
      <clipPath id="kt-cut"><path d="M66 20 C78 32 122 32 134 20 L156 30 L152 92 L156 206 Q100 218 44 206 L48 92 L44 30 Z" /></clipPath>
    </defs>
  </svg>
);

const KIT_TRIM = [
  <path key="s" d="M30 150 L170 60 V88 L30 178 Z" />,
  <path key="p" d="M40 20 H60 L64 214 H40 Z M160 20 H140 L136 214 H160 Z" />,
  <path key="h" d="M40 146 H160 V158 H40 Z M40 168 H160 V180 H40 Z" />,
];

/** A shirt in the team's colour with its logo on the chest. */
function Shirt({ t, trim }) {
  const light = parseInt(t.color.slice(1, 3), 16) * 0.3 + parseInt(t.color.slice(3, 5), 16) * 0.59 + parseInt(t.color.slice(5, 7), 16) * 0.11 > 140;
  return (
    <span className="kt__shirt" aria-hidden="true">
      <svg viewBox="0 0 200 222">
        <g fill={t.color}><path d="M44 30 L8 76 L36 100 L52 82 Z" /><path d="M156 30 L192 76 L164 100 L148 82 Z" /></g>
        <g fill="url(#kt-sleeve)"><path d="M44 30 L8 76 L36 100 L52 82 Z" /><path d="M156 30 L192 76 L164 100 L148 82 Z" /></g>
        <g fill={light ? '#14213A' : '#fff'}><path d="M8 76 L36 100 L41 94 L13 70 Z" /><path d="M192 76 L164 100 L159 94 L187 70 Z" /></g>
        <g clipPath="url(#kt-cut)">
          <rect width="200" height="222" fill={t.color} />
          <g fill={light ? '#14213A' : '#fff'} opacity=".2">{KIT_TRIM[trim % 3]}</g>
          <rect width="200" height="222" fill="url(#kt-body)" />
        </g>
        <path d="M66 20 C78 32 122 32 134 20 L128 17 C116 25 84 25 72 17 Z" fill="#0B1424" />
        <path d="M62 21 C76 40 124 40 138 21 L134 20 C122 32 78 32 66 20 Z" fill={light ? '#14213A' : '#fff'} />
      </svg>
      <Crest team={t} size={56} />
    </span>
  );
}

const record = (t) => [`${t.won} won`, `${t.lost} lost`, t.tied ? `${t.tied} tied` : null].filter(Boolean).join(', ');

export function Teams({ demoViews = [], openDemo }) {
  const state = useSimStats();
  const [league, setLeague] = useState(null);
  return (
    <Frame title="Teams" state={state}>
      {(data) => {
        const cur = data.leagues.find((l) => l.name === league) || data.leagues[0];
        const n = cur.table.length;
        const kits = (
          <section className="pdx pdx--fill">
            <header><h2>{cur.name}</h2><span className="kt__n">{n} teams, in table order</span></header>
            <ul className="kt" style={{ '--n': n > 6 ? Math.ceil(n / 2) : n, '--m': n > 4 ? 3 : 2 }}>
              {cur.table.map((t, i) => (
                <li key={t.code}>
                  <Link to={`/teams/${t.code}`}>
                    <Shirt t={t} trim={i} />
                    <b>{t.name}</b>
                    <small>{t.played ? record(t) : 'No finished match yet'}</small>
                    {t.form.length > 0 && <Form form={t.form} />}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
        const h2h = <HeadToHead table={cur.table} views={demoViews} onOpen={openDemo} />;
        return (
          <>
            <Shades />
            <LeaguePicker data={data} value={cur.name} onChange={setLeague} />
            {n > 4 ? <>{kits}<div className="sx sx--even">{h2h}<KeyPlayers data={data} table={cur.table} /></div></>
              : <><div className="sx sx--even">{kits}{h2h}</div><KeyPlayers data={data} table={cur.table} /></>}
          </>
        );
      }}
    </Frame>
  );
}

/** Each side meets one opponent all season, so a team's wins are its wins over that rival. */
function HeadToHead({ table, views, onOpen }) {
  const pairs = table.filter((t, i) => table.findIndex((x) => x.code === t.opponent) > i).map((t) => [t, table.find((x) => x.code === t.opponent)]);
  return (
    <section className="pdx pdx--fill">
      <header><h2>Head to head</h2></header>
      <ul className="hh">
        {pairs.map(([a, b]) => {
          const x = views.find((v) => v.id === a.fixture);
          return (
            <li key={a.code}>
              <button type="button" onClick={() => onOpen(a.fixture, '/')} aria-label={`${a.name} ${a.won}, ${b.name} ${b.won}. Open their match`}>
                <span className="hh__t"><Crest team={a} size={30} /><b>{a.name}</b></span>
                <span className="hh__s num"><b>{a.won}</b><b>{b.won}</b></span>
                <span className="hh__t"><b>{b.name}</b><Crest team={b} size={30} /></span>
                <span className="hh__bar">
                  {a.played ? <><i style={{ flexGrow: a.won, background: ink(a.color) }} /><i style={{ flexGrow: a.tied, background: 'var(--c-control)' }} /><i style={{ flexGrow: b.won, background: ink(b.color) }} /></> : null}
                </span>
                <small>{x?.state === 'live' ? <>Now: {x.line}</> : 'Between matches'}{a.tied ? `. ${plural(a.tied, 'tie')} so far` : ''}</small>
              </button>
              {table.length <= 4 && a.games.length > 0 && (
                <ul className="hh__g">
                  {[...a.games].reverse().slice(0, table.length === 2 ? 5 : 2).map((g) => <li key={g.cycle}><span>{g.result}</span><small>{ago(g.ts)}</small></li>)}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function KeyPlayers({ data, table }) {
  return (
    <section className="pdx pdx--fill">
      <header><h2>Key players</h2><Link to="/players" className="tbtn">All players</Link></header>
      <div className="fill">
        <table className="kp">
          <thead><tr><th scope="col">Team</th><th scope="col">Most runs</th><th scope="col">Most wickets</th></tr></thead>
          <tbody>
            {table.map((t) => {
              const own = data.players.filter((p) => p.team === t.code);
              const bat = own.filter((p) => p.bat.runs).sort((x, y) => y.bat.runs - x.bat.runs)[0];
              const bowl = own.filter((p) => p.bowl.wickets).sort((x, y) => y.bowl.wickets - x.bowl.wickets || x.bowl.runs - y.bowl.runs)[0];
              return (
                <tr key={t.code}>
                  <th scope="row"><TeamLink t={t} size={28} short /></th>
                  <td>{bat ? <span>{bat.name}<b className="num">{bat.bat.runs}</b></span> : '-'}</td>
                  <td>{bowl ? <span>{bowl.name}<b className="num">{bowl.bowl.wickets}</b></span> : '-'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function TeamPage({ code, openDemo }) {
  const state = useSimStats();
  const data = state.data;
  const t = data?.teams.find((x) => x.code === code);
  const squad = useMemo(() => (t ? t.squad.map((n) => data.players.find((p) => p.name === n) || { name: n, matches: 0, bat: { runs: 0, inns: 0, sr: 0, best: null }, bowl: { wickets: 0, balls: 0, econ: 0, overs: '0.0' } }) : []), [t, data]);
  if (!data || !t) {
    return (
      <div className="page page--season">
        <PageHeader back title="Team" />
        <div className="panel"><Empty icon={Shield} title={data ? 'No team with that code' : 'Loading the team'} /></div>
      </div>
    );
  }
  const opp = teamOf(data, t.opponent);
  const games = data.recent.filter((r) => r.innings.some((i) => i.team === t.code));
  const pos = (data.leagues.find((l) => l.name === t.league)?.table || []).findIndex((x) => x.code === t.code) + 1;
  const winPct = t.played ? Math.round((t.won / t.played) * 100) : 0;
  return (
    <div className="page page--season">
      <PageHeader back title={t.name} />
      <section className="thero" style={{ '--tc': ink(t.color) }}>
        <Crest team={t} size={84} />
        <div className="thero__txt">
          <p className="thero__lg"><LeagueMark league={t.league} size={20} />{t.league}, {pos ? `${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'} of ${data.leagues.find((l) => l.name === t.league).table.length}` : 'unranked'}</p>
          <p className="thero__home">Home ground: {t.venue}. Plays {opp.name}.</p>
          <div className="thero__act">
            <button type="button" className="btn btn--primary" onClick={() => openDemo(t.fixture)}><Radio size={16} aria-hidden="true" />Watch live</button>
            <FollowButton name={t.name} label="team" />
            <Link to={`/teams/${opp.code}`} className="btn btn--secondary">Opponent: {opp.code}</Link>
          </div>
        </div>
        <dl className="thero__kpi">
          <div><dt>Played</dt><dd className="num">{t.played}</dd></div>
          <div><dt>Won</dt><dd className="num">{t.won} <small>{winPct}%</small></dd></div>
          <div><dt>Points</dt><dd className="num">{t.points}</dd></div>
          <div><dt>Net run rate</dt><dd className="num">{nrr(t.nrr)}</dd></div>
          <div><dt>Highest</dt><dd className="num">{t.highest ? `${t.highest.runs}/${t.highest.wickets}` : '-'}</dd></div>
          <div><dt>Lowest</dt><dd className="num">{t.lowest ? `${t.lowest.runs}/${t.lowest.wickets}` : '-'}</dd></div>
        </dl>
      </section>
      <div className="season2">
        <section className="panel panel--flush">
          <header className="panel__head"><div><h2>Squad</h2><p>Batting order, with season numbers</p></div></header>
          <div className="tblwrap">
            <table className="st">
              <thead><tr><th>#</th><th className="l">Player</th><th className="l">Role</th><th>M</th><th>Runs</th><th>Best</th><th>SR</th><th>Wkts</th><th>Econ</th></tr></thead>
              <tbody>
                {squad.map((p, i) => (
                  <tr key={p.name}>
                    <td className="num">{i + 1}</td>
                    <td className="l st__name">{p.name}</td>
                    <td className="l muted">{i < 5 ? 'Batter' : i === 5 ? 'All-rounder' : 'Bowler'}</td>
                    <td className="num">{p.matches}</td>
                    <td className="num st__pts">{p.bat.runs}</td>
                    <td className="num">{p.bat.best ? `${p.bat.best.runs}${p.bat.best.out ? '' : '*'}` : '-'}</td>
                    <td className="num">{p.bat.inns ? p.bat.sr.toFixed(0) : '-'}</td>
                    <td className="num">{p.bowl.balls ? p.bowl.wickets : '-'}</td>
                    <td className="num">{p.bowl.balls ? p.bowl.econ.toFixed(2) : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <aside className="season2__side">
          <ScoreStrip t={t} />
          <ResultsList data={data} rows={games.slice(0, 4)} title="Recent matches" />
        </aside>
      </div>
    </div>
  );
}

/** The team's total in each recent match: bars for runs, faded when they lost. */
function ScoreStrip({ t }) {
  const rows = t.games || [];
  const max = Math.max(1, ...rows.map((g) => g.runs));
  return (
    <section className="panel">
      <header className="panel__head"><div><h2>Totals</h2><p>{rows.length === 1 ? 'Last match.' : `Last ${rows.length} matches, oldest first.`} Faded bars lost.</p></div></header>
      <div className="ss" role="img" aria-label={`Totals: ${rows.map((g) => g.runs).join(', ')}`}>
        {rows.map((g) => (
          <span key={`${g.cycle}:${g.ts}`} className="ss__c" title={`${g.runs}/${g.wickets} v ${g.vs}, ${g.result}`}>
            <i style={{ height: `${(g.runs / max) * 100}%`, background: ink(t.color), opacity: g.res === 'W' ? 1 : 0.35 }} />
            <small className="num">{g.runs}</small>
          </span>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Records
export function Records() {
  const state = useSimStats();
  return (
    <Frame title="Records" state={state}>
      {(data) => {
        const r = data.records;
        const rows = [
          r.highestTotal && ['Highest total', `${r.highestTotal.runs}/${r.highestTotal.wickets}`, r.highestTotal, `in ${r.highestTotal.overs} overs`],
          r.biggestChase && ['Biggest chase', `${r.biggestChase.runs}/${r.biggestChase.wickets}`, r.biggestChase, `chasing ${r.biggestChase.target}, in ${r.biggestChase.overs} overs`],
          r.biggestRunsWin && ['Biggest win by runs', `${r.biggestRunsWin.margin}`, r.biggestRunsWin, ''],
          r.mostSixes && ['Most sixes in an innings', `${r.mostSixes.sixes}`, r.mostSixes, `in ${r.mostSixes.runs}/${r.mostSixes.wickets}`],
          r.bestOver && ['Most runs in an over', `${r.bestOver.runs}`, r.bestOver, `over ${r.bestOver.over}`],
          r.lowestTotal && ['Lowest completed total', `${r.lowestTotal.runs}/${r.lowestTotal.wickets}`, r.lowestTotal, `in ${r.lowestTotal.overs} overs`],
        ].filter(Boolean);
        return (
          <>
            <Shades />
            <section className="pdx">
              <header><h2>Team records</h2></header>
              <ul className="rb">
                {rows.map(([k, v, x, how]) => (
                  <li key={k}>
                    <h3>{k}</h3>
                    <p className="rb__v num" aria-label={v}>{[...v].map((c, i) => (c === '/' ? <em key={i}>/</em> : <i key={i}>{c}</i>))}</p>
                    <TeamLink t={teamOf(data, x.team)} size={28} />
                    <p>{how ? `${how} ` : ''}v {teamOf(data, x.vs).name}</p>
                    <small>{x.league}, {ago(x.ts)}</small>
                  </li>
                ))}
              </ul>
            </section>
            <TopScores data={data} />
            <TopFigures data={data} />
            <LeagueRecords data={data} />
          </>
        );
      }}
    </Frame>
  );
}

const runsOf = (b) => `${b.runs}${b.out ? '' : '*'}`;
const byInnings = (a, b) => b.bat.best.runs - a.bat.best.runs || a.bat.best.balls - b.bat.best.balls;
const byFigures = (a, b) => b.bowl.best.wickets - a.bowl.best.wickets || a.bowl.best.runs - b.bowl.best.runs;

/** Ten bats. The blade is as long as the score, measured from the toe. */
function TopScores({ data }) {
  const rows = data.players.filter((p) => p.bat.best?.runs).sort(byInnings).slice(0, 10);
  if (!rows.length) return null;
  const top = rows[0].bat.best;
  return (
    <section className="pdx">
      <div className="pdq"><div><h2>{rows[0].name} has the top score, {runsOf(top)}</h2><p>Off {top.balls} balls for {teamOf(data, rows[0].team).name}. Longer blade, bigger score. A star means not out.</p></div></div>
      <ol className="tbt">
        {rows.map((p) => {
          const t = teamOf(data, p.team);
          return (
            <li key={p.name}>
              <strong className="num">{runsOf(p.bat.best)}</strong>
              <span className="tbt__bat" style={{ '--r': p.bat.best.runs / top.runs, '--tc': t.color }} aria-hidden="true"><i /><span><Crest team={t} size={34} /></span></span>
              <b>{p.name}</b>
              <small>{p.team} v {p.bat.best.vs}</small><small className="num">{p.bat.best.balls} balls</small>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const Ball = () => <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="url(#bw-ball)" /><g fill="none" stroke="#F6E3CF" strokeWidth="1.5"><path d="M13 3 C22 13 22 27 13 37" strokeDasharray="2 1.8" /><path d="M18 1.6 C27 13 27 27 18 38.4" strokeDasharray="2 1.8" /></g></svg>;

function TopFigures({ data }) {
  const rows = data.players.filter((p) => p.bowl.best?.wickets).sort(byFigures).slice(0, 10);
  if (!rows.length) return null;
  const top = rows[0].bowl.best;
  return (
    <section className="pdx">
      <div className="pdq"><div><h2>{rows[0].name} has the best figures, {top.wickets}/{top.runs}</h2><p>In {top.overs} overs for {teamOf(data, rows[0].team).name}. One ball for each wicket, fewer runs breaks a tie.</p></div></div>
      <ol className="bw" style={{ '--rows': Math.ceil(rows.length / 2) }}>
        {rows.map((p, i) => (
          <li key={p.name}>
            <span className="bw__n num">{i + 1}</span>
            <Crest team={teamOf(data, p.team)} size={32} />
            <span className="bw__who"><b>{p.name}</b><small>{p.team} v {p.bowl.best.vs}, {p.bowl.best.overs} overs</small></span>
            <span className="bw__balls">{Array.from({ length: p.bowl.best.wickets }, (_, k) => <Ball key={k} />)}</span>
            <strong className="num">{p.bowl.best.wickets}/{p.bowl.best.runs}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

function LeagueRecords({ data }) {
  return (
    <section className="pdx">
      <header><h2>Best in each league</h2></header>
      <table className="lr">
        <thead><tr><th scope="col">League</th><th scope="col">Highest total</th><th scope="col">Top score</th><th scope="col">Best bowling</th></tr></thead>
        <tbody>
          {data.leagues.map((l) => {
            const own = new Set(l.table.map((t) => t.code));
            const mine = data.players.filter((p) => own.has(p.team));
            const total = l.table.filter((t) => t.highest).sort((a, b) => b.highest.runs - a.highest.runs)[0];
            const bat = mine.filter((p) => p.bat.best?.runs).sort(byInnings)[0];
            const bowl = mine.filter((p) => p.bowl.best?.wickets).sort(byFigures)[0];
            const cell = (label, v, team, who) => <td data-k={label}>{v ? <span><Crest team={team} size={26} /><b className="num">{v}</b><small>{who}</small></span> : '-'}</td>;
            return (
              <tr key={l.name}>
                <th scope="row">{l.name}</th>
                {cell('Highest total', total && `${total.highest.runs}/${total.highest.wickets}`, total, total?.name)}
                {cell('Top score', bat && runsOf(bat.bat.best), bat && teamOf(data, bat.team), bat?.name)}
                {cell('Best bowling', bowl && `${bowl.bowl.best.wickets}/${bowl.bowl.best.runs}`, bowl && teamOf(data, bowl.team), bowl?.name)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Phones and tablets: the Stats tab opens this. One big button for each page, with today's number on it. */
/** A cricket bat: long thin handle with a grip in the team colour, shoulders, a long blade and a round toe. */
function BatIcon({ color, crest }) {
  return (
    <span className="bati" aria-hidden="true">
      <svg viewBox="0 0 44 150" width="44" height="150">
        <defs>
          <linearGradient id="bati-w" x1="0" x2="1"><stop offset="0" stopColor="#C98F4C" /><stop offset=".45" stopColor="#EFD3A0" /><stop offset="1" stopColor="#CF9853" /></linearGradient>
        </defs>
        <rect x="19" y="2" width="6" height="12" rx="3" fill="#2B2F36" />
        <rect x="18" y="10" width="8" height="40" rx="4" fill={color} />
        {[16, 22, 28, 34, 40].map((y) => <path key={y} d={`M18 ${y} l8 3`} stroke="rgba(255,255,255,.35)" strokeWidth="1.2" />)}
        <path d="M19.5 48 h5 l1 6 h-7 z" fill="#B98446" />
        <path d="M11 58 Q12 53 22 53 Q32 53 33 58 L33.5 136 Q33.5 147 22 147 Q10.5 147 10.5 136 Z" fill="url(#bati-w)" stroke="#A87536" strokeWidth="1" />
        <path d="M22 58 V140" stroke="rgba(255,255,255,.45)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {crest && <span className="bati__crest">{crest}</span>}
    </span>
  );
}

export function StatsSheet({ here, onClose }) {
  const { data } = useSimStats();
  const ref = useRef(null);
  useEffect(() => {
    const back = document.activeElement;
    ref.current?.querySelector('a')?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab') return;
      const f = ref.current.querySelectorAll('a, button');
      const [a, z] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey);
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = was; back?.focus?.({ preventScroll: true }); };
  }, [onClose]);

  const ok = data?.matches > 0;
  const lg = ok ? data.leagues.find((l) => l.table[0]?.played) : null;
  const three = lg ? lg.table.slice(0, 3) : [];
  const bat = ok ? [...data.players].sort((a, b) => b.bat.runs - a.bat.runs)[0] : null;
  const total = ok ? data.records.highestTotal : null;
  const last = ok ? data.recent[0] : null;
  const kit = data?.teams[0];
  const tile = (to, name, fact, art, wide) => (
    <Link to={to} onClick={onClose} className={`sts__a ${wide ? 'sts__a--wide' : ''}`} aria-current={here === to ? 'page' : undefined}>
      <span className="sts__t"><b>{name}</b><small>{fact}</small></span>
      <span className="sts__art" aria-hidden="true">{art}</span>
    </Link>
  );
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet sts" role="dialog" aria-modal="true" aria-labelledby="sts-title" ref={ref} onClick={(e) => e.stopPropagation()}>
        <Shades />
        <header className="sheet__head"><div><h2 id="sts-title">Stats</h2></div><button type="button" className="iconbtn" aria-label="Close" onClick={onClose}><X size={20} aria-hidden="true" /></button></header>
        <nav className="sheet__body sts__g" aria-label="Stats pages">
          {tile('/standings', 'Standings', lg ? `${race(lg.table)[0]} in the ${lg.name}` : 'Points tables for every league',
            <span className="sts__bars">{[1, 0, 2].map((i) => three[i]).filter(Boolean).map((t) => <span key={t.code}><Crest team={t} size={34} /><i style={{ height: 14 + 40 * (t.points / Math.max(1, three[0].points)), background: ink(t.color) }}>{t.points}</i></span>)}</span>, true)}
          {tile('/players', 'Players', bat ? `${bat.name} has the most runs, ${bat.bat.runs}` : 'Runs and wickets',
            <BatIcon color={bat ? teamOf(data, bat.team).color : '#1F55D6'} crest={bat && <Crest team={teamOf(data, bat.team)} size={26} />} />)}
          {tile('/teams', 'Teams', data ? `${data.teams.length} teams in ${data.leagues.length} leagues` : 'Every side and its squad', kit && <Shirt t={kit} trim={2} />)}
          {tile('/records', 'Records', total ? `Highest total, by ${teamOf(data, total.team).name}` : 'The best so far',
            total && <span className="rb__v num">{[...String(total.runs)].map((c, i) => <i key={i}>{c}</i>)}</span>)}
          {tile('/results', 'Results', last ? last.result : 'Every finished match',
            last && <span className="sts__res">{last.innings.map((n) => <span key={n.team}><Crest team={teamOf(data, n.team)} size={30} /><b className="num">{n.runs}/{n.wickets}</b></span>)}</span>)}
        </nav>
      </div>
    </div>
  );
}

export const goTeam = (code) => navigate(`/teams/${code}`);
