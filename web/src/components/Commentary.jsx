// Ball-by-ball commentary for the demo match, newest first, grouped by over.
// Windowed: only the rows on screen are rendered, so a busy feed stays smooth.
import { memo, useMemo } from 'react';
import { Radio } from 'lucide-react';
import { Slot, Empty } from './ui.jsx';
import VirtualList from './VirtualList.jsx';

const BallRow = memo(function BallRow({ b }) {
  return (
    <div className={`cm ${b.isWicket ? 'is-wk' : b.isSix || b.isFour ? 'is-big' : ''}`}>
      <span className="cm__no num">{b.label}</span>
      <p className="cm__tx">
        {b.commentary || <span className="typing" aria-label="Commentary on the way"><i /><i /><i /></span>}
        {b.commentary && b.commentarySource === 'ai' && <small title="Written by AI from this ball's data only"> AI</small>}
      </p>
      <span className="cm__who">{b.bowler} to {b.batter}</span>
      <Slot ball={b} />
    </div>
  );
});

function rowsOf(balls, summaries, teams) {
  const list = balls.slice(-180).reverse();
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
        if (s) rows.push({ k: `s${key}`, t: 'sum', s });
      }
      rows.push({ k: `o${key}`, t: 'over', title: `Over ${b.over + 1}`, who: last.bowler, meta: `${done ? `${last.overRuns} run${last.overRuns === 1 ? '' : 's'}, ` : 'Now, '}${code} ${last.score.runs}/${last.score.wickets}` });
    }
    rows.push({ k: `b${b.seq}`, t: 'ball', b });
  }
  return rows;
}

export default function Commentary({ balls, summaries, teams, height = 620 }) {
  const rows = useMemo(() => rowsOf(balls, summaries, teams), [balls, summaries, teams]);
  return (
    <VirtualList
      className="feed"
      height={height}
      label="Deliveries, newest first"
      items={rows}
      getKey={(r) => r.k}
      estimate={60}
      emptyState={<div className="group"><Empty icon={Radio} title="Waiting for the first ball">Commentary appears here ball by ball.</Empty></div>}
      renderItem={(r) => (r.t === 'ball' ? <BallRow b={r.b} />
        : r.t === 'over' ? <div className="cm__over"><b>{r.title}</b><span>{r.who}</span><span className="num">{r.meta}</span></div>
          : (
            <div className="summary">
              <h3>Innings {r.s.innings} summary {r.s.source === 'ai' && <small>Written by AI</small>}</h3>
              <p>{r.s.headline}</p>
              <ol>{r.s.highlights.map((h, i) => <li key={i}>{h}</li>)}</ol>
            </div>
          ))}
    />
  );
}
