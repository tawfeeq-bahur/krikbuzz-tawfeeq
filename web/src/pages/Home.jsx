import { Search, ChevronRight, Bell, BellRing, Globe2, Trophy, Radio } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Link, navigate } from '../router.jsx';
import { Section, TextLink, TeamLogo, Empty, Avatar, useToast } from '../components/ui.jsx';
import { ScoreCard, MatchRow } from '../components/match.jsx';
import { fmtDay, fmtClock } from '../lib/format.js';
import { demoInnings, realInnings } from '../lib/innings.js';
import { Manhattan, Worm, TopScorers, RunSources } from '../components/charts.jsx';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

function Upcoming({ views, openMatch, configured }) {
  const { isWatching, toggleWatch } = usePrefs();
  const toast = useToast();
  const list = views.filter((x) => x.state === 'upcoming').slice(0, 4);
  return (
    <Section title="Upcoming" action={list.length ? <TextLink to="/matches?f=upcoming">See all</TextLink> : null}>
      <div className="group">
        {list.length ? list.map((x) => {
          const on = isWatching(x.id);
          return (
            <div key={x.id} className="row">
              <button type="button" className="row__main" onClick={() => openMatch(x.id)} style={{ textAlign: 'left' }}>
                <span className="row__title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <TeamLogo team={x.teams[0]} size={20} />{x.teams[0].short} <span className="muted" style={{ fontWeight: 500 }}>v</span> {x.teams[1].short}<TeamLogo team={x.teams[1]} size={20} />
                </span>
                <span className="row__meta">{fmtDay(x.startsAt)}, {fmtClock(x.startsAt)}{x.format ? `, ${x.format}` : ''}</span>
              </button>
              <button type="button" className="btn btn--secondary btn--sm" aria-pressed={on} onClick={() => { toggleWatch(x.id); toast(on ? 'Alert removed' : `You'll get an alert when ${x.teams[0].short} v ${x.teams[1].short} starts`, 'ok'); }}>
                {on ? <BellRing size={14} aria-hidden="true" /> : <Bell size={14} aria-hidden="true" />}{on ? 'Alert on' : 'Notify me'}
              </button>
            </div>
          );
        }) : <Empty small title={configured === false ? 'Live scores are switched off' : 'No fixtures in the next few days'} />}
      </div>
    </Section>
  );
}

export default function Home({ mode, v, views, m, real, detail, fresh, openMatch, onSwitchMode, teamName }) {
  const { user } = useAuth();
  const first = user?.name?.split(/\s+/)[0];
  const others = views.filter((x) => x.state === 'live' && x.id !== v?.id).slice(0, 3);
  const innings = !v ? [] : mode === 'demo' ? demoInnings(v.card, teamName) : realInnings(detail?.data?.scorecard, v.teams);
  const cur = innings[innings.length - 1];
  const charts = !innings.length ? null : mode === 'demo' ? (
    <Section title="Match analysis" note="Drawn from the ball-by-ball scorecard. Hover or tap for exact numbers.">
      <div className="vizgrid vizgrid--2">
        <Worm innings={innings} maxOvers={v.limitBalls ? v.limitBalls / 6 : null} target={v.target} />
        <Manhattan innings={innings} maxOvers={v.limitBalls ? v.limitBalls / 6 : null} />
        <TopScorers inn={cur} limit={4} />
        <RunSources innings={innings} />
      </div>
    </Section>
  ) : (
    <Section title="Match analysis" note="From the official scorecard.">
      <div className="vizgrid vizgrid--2">
        <TopScorers inn={cur} limit={5} />
        <RunSources innings={innings} />
      </div>
    </Section>
  );
  const scoreTo = mode === 'demo' ? '/scorecard' : v ? `/scorecard/${encodeURIComponent(v.id)}` : '/matches';

  const main = v ? (
    <ScoreCard v={v} fresh={fresh} variant="hero">
      <div className="score__actions">
        <Link to={scoreTo} className="btn btn--primary btn--sm">Full scorecard</Link>
        <Link to="/predict" className="btn btn--secondary btn--sm">{mode === 'demo' ? 'Predict the next over' : 'Pick the winner'}</Link>
        {mode === 'demo' && <Link to="/scorecard?tab=commentary" className="btn btn--secondary btn--sm hide-wide"><Radio size={14} aria-hidden="true" />Commentary</Link>}
      </div>
    </ScoreCard>
  ) : (
    <div className="group">
      {mode === 'live' && real.data && !real.data.configured ? <Empty title="Live scores are switched off on this server" action={<button type="button" className="btn btn--primary" onClick={onSwitchMode}>Watch the demo</button>}>The server needs a CricketData.org key.</Empty>
        : mode === 'live' && real.data ? <Empty title="No match in progress right now" action={<Link to="/matches" className="btn btn--primary">Browse matches</Link>}>See upcoming fixtures and recent results.</Empty>
          : <div className="skel" style={{ height: 260 }} />}
    </div>
  );

  const side = mode === 'live' ? (
    <>
      <Upcoming views={views} openMatch={openMatch} configured={real.data?.configured} />
      <Section title="Winner picks">
        <div className="group">
          <button type="button" className="row" onClick={() => navigate('/predict')}>
            <span className="row__icon"><Trophy size={16} aria-hidden="true" /></span>
            <span className="row__main"><span className="row__title">Pick who wins</span><span className="row__meta">10 points before the start, 5 once it's live</span></span>
            <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
          </button>
        </div>
      </Section>
    </>
  ) : (
    <>
      <Section title="Predict the next over" action={<TextLink to="/predict">Play</TextLink>}>
        <Link to="/predict" className="card stack" style={{ gap: 12 }}>
          <span className="muted">How many runs will the next over go for?</span>
          <span className="buckets">{['0-5', '6-10', '11+'].map((b) => <span key={b} className="bucket" style={{ minHeight: 52 }}><b>{b}</b></span>)}</span>
          <span className="ptsline">10 points for the right range, 3 if you're one off</span>
        </Link>
      </Section>
      <Section title="Top fans" action={<TextLink to="/leaderboard">See all</TextLink>}>
        <div className="group">
          {(m.leaderboard || []).slice(0, 3).map((r) => (
            <div key={r.userId} className="row">
              <span className={`rank ${r.rank <= 3 ? 'rank--top' : ''}`}>{r.rank}</span>
              <Avatar name={r.name} />
              <span className="row__main"><span className="row__title">{r.name}</span></span>
              <span className="row__end num">{r.points} pts</span>
            </div>
          ))}
          {!(m.leaderboard || []).length && <Empty small title="No scores yet">Predict an over to get on the board.</Empty>}
        </div>
      </Section>
      <div className="group">
        <button type="button" className="row" onClick={onSwitchMode}>
          <span className="row__icon"><Globe2 size={16} aria-hidden="true" /></span>
          <span className="row__main"><span className="row__title">Follow real matches</span><span className="row__meta">Switch to live data for official scores</span></span>
          <span className="row__end"><ChevronRight size={18} aria-hidden="true" /></span>
        </button>
      </div>
    </>
  );

  return (
    <div className="page">
      <div className="hello">
        <div>
          <h1>{greeting()}{first ? `, ${first}` : ''}</h1>
          <p>{mode === 'demo' ? 'The simulator bowls a ball every few seconds' : 'Live scores from around the world'}</p>
        </div>
        <Link to="/matches" className="roundbtn" aria-label="Find a match"><Search size={18} aria-hidden="true" /></Link>
      </div>
      <div className="cols">
        <div>{main}{mode === 'live' ? <>
      {others.length > 0 && (
        <Section title="Live matches" action={<TextLink to="/matches?f=live">See all</TextLink>}>
          <div className="group mgrid mgrid--3">{others.map((x) => <MatchRow key={x.id} v={x} onOpen={() => openMatch(x.id)} />)}</div>
        </Section>
      )}
      </> : null}{charts}</div>
        <div className="rail">{side}</div>
      </div>
    </div>
  );
}
