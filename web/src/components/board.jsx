// v3 match pieces: team rows with sparklines, who's-winning bar, broadcast board,
// last balls, projection line and the overs list. Everything reads the match view only.
import { ArrowUpRight } from 'lucide-react';
import { TeamLogo, Slot, StatusPill } from './ui.jsx';
import { Crest, isDemoTeam } from './crest.jsx';
import { teamColors } from '../lib/teamColor.js';
import { winEstimate, projectedTotal, oversText } from '../lib/match.js';
import { ConnChip, scoreOf } from './match.jsx';

export function Badge({ team, size = 44 }) {
  return isDemoTeam(team) ? <Crest team={team} size={size} /> : <TeamLogo team={team} size={size} />;
}

/** Runs per over as tiny bars; the last over is brighter. Empty slots for overs still to come. */
export function Sparkline({ values = [], slots, color, width = 140, height = 32, label }) {
  const n = Math.max(slots || 0, values.length, 1);
  const gap = n > 12 ? 2 : 4;
  const bw = Math.max(2, (width - gap * (n - 1)) / n);
  const max = Math.max(12, ...values);
  return (
    <svg className="spark" width={width} height={height} role="img" aria-label={label || `Runs per over: ${values.join(', ')}`}>
      {Array.from({ length: n }, (_, i) => {
        const v = values[i];
        const x = i * (bw + gap);
        if (v === undefined) return <rect key={i} x={x} y={height - 2} width={bw} height={2} rx={1} fill="rgba(17, 26, 44, 0.20)" />;
        const h = Math.max(2, (v / max) * height);
        return <rect key={i} x={x} y={height - h} width={bw} height={h} rx={2} fill={color} opacity={i === values.length - 1 ? 1 : 0.55} />;
      })}
    </svg>
  );
}

/** Both teams' chances in their own colours. Shown only while the model has a number. */
export function WinBar({ v, cols, compact }) {
  const est = winEstimate(v);
  if (!est) return null;
  const batPct = est.batPct;
  const pct = [v.batIdx === 0 ? batPct : 100 - batPct, v.batIdx === 1 ? batPct : 100 - batPct];
  return (
    <div className={`wbar ${compact ? 'wbar--c' : ''}`}>
      <div className="wbar__h num">
        <span style={{ color: cols[0] }}>{v.teams[0].short} {pct[0]}%</span>
        {!compact && <span className="wbar__q">Win chance from the run rate</span>}
        <span style={{ color: cols[1] }}>{v.teams[1].short} {pct[1]}%</span>
      </div>
      <div className="wbar__bar" role="img" aria-label={`Win estimate: ${v.teams[0].short} ${pct[0]}%, ${v.teams[1].short} ${pct[1]}%. Run-rate model, not AI.`}>
        <span style={{ width: `${pct[0]}%`, background: cols[0] }} />
        <span style={{ width: `${pct[1]}%`, background: cols[1] }} />
      </div>
    </div>
  );
}

export function needText(v) {
  if (v?.state !== 'live' || !v.target || v.batIdx < 0) return null;
  const need = Math.max(0, v.target - (v.runs || 0));
  const left = v.limitBalls ? Math.max(0, v.limitBalls - v.balls) : null;
  return `${v.teams[v.batIdx].short} need ${need} run${need === 1 ? '' : 's'}${left !== null ? ` from ${left} ball${left === 1 ? '' : 's'}` : ''}`;
}

/** Both innings on one over scale: first team's runs rise from the line, second team's hang below it. */
function OverMirror({ teams, runs, slots, cols, live }) {
  const n = Math.max(slots || 0, runs[0].length, runs[1].length);
  const max = Math.max(12, ...runs[0], ...runs[1]);
  const step = n > 20 ? 10 : 5;
  const bar = (i, o) => {
    const r = runs[i][o];
    if (r === undefined) return null;
    const now = live === i && o === runs[i].length - 1;
    return <i className={now ? 'is-now' : ''} style={{ height: `${Math.max(4, (r / max) * 100)}%`, background: cols[i] }} />;
  };
  const say = teams.map((t, i) => (runs[i].length ? `${t.short} ${runs[i].join(', ')}` : null)).filter(Boolean).join('. ');
  return (
    <div className={`fo__overs ${runs[1].length ? '' : 'is-one'}`}>
      <div className="fo__plot" role="img" aria-label={`Runs per over. ${say}`} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {Array.from({ length: n }, (_, o) => (
          <span key={o} className="fo__ov" title={`Over ${o + 1}: ${teams.map((t, i) => (runs[i][o] === undefined ? null : `${t.short} ${runs[i][o]}`)).filter(Boolean).join(', ') || 'not bowled'}`}>
            <span className="fo__up">{bar(0, o)}</span>
            <span className="fo__dn">{bar(1, o)}</span>
          </span>
        ))}
      </div>
      <div className="fo__axis num" aria-hidden="true">
        <small>Runs per over</small>
        {Array.from({ length: Math.floor(n / step) }, (_, k) => (k + 1) * step).map((o) => <span key={o} style={{ left: `${((o - 0.5) / n) * 100}%` }}>{o}</span>)}
      </div>
    </div>
  );
}

/** The match header: two sides facing each other, the chase between them, every over below. */
export function MatchHeader({ v, fresh, innings = [], extra }) {
  const cols = teamColors(v.teams);
  const perTeam = v.teams.map((t) => innings.find((x) => x.short === t.short || x.short === t.code || (x.team && x.team === t.name)));
  const runs = [0, 1].map((i) => perTeam[i]?.overRuns || []);
  const live = v.state === 'live';
  const chase = live && v.target && v.batIdx >= 0;
  const need = chase ? Math.max(0, v.target - (v.runs || 0)) : null;
  const left = chase && v.limitBalls ? Math.max(0, v.limitBalls - v.balls) : null;
  const est = winEstimate(v);
  const pct = est ? [0, 1].map((i) => (v.batIdx === i ? est.batPct : 100 - est.batPct)) : null;
  const side = (t, i) => {
    const bat = live && v.batIdx === i;
    const inn = perTeam[i];
    const overs = t.score?.overs ?? inn?.total?.overs;
    const [w, p = '0'] = String(overs || '0').split('.');
    const balls = Number(w) * 6 + Number(p);
    const rr = inn?.total && balls ? ((inn.total.runs * 6) / balls).toFixed(2) : null;
    return (
      <div key={t.name} className={`fo__side ${i ? 'fo__side--b' : ''} ${live && v.batIdx >= 0 && !bat ? 'is-off' : ''}`}>
        <Badge team={t} size={64} />
        <div className="fo__txt">
          <h2>{t.name}</h2>
          {t.score ? <b className="fo__sc num">{scoreOf(t.score)}</b> : live ? <b className="fo__yet">Yet to bat</b> : null}
          {(overs || bat) && <p className="num">{[bat ? 'Batting' : null, overs ? `${overs} overs` : null, rr ? `run rate ${rr}` : null].filter(Boolean).join(', ')}</p>}
        </div>
      </div>
    );
  };
  return (
    <section className="fo" aria-label={`Score: ${v.teams[0].name} v ${v.teams[1].name}`}>
      <div className="fo__top">
        <p>{live && <b className="fo__live">Live</b>}<b>{v.league || v.series}</b> <span>{[v.matchNo ? `Match ${v.matchNo}` : null, v.format, v.venue].filter(Boolean).join(', ')}</span></p>
        <span className="fo__src">{v.kind === 'demo' ? 'Simulated' : <ConnChip fresh={fresh} />}</span>
      </div>
      <div className="fo__face">
        {side(v.teams[0], 0)}
        <div className="fo__mid num">
          {chase ? (
            <>
              <span>{v.teams[v.batIdx].short} need</span>
              <b>{need}</b>
              <span>{left !== null ? `from ${left} ball${left === 1 ? '' : 's'}` : `run${need === 1 ? '' : 's'}`}</span>
              {v.rrr ? <span>{v.rrr.toFixed(2)} an over</span> : null}
            </>
          ) : live ? <span>{v.batIdx >= 0 ? 'First innings' : v.status || v.line}</span>
            : <strong>{v.status || v.line || 'v'}</strong>}
        </div>
        {side(v.teams[1], 1)}
      </div>
      {runs[0].length + runs[1].length > 0 && <OverMirror teams={v.teams} runs={runs} slots={v.limitBalls ? v.limitBalls / 6 : 0} cols={cols} live={live ? v.batIdx : -1} />}
      {pct && (
        <div className="fo__win num">
          <span>{v.teams[0].short} {pct[0]}%</span>
          <div className="fo__track" role="img" aria-label={`Win estimate: ${v.teams[0].short} ${pct[0]}%, ${v.teams[1].short} ${pct[1]}%. Run-rate model, not AI.`}>
            <i style={{ width: `${pct[0]}%`, background: cols[0] }} /><i style={{ width: `${pct[1]}%`, background: cols[1] }} />
          </div>
          <span>{v.teams[1].short} {pct[1]}%</span>
          <small>Win chance from the run rate</small>
        </div>
      )}
      {extra}
    </section>
  );
}

/** Broadcast board: one big centre score, then batters | partnership and extras | bowlers. */
export function BroadcastBoard({ v, inn, lastBalls = [], showProjection = true }) {
  const bat = v.batIdx >= 0 ? v.teams[v.batIdx] : null;
  const proj = projectedTotal(v);
  const bowlers = inn?.bowling ? [...inn.bowling].slice(-2).reverse() : v.bowler ? [v.bowler] : [];
  const bowling = v.bowler ? [v.bowler, ...bowlers.filter((b) => b.name !== v.bowler.name)].slice(0, 2) : bowlers;
  const batters = v.batters.length ? v.batters.map((b) => ({ ...b, ...(inn?.batting?.find((x) => x.name === b.name) || {}), striker: b.striker })) : [];
  return (
    <section className="bb" aria-label="Live board">
      <div className="bb__cols">
        <div>
          <table className="bt num">
            <thead><tr><th scope="col">Batter</th><th scope="col">R</th><th scope="col">B</th><th scope="col" className="hide-xs">4s</th><th scope="col" className="hide-xs">6s</th></tr></thead>
            <tbody>
              {batters.length ? batters.map((b) => (
                <tr key={b.name} className={b.striker ? 'is-on' : ''}><td>{b.name}{b.striker ? ' *' : ''}</td><td><b>{b.runs ?? 0}</b></td><td>{b.balls ?? '-'}</td><td className="hide-xs">{b.fours ?? '-'}</td><td className="hide-xs">{b.sixes ?? '-'}</td></tr>
              )) : <tr><td colSpan={5} className="muted">Batters not in the data yet</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="bb__mid num">
          <dl>
            <div><dt>Partnership</dt><dd>{inn?.partnership ? <>{inn.partnership.runs} <small>({inn.partnership.balls})</small></> : '-'}</dd></div>
            <div><dt>Extras</dt><dd>{inn?.extras?.total ?? '-'}</dd></div>
          </dl>
        </div>
        <div>
          <table className="bt num">
            <thead><tr><th scope="col">Bowler</th><th scope="col">O</th><th scope="col">R</th><th scope="col">W</th></tr></thead>
            <tbody>
              {bowling.length ? bowling.map((b, i) => (
                <tr key={b.name} className={i === 0 && v.bowler ? 'is-on' : ''}><td>{b.name}{i === 0 && v.bowler ? ' *' : ''}</td><td>{b.overs ?? '-'}</td><td>{b.runs ?? '-'}</td><td><b>{b.wickets ?? 0}</b></td></tr>
              )) : <tr><td colSpan={4} className="muted">Bowler not in the data yet</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {lastBalls.length > 0 && (
        <div className="bb__last">
          <span className="eyebrow">Last {lastBalls.length} balls</span>
          <div className="bb__balls" aria-label="Last balls, oldest first">{lastBalls.map((b) => <Slot key={b.seq} ball={b} />)}</div>
        </div>
      )}
      {showProjection && proj !== null && !v.target && v.balls >= 6 && (
        <div className="proj num">
          <div><small>Now</small><b>{v.runs}/{v.wickets}</b> <small className="inl">({v.overs})</small></div>
          <div className="proj__ln" aria-hidden="true" />
          <div className="proj__end"><small>Projected at this rate</small><b>{proj}</b></div>
        </div>
      )}
      {showProjection && v.target && v.state === 'live' && (
        <div className="proj num">
          <div><small>Now</small><b>{v.runs}/{v.wickets}</b> <small className="inl">({v.overs})</small></div>
          <div className="proj__ln" aria-hidden="true" />
          <div className="proj__end"><small>Projected at this rate</small><b>{proj ?? '-'}</b> <small className="inl">, target {v.target}</small></div>
        </div>
      )}
    </section>
  );
}

/** Round arrow in a notched corner, like the circled live cards. */
export function CornerArrow({ label }) {
  return <span className="lc__arrow" aria-hidden={label ? undefined : 'true'} aria-label={label}><span><ArrowUpRight size={18} strokeWidth={2.6} /></span></span>;
}

/** The circled live card: league line, corner arrow, two big badges, score in the middle, need pill, win bar, rates. */
export function LiveCard({ v, to, onOpen, viewers, mini, following }) {
  const cols = teamColors(v.teams);
  const need = needText(v);
  const bi = v.batIdx;
  const other = bi >= 0 ? 1 - bi : 1;
  const lastOver = v.thisOver?.length ? v.thisOver.reduce((a, b) => a + (b.totalRuns || 0), 0) : null;
  const label = `${v.teams[0].name} v ${v.teams[1].name}, open match`;
  const Tag = to ? 'a' : 'button';
  const props = to ? { href: to, onClick: (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); onOpen?.(); } } : { type: 'button', onClick: onOpen };
  if (mini) {
    return (
      <Tag className={`lc lc--mini ${following ? 'is-fol' : ''}`} aria-label={label} {...props}>
        <span className="lc__top"><small>{[v.league || v.series, v.matchNo ? `match ${v.matchNo}` : v.format].filter(Boolean).join(', ')}</small>{following && <b className="lc__fol">Following</b>}</span>
        {v.teams.map((t, i) => (
          <span key={t.name} className={`lc__row ${bi === i ? 'is-bat' : ''}`}>
            <Badge team={t} size={28} />
            <span className="lc__nm">{t.name}</span>
            <b className="num">{t.score ? scoreOf(t.score) : ''}<small>{t.score?.overs ? ` (${t.score.overs})` : ''}</small></b>
          </span>
        ))}
        <small className="lc__line">{need || v.line || (bi >= 0 ? `${v.teams[bi].name} batting` : '')}</small>
      </Tag>
    );
  }
  const score = (i) => v.teams[i].score;
  return (
    <Tag className="lc" aria-label={label} {...props}>
      <span className="lc__top"><StatusPill state={v.state} /><b>{v.league || v.series}</b><small>{[v.matchNo ? `Match ${v.matchNo}` : null, v.format, v.venue].filter(Boolean).join(', ')}</small></span>
      <span className="lc__face">
        {[0, 1].map((i) => (
          <span key={i} className="lc__t" style={{ order: i === 0 ? 0 : 2, '--tc': cols[i] }}>
            <span className="lc__badge"><Badge team={v.teams[i]} size={72} /></span>
            <b>{v.teams[i].name}</b>
            {bi === i ? <span className="tlr__on">Batting</span> : <small className="num">{score(i) ? `${scoreOf(score(i))}, ${score(i).overs ?? '-'} ov` : 'Yet to bat'}</small>}
          </span>
        ))}
        <span className="lc__mid" style={{ order: 1 }}>
          <span className="lc__sc num"><b>{score(0) ? score(0).runs : '-'}</b><span>v</span><b>{score(1) ? score(1).runs : '-'}</b></span>
          <small className="num">{v.teams.map((t) => (t.score ? `${t.short} ${scoreOf(t.score)}${t.score.overs ? ` (${t.score.overs})` : ''}` : null)).filter(Boolean).join(', ')}</small>
        </span>
      </span>
      {need ? <span className="lc__need"><span className="needpill">{need}</span></span> : v.state !== 'live' && v.line ? <span className="lc__need"><span className="needpill">{v.line}</span></span> : null}
      {v.state === 'live' && <WinBar v={v} cols={cols} />}
      <span className="lc__foot num">
        {v.crr !== null && v.crr !== undefined && <span>CRR<b>{v.crr.toFixed(2)}</b></span>}
        {v.rrr ? <span>REQ<b>{v.rrr.toFixed(2)}</b></span> : null}
        {lastOver !== null && <span>This over<b>{lastOver}</b></span>}
        {bi >= 0 && !v.target ? <span>{v.teams[other].short} yet to bat</span> : null}
        {viewers ? <span className="lc__fans"><span className="lc__cnt">{viewers.toLocaleString()}</span>watching</span> : null}
      </span>
    </Tag>
  );
}
