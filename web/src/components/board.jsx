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
        if (v === undefined) return <rect key={i} x={x} y={height - 2} width={bw} height={2} rx={1} fill="rgba(255,214,150,.18)" />;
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
        {!compact && <span className="wbar__q">Who's winning?</span>}
        <span style={{ color: cols[1] }}>{v.teams[1].short} {pct[1]}%</span>
      </div>
      <div className="wbar__bar" role="img" aria-label={`Win estimate: ${v.teams[0].short} ${pct[0]}%, ${v.teams[1].short} ${pct[1]}%. Run-rate model, not AI.`}>
        <span style={{ width: `${pct[0]}%`, background: cols[0] }} />
        <span style={{ width: `${pct[1]}%`, background: cols[1] }} />
      </div>
      {!compact && <p className="wbar__note">Run-rate model from the score only, not AI.</p>}
    </div>
  );
}

export function needText(v) {
  if (v?.state !== 'live' || !v.target || v.batIdx < 0) return null;
  const need = Math.max(0, v.target - (v.runs || 0));
  const left = v.limitBalls ? Math.max(0, v.limitBalls - v.balls) : null;
  return `${v.teams[v.batIdx].short} need ${need} run${need === 1 ? '' : 's'}${left !== null ? ` from ${left} ball${left === 1 ? '' : 's'}` : ''}`;
}

/** The match header: league line, one row per team (badge, name, sparkline, score), need pill, win bar. */
export function MatchHeader({ v, fresh, innings = [], extra }) {
  const cols = teamColors(v.teams);
  const perTeam = v.teams.map((t) => innings.find((x) => x.short === t.short || x.short === t.code || (x.team && x.team === t.name)));
  const slots = v.limitBalls ? v.limitBalls / 6 : undefined;
  const need = needText(v);
  return (
    <section className="mh" aria-label={`Score: ${v.teams[0].name} v ${v.teams[1].name}`}>
      <div className="mh__top">
        <StatusPill state={v.state} />
        <span className="mh__lg">{v.league || v.series}</span>
        <small>{[v.matchNo ? `Match ${v.matchNo}` : null, v.format, v.venue].filter(Boolean).join(' · ')}</small>
        <span className="mh__r">{v.kind === 'demo' ? <span className="pill pill--sim">Simulated</span> : <ConnChip fresh={fresh} />}</span>
      </div>
      <div className="mh__rows">
        {v.teams.map((t, i) => {
          const bat = v.state === 'live' && v.batIdx === i;
          const inn = perTeam[i];
          const overs = t.score?.overs ?? inn?.total?.overs;
          const rr = inn?.total && overs ? (() => { const [w, p = '0'] = String(overs).split('.'); const b = Number(w) * 6 + Number(p); return b ? ((inn.total.runs * 6) / b).toFixed(2) : null; })() : null;
          const last = inn?.overRuns?.length ? inn.overRuns[inn.overRuns.length - 1] : null;
          return (
            <div key={t.name} className={`tlr ${bat ? 'is-bat' : ''} ${v.state === 'live' && !bat ? 'is-dim' : ''}`}>
              <span className="tlr__bar" style={{ background: cols[i] }} aria-hidden="true" />
              <Badge team={t} size={44} />
              <span className="tlr__nm"><b>{t.name}</b><small>{bat ? <span className="tlr__on">Batting now</span> : `${t.short}${inn ? ` · ${i === 0 ? '1st' : '2nd'} innings` : ''}`}</small></span>
              {inn?.overRuns?.length ? <Sparkline values={inn.overRuns} slots={slots} color={cols[i]} label={`${t.short} runs per over: ${inn.overRuns.join(', ')}`} /> : <span className="tlr__nos" />}
              <span className="tlr__sc num">
                {t.score ? <b>{scoreOf(t.score)}</b> : <b className="tlr__yet">{v.state === 'upcoming' ? '' : 'Yet to bat'}</b>}
                <small>{overs ? `${overs} ov` : ''}{rr ? ` · RR ${rr}` : ''}{bat && last !== null ? <> · <span className="tlr__up">+{last} last over</span></> : null}</small>
              </span>
            </div>
          );
        })}
      </div>
      {need ? <div className="mh__need"><span className="needpill">{need}{v.rrr ? ` · RRR ${v.rrr.toFixed(2)}` : ''}</span></div>
        : v.state !== 'live' && (v.status || v.line) ? <p className={`mh__status ${v.state === 'result' ? 'is-done' : ''}`}>{v.status || v.line}</p> : null}
      {v.state === 'live' && <WinBar v={v} cols={cols} />}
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
      <div className="bb__stage">
        <div className="bb__pill num" aria-live="polite">
          <small>{bat?.short || bat?.name || ''}</small>
          <b>{v.runs ?? '-'}-{v.wickets ?? 0}<span>({v.overs ?? oversText(v.balls || 0)} ov)</span></b>
          <em>{v.crr !== null && v.crr !== undefined ? `Run rate ${v.crr.toFixed(2)}` : ''}{needText(v) ? ` · ${needText(v).replace(/^\w+ need /, 'need ')}` : ''}</em>
        </div>
      </div>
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
          <div className="proj__end"><small>Projected at this rate</small><b>{proj ?? '-'}</b> <small className="inl">· target {v.target}</small></div>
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
export function LiveCard({ v, to, onOpen, viewers, mini }) {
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
      <Tag className="lc lc--mini" aria-label={label} {...props}>
        <span className="lc__top"><StatusPill state={v.state} /><small>{v.league || v.series}</small></span>
        {v.teams.map((t, i) => (
          <span key={t.name} className="lc__row"><Badge team={t} size={30} /><span>{t.short}</span>{bi === i && <span className="tlr__on" aria-label="batting" />}<b className="num">{t.score ? scoreOf(t.score) : '-'}</b></span>
        ))}
        {need ? <small className="muted">{need}</small> : <small className="muted">{v.line || ''}</small>}
      </Tag>
    );
  }
  const score = (i) => v.teams[i].score;
  return (
    <Tag className="lc" aria-label={label} {...props}>
      <span className="lc__top"><StatusPill state={v.state} /><b>{v.league || v.series}</b><small>{[v.matchNo ? `Match ${v.matchNo}` : null, v.format, v.venue].filter(Boolean).join(' · ')}</small></span>
      <CornerArrow />
      <span className="lc__face">
        {[0, 1].map((i) => (
          <span key={i} className="lc__t" style={{ order: i === 0 ? 0 : 2, '--tc': cols[i] }}>
            <span className="lc__badge"><Badge team={v.teams[i]} size={72} /></span>
            <b>{v.teams[i].name}</b>
            {bi === i ? <span className="tlr__on">Batting</span> : <small className="num">{score(i) ? `${scoreOf(score(i))} · ${score(i).overs ?? '-'} ov` : 'Yet to bat'}</small>}
          </span>
        ))}
        <span className="lc__mid" style={{ order: 1 }}>
          <span className="lc__sc num"><b>{score(0) ? score(0).runs : '-'}</b><span>v</span><b>{score(1) ? score(1).runs : '-'}</b></span>
          <small className="num">{v.teams.map((t) => (t.score ? `${t.short} ${scoreOf(t.score)}${t.score.overs ? ` (${t.score.overs})` : ''}` : null)).filter(Boolean).join(' · ')}</small>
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
