// Desktop right rail: live commentary for the demo match, a summary for real matches,
// and Ask Krik always one field away at the bottom.
import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { kindOf, ballText } from './ui.jsx';
import { AskPanel } from './AskKrik.jsx';
import { MatchSwitch, Crease } from './match.jsx';
import { summarise } from '../lib/match.js';

const TITLE = { wicket: 'Wicket', six: 'Six', four: 'Four', dot: 'Dot ball', extra: 'Extra' };
const ballTitle = (b) => {
  const k = kindOf(b);
  if (k === 'extra') return b.extraType === 'wide' ? 'Wide' : 'No ball';
  if (k === 'run') return `${b.runs} run${b.runs === 1 ? '' : 's'}`;
  return TITLE[k];
};

function BallItem({ b }) {
  const k = kindOf(b);
  return (
    <li className={`cm cm--${k}`}>
      <span className="cm__ov num">{b.label}</span>
      <div className="cm__body">
        <b>{ballTitle(b)}</b>
        <p>{k === 'wicket' && b.dismissed ? `${b.dismissed} is out. ` : ''}{b.commentary || `${b.bowler} to ${b.batter}`}</p>
      </div>
      <span className={`cm__chip slot slot--${k} is-ball`}>{ballText(b)}</span>
    </li>
  );
}

export default function LiveRail({ mode, v, m, views = [], openMatch }) {
  const isDemo = mode === 'demo';
  const tabs = isDemo ? [['balls', 'Ball by ball'], ['moments', 'Moments'], ['ask', 'Ask Krik']] : [['summary', 'Summary'], ['ask', 'Ask Krik']];
  const [tab, setTab] = useState(tabs[0][0]);
  const [q, setQ] = useState('');
  const [seed, setSeed] = useState(null);
  const inputRef = useRef(null);
  useEffect(() => { setTab(tabs[0][0]); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = () => { setTab('ask'); setTimeout(() => document.getElementById('ask-q')?.focus(), 50); };
    window.addEventListener('kb:rail-ask', on);
    return () => window.removeEventListener('kb:rail-ask', on);
  }, []);

  const balls = isDemo ? m.balls.slice(-40).reverse() : [];
  const moments = balls.filter((b) => b.isWicket || b.isSix || b.isFour || b.endOfInnings);
  const live = v?.state === 'live';

  function askFromBar(e) {
    e.preventDefault();
    if (!q.trim()) return;
    setSeed({ q: q.trim(), n: Date.now() });
    setQ('');
    setTab('ask');
  }

  return (
    <aside className="rr" aria-label="Live commentary and Ask Krik">
      <div className="rr__head">
        <h2>{isDemo ? 'Live commentary' : 'Match centre'}</h2>
        {live && <span className="pill pill--live"><span className="dot dot--pulse" />LIVE</span>}
      </div>
      {v && <MatchSwitch v={v} to={isDemo ? '/scorecard' : '/matches'} />}
      <div className="seg rr__tabs" role="tablist" aria-label="Rail view">
        {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className="seg__btn" onClick={() => setTab(id)}>{label}</button>)}
      </div>

      <div className="rr__body">
        {tab === 'balls' && (balls.length ? <ol className="cmlist">{balls.map((b) => <BallItem key={b.seq} b={b} />)}</ol> : <p className="muted rr__empty">Waiting for the first ball.</p>)}
        {tab === 'moments' && (moments.length ? <ol className="cmlist">{moments.map((b) => <BallItem key={b.seq} b={b} />)}</ol> : <p className="muted rr__empty">Wickets, fours and sixes collect here.</p>)}
        {tab === 'summary' && (v ? (
          <div className="stack rr__sum">
            <p>{summarise(v)}</p>
            <Crease v={v} />
            {views.filter((x) => x.state === 'live' && x.id !== v.id).length > 0 && (
              <div className="stack" style={{ gap: 'var(--s-2)', marginTop: 'var(--s-2)' }}>
                <h3 className="subhead">Also live</h3>
                <div className="group">
                  {views.filter((x) => x.state === 'live' && x.id !== v.id).slice(0, 4).map((x) => (
                    <button key={x.id} type="button" className="row" onClick={() => openMatch?.(x.id)}>
                      <span className="row__main"><span className="row__title">{x.teams[0].short} v {x.teams[1].short}</span><span className="row__meta">{x.line || x.series}</span></span>
                      <span className="row__end num">{x.batIdx >= 0 && x.runs !== null ? `${x.runs}/${x.wickets ?? 0}` : ''}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="note">Ball-by-ball commentary is not in the free CricketData.org feed. Scores refresh every few minutes.</p>
          </div>
        ) : <p className="muted rr__empty">Choose a match to see its summary.</p>)}
        {tab === 'ask' && <AskPanel v={v} page="rail" seed={seed} />}
      </div>

      {tab !== 'ask' && (
        <form className="rr__ask" onSubmit={askFromBar}>
          <Sparkles size={18} aria-hidden="true" />
          <label htmlFor="rr-q" className="sr-only">Ask Krik about this match</label>
          <input id="rr-q" ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask Krik about this match" autoComplete="off" maxLength={300} disabled={!v} />
          <button type="submit" className="sendbtn" disabled={!q.trim() || !v} aria-label="Ask"><Send size={18} aria-hidden="true" /></button>
        </form>
      )}
    </aside>
  );
}
