// Match pieces shared by every screen: score card, over track, match rows, switcher, sources.
import { useState } from 'react';
import { ChevronRight, Info, Database, Clock, ShieldAlert, RotateCw, WifiOff, CalendarDays, Calculator } from 'lucide-react';
import { Link } from '../router.jsx';
import { StatusPill, TeamLogo, Slot } from './ui.jsx';
import { winEstimate, projectedTotal, oversText } from '../lib/match.js';
import { ago, fmtDay, fmtClock, minsSince } from '../lib/format.js';

export const scoreOf = (s) => (s ? `${s.runs ?? '-'}${s.wickets !== null && s.wickets !== undefined && s.wickets < 10 ? `/${s.wickets}` : ''}` : '');

function TeamLine({ t, v, i, size = 32, small = false }) {
  const batting = v.state === 'live' && v.batIdx === i;
  const sc = t.innings.length > 1 ? t.innings.map(scoreOf).join(' & ') : t.score ? scoreOf(t.score) : null;
  const ov = t.innings.length <= 1 && t.score && t.score.overs !== null && t.score.overs !== undefined ? t.score.overs : null;
  const out = v.state === 'live' && v.batIdx >= 0 && !batting;
  return (
    <div className={`tline ${small ? 'tline--sm' : ''} ${out ? 'is-out' : ''}`}>
      <TeamLogo team={t} size={size} />
      <span className="tline__name">
        <span><span className="tline__full">{t.name}</span><span className="tline__short">{t.short || t.name}</span></span>
        {batting && <span className="tline__bat" role="img" aria-label="batting" />}
      </span>
      {sc
        ? <span key={sc} className={`tline__score num ${v.state === 'live' && batting && !small ? 'is-tick' : ''}`}>{sc}{ov !== null && <small>({ov})</small>}</span>
        : <span className="tline__yet">{v.state === 'upcoming' ? '' : 'Yet to bat'}</span>}
    </div>
  );
}

/** Live/connecting/offline for the demo socket; "Updated 3 min ago" for polled real data. */
export function ConnChip({ fresh }) {
  if (!fresh) return null;
  if (fresh.kind === 'socket') {
    const c = fresh.conn;
    if (c === 'live') return <span className="conn conn--live"><span className="dot" />Live</span>;
    if (c === 'offline') return <span className="conn conn--off"><WifiOff size={13} aria-hidden="true" />Offline</span>;
    return <span className="conn conn--warn"><RotateCw size={13} className="spin" aria-hidden="true" />{c === 'reconnecting' ? 'Reconnecting' : 'Connecting'}</span>;
  }
  if (!fresh.at) return null;
  const stale = minsSince(fresh.at) >= 15;
  return (
    <span className={`conn ${stale ? 'conn--warn' : ''}`}>
      <button type="button" onClick={fresh.onRefresh} aria-label={`Updated ${ago(fresh.at)}. Refresh`}>
        Updated {ago(fresh.at)}<RotateCw size={12} className={fresh.loading ? 'spin' : ''} aria-hidden="true" />
      </button>
    </span>
  );
}

/** The current over ball by ball (demo), or overs used for real matches. */
export function OverTrack({ v }) {
  if (!v || v.state !== 'live') return null;
  if (v.thisOver?.length) {
    const balls = v.thisOver;
    const legal = balls.filter((b) => b.extraType !== 'wide' && b.extraType !== 'noball').length;
    const runs = balls[balls.length - 1]?.overRuns ?? balls.reduce((a, b) => a + (b.totalRuns ?? 0), 0);
    const empties = Math.max(0, 6 - legal);
    return (
      <div className="track" aria-label={`Over ${balls[0].over + 1}, ${runs} runs`}>
        <div className="track__head"><b>Over {balls[0].over + 1}</b><span className="num">{runs} run{runs === 1 ? '' : 's'}</span></div>
        <div className={`track__slots ${balls.length + empties > 6 ? 'track__slots--x' : ''}`}>
          {balls.map((b) => <Slot key={b.seq} ball={b} />)}
          {Array.from({ length: empties }, (_, i) => <Slot key={`e${i}`} />)}
        </div>
      </div>
    );
  }
  if (v.limitBalls && v.balls) {
    const pct = Math.min(100, (v.balls / v.limitBalls) * 100);
    const left = Math.max(0, v.limitBalls - v.balls);
    return (
      <div className="track">
        <div className="track__head"><b className="num">{oversText(v.balls)} of {v.limitBalls / 6} overs</b><span className="num">{oversText(left)} left</span></div>
        <div className="bar" role="img" aria-label={`${oversText(v.balls)} of ${v.limitBalls / 6} overs bowled`}><span style={{ width: `${pct}%` }} /></div>
      </div>
    );
  }
  return null;
}

function Estimate({ v }) {
  const [open, setOpen] = useState(false);
  const est = winEstimate(v);
  if (!est) return null;
  return (
    <div className="est">
      <div className="est__line">
        <span className="kv"><span>Win estimate <button type="button" className="info" aria-expanded={open} aria-label="How the estimate is worked out" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((o) => !o); }}><Info size={14} aria-hidden="true" /></button></span></span>
        <b className="num">{est.team.short || est.team.name} {est.pct}%</b>
      </div>
      <div className="bar" role="img" aria-label={`${est.team.name} ${est.pct} percent`}><span style={{ width: `${est.pct}%` }} /></div>
      {open && <small className="muted">Run-rate model, not AI: {est.basis}.</small>}
    </div>
  );
}

function Rates({ v }) {
  if (v.state !== 'live' || v.crr === null) return null;
  const proj = !v.target ? projectedTotal(v) : null;
  return (
    <div className="kv">
      <div><span>Run rate</span><b className="num">{v.crr.toFixed(2)}</b></div>
      {v.rrr ? <div><span>Required</span><b className="num">{v.rrr.toFixed(2)}</b></div>
        : proj ? <div><span>Projected</span><b className="num">{proj}</b></div>
          : v.target ? <div><span>Target</span><b className="num">{v.target}</b></div> : null}
    </div>
  );
}

export function Crease({ v }) {
  if (!v || v.state !== 'live' || (!v.batters.length && !v.bowler)) return null;
  return (
    <div className="crease">
      <div className="crease__grp">
        <span>Batting</span>
        {v.batters.length ? v.batters.map((b) => (
          <div key={b.name} className="crease__row"><span>{b.name}{b.striker ? ' *' : ''}</span><b className="num">{b.runs ?? 0} <small>({b.balls ?? 0})</small></b></div>
        )) : <small className="muted">Not in the data yet</small>}
      </div>
      <div className="crease__grp">
        <span>{v.bowler?.label || 'Bowling'}</span>
        {v.bowler ? <div className="crease__row"><span>{v.bowler.name}</span><b className="num">{v.bowler.wickets ?? 0}/{v.bowler.runs ?? 0} <small>({v.bowler.overs ?? 0})</small></b></div> : <small className="muted">Not in the data yet</small>}
      </div>
    </div>
  );
}

/**
 * The score card. `detail` adds rates, estimate, over track and crease.
 * Everything sits on one surface, separated by hairlines, never nested cards.
 */
function FaceOff({ v }) {
  const side = (t, i) => {
    const sc = t.innings.length > 1 ? t.innings.map(scoreOf).join(' & ') : t.score ? scoreOf(t.score) : null;
    const ov = t.innings.length <= 1 && t.score?.overs !== null && t.score?.overs !== undefined ? t.score.overs : null;
    return { sc, ov, bat: v.state === 'live' && v.batIdx === i };
  };
  const a = side(v.teams[0], 0); const b = side(v.teams[1], 1);
  const Team = ({ t, s }) => (
    <div className={`fo__team ${s.bat ? 'is-bat' : ''}`}>
      <TeamLogo team={t} size={76} />
      <b>{t.short || t.name}</b>
      <small>{t.name}</small>
    </div>
  );
  const Score = ({ s }) => (s.sc
    ? <span className={`fo__s ${v.state === 'live' && !s.bat ? 'is-dim' : ''}`}><b>{s.sc}</b>{s.ov !== null && <small>({s.ov} ov)</small>}</span>
    : <span className="fo__s is-dim"><b>-</b><small>{v.state === 'upcoming' ? '' : 'Yet to bat'}</small></span>);
  return (
    <div className="fo">
      <Team t={v.teams[0]} s={a} />
      <div className="fo__mid">
        {v.state === 'upcoming' && !a.sc && !b.sc ? <span className="fo__v">v</span> : <><Score s={a} /><i className="fo__rule" aria-hidden="true" /><Score s={b} /></>}
      </div>
      <Team t={v.teams[1]} s={b} />
    </div>
  );
}

/** Broadcast-style strip: who is batting, this over, who is bowling. Small, like a TV score bug. */
export function Broadcast({ v }) {
  if (!v || v.state !== 'live') return null;
  const est = winEstimate(v);
  const balls = v.thisOver || [];
  const legal = balls.filter((b) => b.extraType !== 'wide' && b.extraType !== 'noball').length;
  const bat = v.batIdx >= 0 ? v.teams[v.batIdx] : null;
  return (
    <div className="bc">
      {(v.batters.length || v.bowler || balls.length) ? <div className="bc__bar">
        <div className="bc__bat">
          {v.batters.length ? v.batters.map((b) => (
            <div key={b.name} className={`bc__p ${b.striker ? 'is-on' : ''}`}>
              <span className="bc__name">{b.name}{b.striker ? <i className="bc__bat-ic" aria-label="on strike" /> : null}</span>
              <b className="num">{b.runs ?? 0}<small>{b.balls !== null && b.balls !== undefined ? ` (${b.balls})` : ''}</small></b>
            </div>
          )) : <div className="bc__p"><span className="bc__name muted">Batters not in the data yet</span></div>}
        </div>
        <div className="bc__mid">
          {balls.length ? (
            <div className="bc__over" aria-label={`This over: ${balls.map((b) => b.label || b.totalRuns).join(', ')}`}>
              {balls.map((b) => <Slot key={b.seq} ball={b} />)}
              {Array.from({ length: Math.max(0, 6 - legal) }, (_, i) => <Slot key={`e${i}`} />)}
            </div>
          ) : (
            <div className="bc__team"><b>{bat?.short || ''}</b><span className="num">{v.runs ?? '-'}/{v.wickets ?? 0}</span><small className="num">{v.overs ? `${v.overs} ov` : ''}</small></div>
          )}
        </div>
        <div className="bc__bowl">
          {v.bowler ? (
            <div className="bc__p">
              <span className="bc__name"><small>{v.bowler.label === 'Bowling' ? 'Bowling' : v.bowler.label}</small>{v.bowler.name}</span>
              <b className="num">{v.bowler.wickets ?? 0}-{v.bowler.runs ?? 0}<small> ({v.bowler.overs ?? 0})</small></b>
            </div>
          ) : <div className="bc__p"><span className="bc__name muted">Bowler not in the data yet</span></div>}
        </div>
      </div> : null}
      <div className="bc__chips">
        {v.crr !== null && <span className="bc__chip">Run rate <b className="num">{v.crr.toFixed(2)}</b></span>}
        {v.rrr ? <span className="bc__chip">Required <b className="num">{v.rrr.toFixed(2)}</b></span> : null}
        {v.limitBalls ? <span className="bc__chip">Overs <b className="num">{oversText(v.balls)}/{v.limitBalls / 6}</b></span> : null}
        {est && <span className="bc__chip" title={`Run-rate model, not AI: ${est.basis}`}>Win estimate <b className="num">{est.team.short || est.team.name} {est.pct}%</b></span>}
      </div>
    </div>
  );
}

export function ScoreCard({ v, fresh, detail = true, to, children, extra, variant }) {
  if (!v) return null;
  const status = v.state === 'live'
    ? (v.target && v.line ? v.line : v.batIdx >= 0 ? `${v.teams[v.batIdx].name} batting` : 'In progress')
    : v.state === 'upcoming' ? `Starts ${fmtDay(v.startsAt)}, ${fmtClock(v.startsAt)}` : (v.status || 'Match over');
  const live = detail && v.state === 'live';
  const hasData = live && (v.crr !== null || winEstimate(v));
  const track = live && (v.thisOver?.length || (v.limitBalls && v.balls));
  const crease = live && (v.batters.length || v.bowler);
  const body = (
    <>
      <div className="score__top">
        <StatusPill state={v.state} />
        {v.format && <span className="score__fmt">{v.format}{variant === 'hero' && v.series ? `, ${v.series}` : ''}</span>}
        {v.kind === 'demo' && <span className="pill pill--sim">Simulated</span>}
        <ConnChip fresh={fresh} />
      </div>
      {variant === 'hero' ? <FaceOff v={v} /> : (
        <div className="score__rows">
          <TeamLine t={v.teams[0]} v={v} i={0} />
          <TeamLine t={v.teams[1]} v={v} i={1} />
        </div>
      )}
      <div style={variant === 'hero' ? { display: 'flex', flexDirection: 'column', alignItems: 'center' } : undefined}>
        <p className={`score__status ${v.state === 'result' ? 'is-done' : ''}`}>{status}</p>
        {(v.venue || v.series) && <p className="score__venue">{v.venue || v.series}</p>}
      </div>
      {extra}
      {variant === 'hero' ? <Broadcast v={v} /> : <>
        {track ? <><div className="score__div" /><OverTrack v={v} /></> : null}
        {hasData ? <><div className="score__div" /><Rates v={v} /><Estimate v={v} /></> : null}
        {crease ? <><div className="score__div" /><Crease v={v} /></> : null}
      </>}
      {children}
    </>
  );
  const cls = `score ${variant === 'hero' ? 'score--hero' : ''}`;
  return to ? <Link to={to} className={cls} aria-label={`Open scorecard: ${v.teams[0].name} v ${v.teams[1].name}`}>{body}</Link> : <section className={cls} aria-label="Score">{body}</section>;
}

/** One match inside a grouped list. */
export function MatchRow({ v, onOpen }) {
  const status = v.state === 'upcoming' ? `${fmtDay(v.startsAt)}, ${fmtClock(v.startsAt)}`
    : v.state === 'live' ? (v.line || (v.batIdx >= 0 ? `${v.teams[v.batIdx].short} batting` : 'In progress')) : (v.status || 'Match over');
  return (
    <button type="button" className="mrow" onClick={() => onOpen(v)}>
      <span className="mrow__top"><span>{v.series || v.name}{v.format ? `, ${v.format}` : ''}</span><StatusPill state={v.state} /></span>
      <span className="mrow__rows">
        <TeamLine t={v.teams[0]} v={v} i={0} size={24} small />
        <TeamLine t={v.teams[1]} v={v} i={1} size={24} small />
      </span>
      <span className={`mrow__foot ${v.state === 'live' ? 'is-live' : ''}`}>
        {v.state === 'upcoming' && <CalendarDays size={13} aria-hidden="true" />}
        <span>{status}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </span>
    </button>
  );
}

/** "IND v PAK · T20 · Live >" opens the match list. */
export function MatchSwitch({ v, to = '/matches', note }) {
  if (!v) return null;
  return (
    <Link to={to} className="mswitch" aria-label={`Change match. Now: ${v.teams[0].name} v ${v.teams[1].name}`}>
      <TeamLogo team={v.teams[0]} size={24} /><span>{v.teams[0].short}</span><span className="mswitch__vs">v</span>
      <TeamLogo team={v.teams[1]} size={24} /><span>{v.teams[1].short}</span>
      <span className="mswitch__end">
        {note || (v.state === 'live' ? <span className="is-live"><span className="dot" />Live</span> : v.state === 'upcoming' ? 'Upcoming' : 'Result')}
        <ChevronRight size={18} aria-hidden="true" />
      </span>
    </Link>
  );
}

export function SourceChips({ source, asOf }) {
  if (source === 'refusal' || source === 'error') {
    return <span className="src src--warn"><span><ShieldAlert size={12} aria-hidden="true" />{source === 'error' ? 'No answer' : 'Outside the match data'}</span></span>;
  }
  return (
    <span className="src">
      <span>{source === 'estimate' ? <><Calculator size={12} aria-hidden="true" />Run-rate estimate, not AI</> : source === 'ai' ? <><Database size={12} aria-hidden="true" />AI, checked against data</> : <><Database size={12} aria-hidden="true" />From match data</>}</span>
      {asOf && <span><Clock size={12} aria-hidden="true" />As of {asOf}</span>}
    </span>
  );
}
