import { memo } from 'react';
import { Radio, Sparkles, Flag, Award } from 'lucide-react';
import { kindOf, ballText, Empty } from './ui.jsx';

const bucketOf = (r) => (r <= 5 ? '0-5' : r <= 10 ? '6-10' : '11+');

const BallRow = memo(function BallRow({ b, teams }) {
  const k = kindOf(b);
  const big = k === 'wicket' || k === 'six' || k === 'four';
  return (
    <li className={`feed__item k-${k} ${big ? 'is-big' : ''}`}>
      <span className="feed__badge" aria-hidden="true">{ballText(b)}</span>
      <div style={{ minWidth: 0 }}>
        <div className="feed__top">
          <span className="feed__over">{b.label}</span>
          <span className="feed__who">{b.bowler} to {b.batter}</span>
          <span className="feed__score">{teams[b.battingTeam]?.code} {b.score.runs}/{b.score.wickets}</span>
        </div>
        <p className="feed__text">
          {b.commentary ? (
            <>
              {b.commentary}
              {b.commentarySource === 'ai' && <span className="feed__ai" title="Written by AI from this ball's data only"><Sparkles size={11} aria-hidden="true" />AI</span>}
            </>
          ) : (
            <span aria-label="Commentary on the way"><span className="typing" aria-hidden="true"><i /><i /><i /></span></span>
          )}
        </p>
      </div>
    </li>
  );
});

export default function Feed({ balls, summaries, teams, loading }) {
  const items = [];
  const list = balls.slice(-80).reverse();
  for (const b of list) {
    if (b.endOfInnings) {
      const s = summaries.find((x) => x.cycle === b.cycle && x.innings === b.innings);
      if (s) items.push({ kind: 'summary', key: `s${b.cycle}-${b.innings}`, s, b });
    }
    if (b.endOfOver || b.endOfInnings) items.push({ kind: 'over', key: `o${b.seq}`, b });
    items.push({ kind: 'ball', key: b.seq, b });
  }

  return (
    <section className="card" aria-labelledby="feed-heading">
      <div className="card__head">
        <h2 className="card__title" id="feed-heading"><Radio size={18} aria-hidden="true" />Ball by ball</h2>
        <span className="card__sub">AI commentary · live</span>
      </div>
      {loading ? (
        <ul className="feed" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="feed__item">
              <div className="skeleton" style={{ width: 42, height: 42, borderRadius: 13 }} />
              <div><div className="skeleton" style={{ height: 12, width: '50%' }} /><div className="skeleton" style={{ height: 12, width: '85%', marginTop: 10 }} /></div>
            </li>
          ))}
        </ul>
      ) : !items.length ? (
        <Empty icon={Radio} title="Waiting for the first ball">The umpire is about to call play.</Empty>
      ) : (
        <ol className="feed" aria-label="Deliveries, newest first">
          {items.map((it) => {
            if (it.kind === 'ball') return <BallRow key={it.key} b={it.b} teams={teams} />;
            if (it.kind === 'over') {
              const b = it.b;
              return (
                <li key={it.key} className="over-sep">
                  <Flag size={15} aria-hidden="true" />
                  <span>{b.endOfInnings ? 'End of innings' : `End of over ${b.over + 1}`} · <strong>{b.overRuns} run{b.overRuns === 1 ? '' : 's'}</strong> · {teams[b.battingTeam]?.code} {b.score.runs}/{b.score.wickets}</span>
                  <span className="bucket pill" style={{ height: 22 }}>{bucketOf(b.overRuns)}</span>
                </li>
              );
            }
            const { s } = it;
            return (
              <li key={it.key} className="summary-card">
                <h3><Award size={18} aria-hidden="true" />Innings {s.innings} summary {s.source === 'ai' && <span className="feed__ai"><Sparkles size={11} aria-hidden="true" />AI</span>}</h3>
                <p>{s.headline}</p>
                <ol>{s.highlights.map((h, i) => <li key={i}>{h}</li>)}</ol>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
