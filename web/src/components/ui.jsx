// Shared primitives: logo, page header, sections, rows, pills, toggles, stats, toasts.
import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, ChevronLeft } from 'lucide-react';
import { Link } from '../router.jsx';
import { initials } from '../lib/format.js';
import { kitColor } from '../lib/teamColor.js';
import { teamArt } from '../lib/flags.js';
import { Crest, isDemoTeam } from './crest.jsx';

const LOGOS = {
  wide: ['/brand/logo-h.webp', 535 / 160], // batsman beside KRIKBUZZ: sidebar and top bar
  full: ['/brand/logo.webp', 1422 / 851], // the whole badge with the gold swoosh: welcome page
  mark: ['/brand/mark.webp', 469 / 694], // the batsman alone: small spots
};

/** size is the rendered height in CSS pixels; the files are drawn at 2x or more for sharp screens. */
export function Logo({ size = 28, variant = 'mark' }) {
  const [src, ratio] = LOGOS[variant] || LOGOS.mark;
  return <img className="logo-img" src={src} alt="" width={Math.round(size * ratio)} height={size} decoding="async" />;
}

export function PageHeader({ title, sub, back = false, end }) {
  return (
    <header className="ph">
      {back && (
        <button type="button" className="ph__back" aria-label="Back" onClick={() => (history.length > 1 ? history.back() : null)}>
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
      )}
      <div className="ph__txt">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {end && <div className="ph__end">{end}</div>}
    </header>
  );
}

/** A titled section. `action` is a text button or link on the right of the title. */
export function Section({ title, action, note, children, id }) {
  return (
    <section className="sec" aria-labelledby={title ? id || undefined : undefined}>
      {(title || action) && (
        <div className="sec__head">
          {title && <h2 id={id}>{title}</h2>}
          {action}
        </div>
      )}
      {children}
      {note && <p className="sec__note">{note}</p>}
    </section>
  );
}

export const TextLink = ({ to, children, ...rest }) => <Link to={to} className="tbtn" {...rest}>{children}</Link>;

export function StatusPill({ state }) {
  if (state === 'live') return <span className="pill pill--live"><span className="dot dot--pulse" />LIVE</span>;
  if (state === 'result') return <span className="pill pill--done">Result</span>;
  return <span className="pill pill--up">Upcoming</span>;
}

export function TeamLogo({ team, size = 32 }) {
  const label = (team?.short || team?.name || '?').slice(0, size < 30 ? 2 : 3);
  const art = teamArt(team, size);
  if (!art && isDemoTeam(team)) return <Crest team={team} size={size} />;
  return (
    <span className={`logo ${art ? `logo--${art.kind}` : ''}`} style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.32)) }} aria-hidden="true">
      {art
        ? <img src={art.src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={(e) => { const p = e.currentTarget.parentElement; p.className = 'logo'; e.currentTarget.replaceWith(document.createTextNode(label)); }} />
        : label}
    </span>
  );
}

/** A fan's cricket shirt: their initials on a colour that comes from their name. */
export function Avatar({ name = '?', size }) {
  const t = initials(name);
  return (
    <span className={`avatar kit ${size ? `avatar--${size}` : ''}`} aria-hidden="true">
      <svg viewBox="0 0 40 40" style={{ color: kitColor(name) }}>
        <path fill="currentColor" d="M13.2 4 3.4 8.6a1.6 1.6 0 0 0-.9 1.9l2.2 7.7a1.4 1.4 0 0 0 1.8.9L10 18v17a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V18l3.500 1.100a1.400 1.400 0 0 0 1.800-.9l2.200-7.700a1.600 1.600 0 0 0-.9-1.900L26.800 4c-1.200 2.900-3.700 4.500-6.800 4.500S14.400 6.900 13.200 4Z" />
        <path fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.400" d="M12.200 4.500c1.200 3.700 4.200 5.900 7.800 5.900s6.600-2.200 7.800-5.900" />
        <text x="20" y="27.500" textAnchor="middle" fill="#fff" fontSize={t.length > 1 ? 11.5 : 15} fontWeight="750">{t}</text>
      </svg>
    </span>
  );
}

export function Toggle({ id, label, hint, checked, onChange }) {
  return (
    <label className="row" htmlFor={id}>
      <span className="row__main"><span className="row__title">{label}</span>{hint && <span className="row__meta">{hint}</span>}</span>
      <span className="toggle"><input id={id} type="checkbox" role="switch" checked={!!checked} onChange={(e) => onChange(e.target.checked)} /><span aria-hidden="true" /></span>
    </label>
  );
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} className="seg__btn" onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Grid of numbers with labels. 3 per row. */
export function Stats({ items }) {
  return (
    <div className={`group stats ${items.length > 3 ? 'stats--6' : ''}`}>
      {items.map((s) => <div key={s.label} className="stat"><b className="num">{s.value}</b><span>{s.label}</span></div>)}
    </div>
  );
}

export function Empty({ icon: Icon, title, children, action, small }) {
  return (
    <div className={`empty ${small ? 'empty--sm' : ''}`}>
      {Icon && <Icon size={24} aria-hidden="true" />}
      {title && <strong>{title}</strong>}
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

/* ---- deliveries ---- */
export function kindOf(b) {
  if (b.isWicket) return 'wicket';
  if (b.isSix) return 'six';
  if (b.isFour) return 'four';
  if (b.extraType) return 'extra';
  if (b.totalRuns === 0) return 'dot';
  return 'run';
}
export function ballText(b) {
  if (b.isWicket) return 'W';
  if (b.extraType === 'wide') return 'wd';
  if (b.extraType === 'noball') return b.runs ? `nb${b.runs}` : 'nb';
  if (b.totalRuns === 0) return '•';
  return String(b.runs);
}
export function ballAria(b) {
  if (b.isWicket) return `wicket, ${b.dismissed} out`;
  if (b.extraType === 'wide') return 'wide';
  if (b.extraType === 'noball') return `no ball${b.runs ? ` plus ${b.runs}` : ''}`;
  if (b.isSix) return 'six';
  if (b.isFour) return 'four';
  if (!b.totalRuns) return 'dot ball';
  return `${b.runs} run${b.runs === 1 ? '' : 's'}`;
}
export function Slot({ ball }) {
  if (!ball) return <span className="slot" aria-hidden="true" />;
  return <span className={`slot is-ball slot--${kindOf(ball)}`} role="img" aria-label={`${ball.label}: ${ballAria(ball)}`}>{ballText(ball)}</span>;
}

/* ---- toasts ---- */
const ToastCtx = createContext(() => {});
const ICONS = { ok: CheckCircle2, warn: AlertTriangle, err: XCircle, info: Info };
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((text, tone = 'info', ms = 3600) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-1), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.tone] || Info;
          return <div key={t.id} className={`toast toast--${t.tone}`}><Icon size={18} aria-hidden="true" /><span>{t.text}</span></div>;
        })}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);
