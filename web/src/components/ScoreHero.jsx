import { useEffect, useRef, useState } from 'react';
import { MapPin, Target, Trophy, Zap, CircleDot, Pause } from 'lucide-react';
import { BallChip } from './ui.jsx';

function BatIcon(props) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M14.5 3.5l6 6-9.5 9.5a2.1 2.1 0 0 1-3 0l-3-3a2.1 2.1 0 0 1 0-3z" />
      <path d="M4 20l2.5-2.5" />
    </svg>
  );
}

function Burst({ event }) {
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!event) return;
    setShown(event);
    const t = setTimeout(() => setShown(null), 1700);
    return () => clearTimeout(t);
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown) return null;
  const text = { six: 'SIX!', four: 'FOUR!', wicket: 'OUT!', result: 'FT' }[shown.kind];
  return <div className={`burst burst--${shown.kind}`} aria-hidden="true"><span className="burst__text">{text}</span></div>;
}

function useFlash(value) {
  const [k, setK] = useState(0);
  const prev = useRef(value);
  useEffect(() => { if (prev.current !== value) { prev.current = value; setK((x) => x + 1); } }, [value]);
  return k;
}

export default function ScoreHero(props) {
  if (!props.match || !props.live) return <HeroSkeleton />;
  return <HeroInner {...props} />;
}

function HeroInner({ match, live, balls, event, paused, heroRef, compact = false }) {
  const teams = Object.fromEntries(match.teams.map((t) => [t.code, t]));
  const cur = live.innings[live.current - 1] || live.innings[0];
  const order = live.innings.length ? [live.innings[0].battingTeam, live.innings[0].bowlingTeam] : match.teams.map((t) => t.code);
  const inningsOf = (code) => live.innings.find((i) => i.battingTeam === code);
  const last = balls[balls.length - 1];
  // Show the over in progress (or the one just completed) of the current innings only.
  const lastBall = last && cur && last.innings === cur.number && last.cycle === live.cycle ? last : null;
  const overBalls = lastBall ? balls.filter((b) => b.cycle === lastBall.cycle && b.innings === lastBall.innings && b.over === lastBall.over) : [];
  const legalInOver = overBalls.filter((b) => b.legal).length;
  const flashKey = useFlash(cur ? `${cur.runs}/${cur.wickets}` : '');
  const ballsLeft = cur ? live.oversPerInnings * 6 - cur.legalBalls : 0;
  const style = { '--team-a-glow': `${teams[order[0]]?.color}2b`, '--team-b-glow': `${teams[order[1]]?.color}2b` };

  return (
    <section className={`card hero ${compact ? 'hero--compact' : ''}`} style={style} aria-labelledby="score-heading" ref={heroRef}>
      <Burst event={event} />
      <h2 id="score-heading" className="sr-only">Live score</h2>
      <div className="hero__meta">
        <span className="sim-tag" title="Fictional teams, simulated ball by ball">Simulated</span>
        <span>{match.title}</span>
        <span className="dot-sep" aria-hidden="true" />
        <span>Match {live.cycle}</span>
        <span className="dot-sep" aria-hidden="true" />
        <span>T{live.oversPerInnings}</span>
        <span className="dot-sep" aria-hidden="true" />
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><MapPin size={12} aria-hidden="true" />{match.venue}</span>
        {paused && <span className="pill pill--warn" style={{ marginLeft: 'auto', height: 22 }}><Pause size={11} aria-hidden="true" />Paused</span>}
      </div>

      <div className="hero__teams">
        {order.map((code) => {
          const t = teams[code];
          const inn = inningsOf(code);
          const batting = cur && cur.battingTeam === code && live.status !== 'complete';
          return (
            <div key={code} className={`team-row ${batting ? 'is-batting' : ''}`}>
              <span className="crest" style={{ '--c': t.color }} aria-hidden="true">{code}</span>
              <div className="team-row__name">
                <span className="full">{t.name}</span><span className="short">{t.short}</span>
                {batting && <span className="team-row__tag">Batting</span>}
              </div>
              <div className="team-row__score">
                {inn && (inn.legalBalls > 0 || batting || inn.complete) ? (
                  <>
                    <span key={batting ? flashKey : 0} className={`${batting ? 'big' : 'mid'} ${batting ? 'score-flash' : ''}`} aria-label={`${t.name} ${inn.runs} for ${inn.wickets}`}>
                      {inn.runs}<span style={{ opacity: 0.55 }}>/</span>{inn.wickets}
                    </span>
                    <span className="ov">{inn.overs} ov{inn.complete ? '' : ` · of ${live.oversPerInnings}`}</span>
                  </>
                ) : (
                  <span className="ov">Yet to bat</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {live.status === 'complete' && live.result ? (
        <div className="equation equation--result" role="status"><Trophy size={18} aria-hidden="true" />{live.result}</div>
      ) : cur && cur.target ? (
        <div className="equation"><Target size={18} aria-hidden="true" />
          <span>{teams[cur.battingTeam].short} need <b className="num">{Math.max(0, cur.target - cur.runs)}</b> from <b className="num">{ballsLeft}</b> ball{ballsLeft === 1 ? '' : 's'}</span>
        </div>
      ) : null}

      {cur && !compact && (
        <div className="stats-row">
          <div className="stat"><div className="stat__label">CRR</div><div className="stat__value">{cur.runRate.toFixed(2)}</div></div>
          {cur.target ? (
            <div className="stat"><div className="stat__label">RRR</div><div className="stat__value">{cur.requiredRunRate !== null && cur.requiredRunRate !== undefined ? cur.requiredRunRate.toFixed(2) : '–'}</div></div>
          ) : (
            <div className="stat"><div className="stat__label">Projected</div><div className="stat__value">{Math.round(cur.runs + (cur.runRate * ballsLeft) / 6)}</div></div>
          )}
          <div className="stat"><div className="stat__label">{cur.target ? 'Target' : '4s / 6s'}</div><div className="stat__value">{cur.target ? cur.target : `${cur.fours ?? 0} / ${cur.sixes ?? 0}`}</div></div>
        </div>
      )}

      {live.crease && !compact && (
        <div className="crease">
          {[live.crease.striker, live.crease.nonStriker].filter(Boolean).map((p, i) => (
            <div key={p.name} className={`player ${i === 0 ? 'is-strike' : ''}`}>
              <span className="player__icon"><BatIcon /></span>
              <div className="player__min">
                <div className="player__name">{p.name}{i === 0 && <span className="sr-only"> (on strike)</span>}</div>
                <div className="player__sub">{i === 0 ? 'On strike' : 'Non-striker'}</div>
              </div>
              <span className="player__fig">{p.runs}<small>({p.balls})</small></span>
            </div>
          ))}
          {live.crease.bowler && (
            <div className="player player--bowler">
              <span className="player__icon"><CircleDot size={16} aria-hidden="true" /></span>
              <div className="player__min">
                <div className="player__name">{live.crease.bowler.name}</div>
                <div className="player__sub">Bowling</div>
              </div>
              <span className="player__fig">{live.crease.bowler.wickets}-{live.crease.bowler.runs}<small>({live.crease.bowler.overs})</small></span>
            </div>
          )}
        </div>
      )}

      <div className="this-over" aria-label="This over">
        <span className="this-over__label">{lastBall ? `Over ${lastBall.over + 1}` : 'This over'}</span>
        <div className="chips">
          {overBalls.map((b) => <BallChip key={b.seq} ball={b} />)}
          {Array.from({ length: Math.max(0, 6 - legalInOver) }).map((_, i) => <span key={`e${i}`} className="chip chip--empty" aria-hidden="true" />)}
        </div>
      </div>

      {cur && !compact && <Worm live={live} teams={teams} />}
    </section>
  );
}

function Worm({ live, teams }) {
  const n = live.oversPerInnings;
  const all = live.innings.flatMap((i) => (i.overRuns || []).filter((r) => r !== null && r !== undefined));
  const max = Math.max(12, ...all);
  return (
    <div className="worm" aria-hidden="true">
      <div className="worm__bars">
        {live.innings.map((inn, k) => Array.from({ length: n }).map((_, o) => {
          const r = inn.overRuns?.[o];
          const has = r !== null && r !== undefined;
          return <div key={`${k}-${o}`} className={`worm__bar ${k === 1 ? 'is-b' : ''} ${has ? '' : 'is-pending'}`} style={{ height: `${has ? Math.max(6, (r / max) * 100) : 8}%` }} title={has ? `Innings ${k + 1}, over ${o + 1}: ${r}` : ''} />;
        }))}
      </div>
      <div className="worm__legend">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Zap size={11} />Runs per over</span>
        <span>{live.innings.map((i) => teams[i.battingTeam]?.code).join(' · ')}</span>
      </div>
    </div>
  );
}

function HeroSkeleton() {
  return (
    <section className="card hero" aria-busy="true" aria-label="Loading score">
      <div className="skeleton" style={{ height: 14, width: '60%' }} />
      <div style={{ display: 'grid', gap: 12, marginTop: 18 }}>
        {[0, 1].map((i) => (
          <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div className="skeleton" style={{ width: 44, height: 44, borderRadius: 14 }} />
            <div className="skeleton" style={{ height: 16, flex: 1 }} />
            <div className="skeleton" style={{ height: 36, width: 90 }} />
          </div>
        ))}
      </div>
      <div className="skeleton" style={{ height: 60, marginTop: 16, borderRadius: 12 }} />
    </section>
  );
}
