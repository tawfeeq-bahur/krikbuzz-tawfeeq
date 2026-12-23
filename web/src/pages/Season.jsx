// Season pages for the simulator leagues: standings, players, teams, records, results.
// Every number comes from finished simulator matches (GET /api/sim/stats).
import { useEffect, useMemo, useState } from 'react';
import { Search, Trophy, Users, Shield, Award, ListChecks, Medal, ArrowUpDown, Radio } from 'lucide-react';
import { api } from '../api.js';
import { Link, navigate } from '../router.jsx';
import { PageHeader, Empty } from '../components/ui.jsx';
import { Crest, LeagueMark } from '../components/crest.jsx';
import { ago } from '../lib/format.js';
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

export const SEASON_LINKS = [
  { to: '/standings', label: 'Standings', icon: ListChecks },
  { to: '/players', label: 'Players', icon: Users },
  { to: '/teams', label: 'Teams', icon: Shield },
  { to: '/records', label: 'Records', icon: Award },
  { to: '/results', label: 'Results', icon: Trophy },
  { to: '/leaderboard', label: 'Fans', icon: Medal },
];

/** Section row shared by the season pages, so phones can move between them. */
export function SeasonNav() {
  const here = `/${location.pathname.split('/')[1]}`;
  return (
    <nav className="snav" aria-label="Season">
      {SEASON_LINKS.map((l) => <Link key={l.to} to={l.to} className="snav__a" aria-current={here === l.to ? 'page' : undefined}><l.icon size={16} aria-hidden="true" />{l.label}</Link>)}
    </nav>
  );
}

function Frame({ title, sub, children, state, end }) {
  const { data, error } = state;
  return (
    <div className="page page--season">
      <PageHeader title={title} sub={sub || (data ? `${data.matches} finished simulator matches${data.since ? `, since ${ago(data.since)}` : ''}` : 'Simulator leagues')} end={end} />
      <SeasonNav />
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

// ---------------------------------------------------------------- Standings
export function Standings() {
  const state = useSimStats();
  const [league, setLeague] = useState(null);
  return (
    <Frame title="Standings" state={state}>
      {(data) => {
        const cur = data.leagues.find((l) => l.name === league) || data.leagues[0];
        return (
          <>
            <div className="lgchips" role="group" aria-label="League">
              {data.leagues.map((l) => <button key={l.name} type="button" className="lgchip" aria-pressed={l.name === cur.name} onClick={() => setLeague(l.name)}><LeagueMark league={l.name} size={22} />{l.name}</button>)}
            </div>
            <div className="season2">
              <section className="panel panel--flush">
                <header className="panel__head"><div><h2>{cur.name}</h2><p>2 points a win, 1 a tie. Net run rate breaks ties.</p></div></header>
                <div className="tblwrap">
                  <table className="st">
                    <thead><tr><th>#</th><th className="l">Team</th><th>P</th><th>W</th><th>L</th><th>T</th><th>Pts</th><th>NRR</th><th className="l">Last 5</th><th>Best</th></tr></thead>
                    <tbody>
                      {cur.table.map((t, i) => (
                        <tr key={t.code} className={i < 4 ? 'is-top' : ''}>
                          <td className="num">{i + 1}</td>
                          <td className="l"><TeamLink t={t} /></td>
                          <td className="num">{t.played}</td><td className="num">{t.won}</td><td className="num">{t.lost}</td><td className="num">{t.tied}</td>
                          <td className="num st__pts">{t.points}</td>
                          <td className={`num ${t.nrr > 0 ? 'up' : t.nrr < 0 ? 'down' : ''}`}>{nrr(t.nrr)}</td>
                          <td className="l"><Form form={t.form} /></td>
                          <td className="num">{t.highest ? `${t.highest.runs}/${t.highest.wickets}` : '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="st__note">Top four shaded. Each simulator fixture repeats between the same two teams.</p>
              </section>
              <aside className="season2__side">
                <ResultsList data={data} rows={data.recent.filter((r) => r.league === cur.name).slice(0, 8)} title="Latest results" />
                <PointsChart table={cur.table} />
              </aside>
            </div>
          </>
        );
      }}
    </Frame>
  );
}

function PointsChart({ table }) {
  const max = Math.max(1, ...table.map((t) => t.points));
  return (
    <section className="panel">
      <header className="panel__head"><div><h2>Points</h2><p>Wins in colour, ties grey</p></div></header>
      <ul className="pc">
        {table.map((t) => (
          <li key={t.code}>
            <span className="pc__n">{t.code}</span>
            <span className="pc__bar"><i style={{ width: `${(t.won * 2 / max) * 100}%`, background: ink(t.color) }} /><i className="pc__tie" style={{ width: `${(t.tied / max) * 100}%` }} /></span>
            <b className="num">{t.points}</b>
          </li>
        ))}
      </ul>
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
              <p className="rl__res">{r.result}</p>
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
          <div className="lgchips" role="group" aria-label="League">
            <button type="button" className="lgchip" aria-pressed={league === 'all'} onClick={() => setLeague('all')}>All leagues</button>
            {data.leagues.map((l) => <button key={l.name} type="button" className="lgchip" aria-pressed={league === l.name} onClick={() => setLeague(l.name)}><LeagueMark league={l.name} size={22} />{l.name}</button>)}
          </div>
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
export function Teams() {
  const state = useSimStats();
  return (
    <Frame title="Teams" state={state}>
      {(data) => data.leagues.map((l) => (
        <section key={l.name} className="tgroup">
          <h2 className="tgroup__h"><LeagueMark league={l.name} size={26} />{l.name}<small>{l.table.length} teams</small></h2>
          <div className="tcards">
            {l.table.map((t) => (
              <Link key={t.code} to={`/teams/${t.code}`} className="tcard" style={{ '--tc': ink(t.color) }}>
                <Crest team={t} size={44} />
                <span className="tcard__n"><b>{t.name}</b><small>{t.venue.split(',')[0]}</small></span>
                <span className="tcard__r"><b className="num">{t.won}-{t.lost}{t.tied ? `-${t.tied}` : ''}</b><Form form={t.form} /></span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </Frame>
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
        <SeasonNav />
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
      <SeasonNav />
      <section className="thero" style={{ '--tc': ink(t.color) }}>
        <Crest team={t} size={84} />
        <div className="thero__txt">
          <p className="thero__lg"><LeagueMark league={t.league} size={20} />{t.league}, {pos ? `${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'} of ${data.leagues.find((l) => l.name === t.league).table.length}` : 'unranked'}</p>
          <p className="thero__home">Home ground: {t.venue}. Plays {opp.name}.</p>
          <div className="thero__act">
            <button type="button" className="btn btn--primary" onClick={() => openDemo(t.fixture, '/scorecard')}><Radio size={16} aria-hidden="true" />Watch live</button>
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
          <ResultsList data={data} rows={games.slice(0, 6)} title="Recent matches" />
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
        const T = (code) => teamOf(data, code);
        const cards = [
          r.highestTotal && { k: 'Highest total', v: `${r.highestTotal.runs}/${r.highestTotal.wickets}`, who: T(r.highestTotal.team), what: `${r.highestTotal.overs} overs v ${r.highestTotal.vs}` },
          r.lowestTotal && { k: 'Lowest completed total', v: `${r.lowestTotal.runs}/${r.lowestTotal.wickets}`, who: T(r.lowestTotal.team), what: `${r.lowestTotal.overs} overs v ${r.lowestTotal.vs}` },
          r.bestInnings && { k: 'Best innings', v: `${r.bestInnings.runs}${r.bestInnings.out ? '' : '*'}`, who: T(r.bestInnings.team), name: r.bestInnings.name, what: `off ${r.bestInnings.balls} balls v ${r.bestInnings.vs}` },
          r.bestBowling && { k: 'Best bowling', v: `${r.bestBowling.wickets}/${r.bestBowling.runs}`, who: T(r.bestBowling.team), name: r.bestBowling.name, what: `${r.bestBowling.overs} overs v ${r.bestBowling.vs}` },
          r.biggestRunsWin && { k: 'Biggest win by runs', v: `${r.biggestRunsWin.margin} runs`, who: T(r.biggestRunsWin.team), what: `v ${r.biggestRunsWin.vs}` },
          r.biggestChase && { k: 'Biggest chase', v: `${r.biggestChase.target}`, who: T(r.biggestChase.team), what: `${r.biggestChase.runs}/${r.biggestChase.wickets} in ${r.biggestChase.overs} v ${r.biggestChase.vs}` },
          r.mostSixes && { k: 'Most sixes in an innings', v: `${r.mostSixes.sixes}`, who: T(r.mostSixes.team), what: `in ${r.mostSixes.runs}/${r.mostSixes.wickets} v ${r.mostSixes.vs}` },
          r.bestOver && { k: 'Most runs in an over', v: `${r.bestOver.runs}`, who: T(r.bestOver.team), what: `over ${r.bestOver.over} v ${r.bestOver.vs}` },
        ].filter(Boolean);
        const recs = [r.highestTotal, r.lowestTotal, r.bestInnings, r.bestBowling, r.biggestRunsWin, r.biggestChase, r.mostSixes, r.bestOver].filter(Boolean);
        return (
          <>
            <div className="recs">
              {cards.map((c, i) => (
                <article key={c.k} className="rec" style={{ '--tc': ink(c.who.color) }}>
                  <p className="rec__k">{c.k}</p>
                  <p className="rec__v num">{c.v}</p>
                  <p className="rec__who"><Crest team={c.who} size={24} /><b>{c.name || c.who.name}</b>{c.name && <span>{c.who.code}</span>}</p>
                  <p className="rec__what">{c.what}, {recs[i].league}, match {recs[i].cycle}, {ago(recs[i].ts)}</p>
                </article>
              ))}
            </div>
            <TopKnocks data={data} />
          </>
        );
      }}
    </Frame>
  );
}

function TopKnocks({ data }) {
  const bat = [...data.players].filter((p) => p.bat.best).sort((a, b) => b.bat.best.runs - a.bat.best.runs).slice(0, 10);
  const bowl = [...data.players].filter((p) => p.bowl.best && p.bowl.best.wickets).sort((a, b) => (b.bowl.best.wickets - a.bowl.best.wickets) || (a.bowl.best.runs - b.bowl.best.runs)).slice(0, 10);
  const max = Math.max(1, ...bat.map((p) => p.bat.best.runs));
  return (
    <div className="season2 season2--even">
      <section className="panel">
        <header className="panel__head"><div><h2>Highest scores</h2><p>Each player's best innings</p></div></header>
        <ol className="hbar">
          {bat.map((p) => (
            <li key={p.name}><span className="hbar__n"><b>{p.name}</b><small>{p.team} v {p.bat.best.vs}</small></span><span className="hbar__t"><i style={{ width: `${(p.bat.best.runs / max) * 100}%`, background: ink(teamOf(data, p.team).color) }} /></span><b className="num">{p.bat.best.runs}{p.bat.best.out ? '' : '*'}<small> ({p.bat.best.balls})</small></b></li>
          ))}
        </ol>
      </section>
      <section className="panel">
        <header className="panel__head"><div><h2>Best bowling</h2><p>Each player's best figures</p></div></header>
        <ol className="hbar">
          {bowl.map((p) => (
            <li key={p.name}><span className="hbar__n"><b>{p.name}</b><small>{p.team} v {p.bowl.best.vs}</small></span><span className="hbar__dots">{Array.from({ length: p.bowl.best.wickets }, (_, i) => <i key={i} />)}</span><b className="num">{p.bowl.best.wickets}/{p.bowl.best.runs}<small> ({p.bowl.best.overs})</small></b></li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export const goTeam = (code) => navigate(`/teams/${code}`);
