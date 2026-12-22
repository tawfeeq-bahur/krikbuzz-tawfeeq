// Small shared building blocks for the pages.
import { Trophy, CalendarClock, Star, ChevronRight } from 'lucide-react';
import { Link } from '../router.jsx';

export const ago = (t) => {
  if (!t) return '';
  const s = Math.max(0, Math.round((Date.now() - (typeof t === 'number' ? t : Date.parse(t))) / 1000));
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};
export const fmtDate = (iso, opts = {}) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...opts }) : '');
export const fmtDay = (iso) => {
  if (!iso) return '';
  const d = new Date(iso); const now = new Date();
  const days = Math.round((new Date(d.toDateString()) - new Date(now.toDateString())) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};
export const fmtClock = (iso) => (iso ? new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '');

const HUES = [345, 30, 210, 150, 270, 0, 190, 45, 320, 110];
const hueFor = (s) => HUES[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];

/** Team flag/crest from the data source, or a monogram if there is none. */
export function TeamBadge({ team, size = 34, className = '' }) {
  if (team?.img) {
    return (
      <span className={`tbadge ${className}`} style={{ width: size, height: size }}>
        <img src={team.img} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.replaceWith(Object.assign(document.createElement('span'), { className: 'tbadge__txt', textContent: (team.short || team.name || '?').slice(0, 3) })); }} />
      </span>
    );
  }
  return (
    <span className={`tbadge tbadge--mono ${className}`} style={{ width: size, height: size, '--h': hueFor(team?.name), fontSize: Math.max(9, size * 0.3), ...(team?.color ? { background: `linear-gradient(140deg, ${team.color}, #1a0509)` } : {}) }} aria-hidden="true">
      {(team?.short || team?.name || '?').slice(0, 3)}
    </span>
  );
}

export function StateTag({ state }) {
  if (state === 'live') return <span className="pill pill--live pill--xs"><span className="pulse" />Live</span>;
  if (state === 'result') return <span className="tag"><Trophy size={11} aria-hidden="true" />Result</span>;
  return <span className="tag tag--up"><CalendarClock size={11} aria-hidden="true" />Upcoming</span>;
}

export function PageHead({ kicker, title, accent, children }) {
  return (
    <div className="page-head">
      <div>
        {kicker && <div className="page-head__kicker">{kicker}</div>}
        <h1 className="page-head__title">{title}{accent && <> <em>{accent}</em></>}</h1>
      </div>
      {children && <div className="page-head__side">{children}</div>}
    </div>
  );
}

export function SectionHead({ icon: Icon, title, to, linkText = 'View all', children }) {
  return (
    <div className="card__head">
      <h2 className="card__title">{Icon && <Icon size={18} aria-hidden="true" />}{title}</h2>
      {children}
      {to && <Link className="view-all" to={to}>{linkText}<ChevronRight size={15} aria-hidden="true" /></Link>}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint, id }) {
  return (
    <label className="setting" htmlFor={id}>
      <span className="setting__text"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <span className="switch">
        <input id={id} type="checkbox" role="switch" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="switch__track" aria-hidden="true"><span className="switch__thumb" /></span>
      </span>
    </label>
  );
}

export function Segmented({ value, onChange, options, label, className = '' }) {
  return (
    <div className={`seg ${className}`} role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className="seg__btn" onClick={() => onChange(o.id)}>
          {o.icon && <o.icon size={14} aria-hidden="true" />}{o.label}{o.count !== undefined && <span className="seg__count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function StatTile({ icon: Icon, label, value, sub }) {
  return (
    <div className="stile">
      {Icon && <span className="stile__icon"><Icon size={18} aria-hidden="true" /></span>}
      <span className="stile__value num">{value}</span>
      <span className="stile__label">{label}</span>
      {sub && <span className="stile__sub">{sub}</span>}
    </div>
  );
}

export function FollowStar({ on, onClick, label }) {
  return (
    <button type="button" className={`follow ${on ? 'is-on' : ''}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }} aria-pressed={on} aria-label={label} title={label}>
      <Star size={15} aria-hidden="true" fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

/** Innings scores for one team, e.g. "250 & 180/4 (45.2)". */
export function teamScore(m, team) {
  const inns = (m.score || []).filter((s) => (s.team || '').toLowerCase() === team.name.toLowerCase());
  return inns;
}
export function ScoreText({ inns, state }) {
  if (!inns.length) return <span className="score-txt score-txt--none">{state === 'upcoming' ? '' : 'Yet to bat'}</span>;
  return (
    <span className="score-txt num">
      {inns.map((s, i) => (
        <span key={i}>{i > 0 && <span className="amp"> & </span>}{s.runs ?? '-'}{s.wickets !== null && s.wickets < 10 ? `/${s.wickets}` : ''}{s.overs !== null && s.overs !== undefined && <small> ({s.overs})</small>}</span>
      ))}
    </span>
  );
}

export async function shareText({ title, text, url = location.href }) {
  const full = `${text}\n\nFollow it live on Krikbuzz: ${url}`;
  if (navigator.share) {
    try { await navigator.share({ title, text: full }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  await navigator.clipboard.writeText(full);
  return 'copied';
}
