// Ball-by-ball commentary for the demo match, newest first, grouped by over.
import { memo } from 'react';
import { Sparkles, Radio } from 'lucide-react';
import { Slot, Empty } from './ui.jsx';

const BallRow = memo(function BallRow({ b }) {
  return (
    <li className="ball">
      <Slot ball={b} />
      <div style={{ minWidth: 0 }}>
        <div className="ball__meta"><b className="num">{b.label}</b><span>{b.bowler} to {b.batter}</span></div>
        <p>
          {b.commentary || <span className="typing" aria-label="Commentary on the way"><i /><i /><i /></span>}
          {b.commentary && b.commentarySource === 'ai' && <span className="ai" title="Written by AI from this ball's data only"><Sparkles size={10} aria-hidden="true" />AI</span>}
        </p>
      </div>
    </li>
  );
});

export default function Commentary({ balls, summaries, teams }) {
  const list = balls.slice(-90).reverse();
  if (!list.length) return <div className="group"><Empty icon={Radio} title="Waiting for the first ball">Commentary appears here ball by ball.</Empty></div>;
  const rows = [];
  let over = null;
  for (const b of list) {
    const key = `${b.cycle}-${b.innings}-${b.over}`;
    if (key !== over) {
      over = key;
      const last = list.find((x) => `${x.cycle}-${x.innings}-${x.over}` === key);
      const done = last.endOfOver || last.endOfInnings;
      const code = teams[b.battingTeam]?.code || b.battingTeam;
      if (last.endOfInnings) {
        const s = summaries.find((x) => x.cycle === b.cycle && x.innings === b.innings);
        if (s) {
          rows.push(
            <li key={`s${key}`} className="summary">
              <h3>Innings {s.innings} summary {s.source === 'ai' && <span className="ai"><Sparkles size={10} aria-hidden="true" />AI</span>}</h3>
              <p>{s.headline}</p>
              <ol>{s.highlights.map((h, i) => <li key={i}>{h}</li>)}</ol>
            </li>,
          );
        }
      }
      rows.push(
        <li key={`o${key}`} className="feed__over">
          <b>Over {b.over + 1}{done ? '' : ', in progress'}</b>
          <span className="num">{done ? `${last.overRuns} run${last.overRuns === 1 ? '' : 's'}, ` : ''}{code} {last.score.runs}/{last.score.wickets}</span>
        </li>,
      );
    }
    rows.push(<BallRow key={b.seq} b={b} />);
  }
  return <ol className="group" aria-label="Deliveries, newest first">{rows}</ol>;
}
