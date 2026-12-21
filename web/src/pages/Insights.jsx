import { useMemo } from 'react';
import { TrendingUp, BarChart3, Handshake, Zap, Swords, Target, Info, Gauge } from 'lucide-react';
import { PageHead, StatTile } from '../components/kit.jsx';
import { Empty } from '../components/ui.jsx';
import { Link } from '../router.jsx';

const COLORS = ['var(--gold)', 'var(--violet)'];

/** Everything here is derived from the ball-by-ball records - nothing is estimated by a model. */
function analyse(balls, live) {
  const out = live.innings.map((inn) => ({ ...inn, perOver: [], wicketsPerOver: [], partnerships: [], wickets: [], dots: 0, legal: 0, boundaryRuns: 0, extras: 0, total: 0 }));
  const cur = new Map();
  for (const b of balls) {
    if (b.cycle !== live.cycle) continue;
    const a = out[b.innings - 1];
    if (!a) continue;
    const runs = (b.runs || 0) + (b.extras || 0);
    a.total += runs;
    a.perOver[b.over] = (a.perOver[b.over] || 0) + runs;
    a.wicketsPerOver[b.over] = (a.wicketsPerOver[b.over] || 0) + (b.isWicket ? 1 : 0);
    if (b.legal) { a.legal++; if (!runs) a.dots++; }
    if (b.isFour) a.boundaryRuns += 4;
    if (b.isSix) a.boundaryRuns += 6;
    a.extras += b.extras || 0;
    let p = cur.get(b.innings);
    if (!p) { p = { runs: 0, balls: 0, names: new Set(), from: b.score.runs - runs }; cur.set(b.innings, p); a.partnerships.push(p); }
    p.runs += runs; if (b.legal) p.balls++;
    if (b.batter) p.names.add(b.batter);
    if (b.isWicket) {
      a.wickets.push({ over: b.label || `${b.over}.${b.ball}`, who: b.dismissed, score: `${b.score.runs}/${b.score.wickets}`, bowler: b.bowler, kind: b.wicketKind });
      p.closed = true;
      cur.delete(b.innings);
    }
  }
  for (const a of out) {
    a.perOver = Array.from({ length: Math.max(a.perOver.length, 0) }, (_, i) => a.perOver[i] || 0);
    let c = 0; a.worm = [0, ...a.perOver.map((r) => (c += r))];
  }
  return out;
}

function Worm({ inns, overs }) {
  const W = 560; const H = 220; const P = 34;
  const max = Math.max(20, ...inns.flatMap((i) => i.worm)) * 1.1;
  const x = (o) => P + (o / overs) * (W - P - 12);
  const y = (r) => H - P + 6 - (r / max) * (H - P - 14);
  const ticks = [0, Math.round(max / 2), Math.round(max)];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Cumulative runs by over for each innings">
      {ticks.map((t) => <g key={t}><line x1={P} x2={W - 12} y1={y(t)} y2={y(t)} className="chart__grid" /><text x={P - 8} y={y(t) + 4} className="chart__axis" textAnchor="end">{t}</text></g>)}
      {Array.from({ length: overs + 1 }, (_, o) => <text key={o} x={x(o)} y={H - 8} className="chart__axis" textAnchor="middle">{o}</text>)}
      {inns.map((inn, k) => (
        <g key={k}>
          <polyline points={inn.worm.map((r, o) => `${x(o)},${y(r)}`).join(' ')} fill="none" stroke={COLORS[k]} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
          {inn.worm.map((r, o) => o > 0 && <circle key={o} cx={x(o)} cy={y(r)} r={inn.wicketsPerOver[o - 1] ? 6 : 3.5} fill={inn.wicketsPerOver[o - 1] ? 'var(--red)' : COLORS[k]} stroke="var(--card-bg)" strokeWidth="2"><title>{`After over ${o}: ${r}${inn.wicketsPerOver[o - 1] ? ` · ${inn.wicketsPerOver[o - 1]} wkt` : ''}`}</title></circle>)}
        </g>
      ))}
    </svg>
  );
}

function Manhattan({ inns, overs }) {
  const W = 560; const H = 200; const P = 30;
  const max = Math.max(8, ...inns.flatMap((i) => i.perOver)) * 1.15;
  const slot = (W - P - 12) / overs;
  const bw = Math.min(26, (slot - 8) / inns.length);
  const y = (r) => H - P - (r / max) * (H - P - 14);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Runs scored in each over">
      <line x1={P} x2={W - 12} y1={H - P} y2={H - P} className="chart__grid" />
      {Array.from({ length: overs }, (_, o) => (
        <g key={o}>
          {inns.map((inn, k) => {
            const r = inn.perOver[o];
            if (r === undefined) return null;
            const bx = P + o * slot + slot / 2 - (inns.length * bw) / 2 + k * bw;
            return (
              <g key={k}>
                <rect x={bx + 1} y={y(r)} width={bw - 2} height={Math.max(2, H - P - y(r))} rx="4" fill={COLORS[k]}><title>{`${inn.battingTeam} over ${o + 1}: ${r} runs`}</title></rect>
                <text x={bx + bw / 2} y={y(r) - 5} className="chart__val" textAnchor="middle">{r}</text>
                {inn.wicketsPerOver[o] > 0 && <circle cx={bx + bw / 2} cy={y(r) - 18} r="5" fill="var(--red)" />}
              </g>
            );
          })}
          <text x={P + o * slot + slot / 2} y={H - 10} className="chart__axis" textAnchor="middle">{o + 1}</text>
        </g>
      ))}
    </svg>
  );
}

export default function Insights({ m, teams }) {
  const live = m.live;
  const data = useMemo(() => (live ? analyse(m.balls, live) : []), [m.balls, live]);
  if (!live) return <><PageHead kicker="Live demo match" title="Match" accent="insights" /><div className="skeleton" style={{ height: 300, borderRadius: 24 }} /></>;

  const overs = live.oversPerInnings;
  const cur = data[live.current - 1];
  const name = (code) => teams[code]?.name || code;
  const recent = cur ? cur.perOver.slice(-2) : [];
  const recentRR = recent.length ? (recent.reduce((a, b) => a + b, 0) / recent.length).toFixed(2) : null;
  const rr = cur && cur.legalBalls ? (cur.runs / (cur.legalBalls / 6)).toFixed(2) : null;
  let momentum = null;
  if (cur && recent.length && rr) {
    const d = recentRR - rr;
    momentum = d > 1.5 ? { tone: 'up', text: `${name(cur.battingTeam)} are accelerating: ${recentRR} an over lately vs ${rr} overall.` }
      : d < -1.5 ? { tone: 'down', text: `${name(cur.bowlingTeam)} are squeezing: just ${recentRR} an over lately vs ${rr} overall.` }
        : { tone: 'flat', text: `Steady: ${recentRR} an over lately, ${rr} overall.` };
  }
  const ballsLeft = cur ? overs * 6 - cur.legalBalls : 0;
  const projected = cur && live.current === 1 && rr ? Math.round(cur.runs + (rr * ballsLeft) / 6) : null;
  const ip = cur?.partnerships[cur.partnerships.length - 1];

  return (
    <>
      <PageHead kicker={`Live demo match · Match ${live.cycle} · T${overs}`} title="Match" accent="insights">
        <Link to="/live" className="btn btn--outline btn--sm">Back to live</Link>
      </PageHead>
      <p className="note"><Info size={14} aria-hidden="true" />Every number below is computed from the ball-by-ball records. We don't show a "win probability": we have no verified model for it, so it would be a guess.</p>

      {cur && (
        <div className="stiles">
          <StatTile icon={Gauge} label="Run rate" value={rr ?? '-'} sub={recentRR ? `Last 2 overs ${recentRR}` : ''} />
          {live.current === 1
            ? <StatTile icon={TrendingUp} label="Projected" value={projected ?? '-'} sub="At the current rate" />
            : <StatTile icon={Target} label="Required rate" value={cur.requiredRunRate ?? '-'} sub={cur.target ? `${Math.max(0, cur.target - cur.runs)} off ${ballsLeft}` : ''} />}
          <StatTile icon={Handshake} label="Partnership" value={ip ? `${ip.runs}` : '-'} sub={ip ? `${ip.balls} balls` : ''} />
          <StatTile icon={Zap} label="Boundary runs" value={cur.total ? `${Math.round((cur.boundaryRuns / cur.total) * 100)}%` : '-'} sub={`${cur.fours ?? 0} fours · ${cur.sixes ?? 0} sixes`} />
          <StatTile icon={Swords} label="Dot balls" value={cur.legal ? `${Math.round((cur.dots / cur.legal) * 100)}%` : '-'} sub={`${cur.dots} of ${cur.legal}`} />
        </div>
      )}

      {momentum && <div className={`momentum momentum--${momentum.tone}`}><TrendingUp size={18} aria-hidden="true" /><span><b>Momentum</b> {momentum.text}</span></div>}

      <div className="ins-grid">
        <section className="card">
          <div className="card__head"><h2 className="card__title"><TrendingUp size={18} aria-hidden="true" />Run-rate worm</h2><Legend data={data} name={name} /></div>
          <div className="card__body">{data.some((i) => i.worm.length > 1) ? <Worm inns={data} overs={overs} /> : <Empty icon={TrendingUp} title="Waiting for the first over" />}</div>
        </section>
        <section className="card">
          <div className="card__head"><h2 className="card__title"><BarChart3 size={18} aria-hidden="true" />Runs per over</h2><Legend data={data} name={name} /></div>
          <div className="card__body">{data.some((i) => i.perOver.length) ? <Manhattan inns={data} overs={overs} /> : <Empty icon={BarChart3} title="Waiting for the first over" />}</div>
        </section>
        <section className="card">
          <div className="card__head"><h2 className="card__title"><Handshake size={18} aria-hidden="true" />Partnerships</h2></div>
          <div className="card__body">
            {data.map((inn, k) => (
              <div key={k} className="pships">
                <h3><span className="dot" style={{ background: COLORS[k] }} />{name(inn.battingTeam)}</h3>
                {!inn.partnerships.length && <p className="muted">Yet to bat</p>}
                {inn.partnerships.map((p, i) => {
                  const best = Math.max(...inn.partnerships.map((x) => x.runs), 1);
                  return (
                    <div key={i} className="pship">
                      <span className="pship__n">{i + 1}{['st', 'nd', 'rd'][i] || 'th'} wkt</span>
                      <span className="pship__bar"><span style={{ width: `${(p.runs / best) * 100}%`, background: COLORS[k] }} /></span>
                      <span className="pship__v num">{p.runs} <small>({p.balls})</small>{!p.closed && <em> *</em>}</span>
                      <span className="pship__who">{[...p.names].join(' & ')}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <div className="card__head"><h2 className="card__title"><Swords size={18} aria-hidden="true" />Wicket timeline</h2></div>
          <div className="card__body">
            {!data.some((i) => i.wickets.length) ? <Empty icon={Swords} title="No wickets yet" /> : (
              <ol className="timeline">
                {data.flatMap((inn, k) => inn.wickets.map((w, i) => (
                  <li key={`${k}-${i}`}>
                    <span className="timeline__dot" style={{ borderColor: COLORS[k] }} />
                    <span className="timeline__over num">{w.over}</span>
                    <span className="timeline__main"><b>{w.who}</b><small>{w.kind ? `${w.kind} · ` : ''}b {w.bowler}</small></span>
                    <span className="timeline__score num">{w.score}</span>
                  </li>
                )))}
              </ol>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

function Legend({ data, name }) {
  return (
    <span className="legend">
      {data.map((inn, k) => <span key={k}><i style={{ background: COLORS[k] }} />{name(inn.battingTeam)}</span>)}
    </span>
  );
}
