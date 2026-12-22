// Match pieces shared by every screen: score card, over track, match rows, switcher, sources.
import { useState } from 'react';
import { ChevronRight, Info, Database, Clock, ShieldAlert, RotateCw, WifiOff, CalendarDays, Calculator } from 'lucide-react';
import { Link } from '../router.jsx';
import { StatusPill, TeamLogo, Slot } from './ui.jsx';
import { winEstimate, projectedTotal, oversText } from '../lib/match.js';
import { teamColors } from '../lib/teamColor.js';
import { LeagueMark } from './crest.jsx';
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
  const cols = teamColors(v.teams);
  const live = v.state === 'live' && v.batIdx >= 0;
  const side = (t, i) => {
    const sc = t.innings.length > 1 ? t.innings.map(scoreOf).join(' & ') : t.score ? scoreOf(t.score) : null;
    const ov = t.innings.length <= 1 && t.score?.overs !== null && t.score?.overs !== undefined ? t.score.overs : null;
    return { sc, ov, bat: live && v.batIdx === i, bowl: live && v.batIdx !== i };
  };
  const Panel = ({ t, i }) => {
    const s = side(t, i);
    return (
      <div className={`fo__team ${s.bat ? 'is-bat' : ''} ${s.bowl ? 'is-bowl' : ''}`} style={{ '--tc': cols[i] }}>
        <div className="fo__id">
          <TeamLogo team={t} size={56} />
          <span className="fo__name"><b>{t.short || t.name}</b><small>{t.name}</small></span>
        </div>
        {s.sc
          ? <span className="fo__s"><b className="num">{s.sc}</b>{s.ov !== null && <small className="num">{s.ov} ov</small>}</span>
          : <span className="fo__s fo__s--none"><b>-</b><small>{v.state === 'upcoming' ? '' : 'Yet to bat'}</small></span>}
        {live && <span className={`rolechip rolechip--${s.bat ? 'bat' : 'bowl'}`}><i aria-hidden="true" />{s.bat ? 'Batting' : 'Bowling'}</span>}
      </div>
    );
  };
  return (
    <div className="fo">
      <Panel t={v.teams[0]} i={0} />
      <span className="fo__v" aria-hidden="true">v</span>
      <Panel t={v.teams[1]} i={1} />
    </div>
  );
}

/** Centre of the hero: the chase as a bar toward the target, or the plain state of play. */
function HeroStatus({ v, status }) {
  const cols = teamColors(v.teams);
  if (v.state === 'live' && v.target && v.limitBalls && v.runs !== null && v.batIdx >= 0) {
    const need = Math.max(0, v.target - v.runs);
    const left = Math.max(0, v.limitBalls - v.balls);
    const pct = Math.min(100, (v.runs / v.target) * 100);
    const bat = v.teams[v.batIdx];
    return (
      <div className="chase-strip" style={{ '--tc': cols[v.batIdx] }}>
        <p className="chase-strip__txt"><b className="num">{bat.short || bat.name} need {need}</b> from <b className="num">{left}</b> ball{left === 1 ? '' : 's'}</p>
        <div className="chase-strip__bar" role="img" aria-label={`${v.runs} of ${v.target}`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="chase-strip__ends num"><span>{v.runs}</span><span>Target {v.target}</span></div>
      </div>
    );
  }
  if (v.state === 'live' && v.batIdx >= 0 && v.limitBalls) {
    // First innings: same strip as the chase, so the hero never changes height. Overs used out of the limit.
    const bat = v.teams[v.batIdx];
    const pct = Math.min(100, (v.balls / v.limitBalls) * 100);
    return (
      <div className="chase-strip" style={{ '--tc': cols[v.batIdx] }}>
        <p className="chase-strip__txt"><b className="num">{bat.short || bat.name} batting</b> <span className="num">{oversText(v.balls)} of {v.limitBalls / 6} overs</span></p>
        <div className="chase-strip__bar" role="img" aria-label={`${oversText(v.balls)} of ${v.limitBalls / 6} overs`}><span style={{ width: `${pct}%` }} /></div>
        <div className="chase-strip__ends num"><span>0</span><span>{v.limitBalls / 6} overs</span></div>
      </div>
    );
  }
  if (v.state === 'live' && v.batIdx >= 0) return null;
  return <p className={`score__status ${v.state === 'result' ? 'is-done' : ''}`}>{status}</p>;
}


/** Scoreboard banner, Classic Premium: team | VS | team, then last over and the chase. */
function Banner({ v }) {
  const live = v.state === 'live' && v.batIdx >= 0;
  const balls = v.thisOver || [];
  const legal = balls.filter((b) => b.extraType !== 'wide' && b.extraType !== 'noball').length;
  const need = v.target && v.runs !== null ? Math.max(0, v.target - v.runs) : null;
  const left = v.limitBalls ? Math.max(0, v.limitBalls - v.balls) : null;
  const proj = live && !v.target ? projectedTotal(v) : null;
  const team = (t, i) => {
    const sc = t.innings.length > 1 ? t.innings.map(scoreOf).join(' & ') : t.score ? scoreOf(t.score) : null;
    const ov = t.innings.length <= 1 && t.score?.overs !== null && t.score?.overs !== undefined ? t.score.overs : null;
    const bat = live && v.batIdx === i;
    return (
      <div className={`bn__team bn__team--${i ? 'r' : 'l'} ${bat ? 'is-bat' : ''}`}>
        <TeamLogo team={t} size={72} />
        <div className="bn__txt">
          <b className="bn__code" title={t.name}>{t.short || t.name}{bat && <i className="bn__on" role="img" aria-label="batting" />}</b>
          {sc ? <span className="bn__score num">{sc}</span> : <span className="bn__score bn__score--none">{v.state === 'upcoming' ? 'Yet to start' : 'Yet to bat'}</span>}
          {sc && ov !== null ? <small className="num">{ov} Overs</small> : null}
        </div>
      </div>
    );
  };
  return (
    <div className="bn">
      {team(v.teams[0], 0)}
      <span className="bn__vs" aria-hidden="true">VS</span>
      {team(v.teams[1], 1)}
      {live && (
        <div className="bn__foot">
          {balls.length ? (
            <div className="bn__last">
              <span>{legal >= 6 ? 'Last Over:' : 'This Over:'}</span>
              <div className="bn__balls" aria-label={`Over ${balls[0].over + 1}: ${balls.map((b) => b.label || b.totalRuns).join(', ')}`}>
                {balls.map((b) => <Slot key={b.seq} ball={b} />)}
                {Array.from({ length: Math.max(0, 6 - legal) }, (_, i) => <Slot key={`e${i}`} />)}
              </div>
            </div>
          ) : v.crr != null ? (
            <div className="bn__last"><span>Run rate:</span><b className="num">{v.crr.toFixed(2)}</b></div>
          ) : <span />}
          <div className="bn__need num">
            {v.target && need !== null ? <><span>Target: <b>{v.target}</b></span><i aria-hidden="true" /><span>Required: <b>{need} from {left} ball{left === 1 ? '' : 's'}</b></span></>
              : <>{v.limitBalls ? <span>Overs: <b>{oversText(v.balls)}/{v.limitBalls / 6}</b></span> : null}{proj ? <><i aria-hidden="true" /><span>Projected: <b>{proj}</b></span></> : null}</>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Who is in and who is bowling: three labelled columns under the scoreboard. */
function CreaseLine({ v }) {
  if (!v || v.state !== 'live' || (!v.batters?.length && !v.bowler)) return null;
  const [s, ns] = [...(v.batters || [])].sort((x, y) => (y.striker ? 1 : 0) - (x.striker ? 1 : 0));
  const bf = (b) => b ? <span className="hc__p"><span>{b.name}</span> <b className="num">{b.runs ?? 0}{b.striker ? '*' : ''}</b><small className="num">{b.balls !== null && b.balls !== undefined ? ` (${b.balls})` : ''}</small></span> : <span className="hc__p muted">-</span>;
  return (
    <div className="hc__crease">
      <div><small>Striker</small>{bf(s)}</div>
      <div><small>Non-striker</small>{bf(ns)}</div>
      <div><small>{v.bowler?.label === 'Best bowler' ? 'Best bowler' : 'Bowler'}</small>{v.bowler ? <span className="hc__p"><span>{v.bowler.name}</span> <b className="num">{v.bowler.wickets ?? 0}/{v.bowler.runs ?? 0}</b><small className="num"> ({v.bowler.overs ?? 0})</small></span> : <span className="hc__p muted">-</span>}</div>
    </div>
  );
}

/** The Home hero: LIVE | league | match number, then the banner. */
function HeroCard({ v, fresh, children }) {
  const status = v.state === 'upcoming' ? `Starts ${fmtDay(v.startsAt)}, ${fmtClock(v.startsAt)}` : (v.status || 'Match over');
  const league = v.league || v.series || v.name;
  return (
    <section className="score score--hero hc" aria-label={`Score: ${v.teams[0].name} v ${v.teams[1].name}`}>
      <div className="hc__top">
        <StatusPill state={v.state} />
        <span className="hc__league">{v.kind === 'demo' && <LeagueMark league={league} size={22} />}<span>{league}</span>{(v.matchNo || v.format) && <small>{[v.matchNo ? `Match ${v.matchNo}` : null, v.format].filter(Boolean).join(' · ')}</small>}</span>
        <span className="hc__no">{v.kind !== 'demo' ? <ConnChip fresh={fresh} /> : <span className="pill pill--sim">Simulated</span>}</span>
      </div>
      <Banner v={v} />
      {v.state !== 'live' && <p className={`score__status ${v.state === 'result' ? 'is-done' : ''}`}>{status}</p>}
      <CreaseLine v={v} />
      {children}
    </section>
  );
}

/** Broadcast-style strip: who is batting, this over, who is bowling. Small, like a TV score bug. */
export function Broadcast({ v, slim }) {
  if (!v || v.state !== 'live') return null;
  const est = winEstimate(v);
  const balls = v.thisOver || [];
  const legal = balls.filter((b) => b.extraType !== 'wide' && b.extraType !== 'noball').length;
  const bat = v.batIdx >= 0 ? v.teams[v.batIdx] : null;
  const fld = v.batIdx >= 0 ? v.teams[1 - v.batIdx] : null;
  const cols = teamColors(v.teams);
  return (
    <div className="bc">
      {(v.batters.length || v.bowler || balls.length) ? <div className="bc__bar">
        <div className="bc__bat" style={{ '--tc': cols[v.batIdx] }}>
          {bat && <span className="bc__who"><i aria-hidden="true" />{bat.short || bat.name} batting</span>}
          {v.batters.length ? v.batters.map((b) => (
            <div key={b.name} className={`bc__p ${b.striker ? 'is-on' : ''}`}>
              <span className="bc__name">{b.name}{b.striker ? <i className="bc__bat-ic" aria-label="on strike" /> : null}</span>
              <b className="num">{b.runs ?? 0}<small>{b.balls !== null && b.balls !== undefined ? ` (${b.balls})` : ''}</small></b>
            </div>
          )) : <div className="bc__p"><span className="bc__name muted">Batters not in the data yet</span></div>}
        </div>
        {!slim && <div className="bc__mid">
          {balls.length ? (
            <div className="bc__over" aria-label={`This over: ${balls.map((b) => b.label || b.totalRuns).join(', ')}`}>
              {balls.map((b) => <Slot key={b.seq} ball={b} />)}
              {Array.from({ length: Math.max(0, 6 - legal) }, (_, i) => <Slot key={`e${i}`} />)}
            </div>
          ) : (
            <div className="bc__team"><b>{bat?.short || ''}</b><span className="num">{v.runs ?? '-'}/{v.wickets ?? 0}</span><small className="num">{v.overs ? `${v.overs} ov` : ''}</small></div>
          )}
        </div>}
        <div className="bc__bowl" style={{ '--tc': cols[1 - v.batIdx] }}>
          {fld && <span className="bc__who bc__who--bowl"><i aria-hidden="true" />{fld.short || fld.name} bowling</span>}
          {v.bowler ? (
            <div className="bc__p">
              <span className="bc__name">{v.bowler.label === 'Best bowler' ? <small>Best bowler</small> : null}{v.bowler.name}</span>
              <b className="num">{v.bowler.wickets ?? 0}-{v.bowler.runs ?? 0}<small> ({v.bowler.overs ?? 0})</small></b>
            </div>
          ) : <div className="bc__p"><span className="bc__name muted">Bowler not in the data yet</span></div>}
        </div>
      </div> : null}
      {!slim && <div className="bc__chips">
        {v.crr !== null && <span className="bc__chip">Run rate <b className="num">{v.crr.toFixed(2)}</b></span>}
        {v.rrr ? <span className="bc__chip">Required <b className="num">{v.rrr.toFixed(2)}</b></span> : null}
        {v.limitBalls ? <span className="bc__chip">Overs <b className="num">{oversText(v.balls)}/{v.limitBalls / 6}</b></span> : null}
      </div>}
    </div>
  );
}

export function ScoreCard({ v, fresh, detail = true, to, children, extra, variant }) {
  if (!v) return null;
  if (variant === 'hero' && !to) return <HeroCard v={v} fresh={fresh}>{children}</HeroCard>;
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
      {variant === 'hero' ? <Banner v={v} /> : (
        <div className="score__rows">
          <TeamLine t={v.teams[0]} v={v} i={0} />
          <TeamLine t={v.teams[1]} v={v} i={1} />
        </div>
      )}
      {variant === 'hero' ? (
        v.state === 'live' ? null : <p className={`score__status ${v.state === 'result' ? 'is-done' : ''}`}>{status}</p>
      ) : (
        <div>
          <p className={`score__status ${v.state === 'result' ? 'is-done' : ''}`}>{status}</p>
          {(v.venue || v.series) && <p className="score__venue">{v.venue || v.series}</p>}
        </div>
      )}
      {extra}
      {variant === 'hero' ? <Broadcast v={v} slim /> : <>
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
