// Ball-by-ball commentary for the demo match, newest first, grouped by over.
// Windowed: only the rows on screen are rendered, so a busy feed stays smooth.
import { memo, useMemo } from 'react';
import { Sparkles, Radio } from 'lucide-react';
import { Slot, Empty } from './ui.jsx';
import VirtualList from './VirtualList.jsx';

const BallRow = memo(function BallRow({ b }) {
  return (
    <div className={`ball ${b.isSix || b.isFour ? 'is-big' : ''} ${b.isWicket ? 'is-wk' : ''}`}>
      <Slot ball={b} />
      <div style={{ minWidth: 0 }}>
        <div className="ball__meta"><b className="num">{b.label}</b><span>{b.bowler} to {b.batter}</span></div>
        <p>
          {b.commentary || <span className="typing" aria-label="Commentary on the way"><i /><i /><i /></span>}
          {b.commentary && b.commentarySource === 'ai' && <span className="ai" title="Written by AI from this ball's data only"><Sparkles size={10} aria-hidden="true" />AI</span>}
        </p>
      </div>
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
      rows.push({ k: `o${key}`, t: 'over', title: `${done ? 'End of over' : 'Over'} ${b.over + 1}${done ? '' : ', in progress'} · ${last.bowler}`, meta: `${done ? `${last.overRuns} run${last.overRuns === 1 ? '' : 's'} · ` : ''}${code} ${last.score.runs}/${last.score.wickets}` });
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
      estimate={72}
      emptyState={<div className="group"><Empty icon={Radio} title="Waiting for the first ball">Commentary appears here ball by ball.</Empty></div>}
      renderItem={(r) => (r.t === 'ball' ? <BallRow b={r.b} />
        : r.t === 'over' ? <div className="feed__over"><b>{r.title}</b><span className="num">{r.meta}</span></div>
          : (
            <div className="summary">
              <h3>Innings {r.s.innings} summary {r.s.source === 'ai' && <span className="ai"><Sparkles size={10} aria-hidden="true" />AI</span>}</h3>
              <p>{r.s.headline}</p>
              <ol>{r.s.highlights.map((h, i) => <li key={i}>{h}</li>)}</ol>
            </div>
          ))}
    />
  );
}
