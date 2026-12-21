import { Radio, CalendarDays, BarChart3, Trophy, Target, Flag, Sparkles, MessagesSquare, Award, ArrowRight, Zap, Activity } from 'lucide-react';
import { Link } from '../router.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { useRealMatches } from '../hooks/useRealMatches.js';
import HeroArt from '../components/HeroArt.jsx';
import MatchCard from '../components/MatchCard.jsx';
import { SectionHead, TeamBadge, fmtDay, fmtClock } from '../components/kit.jsx';
import { Empty } from '../components/ui.jsx';

function DemoScore({ m, teams }) {
  const live = m.live;
  if (!live) return <div className="skeleton" style={{ height: 120, borderRadius: 16 }} />;
  const cur = live.innings[live.current - 1];
  const [a, b] = m.match?.teams || [];
  const inn = (code) => live.innings.find((i) => i.battingTeam === code);
  const row = (t) => {
    const i = inn(t.code);
    return (
      <div className="duel__side">
        <span className="crest crest--sm" style={{ '--c': t.color }}>{t.code}</span>
        <div>
          <div className="duel__code">{t.short || t.code}</div>
          <div className="duel__score num">{i ? `${i.runs}/${i.wickets}` : '—'}</div>
          <div className="duel__ov num">{i ? `(${i.overs} ov)` : 'Yet to bat'}</div>
        </div>
      </div>
    );
  };
  let line = `Run rate ${cur?.runRate ?? '-'}`;
  if (live.status === 'complete' && live.result) line = live.result;
  else if (cur?.target) line = `${teams[cur.battingTeam]?.short} need ${Math.max(0, cur.target - cur.runs)} from ${live.oversPerInnings * 6 - cur.legalBalls} balls`;
  return (
    <Link to="/live" className="duel" aria-label="Open the live demo match">
      <div className="duel__meta"><span className="pill pill--live pill--xs"><span className="pulse" />Live</span><span className="sim-tag">Simulated demo</span><span>T{live.oversPerInnings} · Match {live.cycle}</span></div>
      <div className="duel__row">{a && row(a)}<span className="duel__vs">vs</span>{b && row(b)}</div>
      <div className="duel__line">{line}</div>
    </Link>
  );
}

function UpcomingRow({ m }) {
  return (
    <Link to={`/matches/${encodeURIComponent(m.id)}`} className="up-row">
      <span className="up-row__flags"><TeamBadge team={m.teams[0]} size={30} /><TeamBadge team={m.teams[1]} size={30} /></span>
      <span className="up-row__main"><b>{m.teams[0]?.short} vs {m.teams[1]?.short}</b><small>{m.format} · {m.series || m.name}</small></span>
      <span className="up-row__time"><b>{fmtClock(m.startsAt)}</b><small>{fmtDay(m.startsAt)}</small></span>
    </Link>
  );
}

export default function Home({ m, teams }) {
  const { user, openAuth } = useAuth();
  const { isFollowing } = usePrefs();
  const real = useRealMatches();
  const list = real.data?.matches || [];
  const fav = (x) => (x.teams.some((t) => isFollowing(t.name)) ? 0 : 1);
  const live = list.filter((x) => x.state === 'live').sort((a, b) => fav(a) - fav(b));
  const upcoming = list.filter((x) => x.state === 'upcoming').sort((a, b) => fav(a) - fav(b) || Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const results = list.filter((x) => x.state === 'result').sort((a, b) => fav(a) - fav(b));
  const cur = m.live?.innings[m.live.current - 1];
  const nextOver = cur && !cur.complete ? Math.floor(cur.legalBalls / 6) + 2 : 1;
  const top = (m.leaderboard || []).slice(0, 5);

  return (
    <div className="home">
      <section className="hero-banner" aria-labelledby="hb-title">
        <div className="hero-banner__text">
          <span className="pill pill--live"><span className="pulse" />Live now</span>
          <h1 id="hb-title" className="display">Cricket. <em>Live.</em><br />Like never before.</h1>
          <p>Ball-by-ball scores, official results from around the world, over predictions, fan chat, and an AI that answers only from real match data.</p>
          <div className="hero-banner__cta">
            <Link to="/live" className="btn btn--primary btn--lg">Explore live<ArrowRight size={18} aria-hidden="true" /></Link>
            <Link to="/matches" className="btn btn--outline btn--lg">Real matches</Link>
          </div>
        </div>
        <HeroArt className="hero-banner__art" />
      </section>

      <div className="home-grid">
        <section className="card">
          <SectionHead icon={Radio} title="Live scores" to="/matches?f=live" />
          <div className="card__body stack">
            <DemoScore m={m} teams={teams} />
            {live.slice(0, 2).map((x) => <MatchCard key={x.id} m={x} compact />)}
            {real.data?.configured && !live.length && <p className="muted-note"><Activity size={14} aria-hidden="true" />No real match is live right now. The demo match never stops.</p>}
          </div>
        </section>

        <section className="card">
          <SectionHead icon={CalendarDays} title="Upcoming matches" to="/matches?f=upcoming" />
          <div className="card__body">
            {!real.data && real.loading && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 54, marginBottom: 8 }} />)}
            {real.data && !real.data.configured && <Empty icon={CalendarDays} title="Real fixtures are not switched on" />}
            {real.data?.configured && !upcoming.length && <Empty icon={CalendarDays} title="No fixtures in the next few days" />}
            <div className="up-list">{upcoming.slice(0, 4).map((x) => <UpcomingRow key={x.id} m={x} />)}</div>
          </div>
        </section>

        <section className="card card--dark promo">
          <div className="promo__body">
            <span className="promo__icon"><BarChart3 size={22} aria-hidden="true" /></span>
            <h2 className="display display--sm">Match <em>insights</em></h2>
            <p>Run-rate worm, runs per over, partnerships, momentum and the wicket timeline, all worked out from the live ball-by-ball data.</p>
            <Link to="/insights" className="btn btn--primary btn--sm">Open insights<ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
        </section>

        <section className="card card--dark">
          <SectionHead icon={Target} title="Predict the next over" />
          <div className="card__body">
            <p className="promo-over"><b>Over {nextOver}</b> · how many runs?</p>
            <div className="mini-buckets">
              {[['0-5', 'Quiet'], ['6-10', 'Steady'], ['11+', 'Big over']].map(([r, l]) => (
                <Link key={r} to="/live?tab=predict" className="mini-bucket"><b>{r}</b><small>{l}</small></Link>
              ))}
            </div>
            <p className="rules-line"><Trophy size={13} aria-hidden="true" />10 pts exact · 3 pts next bucket</p>
            {!user && <button className="btn btn--primary btn--block" onClick={() => openAuth('signup')}>Join free to predict</button>}
          </div>
        </section>

        <section className="card">
          <SectionHead icon={Trophy} title="Top fans" to="/leaderboard" />
          <div className="card__body">
            {!top.length ? <Empty icon={Trophy} title="No scores yet">Be the first to predict an over.</Empty> : (
              <ol className="mini-board">
                {top.map((r, i) => (
                  <li key={r.userId} className={user && r.userId === user.id ? 'is-me' : ''}>
                    <span className={`medal medal--${i + 1}`}>{i + 1}</span>
                    <span className="mini-board__name">{r.name}</span>
                    <span className="mini-board__pts num">{r.points} pts</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        <section className="card">
          <SectionHead icon={Flag} title="Latest results" to="/matches?f=result" />
          <div className="card__body stack">
            {results.slice(0, 3).map((x) => <MatchCard key={x.id} m={x} compact />)}
            {!results.length && <Empty icon={Flag} title={real.data && !real.data.configured ? "Real results are not switched on" : real.data ? "No recent results" : "Loading results"} />}
          </div>
        </section>
      </div>

      <section className="features" aria-label="What you can do">
        {[
          [Zap, 'Real-time cricket', 'Every ball to every fan in under a second'],
          [Sparkles, 'AI insights', 'Commentary and answers grounded in data'],
          [Target, 'Predictions', 'Call the next over, climb the table'],
          [MessagesSquare, 'Fan chat', 'Talk to the stands, kept friendly by AI'],
          [Award, 'Achievements', 'Badges for streaks and sharp calls'],
        ].map(([Icon, t, d]) => (
          <div key={t} className="feature"><Icon size={20} aria-hidden="true" /><b>{t}</b><small>{d}</small></div>
        ))}
      </section>
    </div>
  );
}
