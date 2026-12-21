import { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { Empty } from './ui.jsx';

export default function Scorecard({ scorecard, teams, onOpen }) {
  const [sel, setSel] = useState(null);
  useEffect(() => { onOpen?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!scorecard) {
    return <section className="card"><div className="card__head"><h2 className="card__title"><ClipboardList size={18} aria-hidden="true" />Scorecard</h2></div><Empty icon={ClipboardList} title="Loading scorecard" /></section>;
  }
  const idx = sel ?? scorecard.currentInnings - 1;
  const inn = scorecard.innings[Math.min(idx, scorecard.innings.length - 1)];
  return (
    <section className="card" aria-labelledby="sc-heading">
      <div className="card__head">
        <h2 className="card__title" id="sc-heading"><ClipboardList size={18} aria-hidden="true" />Scorecard</h2>
        <span className="card__sub">Match {scorecard.cycle}</span>
      </div>
      <div className="inn-tabs" role="tablist" aria-label="Innings">
        {scorecard.innings.map((i, k) => (
          <button key={k} role="tab" aria-selected={k === idx} className={`btn btn--sm ${k === idx ? 'btn--primary' : ''}`} onClick={() => setSel(k)}>
            {teams[i.battingTeam]?.code} {i.runs}/{i.wickets} <span style={{ opacity: 0.7, fontWeight: 600 }}>({i.overs})</span>
          </button>
        ))}
      </div>
      <div className="table-wrap" role="tabpanel">
        <table className="sc">
          <caption className="sr-only">{teams[inn.battingTeam]?.name} batting</caption>
          <thead><tr><th scope="col">Batter</th><th scope="col">R</th><th scope="col">B</th><th scope="col">4s</th><th scope="col">6s</th><th scope="col">SR</th></tr></thead>
          <tbody>
            {inn.batting.map((b) => (
              <tr key={b.name} className={b.notOut && !inn.complete ? 'is-live' : ''}>
                <td className="name">{b.name}{(inn.striker === b.name) && !inn.complete ? ' *' : ''}<small>{b.out || 'not out'}</small></td>
                <td className="strong">{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td><td>{b.strikeRate.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sc-foot">
        <span>Extras <b>{inn.extras.total}</b> (wd {inn.extras.wides}, nb {inn.extras.noballs})</span>
        <span>Total <b>{inn.runs}/{inn.wickets}</b> ({inn.overs} ov, RR {inn.runRate.toFixed(2)})</span>
      </div>
      <div className="table-wrap">
        <table className="sc">
          <caption className="sr-only">{teams[inn.bowlingTeam]?.name} bowling</caption>
          <thead><tr><th scope="col">Bowler</th><th scope="col">O</th><th scope="col">R</th><th scope="col">W</th><th scope="col">Dots</th><th scope="col">Econ</th></tr></thead>
          <tbody>
            {inn.bowling.length ? inn.bowling.map((b) => (
              <tr key={b.name} className={inn.currentBowler === b.name && !inn.complete ? 'is-live' : ''}>
                <td className="name">{b.name}<small>{b.wides ? `${b.wides} wd` : ''}{b.noballs ? ` ${b.noballs} nb` : ''}</small></td>
                <td>{b.overs}</td><td>{b.runs}</td><td className="strong">{b.wickets}</td><td>{b.dots}</td><td>{b.economy.toFixed(2)}</td>
              </tr>
            )) : <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-3)' }}>No overs bowled yet</td></tr>}
          </tbody>
        </table>
      </div>
      {inn.fallOfWickets.length > 0 && (
        <div className="sc-foot">
          <span style={{ width: '100%', fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', fontSize: 11, letterSpacing: '.06em' }}>Fall of wickets</span>
          {inn.fallOfWickets.map((w) => <span key={w.wicket}><b>{w.runs}-{w.wicket}</b> {w.batter} ({w.overs})</span>)}
        </div>
      )}
    </section>
  );
}
