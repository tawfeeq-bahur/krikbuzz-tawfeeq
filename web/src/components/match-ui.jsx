// Shared match pieces in the Krikbuzz style: hero score card, list card, estimate panel,
// crease panel, this-over balls, match switcher and source chips.
import { MapPin, ChevronRight, Sparkles, TrendingUp, Info, CalendarDays, Database, Clock, ShieldAlert } from 'lucide-react';
import { TeamBadge, fmtDay, fmtClock } from './kit.jsx';
import { BallChip } from './ui.jsx';
import { Link } from '../router.jsx';
import { winEstimate, projectedTotal } from '../lib/match.js';

export const scoreOf = (s) => (s ? `${s.runs ?? '-'}${s.wickets !== null && s.wickets !== undefined && s.wickets < 10 ? `/${s.wickets}` : ''}` : '');

export function StatePill({ state, small }) {
  if (state === 'live') return <span className={`kpill kpill--live ${small ? 'kpill--sm' : ''}`}><span className="kdot" />Live</span>;
  if (state === 'result') return <span className={`kpill kpill--done ${small ? 'kpill--sm' : ''}`}>Result</span>;
  return <span className={`kpill kpill--up ${small ? 'kpill--sm' : ''}`}>Upcoming</span>;
}

function Side({ t, v, i, size }) {
  const batting = v.batIdx === i;
  const multi = t.innings.length > 1;
  return (
    <div className={`hside ${i === 1 ? 'hside--r' : ''}`}>
      <TeamBadge team={t} size={size} className="hside__flag" />
      <div className="hside__txt">
        <span className="hside__code">{t.short || t.name}</span>
        {t.score ? (
          <>
            <span className={`hside__score num ${batting ? 'is-bat' : ''}`}>{multi ? t.innings.map(scoreOf).join(' & ') : scoreOf(t.score)}</span>
            {t.score.overs !== null && t.score.overs !== undefined && <span className="hside__ov num">({t.score.overs} ov)</span>}
          </>
        ) : <span className="hside__yet">{v.state === 'upcoming' ? '' : 'Yet to bat'}</span>}
      </div>
    </div>
  );
}

/** Big score card used on Home, Scorecard, Chat and Predict. */
export function MatchHero({ v, children, showEstimate = false, size = 64, to }) {
  if (!v) return null;
  const est = showEstimate ? winEstimate(v) : null;
  const pillText = v.state === 'live' ? (v.batIdx >= 0 ? `${v.teams[v.batIdx].name} batting` : 'Live') : v.state === 'upcoming' ? `${fmtDay(v.startsAt)} · ${fmtClock(v.startsAt)}` : (v.status || 'Result');
  const body = (
    <>
      <div className="hero2__top">
        <span className="hero2__tag">{v.state === 'live' && <span className="kdot" />}{v.state === 'live' ? 'Live' : v.state === 'upcoming' ? 'Upcoming' : 'Result'}{v.format ? ` · ${v.format}` : ''}</span>
        {v.kind === 'demo' && <span className="sim-tag">Simulated</span>}
        {v.venue ? <span className="hero2__venue"><MapPin size={14} aria-hidden="true" />{v.venue}</span> : <span className="hero2__venue">{v.series}</span>}
      </div>
      <div className="hero2__teams">
        <Side t={v.teams[0]} v={v} i={0} size={size} />
        <span className="hero2__div" aria-hidden="true" />
        <Side t={v.teams[1]} v={v} i={1} size={size} />
      </div>
      <div className="hero2__pill"><span className={`goldpill ${v.state === 'result' ? 'goldpill--done' : ''}`}>{pillText}</span></div>
      {v.state === 'live' && v.line && v.target && <p className="hero2__line">{v.line}</p>}
      {est && <EstimatePanel v={v} est={est} />}
      {children}
    </>
  );
  return to ? <Link to={to} className="kcard hero2 is-link">{body}</Link> : <section className="kcard hero2">{body}</section>;
}

/** "India have a 78% chance" bar + current run rate box. */
export function EstimatePanel({ v, est = winEstimate(v) }) {
  if (!est) return null;
  return (
    <div className="est">
      <div className="est__main">
        <Sparkles className="est__spark" size={30} aria-hidden="true" />
        <div className="est__body">
          <span className="est__title">Win estimate <span className="tip" title={`Rule-based: ${est.basis}. Not a prediction from the AI.`}><Info size={14} aria-label="How this is worked out" /></span></span>
          <span className="est__text">{est.team.short || est.team.name} have a <b className="num">{est.pct}%</b> chance</span>
          <span className="est__bar" role="img" aria-label={`${est.team.name} ${est.pct} percent`}><span style={{ width: `${est.pct}%` }} /></span>
          <small className="est__basis">From run rate & wickets: {est.basis}</small>
        </div>
      </div>
      <div className="est__side">
        <span className="est__side-t"><TrendingUp size={15} aria-hidden="true" />Run rate</span>
        <b className="num">{v.crr !== null ? v.crr.toFixed(2) : '-'}</b>
        {v.rrr ? <small>Need {v.rrr.toFixed(2)}</small> : projectedTotal(v) ? <small>Proj. {projectedTotal(v)}</small> : null}
      </div>
    </div>
  );
}

export function CreasePanel({ v }) {
  if (!v || v.state !== 'live' || (!v.batters.length && !v.bowler)) return null;
  return (
    <div className="crease2">
      <div className="kbox">
        <span className="kbox__t"><BatIcon />Batting</span>
        {v.batters.length ? v.batters.map((b) => (
          <div key={b.name} className="crease2__row"><span>{b.name}{b.striker ? '*' : ''}</span><b className="num">{b.runs ?? 0} <small>({b.balls ?? 0})</small></b></div>
        )) : <small className="muted">Not in the data yet</small>}
      </div>
      <div className="kbox">
        <span className="kbox__t"><BallIcon />{v.bowler?.label || 'Bowling'}</span>
        {v.bowler ? <div className="crease2__row"><span>{v.bowler.name}</span><b className="num">{v.bowler.wickets ?? 0}/{v.bowler.runs ?? 0} <small>({v.bowler.overs ?? 0})</small></b></div> : <small className="muted">Not in the data yet</small>}
      </div>
    </div>
  );
}

export function ThisOver({ v }) {
  if (!v?.thisOver?.length) return null;
  const runs = v.thisOver.reduce((a, b) => a + (b.totalRuns ?? 0), 0);
  const total = v.thisOver[v.thisOver.length - 1]?.overRuns ?? runs;
  return (
    <div className="kbox thisover">
      <span className="kbox__t">This over · <b>{total} run{total === 1 ? '' : 's'}</b></span>
      <div className="thisover__balls">{v.thisOver.map((b) => <BallChip key={b.seq} ball={b} />)}</div>
    </div>
  );
}

/** List card in the "Live Matches" style. */
export function MatchRow({ v, onOpen }) {
  const bat = v.batIdx >= 0 ? v.teams[v.batIdx] : null;
  const centre = bat?.score || (v.state === 'result' ? v.teams[0].score : null);
  const other = (i) => {
    const t = v.teams[i];
    return (
      <div className={`mrow__team ${i === 1 ? 'mrow__team--r' : ''}`}>
        <TeamBadge team={t} size={44} />
        <div className="mrow__tt">
          <b>{t.name}</b>
          {v.state !== 'upcoming' && (i === 1 || v.state === 'result') && <small className="num">{t.score ? `${scoreOf(t.score)}${t.score.overs !== null && t.score.overs !== undefined ? ` (${t.score.overs})` : ''}` : 'Yet to bat'}</small>}
        </div>
      </div>
    );
  };
  return (
    <button type="button" className={`kcard mrow ${v.state === 'live' ? 'is-live' : ''}`} onClick={() => onOpen(v)}>
      <div className="mrow__top">
        <span className="mrow__series">{v.format ? `${v.format} · ` : ''}{v.series}</span>
        <StatePill state={v.state} small />
        <ChevronRight size={18} aria-hidden="true" />
      </div>
      <div className="mrow__body">
        {other(0)}
        <div className="mrow__mid">
          {v.state === 'upcoming' ? <span className="mrow__vs">vs</span> : v.state === 'live' && centre ? (
            <><b className="num">{scoreOf(centre)}</b>{centre.overs !== null && centre.overs !== undefined && <small className="num">({centre.overs} ov)</small>}</>
          ) : <span className="mrow__vs">vs</span>}
        </div>
        {other(1)}
      </div>
      <div className="mrow__foot">
        {v.state === 'upcoming' ? (
          <span><CalendarDays size={14} aria-hidden="true" />{fmtDay(v.startsAt)} · {fmtClock(v.startsAt)}</span>
        ) : v.venue ? <span><MapPin size={14} aria-hidden="true" />{v.venue}</span> : <span />}
        {v.state === 'live' && bat && <span className="goldpill goldpill--sm">{v.line}</span>}
        {v.state === 'result' && <span className="mrow__res">{v.status}</span>}
      </div>
    </button>
  );
}

/** "IND vs AUS | T20 | ● Live >" row that opens the match list. */
export function MatchSwitch({ v, to = '/matches' }) {
  if (!v) return null;
  return (
    <Link to={to} className="kcard mswitch" aria-label="Change match">
      <TeamBadge team={v.teams[0]} size={30} /><b>{v.teams[0].short}</b><span className="muted">vs</span>
      <TeamBadge team={v.teams[1]} size={30} /><b>{v.teams[1].short}</b>
      <span className="mswitch__sep" />
      <span className="mswitch__fmt">{v.format || v.series}</span>
      <span className={`mswitch__state is-${v.state}`}>{v.state === 'live' ? <><span className="kdot kdot--green" />Live</> : v.state === 'upcoming' ? 'Upcoming' : 'Result'}</span>
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
  );
}

export function SourceChips({ source, asOf }) {
  if (source === 'refusal' || source === 'error') return <span className="schip schip--warn"><ShieldAlert size={13} aria-hidden="true" />{source === 'error' ? 'Could not reach the AI' : "Can't answer from current data"}</span>;
  return (
    <span className="schips">
      <span className="schip"><Database size={13} aria-hidden="true" />{source === 'estimate' ? 'Run-rate estimate' : source === 'ai' ? 'AI, checked against data' : 'From match data'}</span>
      {asOf && <span className="schip"><Clock size={13} aria-hidden="true" />As of {asOf}</span>}
    </span>
  );
}

export function PageTitle({ title, sub, back, right }) {
  return (
    <div className="ptitle">
      {back && <button type="button" className="ptitle__back" onClick={() => (history.length > 1 ? history.back() : null)} aria-label="Back"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg></button>}
      <div className="ptitle__txt">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {right && <div className="ptitle__right">{right}</div>}
    </div>
  );
}

export function BatIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.5 3.5l6 6-9.6 9.6a2 2 0 01-2.8 0l-3.2-3.2a2 2 0 010-2.8z" fill="#E8C477" /><path d="M5 19l-2 2" stroke="#E8C477" strokeWidth="2.4" strokeLinecap="round" /></svg>;
}
export function BallIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#F7F5F0" /><path d="M6.5 5.5c3 3 3 10 0 13M17.5 5.5c-3 3-3 10 0 13" stroke="#E63946" strokeWidth="1.6" strokeDasharray="2 2" /></svg>;
}
