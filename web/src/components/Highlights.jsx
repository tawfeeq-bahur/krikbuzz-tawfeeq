// The moments that decided a match, played one after another on the 3D ground.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause } from 'lucide-react';
import { api } from '../api.js';
import { shotFor } from '../lib/shots.js';
import { runsByArea } from './ground.jsx';
import { Empty } from './ui.jsx';

const ShotStage = lazy(() => import('./ShotStage.jsx'));
const EACH = 3000;
const HOW = { bowled: 'Bowled', lbw: 'LBW', caught: 'Caught', stumped: 'Stumped', 'run out': 'Run out' };

/** Highlights of the match being played. New ones arrive after each over. */
export function useLiveHighlights(matchId, tick, on) {
  const [got, setGot] = useState({ id: null, moments: null });
  useEffect(() => {
    if (!on || !matchId) return undefined;
    let off = false;
    api(`/matches/${matchId}/highlights`).then((r) => !off && setGot({ id: matchId, moments: r.moments })).catch(() => !off && setGot((g) => (g.id === matchId ? g : { id: matchId, moments: [] })));
    return () => { off = true; };
  }, [matchId, tick, on]);
  return got.id === matchId ? got.moments : null;
}

export default function Highlights({ moments, teams, scope }) {
  const [seq, setSeq] = useState(null); // the chosen moment, kept while newer ones join the list
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(null); // the list stays put while it plays
  const list = held || moments || [];
  const items = useMemo(() => {
    let shot = -1;
    return list.map((m) => { const s = shotFor(m.ball); const has = s.angle !== null && (m.ball.runs > 0 || m.ball.wicketKind === 'caught'); return { ...m, s, shot: has ? (shot += 1) : -1 }; });
  }, [list]);
  const shots = useMemo(() => items.filter((x) => x.shot >= 0).map((x) => ({ b: x.ball, s: x.s })), [items]);
  const rows = useMemo(() => runsByArea(shots.map((x) => x.b)), [shots]);
  const at = items.findIndex((x) => x.ball.seq === seq);
  const [reel, setReel] = useState({ i: -1, n: 0 });

  const show = (i) => { setSeq(items[i].ball.seq); setReel((r) => ({ i: items[i]?.shot ?? -1, n: r.n + 1 })); };
  // On a phone the list runs below the ground: bring the ground back so the moment is seen.
  const stage = useRef(null);
  const reveal = () => {
    const r = stage.current?.getBoundingClientRect();
    if (r && (r.top < 60 || r.top + 320 > innerHeight)) stage.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const stop = () => { setPlaying(false); setHeld(null); };
  useEffect(() => {
    if (!playing) return undefined;
    const t = setTimeout(() => { if (at + 1 < items.length) show(at + 1); else stop(); }, EACH);
    return () => clearTimeout(t);
  }, [playing, at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stop(); setSeq(null); }, [scope]);

  if (!moments) return <div className="skel" style={{ height: 420 }} />;
  if (!items.length) return <div className="panel"><Empty title="Nothing to replay yet">Sixes, wickets and fifties show here as they happen.</Empty></div>;
  const now = items[at];
  const team = (x) => teams.find((t) => t.code === x.ball.battingTeam);
  const color = team(now || items[items.length - 1])?.color || '#1F55D6';
  const play = () => { if (playing) { stop(); return; } setHeld(list); setPlaying(true); reveal(); show(at < 0 || at >= items.length - 1 ? 0 : at); };
  const detail = (x) => {
    const b = x.ball;
    if (b.isWicket) return `${HOW[b.wicketKind] || 'Out'}, bowler ${b.bowler}`;
    if (b.runs) return `${x.s.shotName}${x.s.zone ? `, ${x.s.zone.name.toLowerCase()}` : ''}, off ${b.bowler}`;
    return `Off ${b.bowler}`;
  };
  return (
    <section className="pdx hl">
      <header><h2>Highlights</h2><button type="button" className="btn btn--primary" onClick={play}>{playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}{playing ? 'Pause' : at < 0 ? `Play all ${items.length}` : 'Play on'}</button></header>
      <div className="hl__b">
        <div className="hl__s" ref={stage}>
          <Suspense fallback={<div className="skel" style={{ height: 380 }} />}>
            <ShotStage shots={shots} rows={rows} color={color} zone={null} onZone={() => {}} scope={`hl-${scope}`} reel={reel} bare fallback={<p className="pdx__none">The 3D ground needs WebGL. The list has every moment.</p>} />
          </Suspense>
          <p className="hl__c" aria-live="polite">{now ? <><b>{now.title}</b><span>{team(now)?.short} {now.ball.score.runs}/{now.ball.score.wickets} after {now.ball.score.overs} overs. {detail(now)}.</span></> : <><b>{items.length} moments</b><span>Press play, or choose one from the list.</span></>}</p>
        </div>
        <ol className="hl__l">
          {items.map((x, i) => (
            <li key={x.ball.seq}>
              <button type="button" className={`is-${x.kind}`} aria-pressed={i === at} onClick={() => { stop(); show(i); reveal(); }}>
                <span className="num">{x.kind === 'wicket' ? 'W' : x.kind === 'result' ? 'End' : x.kind === 'milestone' ? parseInt(x.title, 10) : x.ball.runs}</span>
                <span><b>{x.title}</b><small>{x.turning ? 'Turning point. ' : ''}{team(x)?.short}, over {x.ball.label}</small></span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
