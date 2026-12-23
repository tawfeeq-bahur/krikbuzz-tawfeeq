// "Match terminal": dense ball-by-ball charts in the style of a trading screen, drawn in SVG
// from the balls the server sent. Every mark is a real ball; overs we only know as a total
// are drawn as one hollow block for that over.
import { useEffect, useRef, useState } from 'react';
import { rolling, chasePulse } from '../lib/balls.js';

const WK = '#FF5A5F';
const GRID = 'rgba(255,214,150,.07)';
const BASE = 'rgba(255,214,150,.22)';

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Slot (0-based ball position in the innings) for an entry. */
const slotOf = (e) => (e.agg ? e.over * 6 : e.over * 6 + Math.max(0, Math.min(5, (e.ballNo || 1) - 1)));

function niceMax(v, step) { return Math.max(step, Math.ceil(v / step) * step); }

/**
 * lanes: [{ key, short, color, series }] one per innings shown.
 * slots: balls in an innings (limitBalls).
 */
export function BallChart({ lanes, slots, target, projected, mode = 'ball', overRuns = [] }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const H = W < 560 ? 230 : 300;
  const pad = { l: 8, r: 76, t: 14, b: 26 };
  const iw = Math.max(0, W - pad.l - pad.r);
  const base = H - pad.b;
  const gw = iw / slots;
  const maxTotal = niceMax(Math.max(target || 0, projected || 0, ...lanes.map((l) => l.series[l.series.length - 1]?.total || 0), 10) * 1.08, 10);
  const yt = (t) => base - (t / maxTotal) * (base - pad.t);
  const barH = (base - pad.t) * 0.3;
  const yb = (r) => base - (Math.min(r, 7) / 6) * barH;
  const nl = lanes.length;
  const bw = Math.max(1.5, (gw * 0.8) / nl - 1);
  const overs = slots / 6;
  const ticks = [0, maxTotal / 2, maxTotal];

  const tip = hover === null ? null : lanes.map((l) => {
    const e = [...l.series].reverse().find((x) => slotOf(x) <= hover && (x.agg ? hover < slotOf(x) + 6 : true));
    return { short: l.short, color: l.color, e };
  });

  return (
    <div className="term__plot" ref={ref}
      onPointerMove={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); const s = Math.floor((ev.clientX - r.left - pad.l) / (gw || 1)); setHover(s >= 0 && s < slots ? s : null); }}
      onPointerLeave={() => setHover(null)}>
      {W > 0 && (
        <svg width={W} height={H} aria-hidden="true">
          {ticks.map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={yt(t)} y2={yt(t)} stroke={t ? GRID : BASE} /><text x={W - pad.r + 8} y={yt(t) + 4} className="viz__axis">{Math.round(t)}</text></g>)}
          {Array.from({ length: overs + 1 }, (_, o) => (overs <= 10 || o % 5 === 0) && (
            <g key={o}>
              <line x1={pad.l + o * 6 * gw} x2={pad.l + o * 6 * gw} y1={pad.t} y2={base} stroke="rgba(255,214,150,.1)" strokeDasharray="2 4" />
              <text x={pad.l + o * 6 * gw} y={H - 8} textAnchor={o === 0 ? 'start' : o === overs ? 'end' : 'middle'} className="viz__axis">{o === 0 ? '0' : `${o} ov`}</text>
            </g>
          ))}
          {mode === 'over' ? lanes.map((l, li) => (l.overRuns || []).map((r, o) => {
            const w = (6 * gw * 0.7) / nl;
            const x = pad.l + o * 6 * gw + 6 * gw * 0.15 + li * w;
            const h = (r / Math.max(18, ...lanes.flatMap((q) => q.overRuns || []))) * barH * 1.6;
            return <rect key={`${l.key}${o}`} x={x} y={base - h} width={w - 2} height={h} rx={3} fill={l.color} opacity={0.85} />;
          })) : lanes.map((l, li) => l.series.map((e) => {
            const x = pad.l + slotOf(e) * gw + gw * 0.1 + li * (bw + 1);
            if (e.agg) {
              const avg = e.runs / 6;
              return <rect key={`${l.key}${e.key}`} x={pad.l + slotOf(e) * gw + 2} y={yb(avg)} width={6 * gw - 4} height={base - yb(avg)} rx={3} fill="none" stroke={l.color} strokeOpacity={0.45} strokeDasharray="3 3" />;
            }
            if (e.wicket) return <rect key={`${l.key}${e.key}`} x={x} y={base + 2} width={bw} height={12} rx={1.5} fill={WK} />;
            if (!e.runs) return <rect key={`${l.key}${e.key}`} x={x} y={base - 2} width={bw} height={2} fill={l.color} opacity={0.45} />;
            return <rect key={`${l.key}${e.key}`} x={x} y={yb(e.runs)} width={e.extra ? Math.max(1, bw / 2) : bw} height={base - yb(e.runs)} rx={1.5} fill={l.color} opacity={e.four || e.six ? 1 : 0.5} />;
          }))}
          {target ? <g><line x1={pad.l} x2={W - pad.r} y1={yt(target)} y2={yt(target)} stroke="#F5B529" strokeDasharray="5 5" /><rect x={W - pad.r + 2} y={yt(target) - 18} width={70} height={18} rx={5} fill="#F5B529" /><text x={W - pad.r + 37} y={yt(target) - 5} textAnchor="middle" className="term__tag">Target {target}</text></g> : null}
          {projected ? <g><line x1={pad.l} x2={W - pad.r} y1={yt(projected)} y2={yt(projected)} stroke="#C4BAAE" strokeDasharray="2 4" /><rect x={W - pad.r + 2} y={yt(projected) + 2} width={70} height={18} rx={5} fill="#C4BAAE" /><text x={W - pad.r + 37} y={yt(projected) + 15} textAnchor="middle" className="term__tag">Proj {projected}</text></g> : null}
          {lanes.map((l) => {
            const pts = [[pad.l, yt(0)], ...l.series.map((e) => [pad.l + (slotOf(e) + (e.agg ? 6 : 1)) * gw, yt(e.total)])];
            const last = pts[pts.length - 1];
            return (
              <g key={`line${l.key}`}>
                <path d={pts.map((p, k) => `${k ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')} fill="none" stroke={l.color} strokeWidth={2.4} strokeLinejoin="round" />
                {l.series.length > 0 && <circle cx={last[0]} cy={last[1]} r={4.5} fill={l.color} stroke="#0A0807" strokeWidth={2} />}
              </g>
            );
          })}
          {hover !== null && <line x1={pad.l + (hover + 0.5) * gw} x2={pad.l + (hover + 0.5) * gw} y1={pad.t} y2={base} stroke="rgba(247,243,236,.35)" />}
        </svg>
      )}
      {tip && (
        <div className="viz__tip" style={{ left: Math.min(Math.max(0, pad.l + hover * gw - 70), Math.max(0, W - 170)), top: 4 }} role="status">
          <b>{`Over ${Math.floor(hover / 6)}.${(hover % 6) + 1}`}</b>
          {tip.map((t) => <span key={t.short}><i style={{ background: t.color }} aria-hidden="true" />{t.short}<b className="num">{t.e ? `${t.e.agg ? `${t.e.runs} in the over` : t.e.wicket ? 'Wicket' : `${t.e.runs} run${t.e.runs === 1 ? '' : 's'}`} · ${t.e.total}` : '-'}</b></span>)}
        </div>
      )}
    </div>
  );
}

/** Runs in the last six deliveries: first team above the line, second below. */
export function Momentum({ lanes, slots }) {
  const [ref, W] = useWidth();
  const H = 96; const pad = { l: 8, r: 76 }; const mid = H / 2;
  const iw = Math.max(0, W - pad.l - pad.r); const gw = iw / slots;
  const max = Math.max(18, ...lanes.flatMap((l) => rolling(l.series.filter((e) => !e.agg))));
  return (
    <div className="term__plot" ref={ref}>
      {W > 0 && (
        <svg width={W} height={H} aria-hidden="true">
          <line x1={pad.l} x2={W - pad.r} y1={mid} y2={mid} stroke={BASE} />
          {lanes.map((l, li) => {
            const s = l.series.filter((e) => !e.agg);
            const r = rolling(s);
            const dir = li === 0 ? -1 : 1;
            const pts = s.map((e, i) => [pad.l + (slotOf(e) + 0.5) * gw, mid + dir * (r[i] / max) * (mid - 4)]);
            if (!pts.length) return null;
            const area = `M${pts[0][0]},${mid}${pts.map((p) => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')}L${pts[pts.length - 1][0]},${mid}Z`;
            return (
              <g key={l.key}>
                <path d={area} fill={l.color} opacity={0.2} />
                {pts.map((p, i) => <rect key={i} x={p[0] - gw * 0.2} y={Math.min(p[1], mid)} width={Math.max(1, gw * 0.4)} height={Math.abs(p[1] - mid)} fill={l.color} opacity={0.35} />)}
                <path d={pts.map((p, k) => `${k ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')} fill="none" stroke={l.color} strokeWidth={1.8} />
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

const heat = (e) => (e.wicket ? WK : e.six ? '#FFC948' : e.four ? '#F5B529' : !e.runs ? '#2a2420' : e.runs === 1 ? '#5a4a33' : e.runs === 2 ? '#7c6238' : '#9c7a3a');

/** One dot per delivery, one row per innings. */
export function HeatStrip({ lanes, slots }) {
  const [ref, W] = useWidth();
  const rowH = 24; const pad = { l: 40, r: 76 };
  const H = lanes.length * rowH + 6;
  const iw = Math.max(0, W - pad.l - pad.r); const gw = iw / slots;
  const r = Math.max(2, Math.min(9, gw * 0.42));
  return (
    <div className="term__plot" ref={ref}>
      {W > 0 && (
        <svg width={W} height={H} aria-hidden="true">
          {lanes.map((l, li) => {
            const y = li * rowH + rowH / 2 + 2;
            const used = new Set();
            return (
              <g key={l.key}>
                <text x={0} y={y + 4} className="viz__axis">{l.short}</text>
                {l.series.map((e) => {
                  if (e.agg) return <rect key={e.key} x={pad.l + slotOf(e) * gw + 1} y={y - r} width={6 * gw - 2} height={2 * r} rx={r} fill="none" stroke="rgba(255,214,150,.25)" strokeDasharray="2 3" />;
                  const s = slotOf(e);
                  const off = used.has(s) ? r * 0.6 : 0; used.add(s);
                  return <circle key={e.key} cx={pad.l + (s + 0.5) * gw + off} cy={y} r={e.legal === false ? r * 0.6 : r} fill={heat(e)} />;
                })}
                {Array.from({ length: slots }, (_, s) => s).filter((s) => !l.series.some((e) => slotOf(e) === s || (e.agg && s >= slotOf(e) && s < slotOf(e) + 6))).map((s) => <circle key={`x${s}`} cx={pad.l + (s + 0.5) * gw} cy={y} r={r} fill="none" stroke="rgba(255,214,150,.12)" strokeDasharray="2 3" />)}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/** The chasing side's estimated chance after each ball, with the other side mirrored. */
export function MatchPulse({ series, teams, chaseIdx, limitBalls, cols }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const pts = chasePulse(series, { teams, chaseIdx, limitBalls });
  const H = 150; const pad = 8; const top = 64;
  if (pts.length < 2) return <p className="hint" ref={ref}>The pulse starts once the chase is under way.</p>;
  const X = (i) => pad + (i / (pts.length - 1)) * (W - pad * 2);
  const Y = (v) => top + (1 - v / 100) * (H - top - pad);
  const path = (vals) => vals.reduce((d, v, i) => { const x = X(i); const y = Y(v); if (!i) return `M${x},${y}`; const px = X(i - 1); const py = Y(vals[i - 1]); const cx = (px + x) / 2; return `${d}C${cx},${py} ${cx},${y} ${x},${y}`; }, '');
  const a = pts.map((p) => p.pct);
  const h = hover ?? pts.length - 1;
  const other = 1 - chaseIdx;
  return (
    <div className="term__plot" ref={ref}
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left - pad) / (W - pad * 2)) * (pts.length - 1))))); }}
      onPointerLeave={() => setHover(null)}>
      {W > 0 && (
        <svg width={W} height={H} aria-hidden="true">
          <line x1={pad} x2={W - pad} y1={Y(50)} y2={Y(50)} stroke={BASE} strokeDasharray="2 4" />
          <path d={path(a.map((v) => 100 - v))} fill="none" stroke={cols[other]} strokeWidth={2} strokeDasharray="4 4" />
          <path d={path(a)} fill="none" stroke={cols[chaseIdx]} strokeWidth={2.4} />
          <line x1={X(h)} x2={X(h)} y1={pad} y2={H - pad} stroke="rgba(247,243,236,.3)" />
          <circle cx={X(h)} cy={Y(a[h])} r={4.5} fill={cols[chaseIdx]} stroke="#0A0807" strokeWidth={2} />
        </svg>
      )}
      <div className="viz__tip pulse__tip" role="status">
        <b>Ball {pts[h].label}</b>
        <span><i style={{ background: cols[chaseIdx] }} aria-hidden="true" />{teams[chaseIdx].short}<b className="num">{a[h]}%</b></span>
        <span><i style={{ background: cols[other] }} aria-hidden="true" />{teams[other].short}<b className="num">{100 - a[h]}%</b></span>
      </div>
    </div>
  );
}
