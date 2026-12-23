// Ground charts drawn from lib/shots.js: where each shot went and where each ball pitched.
// Simulated, like the 3D view, and labelled that way.
import { useMemo, useState } from 'react';
import { shotFor, landing, ZONES, LENGTHS, LINES } from '../lib/shots.js';
import { VizCard } from './charts.jsx';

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

/** Runs by fielding area, as a ranked bar list. */
export function ZoneTable({ balls }) {
  const rows = useMemo(() => {
    const m = new Map(ZONES.map((z) => [z.id, { z, runs: 0, shots: 0, fours: 0, sixes: 0 }]));
    for (const b of balls) {
      if (!legal(b) || !b.runs) continue;
      const s = shotFor(b); if (!s.zone) continue;
      const r = m.get(s.zone.id); r.runs += b.runs; r.shots += 1; if (b.runs === 4) r.fours += 1; if (b.runs === 6) r.sixes += 1;
    }
    return [...m.values()].sort((a, b) => b.runs - a.runs);
  }, [balls]);
  const total = rows.reduce((s, r) => s + r.runs, 0) || 1;
  const max = Math.max(1, ...rows.map((r) => r.runs));
  return (
    <VizCard title="Runs by area" sub="Share of runs off the bat in each part of the field">
      <table className="zt">
        <thead><tr><th>Area</th><th aria-label="Share" /><th>Runs</th><th>4s</th><th>6s</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.z.id}>
              <td>{r.z.name}</td>
              <td className="zt__bar"><span><i style={{ width: `${(r.runs / max) * 100}%` }} /></span><em className="num">{Math.round((r.runs / total) * 100)}%</em></td>
              <td className="num">{r.runs}</td><td className="num">{r.fours}</td><td className="num">{r.sixes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </VizCard>
  );
}

/** Pitch map: where every ball landed, seen from behind the bowler. */
export function PitchMap({ balls, title = 'Pitch map' }) {
  const [tip, setTip] = useState(null);
  const pts = balls.filter(legal).map((b) => ({ b, s: shotFor(b) }));
  const W = 270; const H = 360; const mx = W / 2; const sx = 60; // px per metre across
  const sy = (H - 40) / 11; // 0..11 m from the batter's stumps, batter at the bottom
  const Y = (m) => H - 20 - m * sy;
  return (
    <VizCard title={title} sub="Where each ball pitched, simulated. Batter at the bottom." legend={<Key />}>
      <div className="pm" onPointerLeave={() => setTip(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden="true">
          <rect x={0} y={0} width={W} height={H} fill="#3F8F3A" />
          {Array.from({ length: 9 }, (_, i) => <rect key={i} x={0} y={i * 40} width={W} height={20} fill="#378232" />)}
          <rect x={mx - 1.52 * sx * 0.7} y={0} width={1.52 * sx * 1.4} height={H} fill="#DCC38F" />
          {LENGTHS.map((l, i) => (
            <g key={l.id}>
              <rect x={mx - 1.52 * sx * 0.7} y={Y(l.to)} width={1.52 * sx * 1.4} height={Y(l.from) - Y(l.to)} fill={i % 2 ? 'rgba(120,84,30,.10)' : 'transparent'} />
              <text x={6} y={(Y(l.from) + Y(l.to)) / 2 + 4} className="pm__lab pm__lab--on">{l.name}</text>
            </g>
          ))}
          <line x1={mx - 50} x2={mx + 50} y1={Y(1.22)} y2={Y(1.22)} stroke="#fff" strokeWidth={2} />
          {[-0.11, 0, 0.11].map((x) => <rect key={x} x={mx + x * sx - 1.5} y={Y(0) - 2} width={3} height={8} fill="#111a2c" />)}
          {pts.map(({ b, s }) => {
            const x = mx - s.lineM * sx * (s.hand === 'left' ? -1 : 1); const y = Y(s.lengthM);
            return <circle className="g-pop" key={b.seq} cx={x} cy={y} r={b.isWicket ? 5 : 3.8} fill={b.runs || b.isWicket ? colorOf(b) : '#8A94A6'} stroke={b.runs || b.isWicket ? '#5B4316' : '#ffffff'} strokeWidth={1.2} opacity={tip && tip.b.seq !== b.seq ? 0.3 : 0.95}
              onPointerEnter={() => setTip({ x, y, b, s })} />;
          })}
        </svg>
        {tip && (
          <div className="viz__tip" style={{ left: `${(tip.x / W) * 100}%`, top: `${(tip.y / H) * 100}%` }} role="status">
            <b>{tip.b.label} {tip.b.bowler}</b>
            <span>{tip.s.lengthName}, {tip.s.lineName.toLowerCase()}<b className="num">{tip.s.speed} km/h</b></span>
          </div>
        )}
      </div>
    </VizCard>
  );
}

/** Line and length grid: balls and runs conceded in each cell. */
export function LengthGrid({ balls }) {
  const cells = useMemo(() => {
    const m = {};
    for (const b of balls) {
      if (!legal(b)) continue;
      const s = shotFor(b); const k = `${s.length}|${s.line}`;
      m[k] ||= { n: 0, runs: 0, w: 0 }; m[k].n += 1; m[k].runs += b.totalRuns ?? b.runs; if (b.isWicket) m[k].w += 1;
    }
    return m;
  }, [balls]);
  const max = Math.max(1, ...Object.values(cells).map((c) => c.n));
  return (
    <VizCard title="Line and length" sub="Balls bowled in each area, with runs and wickets">
      <table className="lg">
        <thead><tr><th /><th>{LINES[0].name}</th><th>{LINES[1].name}</th><th>{LINES[2].name}</th><th>{LINES[3].name}</th></tr></thead>
        <tbody>
          {[...LENGTHS].reverse().map((l) => (
            <tr key={l.id}>
              <th scope="row">{l.name}</th>
              {LINES.map((ln) => {
                const c = cells[`${l.id}|${ln.id}`];
                return <td key={ln.id} style={{ '--a': c ? 0.08 + (c.n / max) * 0.6 : 0 }}><b className="num">{c?.n || 0}</b>{c ? <small>{c.runs} r{c.w ? `, ${c.w} w` : ''}</small> : null}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </VizCard>
  );
}

/** Filters by innings and batter or bowler, then the four ground charts. */
export function GroundTab({ balls, innings }) {
  const inns = [...new Set(balls.map((b) => b.innings))];
  const [inn, setInn] = useState(null);
  const curInn = inn ?? inns[inns.length - 1] ?? 1;
  const mine = balls.filter((b) => b.innings === curInn);
  const batters = [...new Set(mine.map((b) => b.batter))];
  const bowlers = [...new Set(mine.map((b) => b.bowler))];
  const [who, setWho] = useState('all');
  const [bw, setBw] = useState('all');
  const batBalls = who === 'all' ? mine : mine.filter((b) => b.batter === who);
  const bowlBalls = bw === 'all' ? mine : mine.filter((b) => b.bowler === bw);
  const name = (n) => innings[n - 1]?.short || `Innings ${n}`;
  return (
    <div className="gtab">
      <div className="gtab__bar">
        <Filters label="Innings" value={curInn} onChange={setInn} options={inns.map((n) => ({ id: n, label: `${name(n)} batting` }))} />
        <label className="gsel">Batter
          <select value={who} onChange={(e) => setWho(e.target.value)}><option value="all">All batters</option>{batters.map((b) => <option key={b}>{b}</option>)}</select>
        </label>
        <label className="gsel">Bowler
          <select value={bw} onChange={(e) => setBw(e.target.value)}><option value="all">All bowlers</option>{bowlers.map((b) => <option key={b}>{b}</option>)}</select>
        </label>
        <span className="gtab__note">Simulated from each ball's result. {mine.length} balls.</span>
      </div>
      <div className="vizgrid vizgrid--2">
        <WagonWheel balls={batBalls} title={who === 'all' ? 'Wagon wheel' : `Wagon wheel, ${who}`} />
        <ZoneTable balls={batBalls} />
        <PitchMap balls={bowlBalls} title={bw === 'all' ? 'Pitch map' : `Pitch map, ${bw}`} />
        <LengthGrid balls={bowlBalls} />
      </div>
    </div>
  );
}
