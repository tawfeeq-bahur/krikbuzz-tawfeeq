// One finished simulator match: result, highlights, both innings.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { PageHeader, Empty, TeamLogo } from '../components/ui.jsx';
import ShareButton from '../components/Share.jsx';
import Highlights from '../components/Highlights.jsx';
import { fmtDate } from '../lib/format.js';

const overs = (b) => `${Math.floor(b / 6)}.${b % 6}`;
const sr = (r, b) => (b ? ((r * 100) / b).toFixed(1) : '-');

function Innings({ inn, team }) {
  const top = Math.max(...inn.bat.map((b) => b[1]));
  const extras = inn.extras ? inn.extras.wides + inn.extras.noballs : null;
  return (
    <section className="pdx pdx--fill">
      <header><h2>{team.name}</h2><p className="num rsi__t">{inn.runs}/{inn.wickets} <small>{overs(inn.legalBalls)} overs</small></p></header>
      <div className="fill">
        <table className="pdt rsi">
          <thead><tr><th scope="col">Batter</th><th scope="col">Runs</th><th scope="col">Balls</th><th scope="col">4s</th><th scope="col">6s</th><th scope="col" className="rsi__m">Strike rate</th></tr></thead>
          <tbody>{inn.bat.map(([name, r, b, f, x, out, how]) => <tr key={name}><th scope="row">{name}<small>{how || (out ? 'Out' : 'Not out')}</small></th><td className="num">{r === top ? <b>{r}</b> : r}</td><td className="num">{b}</td><td className="num">{f}</td><td className="num">{x}</td><td className="num rsi__m">{sr(r, b)}</td></tr>)}</tbody>
          {extras !== null && <tbody><tr><th scope="row">Extras</th><td className="num">{extras}</td><td colSpan={4} /></tr></tbody>}
        </table>
        <table className="pdt rsi">
          <thead><tr><th scope="col">Bowler</th><th scope="col">Overs</th><th scope="col">Runs</th><th scope="col">Wickets</th><th scope="col">Per over</th></tr></thead>
          <tbody>{inn.bowl.map(([name, b, r, w]) => <tr key={name}><th scope="row">{name}</th><td className="num">{overs(b)}</td><td className="num">{r}</td><td className="num"><b>{w}</b></td><td className="num">{b ? ((r * 6) / b).toFixed(2) : '-'}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

export default function Result({ id, cycle }) {
  const [got, setGot] = useState({ key: null });
  const key = `${id}:${cycle}`;
  useEffect(() => {
    let off = false;
    api(`/results/${encodeURIComponent(id)}/${encodeURIComponent(cycle)}`).then((r) => !off && setGot({ key, r })).catch((e) => !off && setGot({ key, err: e.message }));
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (got.key !== key) return <div className="page"><PageHeader title="Result" /><div className="skel" style={{ height: 420 }} /></div>;
  if (got.err) return <div className="page"><PageHeader title="Result" /><div className="panel"><Empty title={got.err} action={<Link to="/results" className="btn btn--primary">See recent results</Link>}>Only the last 60 matches at each ground are kept.</Empty></div></div>;
  const { r } = got;
  const line = r.teams.map((t, i) => `${t.short} ${r.innings[i].runs}/${r.innings[i].wickets}`).join(', ');
  return (
    <div className="page">
      <PageHeader title={r.result} sub={`${r.league}, match ${r.cycle}, ${r.venue}, ${fmtDate(new Date(r.ts).toISOString())}`} end={<><Link to="/results" className="btn btn--secondary btn--sm">All results</Link><ShareButton title="Share this result" text={`${r.result}. ${line}. Scorecard and highlights:`} path={`/results/${id}/${cycle}`} /></>} />
      <section className="pdx rsh">
        {r.teams.map((t, i) => <div key={t.code} className={r.winner === t.code ? 'is-win' : ''}><TeamLogo team={t} size={64} /><span><b>{t.name}</b><em className="num">{r.innings[i].runs}/{r.innings[i].wickets}</em><small className="num">{overs(r.innings[i].legalBalls)} overs{r.winner === t.code ? ', won' : ''}</small></span></div>)}
        <p>Simulated match. Real team names, made-up players.</p>
      </section>
      <Highlights moments={r.moments} teams={r.teams} scope={key} />
      <div className="rsg">{r.innings.map((inn, i) => <Innings key={inn.batting} inn={inn} team={r.teams[i]} />)}</div>
    </div>
  );
}
