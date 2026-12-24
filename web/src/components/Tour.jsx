// First-visit intro tour: dims the page, lights up one part at a time and explains it.
// Opens by itself once; Settings > Help can replay it (window event 'kb:tour').
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { navigate } from '../router.jsx';
import './tour.css';

const KEY = 'kb-tour-v1';
const PAD = 6;
const GAP = 14;

const sideGroup = (n) => `.side .nav__g:nth-child(${n})`;

function steps(desktop, user) {
  const account = user
    ? { sel: '.top .avatarbtn', title: 'Your account', body: 'Your profile, statistics, settings and sign out are here. You can replay this tour from Settings.' }
    : { sel: '.top__end > .btn', title: 'Sign in to save your points', body: 'A free account keeps your predictions and points, lets you chat, and unlocks real matches. You can replay this tour from Settings.' };
  if (desktop) {
    return [
      { title: 'Welcome to Krikbuzz', body: 'Live cricket scores, ball-by-ball commentary, predictions and fan chat. This tour takes about a minute and shows you where everything is.', welcome: true },
      { sel: '.hero', title: 'Featured matches', body: 'The big games of the day. Use the arrows or dots to look through them, and Watch now to open one.' },
      { sel: '[aria-label^="Score:"]', title: 'The live scoreboard', body: 'The score updates by itself after every ball. No need to refresh. The tabs underneath show the commentary, highlights, full scorecard and overs.' },
      { sel: '.side .source', place: 'right', title: 'Simulator or real matches', body: 'Simulator plays made-up matches non-stop, so there is always a game on. Real matches shows official scores from around the world (needs a free account).' },
      { sel: sideGroup(1), place: 'right', title: 'Watch', body: 'Home is the match you are following. Matches lists every game, live and coming up. Results has the finished ones.' },
      { sel: sideGroup(2), place: 'right', title: 'Play along', body: 'Predict who wins each over or match, climb the Leaderboard, and start a Friends league to play against people you know.' },
      { sel: sideGroup(3), place: 'right', title: 'Season stats', body: 'Standings, top players, team pages and records for the whole season.' },
      { sel: '.top__search', title: 'Search', body: 'Type a team, league or match name to jump straight to it.' },
      { sel: '.top .askbtn', title: 'Ask Krik', body: 'Type a question like "Who has taken the most wickets?" and Krik answers from this match\u2019s data.' },
      account,
    ];
  }
  return [
    { title: 'Welcome to Krikbuzz', body: 'Live scores, commentary, predictions and fan chat. A one-minute tour shows you where everything is.', welcome: true },
    { sel: '.hero', title: 'Featured matches', body: 'Swipe to see the big games of the day. Tap Watch now to open one.' },
    { sel: '[aria-label^="Score:"]', title: 'The live scoreboard', body: 'The score updates by itself after every ball. Tabs underneath show commentary, highlights and the full scorecard.' },
    { sel: '.tabs', title: 'Move around here', body: 'Home is the live match. Matches lists every game. Predict and Ranks are for playing along.' },
    { sel: '.tabs button.tab', title: 'Stats', body: 'Opens standings, players, teams, results and records for the season.' },
    { sel: '.top__search', title: 'Search', body: 'Find a team, league or match by name.' },
    { sel: '.top .askbtn', title: 'Ask Krik', body: 'Ask anything about the match, like "What is the required run rate?"' },
    account,
  ];
}

const shown = (el) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};
const reduced = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const isDesktop = () => matchMedia('(min-width: 1024px)').matches;
const modalOpen = () => [...document.querySelectorAll('[aria-modal="true"]')].some((d) => !d.closest('.tour'));

export default function Tour({ user, home }) {
  const [list, setList] = useState(null); // the steps whose targets are on screen
  const [i, setI] = useState(0);
  const [box, setBox] = useState(null); // lit-up rectangle
  const [pos, setPos] = useState(null); // card position
  const card = useRef(null);
  const primary = useRef(null);
  const back = useRef(null);
  const userRef = useRef(user);
  userRef.current = user;

  const start = useCallback(() => {
    const d = isDesktop();
    setList(steps(d, userRef.current).filter((s) => !s.sel || shown(document.querySelector(s.sel))));
    setI(0);
  }, []);

  const close = useCallback(() => {
    try { localStorage.setItem(KEY, 'done'); } catch { /* private mode */ }
    setList(null); setBox(null); setPos(null);
    back.current?.focus?.();
  }, []);

  // First visit: wait on the home page until the match has loaded and no other dialog is up.
  useEffect(() => {
    if (!home) return undefined;
    let done = false;
    try { done = localStorage.getItem(KEY) === 'done'; } catch { /* ignore */ }
    if (done || list) return undefined;
    let tries = 0;
    const t = setInterval(() => {
      tries += 1;
      if (tries > 40) { clearInterval(t); return; }
      if (modalOpen() || !document.querySelector('[aria-label^="Score:"]')) return;
      clearInterval(t);
      back.current = document.activeElement;
      start();
    }, 800);
    return () => clearInterval(t);
  }, [home, list, start]);

  // Replay from Settings.
  useEffect(() => {
    const go = () => {
      navigate('/');
      setTimeout(() => { back.current = document.activeElement; start(); }, 500);
    };
    window.addEventListener('kb:tour', go);
    return () => window.removeEventListener('kb:tour', go);
  }, [start]);

  const step = list?.[i];

  // Bring the target into view when the step changes.
  useEffect(() => {
    if (!step?.sel) return;
    const el = document.querySelector(step.sel);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const top = isDesktop() ? 80 : 70;
    const bottom = innerHeight - (isDesktop() ? 24 : 80);
    if (r.top < top || r.bottom > bottom) el.scrollIntoView({ block: r.height > innerHeight * 0.5 ? 'start' : 'center', behavior: reduced() ? 'auto' : 'smooth' });
  }, [step]);

  // Follow the target while the page scrolls or resizes, and place the card next to it.
  useLayoutEffect(() => {
    if (!step) return undefined;
    let raf = 0;
    let last = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = step.sel && document.querySelector(step.sel);
      const r = el ? el.getBoundingClientRect() : null;
      const c = card.current;
      if (!c) return;
      const ch = c.offsetHeight;
      const cw = c.offsetWidth;
      const vw = innerWidth;
      const vh = innerHeight;
      const phone = !isDesktop();
      let x; let y;
      if (!r) { x = (vw - cw) / 2; y = (vh - ch) / 2; }
      else if (phone) {
        x = 16;
        if (r.bottom + PAD + GAP + ch < vh - 8) y = r.bottom + PAD + GAP;
        else if (r.top - PAD - GAP - ch > 8) y = r.top - PAD - GAP - ch;
        else y = vh - ch - 16;
      } else if (step.place === 'right') {
        x = r.right + PAD + GAP;
        y = Math.min(Math.max(16, r.top), vh - ch - 16);
      } else {
        x = Math.min(Math.max(16, r.right - cw), vw - cw - 16);
        if (r.bottom + PAD + GAP + ch < vh - 8) y = r.bottom + PAD + GAP;
        else if (r.top - PAD - GAP - ch > 8) y = r.top - PAD - GAP - ch;
        else y = vh - ch - 24;
      }
      const b = r ? { l: r.left - PAD, t: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 } : null;
      const key = JSON.stringify([b, Math.round(x), Math.round(y)]);
      if (key !== last) { last = key; setBox(b); setPos({ x: Math.round(x), y: Math.round(y) }); }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [step]);

  const placed = !!pos;
  useEffect(() => { if (step && placed) primary.current?.focus({ preventScroll: true }); }, [step, placed]);

  const n = list ? list.length : 0;
  const last = i === n - 1;
  const next = useCallback(() => (i === n - 1 ? close() : setI(i + 1)), [i, n, close]);
  const prev = useCallback(() => setI((k) => Math.max(0, k - 1)), []);

  // Keys work wherever focus is while the tour is open; Tab stays inside the card.
  useEffect(() => {
    if (!list) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if (e.key === 'Tab' && card.current) {
        const f = [...card.current.querySelectorAll('button')];
        const at = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [list, next, prev, close]);

  if (!list || !step) return null;

  return (
    <div className={`tour${box ? '' : ' tour--dim'}`}>
      {box && <div className="tour__spot" style={{ left: box.l, top: box.t, width: box.w, height: box.h }} />}
      <div
        ref={card}
        className="tour__card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-t"
        aria-describedby="tour-b"
        style={pos ? { left: pos.x, top: pos.y } : { visibility: 'hidden' }}
      >
        {step.welcome && <img className="tour__logo" src="/brand/logo-h.webp" alt="" width={148} height={44} />}
        <p className="tour__n">{i + 1} of {n}</p>
        <h2 id="tour-t" className="tour__t">{step.title}</h2>
        <p id="tour-b" className="tour__b">{step.body}</p>
        <div className="tour__acts">
          {!last && <button type="button" className="tour__skip" onClick={close}>Skip tour</button>}
          {i > 0 && <button type="button" className="tour__btn tour__btn--back" onClick={prev}>Back</button>}
          <button type="button" ref={primary} className="tour__btn tour__btn--go" onClick={next}>{last ? 'Done' : i === 0 ? 'Start the tour' : 'Next'}</button>
        </div>
        <div className="tour__dots" aria-hidden="true">
          {list.map((s, k) => <i key={s.title} className={k === i ? 'is-on' : undefined} />)}
        </div>
      </div>
    </div>
  );
}
