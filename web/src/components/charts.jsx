// Match charts drawn in plain SVG from the scorecard data only. Nothing is estimated or filled in.
// Series colours (validated for colour-blind separation and contrast on the burgundy surface):
// 1st innings gold, 2nd innings teal, wickets rose.
import { winEstimate } from '../lib/match.js';
import { useEffect, useRef, useState } from 'react';

export const SERIES = ['#1F55D6', '#D97706'];
export const WICKET = '#D42A3A';
const SURFACE = '#FBFCFD';
const GRID = 'rgba(17, 26, 44, 0.15)';
const AXIS = '#5F6B80';

const ballsOf = (overs) => {
  const [w, p = '0'] = String(overs ?? 0).split('.');
  return Number(w) * 6 + Number(p);
};
const niceMax = (v, step) => Math.max(step, Math.ceil(v / step) * step);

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

function useSize() {
  const ref = useRef(null);
  const [sz, setSz] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setSz({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, sz.w, sz.h];
}

/** Rectangle with only its data end rounded (top for columns, right for bars). */
function barPath(x, y, w, h, r = 4, dir = 'up') {
  if (h <= 0 || w <= 0) return '';
  if (dir === 'up') {
    const rr = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
  }
  const rr = Math.min(r, h / 2, w);
  return `M${x},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h - rr}Q${x + w},${y + h} ${x + w - rr},${y + h}H${x}Z`;
}

function Legend({ items }) {
  return (
    <ul className="legend">
      {items.map((it) => (
        <li key={it.label}><span className={`legend__key ${it.dot ? 'legend__key--dot' : ''}`} style={{ background: it.color }} aria-hidden="true" />{it.label}</li>
      ))}
    </ul>
  );
}

function Tip({ tip }) {
  if (!tip) return null;
  return (
    <div className="viz__tip" style={{ left: tip.x, top: tip.y }} role="status">
      <b>{tip.title}</b>
      {tip.rows.map((r) => <span key={r.label}>{r.color && <i style={{ background: r.color }} aria-hidden="true" />}{r.label}<b className="num">{r.value}</b></span>)}
    </div>
  );
}

export function VizCard({ title, sub, legend, children, table }) {
  return (
    <figure className="viz">
      <figcaption className="viz__head">
        <div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>
        {legend}
      </figcaption>
      {children}
      {table}
    </figure>
  );
}

const wicketOver = (w) => Math.max(0, Math.ceil(ballsOf(w.overs) / 6) - 1);

/* ---------------- Manhattan: runs in each over, both innings ---------------- */
export function Manhattan({ innings, maxOvers, colors = SERIES }) {
  const [ref, W, boxH] = useSize();
  const [tip, setTip] = useState(null);
  const list = innings.map((inn, k) => ({ ...inn, __i: k })).filter((i) => i.overRuns?.length);
  const n = Math.max(maxOvers || 5, ...list.map((i) => i.overRuns.length));
  const H = Math.max(200, boxH || 200); const pad = { l: 28, r: 8, t: 14, b: 24 };
  const iw = Math.max(0, W - pad.l - pad.r); const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(6, ...list.flatMap((i) => i.overRuns)), 4);
  const y = (v) => pad.t + ih - (v / max) * ih;
  const gw = iw / n; const inner = Math.min(gw * 0.7, 26 * list.length + 2 * (list.length - 1)); const bw = (inner - 2 * (list.length - 1)) / list.length;
  const ticks = [0, max / 2, max];
  return (
    <VizCard title="Runs per over"
      legend={<Legend items={[...list.map((inn, i) => ({ label: inn.short, color: colors[inn.__i ?? i] })), { label: 'Wicket', color: WICKET, dot: true }]} />}
      table={<table className="sr-only"><caption>Runs per over</caption><thead><tr><th>Over</th>{list.map((i) => <th key={i.key}>{i.short}</th>)}</tr></thead><tbody>{Array.from({ length: n }, (_, o) => <tr key={o}><td>{o + 1}</td>{list.map((i) => <td key={i.key}>{i.overRuns[o] ?? '-'}</td>)}</tr>)}</tbody></table>}>
      <div className="viz__plot viz__plot--fill" ref={ref} onPointerLeave={() => setTip(null)}>
        {W > 0 && (
          <svg width={W} height={H} aria-hidden="true">
            {ticks.map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t ? GRID : 'rgba(17, 26, 44, 0.24)'} /><text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="viz__axis">{t}</text></g>)}
            {Array.from({ length: n }, (_, o) => {
              const gx = pad.l + o * gw + (gw - inner) / 2;
              return (
                <g key={o}>
                  {list.map((inn, i) => {
                    const v = inn.overRuns[o];
                    if (v === undefined) return null;
                    const x = gx + i * (bw + 2);
                    const wk = inn.fow.filter((w) => wicketOver(w) === o).length;
                    return (
                      <g key={inn.key}>
                        <path className="g-grow" d={barPath(x, y(v), bw, Math.max(v ? 2 : 0, y(0) - y(v)))} fill={colors[inn.__i ?? i]} opacity={tip && tip.o !== o ? 0.45 : 1} />
                        {Array.from({ length: wk }, (_, k) => <circle className="g-pop" key={k} cx={x + bw / 2} cy={y(v) - 8 - k * 11} r={4.5} fill={WICKET} stroke={SURFACE} strokeWidth={2} />)}
                      </g>
                    );
                  })}
                  <text x={pad.l + o * gw + gw / 2} y={H - 6} textAnchor="middle" className="viz__axis">{o + 1}</text>
                  <rect x={pad.l + o * gw} y={pad.t} width={gw} height={ih} fill="transparent"
                    onPointerEnter={() => setTip({ o, x: Math.min(W - 150, Math.max(0, pad.l + o * gw + gw / 2 - 70)), y: 0, title: `Over ${o + 1}`, rows: list.map((inn, i) => ({ label: inn.short, color: colors[inn.__i ?? i], value: inn.overRuns[o] === undefined ? '-' : `${inn.overRuns[o]} run${inn.overRuns[o] === 1 ? '' : 's'}${inn.fow.some((w) => wicketOver(w) === o) ? `, ${inn.fow.filter((w) => wicketOver(w) === o).length} wkt` : ''}` })) })} />
                </g>
              );
            })}
          </svg>
        )}
        <Tip tip={tip} />
      </div>
    </VizCard>
  );
}

/* ---------------- Worm: cumulative runs through the innings ---------------- */
export function Worm({ innings, maxOvers, target, colors = SERIES }) {
  const [ref, W, boxH] = useSize();
  const [hover, setHover] = useState(null);
  const list = innings.map((inn, k) => ({ ...inn, __i: k })).filter((i) => i.overRuns?.length);
  const series = list.map((inn) => {
    const pts = [{ x: 0, y: 0 }];
    let sum = 0;
    const done = ballsOf(inn.total?.overs);
    inn.overRuns.forEach((r, o) => { sum += r; pts.push({ x: Math.min(o + 1, done / 6 || o + 1), y: sum }); });
    return { inn, pts, wk: inn.fow.map((w) => ({ x: ballsOf(w.overs) / 6, y: w.runs, w })) };
  });
  const n = Math.max(maxOvers || 5, ...list.map((i) => i.overRuns.length));
  const H = Math.max(200, boxH || 200); const pad = { l: 32, r: 72, t: 14, b: 24 };
  const iw = Math.max(0, W - pad.l - pad.r); const ih = H - pad.t - pad.b;
  const top = Math.max(target || 0, ...series.map((s) => s.pts[s.pts.length - 1].y));
  const max = niceMax(Math.max(10, top), 10);
  const X = (v) => pad.l + (v / n) * iw; const Y = (v) => pad.t + ih - (v / max) * ih;
  const line = (pts) => pts.map((p, k) => `${k ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  // end labels, nudged apart when they would overlap
  const ends = series.map((s, i) => ({ i, y: Y(s.pts[s.pts.length - 1].y), x: X(s.pts[s.pts.length - 1].x) }));
  if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 16) { const mid = (ends[0].y + ends[1].y) / 2; const [a, b] = ends[0].y <= ends[1].y ? [0, 1] : [1, 0]; ends[a].ly = mid - 8; ends[b].ly = mid + 8; }
  const yTicks = [0, max / 2, max];
  const tipRows = hover === null ? null : series.map((s, i) => { const p = s.pts[hover]; return { label: s.inn.short, color: colors[s.inn.__i], value: p ? `${p.y}/${s.inn.fow.filter((w) => ballsOf(w.overs) <= hover * 6).length}` : '-' }; });
  return (
    <VizCard title="Run race" sub={target ? `Chasing ${target}` : null}
      legend={series.length > 1 ? <Legend items={[...series.map((s) => ({ label: s.inn.short, color: colors[s.inn.__i] })), { label: 'Wicket', color: WICKET, dot: true }]} /> : <Legend items={[{ label: 'Wicket', color: WICKET, dot: true }]} />}
      table={<table className="sr-only"><caption>Total after each over</caption><thead><tr><th>Over</th>{series.map((s) => <th key={s.inn.key}>{s.inn.short}</th>)}</tr></thead><tbody>{Array.from({ length: n }, (_, o) => <tr key={o}><td>{o + 1}</td>{series.map((s) => <td key={s.inn.key}>{s.pts[o + 1]?.y ?? '-'}</td>)}</tr>)}</tbody></table>}>
      <div className="viz__plot viz__plot--fill" ref={ref}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const o = Math.round(((e.clientX - r.left - pad.l) / iw) * n); setHover(Math.max(0, Math.min(n, o))); }}
        onPointerLeave={() => setHover(null)}>
        {W > 0 && (
          <svg width={W} height={H} aria-hidden="true">
            {yTicks.map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={Y(t)} y2={Y(t)} stroke={t ? GRID : 'rgba(17, 26, 44, 0.24)'} /><text x={pad.l - 8} y={Y(t) + 4} textAnchor="end" className="viz__axis">{t}</text></g>)}
            {Array.from({ length: n + 1 }, (_, o) => (n <= 10 || o % 5 === 0) && <text key={o} x={X(o)} y={H - 6} textAnchor="middle" className="viz__axis">{o}</text>)}
            {target ? <g><line x1={pad.l} x2={W - pad.r} y1={Y(target)} y2={Y(target)} stroke={AXIS} strokeDasharray="3 4" /><text x={pad.l + 4} y={Y(target) - 6} className="viz__axis">Target {target}</text></g> : null}
            {hover !== null && <line x1={X(hover)} x2={X(hover)} y1={pad.t} y2={pad.t + ih} stroke="rgba(17, 26, 44, 0.39)" />}
            {series.map((s, i) => <path key={s.inn.key} d={line(s.pts)} fill="none" stroke={colors[s.inn.__i]} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />)}
            {series.map((s) => s.wk.map((p) => <circle className="g-pop" key={`${s.inn.key}${p.w.wicket}`} cx={X(p.x)} cy={Y(p.y)} r={4.5} fill={WICKET} stroke={SURFACE} strokeWidth={2} />))}
            {hover !== null && series.map((s, i) => s.pts[hover] && <circle key={i} cx={X(s.pts[hover].x)} cy={Y(s.pts[hover].y)} r={4} fill={colors[s.inn.__i]} stroke={SURFACE} strokeWidth={2} />)}
            {ends.map((e) => { const s = series[e.i]; const t = s.inn.total; return (
              <text key={e.i} x={e.x + 8} y={(e.ly ?? e.y) + 4} className="viz__end">{s.inn.short} <tspan className="viz__endv">{t ? `${t.runs}/${t.wickets}` : s.pts[s.pts.length - 1].y}</tspan></text>
            ); })}
          </svg>
        )}
        {hover !== null && tipRows && <Tip tip={{ x: Math.min(W - 150, Math.max(0, X(hover) - 70)), y: 0, title: hover ? `After ${hover} over${hover === 1 ? '' : 's'}` : 'Start', rows: tipRows }} />}
      </div>
    </VizCard>
  );
}

/* ---------------- Where the runs came from ---------------- */
const SRC = [{ id: 'bound', label: 'Fours and sixes', color: SERIES[0] }, { id: 'run', label: 'Running', color: SERIES[1] }, { id: 'ext', label: 'Extras', color: WICKET }];
export function runSources(inn) {
  const bound = inn.batting.reduce((a, b) => a + 4 * (b.fours || 0) + 6 * (b.sixes || 0), 0);
  const batRuns = inn.batting.reduce((a, b) => a + (b.runs || 0), 0);
  const ext = inn.extras?.total || 0;
  const total = inn.total?.runs ?? batRuns + ext;
  const run = Math.max(0, total - bound - ext);
  return { bound, run, ext, total };
}
export function RunSources({ innings }) {
  const rows = innings.map((inn) => ({ inn, s: runSources(inn) })).filter((r) => r.s.total > 0);
  const [tip, setTip] = useState(null);
  if (!rows.length) return null;
  return (
    <VizCard title="Where the runs came from" legend={<Legend items={SRC} />}
      table={<table className="sr-only"><caption>Run sources</caption><thead><tr><th>Team</th>{SRC.map((c) => <th key={c.id}>{c.label}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.inn.key}><td>{r.inn.short}</td><td>{r.s.bound}</td><td>{r.s.run}</td><td>{r.s.ext}</td></tr>)}</tbody></table>}>
      <div className="stackbars" onPointerLeave={() => setTip(null)}>
        {rows.map(({ inn, s }) => (
          <div key={inn.key} className="stackbar">
            <div className="stackbar__head"><b>{inn.short}</b><span className="num">{s.total} runs</span></div>
            <div className="stackbar__track">
              {SRC.map((c) => {
                const v = s[c.id];
                if (!v) return null;
                const pct = (v / s.total) * 100;
                return (
                  <span key={c.id} style={{ width: `${pct}%`, background: c.color }} onPointerEnter={() => setTip(`${inn.short}: ${c.label.toLowerCase()} ${v} (${Math.round(pct)}%)`)}>
                    {pct >= 14 && <b className="num">{Math.round(pct)}%</b>}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
        <p className="viz__note" aria-live="polite">{tip || 'Running includes everything off the bat that was not a four or six.'}</p>
      </div>
    </VizCard>
  );
}

/* ---------------- Top scorers in an innings ---------------- */
export function TopScorers({ inn, limit = 6 }) {
  const [hover, setHover] = useState(null);
  if (!inn) return null;
  const list = inn.batting.filter((b) => (b.runs ?? 0) > 0).sort((a, b) => b.runs - a.runs).slice(0, limit);
  if (!list.length) return null;
  const max = Math.max(...list.map((b) => b.runs));
  return (
    <VizCard title={`Top scorers, ${inn.short}`} sub="Bar length is runs; strike rate on the right">
      <ul className="hbars" onPointerLeave={() => setHover(null)}>
        {list.map((b) => {
          const sr = b.balls ? ((b.runs * 100) / b.balls).toFixed(0) : null;
          return (
            <li key={b.name} className={hover && hover !== b.name ? 'is-dim' : ''} onPointerEnter={() => setHover(b.name)}>
              <span className="hbars__name">{b.name}{b.atCrease ? ' *' : ''}</span>
              <span className="hbars__track"><span style={{ width: `${Math.max(3, (b.runs / max) * 100)}%` }} /></span>
              <span className="hbars__val num"><b>{b.runs}</b> <small>({b.balls ?? '-'})</small></span>
              <span className="hbars__sr num">{sr ? `SR ${sr}` : ''}</span>
            </li>
          );
        })}
      </ul>
    </VizCard>
  );
}

/* ---------------- Bowling: wickets and economy ---------------- */
export function BowlingFigures({ inn, limit = 5 }) {
  if (!inn) return null;
  const list = inn.bowling.filter((b) => ballsOf(b.overs) > 0).sort((a, b) => (b.wickets ?? 0) - (a.wickets ?? 0) || (a.economy ?? 99) - (b.economy ?? 99)).slice(0, limit);
  if (!list.length) return null;
  const maxEcon = Math.max(12, ...list.map((b) => Number(b.economy) || 0));
  return (
    <VizCard title={`Bowling to ${inn.short}`} sub="Dots are wickets; bar is runs per over">
      <ul className="hbars hbars--bowl">
        {list.map((b) => (
          <li key={b.name}>
            <span className="hbars__name">{b.name}</span>
            <span className="hbars__wk" aria-label={`${b.wickets ?? 0} wickets`}>{Array.from({ length: Math.min(b.wickets || 0, 6) }, (_, k) => <i key={k} />)}{!b.wickets && <small>-</small>}</span>
            <span className="hbars__track hbars__track--alt"><span style={{ width: `${Math.max(3, ((Number(b.economy) || 0) / maxEcon) * 100)}%` }} /></span>
            <span className="hbars__val num"><b>{b.economy !== null && b.economy !== undefined ? Number(b.economy).toFixed(1) : '-'}</b> <small>{b.wickets ?? 0}/{b.runs ?? 0}</small></span>
          </li>
        ))}
      </ul>
    </VizCard>
  );
}

/* ---------------- Points trend: running total over your recent scored calls ---------------- */
export function PointsTrend({ history }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const calls = [...history].reverse().filter((h) => h.status === 'scored');
  if (calls.length < 2) return null;
  let sum = 0;
  const pts = calls.map((h, i) => { sum += h.points || 0; return { i, y: sum, h }; });
  const H = 220; const pad = { l: 36, r: 16, t: 16, b: 26 };
  const iw = Math.max(0, W - pad.l - pad.r); const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(10, sum), 10);
  const X = (i) => pad.l + (i / (pts.length - 1)) * iw; const Y = (v) => pad.t + ih - (v / max) * ih;
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${X(p.i).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  const area = `${d}L${X(pts.length - 1)},${Y(0)}L${X(0)},${Y(0)}Z`;
  const hp = hover !== null ? pts[hover] : null;
  return (
    <VizCard title="Points over your recent calls" sub={`Running total across your last ${pts.length} scored predictions`}
      table={<table className="sr-only"><caption>Running points</caption><tbody>{pts.map((p) => <tr key={p.i}><td>Call {p.i + 1}</td><td>{p.y}</td></tr>)}</tbody></table>}>
      <div className="viz__plot" ref={ref} style={{ minHeight: H }}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left - pad.l) / iw) * (pts.length - 1))))); }}
        onPointerLeave={() => setHover(null)}>
        {W > 0 && (
          <svg width={W} height={H} aria-hidden="true">
            <defs><linearGradient id="pt-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={SERIES[0]} stopOpacity=".28" /><stop offset="1" stopColor={SERIES[0]} stopOpacity="0" /></linearGradient></defs>
            {[0, max / 2, max].map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={Y(t)} y2={Y(t)} stroke={t ? GRID : 'rgba(17, 26, 44, 0.24)'} /><text x={pad.l - 8} y={Y(t) + 4} textAnchor="end" className="viz__axis">{t}</text></g>)}
            <path d={area} fill="url(#pt-fill)" />
            <path d={d} fill="none" stroke={SERIES[0]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {hp && <><line x1={X(hp.i)} x2={X(hp.i)} y1={pad.t} y2={pad.t + ih} stroke="rgba(17, 26, 44, 0.39)" /><circle cx={X(hp.i)} cy={Y(hp.y)} r={5} fill={SERIES[0]} stroke={SURFACE} strokeWidth={2} /></>}
            <text x={pad.l} y={H - 6} className="viz__axis">Oldest</text>
            <text x={W - pad.r} y={H - 6} textAnchor="end" className="viz__axis">Latest</text>
          </svg>
        )}
        {hp && <Tip tip={{ x: Math.min(W - 160, Math.max(0, X(hp.i) - 75)), y: 0, title: `Over ${hp.h.over + 1}, match ${hp.h.cycle}`, rows: [{ label: `You said ${hp.h.bucket}`, value: `+${hp.h.points}` }, { label: 'Running total', value: hp.y }] }} />}
      </div>
    </VizCard>
  );
}

/* ---------------- Ring: how scored calls split ---------------- */
export function CallsRing({ exact, near, missed }) {
  const total = exact + near + missed;
  const [hover, setHover] = useState(null);
  if (!total) return null;
  const parts = [{ id: 'Exact', v: exact, color: SERIES[0] }, { id: 'One range off', v: near, color: SERIES[1] }, { id: 'Missed', v: missed, color: WICKET }].filter((p) => p.v > 0);
  const R = 70; const C = 2 * Math.PI * R; const gap = parts.length > 1 ? 4 : 0;
  let off = 0;
  const pct = Math.round((exact / total) * 100);
  return (
    <VizCard title="How your calls landed" sub={`${total} scored predictions`}>
      <div className="ring">
        <svg width="180" height="180" viewBox="0 0 180 180" aria-hidden="true">
          <circle cx="90" cy="90" r={R} fill="none" stroke="rgba(17, 26, 44, 0.09)" strokeWidth="16" />
          {parts.map((p) => {
            const len = (p.v / total) * C;
            const el = <circle key={p.id} cx="90" cy="90" r={R} fill="none" stroke={p.color} strokeWidth={hover === p.id ? 20 : 16} strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 90 90)" onPointerEnter={() => setHover(p.id)} onPointerLeave={() => setHover(null)} style={{ transition: 'stroke-width .12s' }} />;
            off += len;
            return el;
          })}
          <text x="90" y="88" textAnchor="middle" className="ring__big">{hover ? parts.find((p) => p.id === hover).v : `${pct}%`}</text>
          <text x="90" y="110" textAnchor="middle" className="viz__axis">{hover || 'exact'}</text>
        </svg>
        <ul className="ring__legend">
          {parts.map((p) => <li key={p.id}><i style={{ background: p.color }} aria-hidden="true" /><span>{p.id}</span><b className="num">{p.v}</b><small className="num">{Math.round((p.v / total) * 100)}%</small></li>)}
        </ul>
      </div>
    </VizCard>
  );
}


/* ---------------- Chase: runs needed vs balls left, rates, wickets in hand ---------------- */
export function ChaseCard({ v, colors = SERIES }) {
  if (!v || v.state !== 'live' || !v.target || !v.limitBalls || v.runs === null) return null;
  const need = Math.max(0, v.target - v.runs);
  const left = Math.max(0, v.limitBalls - v.balls);
  const done = Math.min(1, v.runs / v.target);
  const R = 62; const C = 2 * Math.PI * R;
  const wk = v.wickets ?? 0;
  const est = winEstimate(v);
  const maxRate = Math.max(12, (v.crr || 0) * 1.15, (v.rrr || 0) * 1.15);
  const bat = v.teams[v.batIdx];
  const batCol = colors[v.batIdx] || SERIES[0];
  const onTrack = v.rrr && v.crr !== null ? v.crr >= v.rrr : null;
  return (
    <VizCard title="Chase" sub={`${bat.short || bat.name} need ${need} from ${left}`}>
      <div className="chase">
        <svg width="150" height="150" viewBox="0 0 150 150" role="img" aria-label={`${v.runs} of ${v.target} scored, ${need} needed`}>
          <circle cx="75" cy="75" r={R} fill="none" stroke="rgba(17, 26, 44, .08)" strokeWidth="12" />
          <circle cx="75" cy="75" r={R} fill="none" stroke={batCol} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${C * done} ${C}`} transform="rotate(-90 75 75)" style={{ transition: 'stroke-dasharray .7s ease' }} />
          <text x="75" y="76" textAnchor="middle" className="ring__big">{need}</text>
          <text x="75" y="96" textAnchor="middle" className="viz__axis">to win</text>
        </svg>
        <div className="chase__side">
          <div className="rate"><span>Run rate</span><span className="rate__track"><span style={{ width: `${((v.crr || 0) / maxRate) * 100}%`, background: batCol }} /></span><b className="num">{(v.crr || 0).toFixed(2)}</b></div>
          {v.rrr ? <div className="rate"><span>Required</span><span className="rate__track"><span style={{ width: `${(v.rrr / maxRate) * 100}%`, background: 'transparent', boxShadow: `inset 0 0 0 2px ${batCol}` }} /></span><b className="num">{v.rrr.toFixed(2)}</b></div> : null}
          <div className="wk" aria-label={`${10 - wk} wickets in hand`}>
            <span>Wickets</span>
            <span className="wk__pips">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < 10 - wk ? 'is-on' : ''} style={i < 10 - wk ? { background: batCol } : undefined} />)}</span>
            <b className="num">{10 - wk}</b>
          </div>
          <div className="chase__foot">
            {onTrack !== null && <span className={`flag ${onTrack ? 'flag--ok' : 'flag--behind'}`}>{onTrack ? 'Ahead of the rate' : 'Behind the rate'}</span>}
            {est && <span className="flag" title={`Run-rate model, not AI: ${est.basis}`}>Win estimate {est.team.short || est.team.name} {est.pct}%</span>}
          </div>
        </div>
      </div>
    </VizCard>
  );
}

/* ---------------- First innings: projected total at different scoring rates ---------------- */
export function ProjectedScore({ v, colors = SERIES }) {
  if (!v || v.state !== 'live' || v.target || !v.limitBalls || v.runs === null) return null;
  const left = Math.max(0, v.limitBalls - v.balls);
  const cur = v.crr || 0;
  const rates = [...new Set([...(cur > 0 ? [Number(cur.toFixed(2))] : []), 6, 8, 10, 12])].sort((a, b) => a - b);
  const rows = rates.map((r) => ({ r, total: Math.round(v.runs + (r * left) / 6), isCur: r === Number(cur.toFixed(2)) }));
  const max = Math.max(...rows.map((x) => x.total));
  const bat = v.teams[v.batIdx];
  return (
    <VizCard title="Projected total" sub={`${bat.short || bat.name} ${v.runs} now, ${oversTxt(left)} ov left`}>
      <ul className="hbars" style={{ '--tc': colors[v.batIdx] }}>
        {rows.map((x) => (
          <li key={x.r} className={x.isCur ? 'is-cur' : ''}>
            <span className="hbars__name">{x.isCur ? `${x.r.toFixed(2)} (now)` : `${x.r} an over`}</span>
            <span className="hbars__track"><span style={{ width: `${(x.total / max) * 100}%` }} /></span>
            <span className="hbars__val num"><b>{x.total}</b></span>
          </li>
        ))}
      </ul>
    </VizCard>
  );
}
const oversTxt = (balls) => `${Math.floor(balls / 6)}${balls % 6 ? `.${balls % 6}` : ''}`;

/* ---------------- Both innings side by side ---------------- */
export function InningsCompare({ v }) {
  const rows = (v?.teams || []).map((t, i) => ({ t, i, s: t.score })).filter((x) => x.s && x.s.runs !== null && x.s.runs !== undefined);
  if (rows.length < 1) return null;
  const max = Math.max(v.target || 0, ...rows.map((x) => x.s.runs));
  return (
    <VizCard title="Innings so far" sub={v.target ? `Target ${v.target}` : 'Runs, wickets and run rate'}>
      <div className="icmp">
        {rows.map(({ t, i, s }) => {
          const b = ballsOf(s.overs);
          const rate = b ? ((s.runs * 6) / b).toFixed(2) : '-';
          return (
            <div key={t.name} className="icmp__row">
              <div className="icmp__head"><b>{t.short || t.name}</b><span className="num"><b>{s.runs}/{s.wickets ?? 0}</b> <small>({s.overs ?? 0} ov), RR {rate}</small></span></div>
              <div className="icmp__track">
                <span style={{ width: `${(s.runs / max) * 100}%`, background: SERIES[i] }} />
                {v.target && i === v.batIdx ? <i className="icmp__target" style={{ left: `${(v.target / max) * 100}%` }} title={`Target ${v.target}`} /> : null}
              </div>
            </div>
          );
        })}
      </div>
    </VizCard>
  );
}

/* ---------------- Partnerships (needs fall-of-wicket data) ---------------- */
export function Partnerships({ inn }) {
  if (!inn || !inn.fow) return null;
  const list = [];
  let prev = 0;
  inn.fow.forEach((f) => { list.push({ k: `w${f.wicket}`, label: `${f.wicket}${['st', 'nd', 'rd'][f.wicket - 1] || 'th'} wicket`, runs: f.runs - prev, out: f.batter }); prev = f.runs; });
  if (inn.partnership && inn.current) list.push({ k: 'now', label: 'Current', runs: inn.partnership.runs, balls: inn.partnership.balls, now: true });
  const shown = list.filter((x) => x.runs >= 0);
  if (shown.length < 2) return null;
  const max = Math.max(1, ...shown.map((x) => x.runs));
  return (
    <VizCard title={`Partnerships, ${inn.short}`} sub="Runs added for each wicket">
      <ul className="hbars">
        {shown.map((x) => (
          <li key={x.k} className={x.now ? 'is-cur' : ''}>
            <span className="hbars__name">{x.label}</span>
            <span className="hbars__track"><span style={{ width: `${Math.max(3, (x.runs / max) * 100)}%`, background: x.now ? SERIES[0] : SERIES[1] }} /></span>
            <span className="hbars__val num"><b>{x.runs}</b>{x.balls ? <small> ({x.balls})</small> : null}</span>
          </li>
        ))}
      </ul>
    </VizCard>
  );
}

/* ---------------- How the wickets fell ---------------- */
const HOW = [['Caught', /^c\s|caught/i], ['Bowled', /^b\s|bowled/i], ['LBW', /lbw/i], ['Run out', /run ?out/i], ['Stumped', /^st\s|stumped/i]];
export function Dismissals({ innings }) {
  const counts = new Map();
  for (const inn of innings) for (const b of inn.batting) {
    const how = String(b.how || '');
    if (!how || /not out|batting|did not bat|^$/i.test(how)) continue;
    const hit = HOW.find(([, re]) => re.test(how.trim()));
    const k = hit ? hit[0] : 'Other';
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r[1]));
  return (
    <VizCard title="How the wickets fell" sub={`${rows.reduce((a, r) => a + r[1], 0)} wickets, both sides`}>
      <ul className="hbars">
        {rows.map(([k, n]) => (
          <li key={k}>
            <span className="hbars__name">{k}</span>
            <span className="hbars__track"><span style={{ width: `${(n / max) * 100}%`, background: WICKET }} /></span>
            <span className="hbars__val num"><b>{n}</b></span>
          </li>
        ))}
      </ul>
    </VizCard>
  );
}


/* ---------------- One innings: batting side and bowling side together ---------------- */
function RoleChip({ role }) {
  return <span className={`rolechip rolechip--${role}`}><i aria-hidden="true" />{role === 'bat' ? 'Batting' : 'Bowling'}</span>;
}

export function InningsSides({ inn, batTeam, bowlTeam, batColor, bowlColor, limit = 5, label }) {
  if (!inn) return null;
  const bats = inn.batting.filter((b) => (b.runs ?? 0) > 0 || b.atCrease).sort((a, b) => (b.runs ?? 0) - (a.runs ?? 0)).slice(0, limit);
  const bowls = inn.bowling.filter((b) => ballsOf(b.overs) > 0).sort((a, b) => (b.wickets ?? 0) - (a.wickets ?? 0) || (a.economy ?? 99) - (b.economy ?? 99)).slice(0, limit);
  const maxRuns = Math.max(1, ...bats.map((b) => b.runs ?? 0));
  const maxEcon = Math.max(12, ...bowls.map((b) => Number(b.economy) || 0));
  const total = inn.total;
  return (
    <figure className="viz sides">
      <figcaption className="viz__head">
        <div><h3>{label || `${batTeam} innings`}</h3></div>
        {total && <b className="num sides__total">{total.runs}/{total.wickets} <small>({total.overs} ov)</small></b>}
      </figcaption>
      <div className="sides__cols">
        <section className="sides__col" style={{ '--tc': batColor }} aria-label={`${batTeam} batting`}>
          <header><RoleChip role="bat" /><b>{batTeam}</b><small>runs (balls)</small></header>
          <ul className="hbars">
            {bats.map((b) => {
              const sr = b.balls ? ((b.runs * 100) / b.balls).toFixed(0) : null;
              return (
                <li key={b.name}>
                  <span className="hbars__name">{b.name}{b.atCrease ? <i className="crease-dot" aria-label="at the crease" /> : null}</span>
                  <span className="hbars__track"><span style={{ width: `${Math.max(3, ((b.runs ?? 0) / maxRuns) * 100)}%` }} /></span>
                  <span className="hbars__val num"><b>{b.runs ?? 0}</b> <small>({b.balls ?? '-'})</small></span>
                  <span className="hbars__sr num">{sr ? `SR ${sr}` : ''}</span>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="sides__col sides__col--bowl" style={{ '--tc': bowlColor }} aria-label={`${bowlTeam} bowling`}>
          <header><RoleChip role="bowl" /><b>{bowlTeam}</b><small>econ, wkts/runs</small></header>
          <ul className="hbars hbars--bowl">
            {bowls.map((b) => (
              <li key={b.name}>
                <span className="hbars__name">{b.name}</span>
                <span className="hbars__wk" aria-label={`${b.wickets ?? 0} wickets`}>{Array.from({ length: Math.min(b.wickets || 0, 6) }, (_, k) => <i key={k} />)}{!b.wickets && <small>-</small>}</span>
                <span className="hbars__track"><span style={{ width: `${Math.max(3, ((Number(b.economy) || 0) / maxEcon) * 100)}%` }} /></span>
                <span className="hbars__val num"><b>{b.economy !== null && b.economy !== undefined ? Number(b.economy).toFixed(1) : '-'}</b> <small>{b.wickets ?? 0}/{b.runs ?? 0}</small></span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </figure>
  );
}

/** Run rate after each over for every innings, plus the rate the chasing side needs. */
export function RateRace({ innings, maxOvers, target, colors = SERIES }) {
  const lines = innings.map((inn, k) => {
    let cum = 0;
    // An unfinished last over counts by the balls bowled in it, so 25 off 1.3 overs reads 16.67.
    const balls = inn.total?.overs !== undefined ? ballsOf(inn.total.overs) : null;
    const runs = inn.overRuns || [];
    return { inn, k, pts: runs.map((r, o) => {
      cum += r;
      const b = o === runs.length - 1 && balls ? Math.min(balls, (o + 1) * 6) : (o + 1) * 6;
      return { o, v: b ? (cum * 6) / b : 0, cum, b };
    }) };
  }).filter((l) => l.pts.length);
  // CricketData.org sends no over-by-over runs, so real matches have nothing to draw here.
  if (!lines.length) return null;
  return <RateChart lines={lines} last={innings.length - 1} maxOvers={maxOvers} target={target} colors={colors} />;
}

function RateChart({ lines, last, maxOvers, target, colors }) {
  const [ref, W, boxH] = useSize();
  const [at, setAt] = useState(null);
  const chase = target && last > 0 && maxOvers ? lines.find((l) => l.k === last) : null;
  const main = chase || lines[lines.length - 1];
  const end = main.pts[main.pts.length - 1];
  const bowled = Math.max(...lines.map((l) => l.pts.length));
  // The first innings zooms to the overs bowled so far; a chase shows the full distance.
  const n = chase ? Math.max(maxOvers, bowled) : Math.min(Math.max(maxOvers || 0, bowled), Math.max(6, bowled + 1));
  const needs = chase ? chase.pts.filter((p) => p.b < maxOvers * 6).map((p) => ({ o: p.o, b: p.b, v: Math.max(0, ((target - p.cum) * 6) / (maxOvers * 6 - p.b)) })) : [];
  const req = chase ? [{ o: -1, b: 0, v: target / maxOvers }, ...needs] : [];
  const lastReq = req[req.length - 1];
  const running = !!(chase && main.inn.current && lastReq.o === end.o);
  const gap = running ? lastReq.v - end.v : null;

  const H = Math.max(210, boxH); const pad = { l: 26, r: 82, t: 12, b: 26 };
  const iw = Math.max(0, W - pad.l - pad.r); const ih = H - pad.t - pad.b;
  const vals = [...lines.flatMap((l) => l.pts.map((p) => p.v)), ...req.map((p) => p.v)];
  // A hopeless chase can need 40 an over. The scale stops at 24 so the other lines stay readable.
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 1) / 2) * 2);
  const hi = Math.max(lo + 6, Math.min(24, Math.ceil((Math.max(...vals) + 0.5) / 2) * 2));
  const step = hi - lo > 12 ? 4 : 2;
  const ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const X = (balls) => pad.l + (balls / 6 / n) * iw;
  const Y = (v) => pad.t + ih - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * ih;
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.b).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
  const every = n > 20 ? 10 : n > 10 ? 5 : 1;
  const overs = Array.from({ length: n }, (_, o) => o + 1).filter((o) => o === 1 || o % every === 0);

  // Names sit at the line ends instead of in a legend; close ones are pushed apart.
  const tags = lines.map((l) => { const p = l.pts[l.pts.length - 1]; return { key: l.inn.key, x: X(p.b), y: Y(p.v), name: l.inn.short, v: p.v }; });
  if (chase && req.length) tags.push({ key: 'req', x: X(lastReq.b), y: Y(lastReq.v), name: running ? 'Need' : 'Needed', v: running ? lastReq.v : null });
  tags.sort((p, q) => p.y - q.y);
  tags.forEach((t, i) => { tags.slice(0, i).forEach((u) => { if (Math.abs(u.x - t.x) < 84 && t.y - u.y < 17) t.y = u.y + 17; }); });
  const spill = Math.max(0, ...tags.map((t) => t.y - (pad.t + ih - 4)));
  if (spill) tags.forEach((t) => { t.y -= spill; });

  const who = main.inn.short;
  const title = running
    ? Math.abs(gap) < 0.05 ? `${who} are level with the required rate` : `${who} are ${Math.abs(gap).toFixed(2)} an over ${gap > 0 ? 'behind' : 'ahead of'} the required rate`
    : chase ? 'Run rate through the match' : `${who} ${main.inn.current ? 'are scoring' : 'scored'} ${end.v.toFixed(2)} an over`;
  const both = chase ? main.pts.filter((p) => needs.some((r) => r.o === p.o)) : [];
  const tip = at === null ? null : {
    x: Math.min(W - 160, Math.max(0, X((at + 1) * 6) + 12)), y: 0, title: `After over ${at + 1}`,
    rows: [...lines.filter((l) => l.pts[at]).map((l) => ({ label: l.inn.short, color: colors[l.k], value: l.pts[at].v.toFixed(2) })),
      ...needs.filter((p) => p.o === at).map((p) => ({ label: 'Needed', color: AXIS, value: p.v.toFixed(2) }))],
  };
  return (
    <figure className="viz viz--rate">
      <figcaption className="viz__head"><div><h3>{title}</h3><p>{chase ? `Run rate after each over. The dashed line is the rate ${who} needed.` : 'Run rate after each over'}</p></div></figcaption>
      <div className="viz__plot" ref={ref} onPointerLeave={() => setAt(null)}>
        {W > 0 && (
          <svg width={W} height={H} aria-hidden="true">
            {ticks.map((t) => <g key={t}><line x1={pad.l} x2={pad.l + iw} y1={Y(t)} y2={Y(t)} stroke="#E8ECF1" /><text x={0} y={Y(t) + 4} className="viz__axis">{t}</text></g>)}
            {overs.map((o) => <text key={o} x={X(o * 6)} y={H - 4} textAnchor="middle" className="viz__axis">{o === 1 ? 'Over 1' : o}</text>)}
            {both.length > 1 && <path d={`${path(both)}${[...needs].reverse().map((p) => `L${X(p.b).toFixed(1)},${Y(p.v).toFixed(1)}`).join('')}Z`} fill={colors[main.k]} opacity={0.1} />}
            {req.length > 1 && <path d={path(req)} fill="none" stroke="#43506A" strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />}
            {lines.map((l) => <path key={l.inn.key} d={path(l.pts)} fill="none" stroke={colors[l.k]} strokeWidth={l === main ? 3 : 2} opacity={l === main ? 1 : 0.55} strokeLinejoin="round" strokeLinecap="round" />)}
            {at !== null && tip.rows.length > 0 && <line x1={X((at + 1) * 6)} x2={X((at + 1) * 6)} y1={pad.t} y2={pad.t + ih} stroke="#B9C2CF" />}
            {lines.map((l) => { const p = l.pts[at !== null && l.pts[at] ? at : l.pts.length - 1]; return <circle key={l.inn.key} cx={X(p.b)} cy={Y(p.v)} r={l === main ? 6 : 5} fill={colors[l.k]} stroke="#fff" strokeWidth={2} />; })}
            {tags.map((t) => <text key={t.key} x={t.x + 11} y={t.y + 5} className="viz__tag">{t.name}{t.v !== null && <tspan dx={5}>{t.v.toFixed(2)}</tspan>}</text>)}
            {Array.from({ length: n }, (_, o) => <rect key={o} x={X(o * 6 + 3)} y={pad.t} width={iw / n} height={ih} fill="transparent" onPointerEnter={() => setAt(o)} />)}
          </svg>
        )}
        <Tip tip={tip?.rows.length ? tip : null} />
      </div>
      <table className="sr-only"><caption>Run rate by over</caption><thead><tr><th>Over</th>{lines.map((l) => <th key={l.inn.key}>{l.inn.short}</th>)}{chase && <th>Needed</th>}</tr></thead><tbody>{Array.from({ length: bowled }, (_, o) => <tr key={o}><td>{o + 1}</td>{lines.map((l) => <td key={l.inn.key}>{l.pts[o] ? l.pts[o].v.toFixed(2) : '-'}</td>)}{chase && <td>{needs.find((p) => p.o === o)?.v.toFixed(2) ?? '-'}</td>}</tr>)}</tbody></table>
    </figure>
  );
}

/** Runs and wickets in the opening, middle and closing overs, side by side for each innings. */
export function Phases({ innings, maxOvers, colors = SERIES }) {
  const n = maxOvers || Math.max(5, ...innings.map((i) => i.overRuns?.length || 0));
  const pp = Math.max(1, Math.round(n * 0.3)); const end = Math.max(1, Math.round(n * 0.3));
  const phases = [['Opening', 0, pp], ['Middle', pp, n - end], ['Closing', n - end, n]].filter(([, a, b]) => b > a);
  const rows = phases.map(([name, a, b]) => ({
    name, label: b - a === 1 ? `Over ${a + 1}` : `Overs ${a + 1}-${b}`,
    sides: innings.map((inn, k) => {
      const played = (inn.overRuns || []).slice(a, b);
      return { k, inn, runs: played.reduce((s, r) => s + r, 0), wk: inn.fow.filter((w) => { const o = wicketOver(w); return o >= a && o < b; }).length, played: played.length };
    }),
  }));
  const max = Math.max(1, ...rows.flatMap((r) => r.sides.map((s) => s.runs)));
  return (
    <VizCard title="Runs by phase" sub="Opening, middle and closing overs, with wickets lost"
      legend={<Legend items={innings.map((inn, k) => ({ label: inn.short, color: colors[k] }))} />}
      table={<table className="sr-only"><caption>Runs by phase</caption><thead><tr><th>Phase</th>{innings.map((i) => <th key={i.key}>{i.short}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td>{r.sides.map((s) => <td key={s.k}>{s.played ? `${s.runs}/${s.wk}` : '-'}</td>)}</tr>)}</tbody></table>}>
      <div className="phases" aria-hidden="true">
        {rows.map((r) => (
          <div className="phases__row" key={r.name}>
            <div className="phases__lab"><b>{r.name}</b><span>{r.label}</span></div>
            <div className="phases__bars">
              {r.sides.map((s) => (
                <div className="phases__bar" key={s.k}>
                  <span className="phases__track"><i style={{ width: s.played ? `${Math.max(2, (s.runs / max) * 100)}%` : 0, background: colors[s.k] }} /></span>
                  <b className="num">{s.played ? `${s.runs}/${s.wk}` : 'to come'}</b>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </VizCard>
  );
}
