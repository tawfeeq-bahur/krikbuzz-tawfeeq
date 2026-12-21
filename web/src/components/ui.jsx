import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info } from 'lucide-react';

export function Logo({ size = 34, className = 'brand__mark' }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <defs>
        <radialGradient id="kb-ball" cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ff9a5c" />
          <stop offset="0.5" stopColor="#ff4d1f" />
          <stop offset="1" stopColor="#a81f06" />
        </radialGradient>
        <clipPath id="kb-clip"><circle cx="292" cy="256" r="150" /></clipPath>
      </defs>
      <rect width="512" height="512" rx="116" fill="#101829" />
      <g stroke="#c8ff3d" strokeLinecap="round" strokeWidth="22">
        <path d="M70 196 H150" />
        <path d="M46 256 H128" opacity=".8" />
        <path d="M82 316 H150" opacity=".6" />
      </g>
      <circle cx="292" cy="256" r="150" fill="url(#kb-ball)" />
      <g clipPath="url(#kb-clip)" fill="none" stroke="#fff5ec" strokeLinecap="round">
        <path d="M196 120 C 270 200, 314 312, 388 392" strokeWidth="16" />
        <path d="M226 106 C 300 186, 344 298, 418 378" strokeWidth="16" />
        <path d="M211 113 C 285 193, 329 305, 403 385" strokeWidth="10" strokeDasharray="3 22" opacity=".9" />
      </g>
    </svg>
  );
}

/** Outcome category of a delivery: drives colours everywhere. */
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

export function BallChip({ ball }) {
  return <span className={`chip chip--${kindOf(ball)}`} aria-label={ballAria(ball)} title={`${ball.label} ${ballAria(ball)}`}>{ballText(ball)}</span>;
}

export const initials = (name = '?') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

const HUES = [14, 200, 280, 150, 330, 45, 260, 180];
export function Avatar({ name, size = 'sm' }) {
  const h = HUES[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % HUES.length];
  return (
    <span className={`avatar avatar--${size}`} aria-hidden="true" style={{ background: `linear-gradient(135deg, hsl(${h} 85% 58%), hsl(${(h + 40) % 360} 80% 45%))` }}>
      {initials(name)}
    </span>
  );
}

export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      {Icon && <Icon size={30} aria-hidden="true" />}
      {title && <strong>{title}</strong>}
      {children && <div>{children}</div>}
    </div>
  );
}

export const timeShort = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// ---------- toasts ----------
const ToastCtx = createContext(() => {});
const ICONS = { ok: CheckCircle2, warn: AlertTriangle, err: XCircle, info: Info };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((text, tone = 'info', ms = 3800) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.tone] || Info;
          return (
            <div key={t.id} className={`toast toast--${t.tone}`}>
              <Icon size={18} aria-hidden="true" />
              <span>{t.text}</span>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);
