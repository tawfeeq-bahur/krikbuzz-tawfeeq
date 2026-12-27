// Ground charts drawn from lib/shots.js: where each shot went and where each ball pitched.
// Simulated, like the 3D view, and labelled that way.
import { lazy, Suspense, useMemo, useState } from 'react';
import { shotFor, landing, ZONES, LENGTHS, LINES } from '../lib/shots.js';
import { VizCard } from './charts.jsx';

// Three.js loads only when the Ground tab opens.
const ShotStage = lazy(() => import('./ShotStage.jsx'));

// Read against green grass and a tan pitch: white singles, yellow twos, blue fours, orange sixes.
const COL = { 1: '#FFFFFF', 2: '#FACC15', 3: '#FACC15', 4: '#38BDF8', 6: '#F97316', W: '#E11D48', 0: '#C3CCD8' };
const colorOf = (b) => (b.isWicket ? COL.W : COL[b.runs] || COL[1]);
const legal = (b) => b.extraType !== 'wide';

function Filters({ value, onChange, options, label }) {
  return (
    <div className="gf" role="group" aria-label={label}>
      {options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  );
}
function Key() {
  return (
    <ul className="legend">
      {[['1 run', COL[1]], ['2 or 3', COL[2]], ['Four', COL[4]], ['Six', COL[6]], ['Wicket', COL.W]].map(([l, c]) => (
        <li key={l}><span className="legend__key legend__key--dot legend__key--ring" style={{ background: c }} aria-hidden="true" />{l}</li>
      ))}
    </ul>
  );
}

/** Wagon wheel: every scoring shot from the batter, coloured by runs. */
export function WagonWheel({ balls, title = 'Wagon wheel' }) {
  const [tip, setTip] = useState(null);
  const shots = balls.filter((b) => legal(b) && (b.runs > 0 || b.wicketKind === 'caught')).map((b) => ({ b, s: shotFor(b) })).filter((x) => x.s.angle !== null);
  const R = 150; const S = 340; const c = S / 2; const k = R / 78;
  // drawn from above with the bowler at the top: a right-hander's off side is on the right
  const bx = c; const by = c + 10; // the batter, just below the middle of the pitch
  const pt = (s) => { const p = landing(s.angle, Math.min(s.dist, 74), s.hand); return [bx + p.x * k, by - p.y * k]; };
  return (
    <VizCard title={title} sub="Every scoring shot and catch, simulated from each ball's result" legend={<Key />}
      table={<table className="sr-only"><caption>{title}</caption><thead><tr><th>Ball</th><th>Batter</th><th>Runs</th><th>Area</th></tr></thead><tbody>{shots.map(({ b, s }) => <tr key={b.seq}><td>{b.label}</td><td>{b.batter}</td><td>{b.isWicket ? 'Caught' : b.runs}</td><td>{s.zone.name}</td></tr>)}</tbody></table>}>
      <div className="gw" onPointerLeave={() => setTip(null)}>
        <svg viewBox={`0 0 ${S} ${S + 16}`} width="100%" aria-hidden="true">
          <defs>
            <pattern id="ww-mow" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(0)"><rect width="34" height="17" fill="#3F8F3A" /><rect y="17" width="34" height="17" fill="#378232" /></pattern>
            <clipPath id="ww-clip"><circle cx={c} cy={c} r={R} /></clipPath>
          </defs>
          <circle cx={c} cy={c} r={R + 6} fill="#2E6B2A" />
          <rect x={0} y={0} width={S} height={S} fill="url(#ww-mow)" clipPath="url(#ww-clip)" />
          <circle cx={c} cy={c} r={R} fill="none" stroke="#F8FAFC" strokeWidth={2.5} />
          <circle cx={c} cy={c} r={R * 0.42} fill="none" stroke="rgba(255,255,255,.55)" strokeDasharray="3 4" />
          {ZONES.filter((z) => z.id !== 'straight').map((z) => { const a = (z.from * Math.PI) / 180; return <line key={z.id} x1={c} y1={c} x2={c + Math.sin(a) * R} y2={c - Math.cos(a) * R} stroke="rgba(255,255,255,.16)" />; })}
          <rect x={c - 5} y={c - 30} width={10} height={60} rx={2} fill="#D9C08A" stroke="#C4A86C" />
          <text x={c + R * 0.7} y={S + 12} className="gw__side" textAnchor="middle">Off side</text>
          <text x={c - R * 0.7} y={S + 12} className="gw__side" textAnchor="middle">Leg side</text>
          {shots.map(({ b, s }) => {
            const [x, y] = pt(s);
            return (
              <g key={b.seq} onPointerEnter={() => setTip({ x, y, b, s })}>
                <line className="g-draw" pathLength={1} x1={bx} y1={by} x2={x} y2={y} stroke={colorOf(b)} strokeWidth={b.runs >= 4 || b.isWicket ? 2.4 : 1.6} opacity={tip && tip.b.seq !== b.seq ? 0.25 : 0.95} />
                <circle className="g-pop" cx={x} cy={y} r={b.isWicket ? 4.5 : 3.4} fill={colorOf(b)} stroke="#1B4D1A" strokeWidth={1.2} />
                <line x1={bx} y1={by} x2={x} y2={y} stroke="transparent" strokeWidth={10} />
              </g>
            );
          })}
        </svg>
        {tip && (
          <div className="viz__tip" style={{ left: `${(tip.x / S) * 100}%`, top: `${(tip.y / (S + 16)) * 100}%` }} role="status">
            <b>{tip.b.label} {tip.b.batter}</b>
            <span>{tip.b.isWicket ? `Caught, ${tip.b.bowler}` : `${tip.b.runs} run${tip.b.runs === 1 ? '' : 's'}`}<b className="num">{tip.s.zone.name}</b></span>
          </div>
        )}
        {!shots.length && <p className="gw__empty">No scoring shots yet.</p>}
      </div>
    </VizCard>
  );
}

/** Runs in each fielding area, highest first. */
export function runsByArea(balls) {
  const m = new Map(ZONES.map((z) => [z.id, { z, runs: 0, fours: 0, sixes: 0 }]));
  for (const b of balls) {
    if (!legal(b) || !b.runs) continue;
    const s = shotFor(b); if (!s.zone) continue;
    const r = m.get(s.zone.id); r.runs += b.runs; if (b.runs === 4) r.fours += 1; if (b.runs === 6) r.sixes += 1;
  }
  return [...m.values()].sort((a, b) => b.runs - a.runs);
}
const count = (n, one, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : null);

/** The same areas as the stands beside it. Pointing at a row lights its stand. */
function AreaList({ rows, color, zone, onZone }) {
  const total = rows.reduce((s, r) => s + r.runs, 0);
  const max = Math.max(1, rows[0].runs);
  return (
    <div className="ar">
      <h3>Runs by area</h3>
      <ol onPointerLeave={() => onZone(null)}>
        {rows.map((r) => (
          <li key={r.z.id} className={zone === r.z.id ? 'is-on' : ''} onPointerEnter={() => onZone(r.z.id)}>
            <b>{r.z.name}</b>
            <span>{[count(r.fours, 'four'), count(r.sixes, 'six', 'sixes')].filter(Boolean).join(', ')}</span>
            <em className="num">{total ? Math.round((r.runs / total) * 100) : 0}%</em>
            <strong className="num">{r.runs}</strong>
            <i style={{ transform: `scaleX(${r.runs / max})`, background: color }} aria-hidden="true" />
          </li>
        ))}
      </ol>
    </div>
  );
}

const ROWS = [...LINES].reverse(); // outside off at the top, as the bowler's end sits on the left
const COLS = [...LENGTHS].reverse();
const mark = (b) => (b.isWicket ? 'w' : b.runs >= 4 ? 'b' : b.runs ? 'r' : 'd');

/** Pitch map on its side: bowler on the left, batter on the right. */
export function PitchMap({ pts, cell, title }) {
  const [tip, setTip] = useState(null);
  const W = 640; const H = 330; const top = 30; const mid = top + 150; const across = 108;
  const X = (m) => W - 30 - m * ((W - 34) / 11);
  // Left-handers are mirrored so the off side is always at the top.
  const spots = pts.map(({ b, s }) => ({ b, s, m: mark(b), x: X(s.lengthM), y: mid - s.lineM * across }));
  spots.sort((p, q) => 'drbw'.indexOf(p.m) - 'drbw'.indexOf(q.m));
  return (
    <figure className="viz viz--pitch">
      <figcaption className="viz__head"><div><h3>{title}</h3><p>Where each ball landed. Bowler on the left, batter on the right.</p></div></figcaption>
      <div className="pm2" onPointerLeave={() => setTip(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${pts.length} balls by where they pitched. The grid beside this has the counts.`}>
          <rect x={0} y={top} width={W} height={H - top} rx={10} fill="#E9D9B4" />
          {COLS.map((l, i) => (
            <g key={l.id}>
              {i % 2 === 0 && <rect x={X(l.to)} y={top} width={X(l.from) - X(l.to)} height={H - top} rx={i ? 0 : 10} fill="#E0CD9F" />}
              <text x={(X(l.to) + X(l.from)) / 2} y={18} textAnchor="middle" className="pm2__len">{l.name}</text>
            </g>
          ))}
          <rect x={X(11)} y={mid - 0.13 * across} width={X(0) - X(11)} height={0.26 * across} fill="#fff" opacity={0.28} />
          <line x1={X(1.22)} x2={X(1.22)} y1={top + 8} y2={H - 8} stroke="#fff" strokeWidth={3} />
          {[-0.13, 0, 0.13].map((y) => <circle key={y} cx={X(0) + 8} cy={mid + y * across} r={4.5} fill="#111A2C" />)}
          <text x={10} y={top + 20} className="pm2__side">Off side</text><text x={10} y={H - 10} className="pm2__side">Leg side</text>
          {spots.map(({ b, s, m, x, y }) => (
            <circle key={b.seq} className={`pm2__b pm2__b--${m}`} cx={x} cy={y} r={m === 'd' ? 5 : m === 'r' ? 6 : 8} opacity={cell && cell !== `${s.length}|${s.line}` ? 0.12 : 1}
              onPointerEnter={() => setTip({ x, y, b, s })} />
          ))}
        </svg>
        {tip && (
          <div className="viz__tip" style={{ left: `${Math.min(68, (tip.x / W) * 100)}%`, top: `${(tip.y / H) * 100}%` }} role="status">
            <b>{tip.b.label} {tip.b.bowler}</b>
            <span>{tip.b.isWicket ? 'Wicket' : count(tip.b.runs, 'run') || 'No run'}, {tip.s.speed} km/h</span>
          </div>
        )}
      </div>
      <ul className="pm2__key">{[['d', 'No run'], ['r', '1 to 3'], ['b', 'Four or six'], ['w', 'Wicket']].map(([k, l]) => <li key={k}><i className={`pm2__k--${k}`} aria-hidden="true" />{l}</li>)}</ul>
    </figure>
  );
}

/** Line and length grid, in the same order as the pitch map. */
export function LengthGrid({ pts, cell, onCell }) {
  const cells = useMemo(() => {
    const m = {};
    for (const { b, s } of pts) {
      const k = `${s.length}|${s.line}`;
      m[k] ||= { n: 0, runs: 0, w: 0 }; m[k].n += 1; m[k].runs += b.totalRuns ?? b.runs; if (b.isWicket) m[k].w += 1;
    }
    return m;
  }, [pts]);
  const max = Math.max(1, ...Object.values(cells).map((c) => c.n));
  return (
    <figure className="viz viz--grid">
      <figcaption className="viz__head"><div><h3>Line and length</h3><p>Balls in each spot. Point at one to find it on the pitch.</p></div></figcaption>
      <table className="lg2" onPointerLeave={() => onCell(null)}>
        <thead><tr><td />{COLS.map((l) => <th key={l.id} scope="col">{l.name}</th>)}</tr></thead>
        <tbody>
          {ROWS.map((ln) => (
            <tr key={ln.id}>
              <th scope="row">{ln.name}</th>
              {COLS.map((l) => {
                const k = `${l.id}|${ln.id}`; const c = cells[k]; const f = c ? c.n / max : 0;
                return (
                  <td key={l.id} className={`${f > 0.55 ? 'is-dark' : ''} ${cell === k ? 'is-on' : ''}`} style={{ '--f': `${Math.round(f * 88 + (c ? 8 : 0))}%` }} onPointerEnter={() => onCell(c ? k : null)}>
                    {c ? <><b className="num">{c.n}</b><small className="num">{c.runs} run{c.runs === 1 ? '' : 's'}</small>{c.w > 0 && <em className="num">{c.w} wkt{c.w > 1 ? 's' : ''}</em>}</> : <span className="sr-only">None</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Filters by innings and batter or bowler, the 3D ground with its areas, then where the balls pitched. */
export function GroundTab({ balls, innings, cols = [] }) {
  const inns = [...new Set(balls.map((b) => b.innings))];
  const [inn, setInn] = useState(null);
  const curInn = inn ?? inns[inns.length - 1] ?? 1;
  const mine = balls.filter((b) => b.innings === curInn);
  const batters = [...new Set(mine.map((b) => b.batter))];
  const bowlers = [...new Set(mine.map((b) => b.bowler))];
  const [who, setWho] = useState('all');
  const [bw, setBw] = useState('all');
  const last = mine[mine.length - 1]?.seq;
  const color = cols[curInn - 1] || '#1F55D6';
  const [zone, setZone] = useState(null);
  const [cell, setCell] = useState(null);
  const { shots, rows } = useMemo(() => {
    const bat = who === 'all' ? mine : mine.filter((b) => b.batter === who);
    return { shots: bat.filter((b) => legal(b) && (b.runs > 0 || b.wicketKind === 'caught')).map((b) => ({ b, s: shotFor(b) })).filter((x) => x.s.angle !== null), rows: runsByArea(bat) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curInn, who, last, mine.length]);
  const pts = useMemo(() => (bw === 'all' ? mine : mine.filter((b) => b.bowler === bw)).filter(legal).map((b) => ({ b, s: shotFor(b) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [curInn, bw, last, mine.length]);
  const name = (n) => innings[n - 1]?.short || `Innings ${n}`;
  return (
    <div className="gtab">
      <div className="gtab__bar">
        <Filters label="Innings" value={curInn} onChange={(n) => { setInn(n); setWho('all'); setBw('all'); }} options={inns.map((n) => ({ id: n, label: `${name(n)} batting` }))} />
        <label className="gsel">Batter
          <select value={who} onChange={(e) => setWho(e.target.value)}><option value="all">All batters</option>{batters.map((b) => <option key={b}>{b}</option>)}</select>
        </label>
        <label className="gsel">Bowler
          <select value={bw} onChange={(e) => setBw(e.target.value)}><option value="all">All bowlers</option>{bowlers.map((b) => <option key={b}>{b}</option>)}</select>
        </label>
        <span className="gtab__note">Ball paths are simulated from each result. Left-handers are mirrored.</span>
      </div>
      <section className="gst" aria-label="Where the runs came from">
        <div className="gst__main">
          <header><h3>{who === 'all' ? `Where ${name(curInn)} scored` : `Where ${who} scored`}</h3><p>The higher the stand, the more runs went that way. Drag to turn the ground.</p></header>
          <Suspense fallback={<div className="st3__stage st3__wait"><p>Loading the ground</p></div>}>
            <ShotStage shots={shots} rows={rows} color={color} zone={zone} onZone={setZone} scope={`${curInn}|${who}`} fallback={<WagonWheel balls={shots.map((x) => x.b)} />} />
          </Suspense>
        </div>
        <AreaList rows={rows} color={color} zone={zone} onZone={setZone} />
      </section>
      <div className="vizgrid vizgrid--2">
        <PitchMap pts={pts} cell={cell} title={bw === 'all' ? 'Pitch map' : `Pitch map, ${bw}`} />
        <LengthGrid pts={pts} cell={cell} onCell={setCell} />
      </div>
    </div>
  );
}

/** The live tab's ground: every scoring shot of this innings, the newest one flying as it happens. */
export function LiveGround({ balls, innings, cols = [] }) {
  const curInn = balls.length ? balls[balls.length - 1].innings : 1;
  const mine = balls.filter((b) => b.innings === curInn);
  const last = mine[mine.length - 1];
  const color = cols[curInn - 1] || '#1F55D6';
  const { shots, rows } = useMemo(() => ({
    shots: mine.filter((b) => legal(b) && (b.runs > 0 || b.wicketKind === 'caught')).map((b) => ({ b, s: shotFor(b) })).filter((x) => x.s.angle !== null),
    rows: runsByArea(mine),
  }), [curInn, last?.seq, mine.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [zone, setZone] = useState(null);
  const name = innings[curInn - 1]?.short || 'The batting side';
  return (
    <section className="panel lgr" aria-label="Live ground">
      <header className="lgr__head">
        <div><h2>Live ground</h2><p>Where {name} scored. Each new shot flies as it is played.</p></div>
      </header>
      <Suspense fallback={<div className="st3__stage st3__wait"><p>Loading the ground</p></div>}>
        <ShotStage shots={shots} rows={rows} color={color} zone={zone} onZone={setZone} scope={`live|${curInn}`} fallback={<WagonWheel balls={shots.map((x) => x.b)} />} />
      </Suspense>
    </section>
  );
}
