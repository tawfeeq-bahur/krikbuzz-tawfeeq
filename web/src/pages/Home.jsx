import { Search, ChevronRight, CalendarDays, Bell, BellRing, Flame, TrendingUp, Target, Star, Radio, Trophy, Globe2, ArrowRight } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { useToast } from '../components/ui.jsx';
import { Link, navigate } from '../router.jsx';
import { TeamBadge, fmtDay, fmtClock } from '../components/kit.jsx';
import { MatchHero, CreasePanel, ThisOver, scoreOf, StatePill } from '../components/match-ui.jsx';
import { SparkIcon, openAsk } from '../components/AskKrik.jsx';
import { winEstimate, projectedTotal } from '../lib/match.js';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good Morning!' : h < 17 ? 'Good Afternoon!' : 'Good Evening!'; };

function AskBanner() {
  return (
    <button type="button" className="kcard askban" onClick={openAsk}>
      <span className="askban__icon"><SparkIcon size={30} /></span>
      <span className="askban__txt"><b>Ask Krik AI</b><small>Summaries, who is batting, top scorers and run-rate estimates</small></span>
      <span className="askban__go"><ChevronRight size={22} aria-hidden="true" /></span>
    </button>
  );
}

function Tiles({ v }) {
  if (!v || v.state !== 'live') return null;
  const est = winEstimate(v);
  const proj = projectedTotal(v);
  return (
    <div className="tiles3">
      <div className="kcard tile"><TrendingUp size={20} aria-hidden="true" /><b className="num">{v.crr !== null ? v.crr.toFixed(2) : '-'}</b><small>Current run rate</small></div>
      <div className="kcard tile"><Target size={20} aria-hidden="true" /><b className="num">{v.rrr ? v.rrr.toFixed(2) : proj ?? '-'}</b><small>{v.rrr ? `Required rate (${v.teams[v.batIdx].short})` : 'Projected total'}</small></div>
      <div className="kcard tile"><Star size={20} aria-hidden="true" /><b className="num">{est ? `${est.pct}%` : '-'}</b><small>{est ? `Win estimate (${est.team.short})` : 'Win estimate'}</small></div>
    </div>
  );
}

function SecHead({ icon: Icon, title, to, text = 'View All' }) {
  return (
    <div className="sechead">
      <h2><Icon size={24} aria-hidden="true" />{title}</h2>
      {to && <Link to={to} className="sechead__link">{text} <ArrowRight size={18} aria-hidden="true" /></Link>}
    </div>
  );
}

export default function Home({ mode, v, views, m, real, openMatch, onSwitchMode }) {
  const { user } = useAuth();
  const { isWatching, toggleWatch } = usePrefs();
  const toast = useToast();
  const first = user?.name?.split(/\s+/)[0];

  const live = views.filter((x) => x.state === 'live');
  const others = live.filter((x) => x.id !== v?.id).slice(0, 4);
  const upcoming = views.filter((x) => x.state === 'upcoming').slice(0, 4);
  const trending = live.map((x) => ({ x, e: winEstimate(x) })).filter((t) => t.e).slice(0, 3);

  return (
    <div className="page home2">
      <div className="hello">
        <div>
          <h1>{greeting()}{first ? <span className="hello__name"> {first}</span> : null}</h1>
          <p>{mode === 'demo' ? 'The simulator is live - a ball every few seconds' : "Let's catch the latest cricket action"}</p>
        </div>
        <Link to="/matches" className="roundbtn" aria-label="Search matches"><Search size={24} aria-hidden="true" /></Link>
      </div>

      <div className="home2__grid">
        <div className="home2__main">
          {v ? (
            <MatchHero v={v} showEstimate>
              <CreasePanel v={v} />
              <ThisOver v={v} />
              <div className="hero2__actions">
                <Link to={mode === 'demo' ? '/scorecard' : `/scorecard/${encodeURIComponent(v.id)}`} className="btn btn--outline btn--sm">Full scorecard</Link>
                {mode === 'demo' && <Link to="/live" className="btn btn--outline btn--sm"><Radio size={15} aria-hidden="true" />Ball by ball</Link>}
              </div>
            </MatchHero>
          ) : (
            <section className="kcard empty2">
              {mode === 'live' && real.data && !real.data.configured ? <><b>Real scores are not switched on</b><p>The server needs a CricketData.org key.</p></>
                : mode === 'live' && real.data ? <><b>No match in progress right now</b><p>See upcoming fixtures and recent results.</p><Link to="/matches" className="btn btn--primary btn--sm">Browse matches</Link></>
                  : <><b>Loading the match</b><p>One moment...</p></>}
            </section>
          )}
          <AskBanner />
          <Tiles v={v} />
        </div>

        <div className="home2__side">
          {mode === 'live' ? (
            <>
              {others.length > 0 && (
                <section>
                  <SecHead icon={Radio} title="Other Live Matches" to="/matches?f=live" />
                  <div className="kcard list2">
                    {others.map((x) => {
                      const bat = x.batIdx >= 0 ? x.teams[x.batIdx] : null;
                      return (
                        <button key={x.id} type="button" className="list2__row" onClick={() => openMatch(x.id)}>
                          <StatePill state="live" small />
                          <span className="list2__name"><span><b>{x.teams[0].short}</b> vs <b>{x.teams[1].short}</b></span><small>{x.format}{x.series ? ` · ${x.series}` : ''}</small></span>
                          <span className="list2__score num">{bat?.score ? `${scoreOf(bat.score)} (${bat.score.overs} ov)` : ''}</span>
                          <ChevronRight size={18} aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
              <section>
                <SecHead icon={Trophy} title="Upcoming Matches" to="/matches?f=upcoming" />
                {upcoming.length ? (
                  <div className="stack2">
                    {upcoming.map((x) => {
                      const on = isWatching(x.id);
                      return (
                        <div key={x.id} className="kcard upc">
                          <button type="button" className="upc__teams" onClick={() => openMatch(x.id)}>
                            <TeamBadge team={x.teams[0]} size={40} /><b>{x.teams[0].short}</b><span className="muted">vs</span><b>{x.teams[1].short}</b><TeamBadge team={x.teams[1]} size={40} />
                          </button>
                          <div className="upc__when">
                            <b>{fmtDay(x.startsAt)} · {fmtClock(x.startsAt)}</b>
                            <small>{x.venue || x.series}</small>
                          </div>
                          <button type="button" className={`notify ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => { toggleWatch(x.id); toast(on ? 'Alert removed' : `We'll tell you when ${x.teams[0].short} v ${x.teams[1].short} starts`, 'ok'); }}>
                            {on ? <BellRing size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}{on ? 'On' : 'Notify'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : <div className="kcard empty2 empty2--sm"><CalendarDays size={22} aria-hidden="true" /><p>{real.data?.configured === false ? 'Real fixtures are not switched on' : 'No fixtures in the next few days'}</p></div>}
              </section>
              {trending.length > 0 && (
                <section>
                  <SecHead icon={Flame} title="Trending Insights" />
                  <div className="stack2">
                    {trending.map(({ x, e }) => (
                      <button key={x.id} type="button" className="kcard trend" onClick={() => openMatch(x.id)}>
                        <TrendingUp size={26} aria-hidden="true" />
                        <span><b>{x.teams[0].short} vs {x.teams[1].short}</b><small>{e.team.name} lead the run-rate estimate at {e.pct}% - {e.basis}.</small></span>
                        <ChevronRight size={20} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <>
              <section>
                <SecHead icon={Target} title="Predict the Next Over" to="/predict" text="Play" />
                <Link to="/predict" className="kcard promo2">
                  <div className="promo2__buckets"><span><b>0-5</b>Quiet</span><span><b>6-10</b>Steady</span><span><b>11+</b>Big</span></div>
                  <small>10 pts exact · 3 pts next bucket · leaderboard every match</small>
                </Link>
              </section>
              <section>
                <SecHead icon={Trophy} title="Top Fans" to="/leaderboard" />
                <div className="kcard list2">
                  {(m.leaderboard || []).slice(0, 3).map((r) => (
                    <div key={r.userId} className="list2__row list2__row--static">
                      <span className={`medal medal--${r.rank}`}>{r.rank}</span>
                      <span className="list2__name"><b>{r.name}</b></span>
                      <span className="list2__score num">{r.points} pts</span>
                    </div>
                  ))}
                  {!(m.leaderboard || []).length && <p className="muted pad">No scores yet - be the first to predict.</p>}
                </div>
              </section>
              <button type="button" className="kcard switchcta" onClick={() => onSwitchMode()}>
                <Globe2 size={26} aria-hidden="true" />
                <span><b>Follow real matches</b><small>Switch to live data: official scores from around the world</small></span>
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </>
          )}
          {mode === 'live' && (
            <button type="button" className="kcard switchcta" onClick={() => navigate('/predict')}>
              <Target size={26} aria-hidden="true" />
              <span><b>Pick the winners</b><small>10 points for a correct pick before the start, 5 once it is live</small></span>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
