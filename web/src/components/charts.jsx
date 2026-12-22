// Match charts drawn in plain SVG from the scorecard data only. Nothing is estimated or filled in.
// Series colours (validated for colour-blind separation and contrast on the burgundy surface):
// 1st innings gold, 2nd innings teal, wickets rose.
import { useEffect, useRef, useState } from 'react';

export const SERIES = ['#C3923E', '#3FA9C4'];
export const WICKET = '#E0607A';
const SURFACE = '#1E0A12';
const GRID = 'rgba(232,196,119,.10)';
const AXIS = '#9C8F8E';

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
export function Manhattan({ innings, maxOvers }) {
  const [ref, W] = useWidth();
  const [tip, setTip] = useState(null);
  const list = innings.filter((i) => i.overRuns?.length);
  if (!list.length) return null;
  const n = Math.max(maxOvers || 0, ...list.map((i) => i.overRuns.length));
  const H = 180; const pad = { l: 28, r: 8, t: 14, b: 24 };
  const iw = Math.max(0, W - pad.l - pad.r); const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(6, ...list.flatMap((i) => i.overRuns)), 4);
  const y = (v) => pad.t + ih - (v / max) * ih;
  const gw = iw / n; const inner = Math.min(gw * 0.7, 26 * list.length + 2 * (list.length - 1)); const bw = (inner - 2 * (list.length - 1)) / list.length;
  const ticks = [0, max / 2, max];
  return (
    <VizCard title="Runs per over" sub="Dots mark the overs where wickets fell"
      legend={<Legend items={[...list.map((inn, i) => ({ label: inn.short, color: SERIES[i] })), { label: 'Wicket', color: WICKET, dot: true }]} />}
      table={<table className="sr-only"><caption>Runs per over</caption><thead><tr><th>Over</th>{list.map((i) => <th key={i.key}>{i.short}</th>)}</tr></thead><tbody>{Array.from({ length: n }, (_, o) => <tr key={o}><td>{o + 1}</td>{list.map((i) => <td key={i.key}>{i.overRuns[o] ?? '-'}</td>)}</tr>)}</tbody></table>}>
      <div className="viz__plot" ref={ref} onPointerLeave={() => setTip(null)}>
        {W > 0 && (
          <svg width={W} height={H} aria-hidden="true">
            {ticks.map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t ? GRID : 'rgba(232,196,119,.22)'} /><text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="viz__axis">{t}</text></g>)}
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
                        <path d={barPath(x, y(v), bw, Math.max(v ? 2 : 0, y(0) - y(v)))} fill={SERIES[i]} opacity={tip && tip.o !== o ? 0.45 : 1} />
                        {Array.from({ length: wk }, (_, k) => <circle key={k} cx={x + bw / 2} cy={y(v) - 8 - k * 11} r={4.5} fill={WICKET} stroke={SURFACE} strokeWidth={2} />)}
                      </g>
                    );
                  })}
                  <text x={pad.l + o * gw + gw / 2} y={H - 6} textAnchor="middle" className="viz__axis">{o + 1}</text>
                  <rect x={pad.l + o * gw} y={pad.t} width={gw} height={ih} fill="transparent"
                    onPointerEnter={() => setTip({ o, x: Math.min(W - 150, Math.max(0, pad.l + o * gw + gw / 2 - 70)), y: 0, title: `Over ${o + 1}`, rows: list.map((inn, i) => ({ label: inn.short, color: SERIES[i], value: inn.overRuns[o] === undefined ? '-' : `${inn.overRuns[o]} run${inn.overRuns[o] === 1 ? '' : 's'}${inn.fow.some((w) => wicketOver(w) === o) ? `, ${inn.fow.filter((w) => wicketOver(w) === o).length} wkt` : ''}` })) })} />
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
export function Worm({ innings, maxOvers, target }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const list = innings.filter((i) => i.overRuns?.length);
  if (!list.length) return null;
  const series = list.map((inn) => {
    const pts = [{ x: 0, y: 0 }];
    let sum = 0;
    const done = ballsOf(inn.total?.overs);
    inn.overRuns.forEach((r, o) => { sum += r; pts.push({ x: Math.min(o + 1, done / 6 || o + 1), y: sum }); });
    return { inn, pts, wk: inn.fow.map((w) => ({ x: ballsOf(w.overs) / 6, y: w.runs, w })) };
  });
  const n = Math.max(maxOvers || 0, ...list.map((i) => i.overRuns.length));
  const H = 180; const pad = { l: 32, r: 72, t: 14, b: 24 };
  const iw = Math.max(0, W - pad.l - pad.r); const ih = H - pad.t - pad.b;
  const top = Math.max(target || 0, ...series.map((s) => s.pts[s.pts.length - 1].y));
  const max = niceMax(Math.max(10, top), 10);
  const X = (v) => pad.l + (v / n) * iw; const Y = (v) => pad.t + ih - (v / max) * ih;
  const line = (pts) => pts.map((p, k) => `${k ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  // end labels, nudged apart when they would overlap
  const ends = series.map((s, i) => ({ i, y: Y(s.pts[s.pts.length - 1].y), x: X(s.pts[s.pts.length - 1].x) }));
  if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 16) { const mid = (ends[0].y + ends[1].y) / 2; const [a, b] = ends[0].y <= ends[1].y ? [0, 1] : [1, 0]; ends[a].ly = mid - 8; ends[b].ly = mid + 8; }
  const yTicks = [0, max / 2, max];
  const tipRows = hover === null ? null : series.map((s, i) => { const p = s.pts[hover]; return { label: s.inn.short, color: SERIES[i], value: p ? `${p.y}/${s.inn.fow.filter((w) => ballsOf(w.overs) <= hover * 6).length}` : '-' }; });
  return (
    <VizCard title="Run race" sub={target ? `Chasing ${target}` : 'Total runs after each over'}
      legend={series.length > 1 ? <Legend items={[...series.map((s, i) => ({ label: s.inn.short, color: SERIES[i] })), { label: 'Wicket', color: WICKET, dot: true }]} /> : <Legend items={[{ label: 'Wicket', color: WICKET, dot: true }]} />}
      table={<table className="sr-only"><caption>Total after each over</caption><thead><tr><th>Over</th>{series.map((s) => <th key={s.inn.key}>{s.inn.short}</th>)}</tr></thead><tbody>{Array.from({ length: n }, (_, o) => <tr key={o}><td>{o + 1}</td>{series.map((s) => <td key={s.inn.key}>{s.pts[o + 1]?.y ?? '-'}</td>)}</tr>)}</tbody></table>}>
      <div className="viz__plot" ref={ref}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const o = Math.round(((e.clientX - r.left - pad.l) / iw) * n); setHover(Math.max(0, Math.min(n, o))); }}
        onPointerLeave={() => setHover(null)}>
        {W > 0 && (
          <svg width={W} height={H} aria-hidden="true">
            {yTicks.map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={Y(t)} y2={Y(t)} stroke={t ? GRID : 'rgba(232,196,119,.22)'} /><text x={pad.l - 8} y={Y(t) + 4} textAnchor="end" className="viz__axis">{t}</text></g>)}
            {Array.from({ length: n + 1 }, (_, o) => (n <= 10 || o % 5 === 0) && <text key={o} x={X(o)} y={H - 6} textAnchor="middle" className="viz__axis">{o}</text>)}
            {target ? <g><line x1={pad.l} x2={W - pad.r} y1={Y(target)} y2={Y(target)} stroke={AXIS} strokeDasharray="3 4" /><text x={pad.l + 4} y={Y(target) - 6} className="viz__axis">Target {target}</text></g> : null}
            {hover !== null && <line x1={X(hover)} x2={X(hover)} y1={pad.t} y2={pad.t + ih} stroke="rgba(246,243,238,.35)" />}
            {series.map((s, i) => <path key={s.inn.key} d={line(s.pts)} fill="none" stroke={SERIES[i]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
            {series.map((s) => s.wk.map((p) => <circle key={`${s.inn.key}${p.w.wicket}`} cx={X(p.x)} cy={Y(p.y)} r={4.5} fill={WICKET} stroke={SURFACE} strokeWidth={2} />))}
            {hover !== null && series.map((s, i) => s.pts[hover] && <circle key={i} cx={X(s.pts[hover].x)} cy={Y(s.pts[hover].y)} r={4} fill={SERIES[i]} stroke={SURFACE} strokeWidth={2} />)}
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
            {[0, max / 2, max].map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={Y(t)} y2={Y(t)} stroke={t ? GRID : 'rgba(232,196,119,.22)'} /><text x={pad.l - 8} y={Y(t) + 4} textAnchor="end" className="viz__axis">{t}</text></g>)}
            <path d={area} fill="url(#pt-fill)" />
            <path d={d} fill="none" stroke={SERIES[0]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {hp && <><line x1={X(hp.i)} x2={X(hp.i)} y1={pad.t} y2={pad.t + ih} stroke="rgba(246,243,238,.35)" /><circle cx={X(hp.i)} cy={Y(hp.y)} r={5} fill={SERIES[0]} stroke={SURFACE} strokeWidth={2} /></>}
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
          <circle cx="90" cy="90" r={R} fill="none" stroke="rgba(232,196,119,.08)" strokeWidth="16" />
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
