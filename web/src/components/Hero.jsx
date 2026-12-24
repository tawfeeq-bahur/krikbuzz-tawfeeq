import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';

// The five featured simulator matches and their art. Names match the pictures; the play is simulated.
export const HERO = [
  { id: 'f01', img: 'bbl', a: 'Adelaide Strikers', b: 'Sydney Thunder', series: 'Big Bash League', line: 'Australian summer' },
  { id: 'f02', img: 'indsl', a: 'India', b: 'Sri Lanka', series: 'Sri Lanka tour of India', line: 'T20I series' },
  { id: 'f03', img: 'ilt20', a: 'Knight Riders', b: 'Gulf Giants', series: 'ILT20', line: 'The final' },
  { id: 'f04', img: 'ausnz', a: 'Australia', b: 'New Zealand', series: 'New Zealand tour of Australia', line: 'Trans-Tasman series' },
  { id: 'f05', img: 'indwsa', a: 'India Women', b: 'South Africa Women', series: 'South Africa Women tour of India', line: 'Series opener' },
];
const EVERY = 6000;
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Score for one side of a featured match, from the live list. */
function scoreLine(row) {
  if (!row) return null;
  const i = row.batIdx >= 0 ? row.batIdx : 0;
  const t = row.teams[i];
  if (!t?.score) return row.state === 'result' ? row.status : null;
  const need = row.line && /need/.test(row.line) ? row.line : null;
  return `${t.short} ${t.score.runs}/${t.score.wickets} (${t.score.overs})${need ? `. ${need}` : ''}`;
}

/**
 * Auto-playing hero. Desktop: one wide slide with arrows. Phone: swipeable cards with the
 * next one peeking. Stops while hovered or focused, and for reduced motion.
 */
export default function Hero({ rows, onWatch }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const track = useRef(null);
  const n = HERO.length;
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const go = useCallback((k) => setI(((k % n) + n) % n), [n]);

  useEffect(() => {
    if (hold || still) return undefined;
    const t = setTimeout(() => go(i + 1), EVERY);
    return () => clearTimeout(t);
  }, [i, hold, still, go]);

  // Phones scroll the track. A timer or dot moves the track; a swipe moves the dot once it settles.
  const busyUntil = useRef(0);
  const settle = useRef(null);
  useEffect(() => {
    const el = track.current;
    if (!el || getComputedStyle(el).overflowX !== 'auto') return;
    const card = el.children[i];
    const left = card ? card.offsetLeft - (el.clientWidth - card.clientWidth) / 2 : 0;
    if (!card || Math.abs(el.scrollLeft - left) < 4) return;
    busyUntil.current = Date.now() + 900;
    el.scrollTo({ left, behavior: still ? 'auto' : 'smooth' });
  }, [i, still]);
  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = track.current;
      if (!el || Date.now() < busyUntil.current) return;
      const mid = el.scrollLeft + el.clientWidth / 2;
      const dist = [...el.children].map((c) => Math.abs(c.offsetLeft + c.clientWidth / 2 - mid));
      const best = dist.indexOf(Math.min(...dist));
      setI((cur) => (cur === best ? cur : best));
    }, 140);
  };

  return (
    <section className="hero" aria-roledescription="carousel" aria-label="Featured matches"
      onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <div className="hero__track" ref={track} onScroll={onScroll}>
        {HERO.map((s, k) => {
          const row = rows.find((r) => r.id === s.id);
          const live = row?.state === 'live';
          const sc = scoreLine(row);
          return (
            <article key={s.id} className={`hero__s ${k === i ? 'is-on' : ''}`} aria-roledescription="slide" aria-label={`${k + 1} of ${n}: ${s.a} v ${s.b}`} aria-hidden={k !== i}>
              <picture>
                <source media="(max-width: 700px)" srcSet={`/hero/${s.img}-m.webp`} />
                <img src={`/hero/${s.img}-d.webp`} alt="" loading="eager" fetchPriority={k ? 'low' : 'high'} decoding="async" />
              </picture>
              <div className="hero__txt">
                <p className="hero__tags">{live ? <span className="hero__live"><i />Live</span> : <span className="hero__live hero__live--off">Result</span>}<span className="hero__sim">Simulated</span></p>
                <h2 className="hero__t"><span>{s.a}</span> <span><small>v</small>{s.b}</span></h2>
                <p className="hero__ser">{s.series}, {today()}</p>
                <p className="hero__line">{sc || s.line}</p>
                <button type="button" className="hero__go" tabIndex={k === i ? 0 : -1} onClick={() => onWatch(s.id)}><Play size={16} aria-hidden="true" />Watch now</button>
              </div>
            </article>
          );
        })}
      </div>
      <button type="button" className="hero__arr hero__arr--l" onClick={() => go(i - 1)} aria-label="Previous match"><ChevronLeft size={26} aria-hidden="true" /></button>
      <button type="button" className="hero__arr hero__arr--r" onClick={() => go(i + 1)} aria-label="Next match"><ChevronRight size={26} aria-hidden="true" /></button>
      <div className="hero__dots" role="group" aria-label="Choose a slide">
        {HERO.map((s, k) => <button key={s.id} type="button" aria-label={`${s.a} v ${s.b}`} aria-current={k === i ? 'true' : undefined} onClick={() => go(k)} />)}
      </div>
    </section>
  );
}
