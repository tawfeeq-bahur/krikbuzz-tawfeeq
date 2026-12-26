import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home as HomeIcon, BarChart3, Trophy, CalendarDays, Bell, LogOut, Settings as Gear, User, Repeat, ShieldCheck, Medal, CloudOff, LineChart, Search, ChevronRight, ListChecks, Users, Shield, Award, Flag, UsersRound } from 'lucide-react';
import { useMatch } from './hooks/useMatch.js';
import { useAuth } from './hooks/useAuth.jsx';
import { usePrefs } from './hooks/usePrefs.jsx';
import { usePushSync } from './hooks/usePush.js';
import { useMode, isDemoId } from './hooks/useMode.jsx';
import { useNotifications } from './hooks/useNotifications.jsx';
import { useRealMatches } from './hooks/useRealMatches.js';
import { useRealDetail } from './hooks/useRealDetail.js';
import { useDemoMatches } from './hooks/useDemoMatches.js';
import { useRoute, Link, navigate } from './router.jsx';
import { realView, demoView, demoRow } from './lib/match.js';
import { didCall } from './lib/calls.js';
import AuthDialog from './components/AuthDialog.jsx';
import NamePrompt from './components/NamePrompt.jsx';
import { Avatar, Logo, useToast } from './components/ui.jsx';
import { AskFab, openAsk } from './components/AskKrik.jsx';
import Stats from './pages/Stats.jsx';
import Welcome from './pages/Welcome.jsx';
import Matches, { matchesUrl } from './pages/Matches.jsx';
import Scorecard from './pages/Scorecard.jsx';
import Predict from './pages/Predict.jsx';
import ChatPage from './pages/ChatPage.jsx';
import AskPage from './pages/AskPage.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Profile from './pages/Profile.jsx';
import Notifications from './pages/Notifications.jsx';
import Settings from './pages/Settings.jsx';
import Admin from './pages/Admin.jsx';
import Result from './pages/Result.jsx';
import Leagues, { League } from './pages/Leagues.jsx';
import Reset from './pages/Reset.jsx';
import Privacy from './pages/Privacy.jsx';
import NotFound from './pages/NotFound.jsx';
import Tour from './components/Tour.jsx';
import BellBox from './components/BellBox.jsx';
import { Standings, Players, Teams, TeamPage, Records, Results, StatsSheet } from './pages/Season.jsx';
import Hero from './components/Hero.jsx';

const NAV = {
  home: { to: '/', label: 'Home', icon: HomeIcon, live: true },
  matches: { to: '/matches', label: 'Matches', icon: CalendarDays },
  results: { to: '/results', label: 'Results', icon: Flag },
  predict: { to: '/predict', label: 'Predict', icon: Trophy },
  fans: { to: '/leaderboard', label: 'Leaderboard', short: 'Ranks', icon: Medal },
  leagues: { to: '/leagues', label: 'Friends leagues', icon: UsersRound },
  standings: { to: '/standings', label: 'Standings', icon: ListChecks },
  players: { to: '/players', label: 'Players', icon: Users },
  teams: { to: '/teams', label: 'Teams', icon: Shield },
  records: { to: '/records', label: 'Records', icon: Award },
};
const SIDE = [
  ['Watch', [NAV.home, NAV.matches, NAV.results]],
  ['Play', [NAV.predict, NAV.fans, NAV.leagues]],
  ['Stats', [NAV.standings, NAV.players, NAV.teams, NAV.records]],
];
// Phones: four pages, then Stats, which opens a sheet with the season pages.
const TABS = [NAV.home, NAV.matches, NAV.predict, NAV.fans];
const SEASON_PATHS = ['/standings', '/players', '/teams', '/records', '/results'];
const TITLES = { privacy: 'Privacy policy', '': 'Match centre', matches: 'Matches', scorecard: 'Match centre', predict: 'Predict', ask: 'Ask Krik', leaderboard: 'Leaderboard', standings: 'Standings', players: 'Players', teams: 'Teams', records: 'Records', results: 'Results', leagues: 'Friends leagues', reset: 'New password', stats: 'Statistics', profile: 'Profile', notifications: 'Notifications', settings: 'Settings', admin: 'Admin', welcome: 'Welcome' };
const STATE_ORDER = { live: 0, upcoming: 1, result: 2 };

/** Which tab is current. A match opened from the list (/matches/:id) is a scorecard. */
function currentTab(parts) {
  if (!parts.length) return '/';
  if (parts[0] === 'scorecard') return '/';
  if (parts[0] === 'matches') return parts.length === 2 ? '/' : '/matches';
  return `/${parts[0]}`;
}

/** Someone opened a link to a real match without an account. */
function RealGate({ onOpen }) {
  return (
    <div className="page">
      <section className="pdx lgj">
        <h1>This is a real match</h1>
        <p>Official scores need a free account. The match opens as soon as you sign in.</p>
        <button type="button" className="btn btn--primary" onClick={onOpen}>Create an account or sign in</button>
        <Link to="/" className="tbtn">Watch a simulated match instead</Link>
      </section>
    </div>
  );
}

/** Privacy policy stands alone: logo, the text, a way back. No navigation, search or match data around it. */
export default function App() {
  const route = useRoute();
  if (route.path === '/privacy') {
    return (
      <div className="legal">
        <header className="legal__bar">
          <Link to="/" aria-label="Krikbuzz home"><Logo variant="wide" size={48} /></Link>
          <Link to="/" className="btn btn--secondary btn--sm">Back to Krikbuzz</Link>
        </header>
        <main id="main" className="legal__main"><Privacy /></main>
        <footer className="legal__foot">Krikbuzz Live</footer>
      </div>
    );
  }
  return <Shell />;
}

function Shell() {
  const route = useRoute();
  const toast = useToast();
  const { user, isGuest, openAuth, logout, dialog } = useAuth();
  // A name is asked for only when an action needs one.
  const [askName, setAskName] = useState(false);
  useEffect(() => { const ask = () => setAskName(true); window.addEventListener('kb:askname', ask); return () => window.removeEventListener('kb:askname', ask); }, []);
  useEffect(() => { if (user) setAskName(false); }, [user]);
  const skipName = useCallback(() => { setAskName(false); window.dispatchEvent(new Event('kb:noname')); }, []);
  const { prefs, toggleWatch } = usePrefs();
  const { mode, setMode, focusId, setFocusId, demoId, setDemoId } = useMode();
  usePushSync(demoId);
  const notes = useNotifications();
  const [menu, setMenu] = useState(false);
  const [stats, setStats] = useState(false);
  const closeStats = useCallback(() => setStats(false), []);
  const [overTick, setOverTick] = useState(0);
  const [announce, setAnnounce] = useState('');
  const [wantLive, setWantLive] = useState(false);
  const p = route.parts;

  // Old routes from earlier versions.
  useEffect(() => {
    if (p[0] === 'live') navigate('/', { replace: true });
    else if (p[0] === 'insights') navigate('/', { replace: true });
    else if (p[0] === 'scorecard' && p.length === 1) navigate(`/${route.query.toString() ? `?${route.query}` : ''}`, { replace: true });
  }, [route.path]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- demo match: connected only when the simulator is what the fan is watching
  const wantDemo = mode === 'demo' || p[0] === 'admin';
  const m = useMatch(wantDemo ? demoId : null, {
    onOver: (o) => {
      setOverTick((t) => t + 1);
      if (mode === 'demo' && o.settled && user && didCall(o.matchId, o) && prefs.notify.predictions) {
        notes.add({ mode: 'demo', type: 'prediction', title: 'Prediction results are in', body: `Over ${o.over + 1} went for ${o.runs} runs (${o.bucket}).`, to: '/predict', key: `over-${o.matchId}-${o.cycle}-${o.innings}-${o.over}` });
        toast(`Over ${o.over + 1} went for ${o.runs}. Your points are in.`, 'info');
      }
    },
    onCaughtUp: (n) => mode === 'demo' && toast(`Back online. Caught up on ${n} ball${n === 1 ? '' : 's'}.`, 'ok'),
  });
  const demo = useMemo(() => demoView(m), [m]);
  const demoList = useDemoMatches(mode === 'demo');
  const demoViews = useMemo(() => demoList.map(demoRow), [demoList]);
  const openDemo = useCallback((id, to) => { setDemoId(id); try { sessionStorage.setItem('kb.picked', '1'); } catch { /* private mode */ } navigate(to || `/matches/${id}`); }, [setDemoId]);
  // Older alerts link to /?match=<id>; a saved match that no longer exists falls back to the first.
  const linked = route.query.get('match');
  useEffect(() => { if (linked) setDemoId(linked); }, [linked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (demoList.length && !demoList.some((x) => x.id === demoId)) setDemoId('demo'); }, [demoList, demoId]); // eslint-disable-line react-hooks/exhaustive-deps
  const teamName = useCallback((code) => m.match?.teams.find((t) => t.code === code)?.name || code, [m.match]);

  // ---- real matches
  const real = useRealMatches();
  const views = useMemo(() => (real.data?.matches || []).map((x) => realView(x))
    .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || (a.state === 'result' ? Date.parse(b.startsAt || 0) - Date.parse(a.startsAt || 0) : Date.parse(a.startsAt || 0) - Date.parse(b.startsAt || 0))), [real.data]);
  const pathId = (p[0] === 'scorecard' || p[0] === 'matches') && p[1] ? decodeURIComponent(p[1]) : null;
  const routeId = pathId && !isDemoId(pathId) ? pathId : null;
  // A link to one match opens that match, whichever data source it needs.
  useEffect(() => {
    if (!pathId) return;
    if (isDemoId(pathId)) { if (mode !== 'demo') setMode('demo'); if (demoId !== pathId) setDemoId(pathId); } else if (mode === 'demo') pick('live');
  }, [pathId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (routeId && routeId !== focusId) setFocusId(routeId); }, [routeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const autoFocus = views.find((x) => x.state === 'live' && x.teams.some((t) => prefs.follow.some((f) => f.toLowerCase() === t.name.toLowerCase()))) || views.find((x) => x.state === 'live' && x.target) || views.find((x) => x.state === 'live') || views.find((x) => x.state === 'upcoming') || views[0];
  const focusRow = views.find((x) => x.id === (routeId || focusId)) || (routeId ? null : autoFocus);
  const detail = useRealDetail(mode === 'live' ? (routeId || focusRow?.id) : null);
  const liveV = useMemo(() => {
    const row = (real.data?.matches || []).find((x) => x.id === (routeId || focusRow?.id)) || detail.data?.match;
    return row ? realView(row, detail.data?.scorecard || null) : null;
  }, [real.data, routeId, focusRow?.id, detail.data]);
  const v = mode === 'demo' ? demo : liveV;
  const openMatch = useCallback((id, to) => { setFocusId(id); try { sessionStorage.setItem('kb.picked', '1'); } catch { /* private mode */ } navigate(to || `/matches/${encodeURIComponent(id)}`); }, [setFocusId]);
  // Real matches start on the match list. The simulator starts on Home, under the featured carousel.
  const picked = () => { try { return sessionStorage.getItem('kb.picked') === '1'; } catch { return true; } };
  useEffect(() => {
    if (mode === 'live' && user && route.path === '/' && !linked && !picked()) navigate('/matches', { replace: true });
  }, [mode, user, route.path]); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = mode === 'demo'
    ? { kind: 'socket', conn: m.conn }
    : { kind: 'poll', at: detail.data?.fetchedAt || real.data?.fetchedAt, loading: detail.loading || real.loading, onRefresh: () => { detail.reload(); real.refresh(); } };

  // ---- mode: live data needs an account
  const pick = (next) => {
    if (next === 'live' && (!user || isGuest)) { setWantLive(true); openAuth('signup'); return; }
    setMode(next);
    if (route.path === '/welcome') navigate(next === 'live' ? '/matches' : '/', { replace: true });
  };
  useEffect(() => { if (wantLive && user && !isGuest) { setWantLive(false); setMode('live'); if (route.path === '/welcome') navigate('/matches', { replace: true }); } }, [wantLive, user]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (wantLive && !dialog && !user) setWantLive(false); }, [dialog]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- alerts: watched real matches going live
  useEffect(() => {
    for (const x of views) {
      if (x.state === 'live' && (prefs.watch || []).includes(x.id)) {
        notes.add({ mode: 'live', type: 'innings', title: `${x.teams[0].short} v ${x.teams[1].short} has started`, body: x.series, to: `/scorecard/${x.id}`, key: `watch-${x.id}` });
        toast(`${x.teams[0].name} v ${x.teams[1].name} has started`, 'info');
        toggleWatch(x.id);
      }
    }
  }, [views]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- demo match moments: notification centre + polite screen-reader announcements
  const seenSeq = useRef(null);
  useEffect(() => { seenSeq.current = null; setAnnounce(''); }, [demoId]);
  useEffect(() => {
    const b = m.balls[m.balls.length - 1];
    if (!b) return;
    if (seenSeq.current === null) { seenSeq.current = b.seq; return; }
    if (b.seq <= seenSeq.current) return;
    seenSeq.current = b.seq;
    if (mode !== 'demo') return;
    const t = m.match?.teams.find((x) => x.code === b.battingTeam);
    if (!t) return;
    const score = `${t.short} ${b.score.runs}/${b.score.wickets} (${b.score.overs})`;
    const recent = !b.ts || Date.now() - b.ts < 60_000;
    const N = prefs.notify;
    if (b.isWicket && N.wickets) {
      setAnnounce(`Wicket. ${b.dismissed} is out. ${score}`);
      if (recent) notes.add({ mode: 'demo', type: 'wicket', title: `Wicket: ${b.dismissed}`, body: `${b.bowler} takes the wicket. ${score}`, to: `/matches/${b.matchId}`, key: `${b.matchId}-b${b.seq}` });
    } else if ((b.isSix || b.isFour) && N.boundaries) {
      setAnnounce(`${b.isSix ? 'Six' : 'Four'} by ${b.batter}. ${score}`);
      if (recent) notes.add({ mode: 'demo', type: b.isSix ? 'six' : 'four', title: `${b.isSix ? 'Six' : 'Four'}: ${b.batter}`, body: `Off ${b.bowler}. ${score}`, to: `/matches/${b.matchId}`, key: `${b.matchId}-b${b.seq}` });
    }
    if (b.endOfOver && !b.endOfInnings && N.overs) {
      setAnnounce(`End of over ${b.over + 1}. ${score}`);
      if (recent) notes.add({ mode: 'demo', type: 'over', title: `End of over ${b.over + 1}`, body: `${b.overRuns ?? ''} runs off the over. ${score}`, to: `/matches/${b.matchId}`, key: `${b.matchId}-o${b.cycle}-${b.innings}-${b.over}` });
    }
    if (b.endOfInnings && N.innings) {
      const title = b.endOfMatch ? 'Match result' : 'Innings break';
      const body = b.endOfMatch && b.result ? b.result : `${t.name} finish on ${b.score.runs}/${b.score.wickets} (${b.score.overs})`;
      setAnnounce(`${title}. ${body}`);
      if (recent) notes.add({ mode: 'demo', type: 'innings', title, body, to: b.endOfMatch ? `/results/${b.matchId}/${b.cycle}` : `/matches/${b.matchId}`, key: `${b.matchId}-i${b.cycle}-${b.innings}` });
    }
  }, [m.lastSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setMenu(false); setStats(false); }, [route.path]);
  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => { if (!e.target.closest?.('.acct')) setMenu(false); };
    const key = (e) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key); };
  }, [menu]);
  // On the match list the top search filters as you type, and follows the page's own filter.
  const searchRef = useRef(null);
  const onList = p[0] === 'matches' && p.length === 1;
  const listQ = onList ? route.query.get('q') || '' : '';
  useEffect(() => { if (searchRef.current && searchRef.current.value !== listQ) searchRef.current.value = listQ; }, [listQ, route.path]);
  useEffect(() => { document.title = `${TITLES[p[0] || ''] || 'Krikbuzz'} | Krikbuzz Live`; }, [route.path]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsChoice = route.path === '/welcome' || (mode === 'live' && (!user || isGuest) && !['reset', 'leagues', 'results', 'privacy'].includes(p[0]));
  const liveCount = real.data?.configured ? views.filter((x) => x.state === 'live').length : null;

  if (needsChoice) {
    return (
      <div className="app app--bare">
        <Welcome current={mode} live={liveCount} onPick={pick} expired={mode === 'live' && !user} />
        <AuthDialog />
      </div>
    );
  }

  const ctx = { mode, v, views, m, real, demo, demoViews, detail, fresh, overTick, openMatch, openDemo, teamName, onSwitchMode: () => navigate('/welcome') };
  let page;
  if (routeId && mode === 'demo') page = <RealGate onOpen={() => pick('live')} />;
  else if (p.length === 0 || (p[0] === 'scorecard' && p.length <= 2) || (p[0] === 'matches' && p.length === 2)) page = <Scorecard key={v?.id || 'none'} {...ctx} />;
  else if (p[0] === 'matches' && p.length === 1) page = <Matches {...ctx} query={route.query} />;
  else if (p[0] === 'predict' && p.length === 1) page = <Predict {...ctx} />;
  else if (p[0] === 'chat' && p.length === 1) page = <ChatPage {...ctx} />;
  else {
    if (p[0] === 'ask' && p.length === 1) page = <AskPage {...ctx} />;
    else if (p[0] === 'standings' && p.length === 1) page = <Standings demoViews={demoViews} openDemo={(id, to) => { if (mode !== 'demo') setMode('demo'); openDemo(id, to); }} />;
    else if (p[0] === 'players' && p.length === 1) page = <Players />;
    else if (p[0] === 'teams' && p.length === 1) page = <Teams demoViews={demoViews} openDemo={(id, to) => { if (mode !== 'demo') setMode('demo'); openDemo(id, to); }} />;
    else if (p[0] === 'teams' && p.length === 2) page = <TeamPage code={decodeURIComponent(p[1]).toUpperCase()} openDemo={(id) => { if (mode !== 'demo') setMode('demo'); openDemo(id); }} />;
    else if (p[0] === 'records' && p.length === 1) page = <Records />;
    else if (p[0] === 'results' && p.length === 1) page = <Results />;
    else if (p[0] === 'results' && p.length === 3) page = <Result id={p[1]} cycle={p[2]} />;
    else if (p[0] === 'leagues' && p.length === 1) page = <Leagues />;
    else if (p[0] === 'leagues' && p.length === 2) page = <League code={p[1]} overTick={overTick} />;
    else if (p[0] === 'reset' && p.length === 1) page = <Reset />;
    else if (p[0] === 'privacy' && p.length === 1) page = <Privacy />;
    else if (p[0] === 'leaderboard' && p.length === 1) page = <Leaderboard overTick={overTick} mode={mode} query={route.query} demoId={demoId} m={m} views={views} openMatch={openMatch} onSwitchMode={ctx.onSwitchMode} />;
    else if (p[0] === 'profile' && p.length === 1) page = <Profile match={m.match} />;
    else if (p[0] === 'stats' && p.length === 1) page = <Stats mode={mode} />;
    else if (p[0] === 'notifications' && p.length === 1) page = <Notifications mode={mode} />;
    else if (p[0] === 'settings' && p.length === 1) page = <Settings mode={mode} onSwitchMode={() => navigate('/welcome')} />;
    else if (p[0] === 'admin' && p.length === 1) page = <Admin m={m} real={real} />;
    else if (p[0] === 'live' || p[0] === 'insights') page = null;
    else page = <NotFound />;
  }
  const unread = notes.forMode(mode).filter((x) => !x.read).length;
  const go = (to) => { setMenu(false); navigate(to); };
  const tab = currentTab(p);
  const title = TITLES[p[0] || ''] || 'Krikbuzz';
  const search = (e) => { e.preventDefault(); navigate(matchesUrl({ q: searchRef.current.value, f: onList ? route.query.get('f') : null })); };
  const conn = mode === 'demo'
    ? (m.conn === 'live' ? <span className="cchip cchip--ok"><span className="dot" />Live{m.viewers ? <span className="cchip__x num">{m.viewers.toLocaleString()} watching</span> : null}</span>
      : m.conn === 'offline' ? <span className="cchip cchip--off"><CloudOff size={13} aria-hidden="true" />Offline</span>
        : <span className="cchip cchip--warn"><span className="dot" />{m.conn === 'reconnecting' ? 'Reconnecting…' : 'Connecting…'}</span>)
    : liveCount !== null ? <span className="cchip cchip--ok"><span className="dot" />{liveCount} live now</span> : null;
  const navLink = (n) => (
    <li key={n.to}><Link to={n.to} className="nav__a" aria-current={tab === n.to ? 'page' : undefined}><n.icon size={18} aria-hidden="true" /><span>{n.label}</span>
      {n.live && v?.state === 'live' && <span className="nav__live" aria-label="live" />}
    </Link></li>
  );

  return (
    <div className="app">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="sr-only" aria-live="polite" role="status">{announce}</div>

      <aside className="side" aria-label="Main">
        <Link className="brand" to="/" aria-label="Krikbuzz home"><Logo variant="wide" size={56} /></Link>
        <nav className="nav" aria-label="Sections">
          {SIDE.map(([h, items]) => (
            <div key={h} className="nav__g">
              <p className="nav__h">{h}</p>
              <ul>{items.map(navLink)}</ul>
            </div>
          ))}
        </nav>
        <div className="side__foot">
          <div className="source">
            <p className="source__h">Data source</p>
            <div className="source__seg" role="group" aria-label="Data source">
              <button type="button" aria-pressed={mode === 'demo'} onClick={() => mode !== 'demo' && pick('demo')}>Simulator</button>
              <button type="button" aria-pressed={mode === 'live'} onClick={() => mode !== 'live' && pick('live')}>Real matches</button>
            </div>
            <p className="source__note">{mode === 'demo' ? 'Real team names, made-up players, a ball every few seconds.' : 'Official scores from CricketData.org.'}</p>
          </div>
          {user ? (
            <Link to="/profile" className="me"><Avatar name={user.name} /><span className="me__t"><b>{user.name}</b><small>{isGuest ? 'Simulator guest' : user.role === 'admin' ? 'Admin' : 'Fan'}</small></span><ChevronRight size={16} aria-hidden="true" /></Link>
          ) : (
            <button type="button" className="btn btn--secondary btn--block" onClick={() => openAuth('login')}>Sign in</button>
          )}
        </div>
      </aside>

      <div className="frame">
        <header className="top">
          <Link className="brand brand--top" to="/" aria-label="Krikbuzz home"><Logo variant="wide" size={36} /></Link>
          <p className="top__title">{title}</p>
          <form className="top__search" role="search" onSubmit={search}>
            <Search size={16} aria-hidden="true" />
            <input name="q" type="search" ref={searchRef} placeholder="Search teams, leagues, matches" aria-label="Search matches" onChange={(e) => onList && navigate(matchesUrl({ q: e.target.value, f: route.query.get('f') }), { replace: true })} />
          </form>
          <div className="top__end">
            {conn}
            <button type="button" className="askbtn" onClick={openAsk} aria-label="Ask Krik about this match">Ask</button>
            <BellBox mode={mode} path={route.path} />
            {user ? (
              <div className="acct">
                <button type="button" className="avatarbtn" onClick={() => setMenu((x) => !x)} aria-haspopup="menu" aria-expanded={menu} aria-label={`Account menu for ${user.name}`}><Avatar name={user.name} /></button>
                {menu && (
                  <div className="menu" role="menu">
                    <div className="menu__who"><Avatar name={user.name} size="md" /><b>{user.name}</b><small>{isGuest ? 'Simulator guest' : user.email}</small></div>
                    {isGuest && <button type="button" className="menu__item" role="menuitem" onClick={() => { setMenu(false); openAuth('signup'); }}><User size={17} aria-hidden="true" />Create an account</button>}
                    {user.verifyPending && <button type="button" className="menu__item" role="menuitem" onClick={() => { setMenu(false); openAuth('verify'); }}><ShieldCheck size={17} aria-hidden="true" />Enter your email code</button>}
                    <button type="button" className="menu__item" role="menuitem" autoFocus onClick={() => go('/profile')}><User size={17} aria-hidden="true" />Profile</button>
                    <button type="button" className="menu__item" role="menuitem" onClick={() => go('/stats')}><LineChart size={17} aria-hidden="true" />Statistics</button>
                    <button type="button" className="menu__item" role="menuitem" onClick={() => go('/settings')}><Gear size={17} aria-hidden="true" />Settings</button>
                    {user.role === 'admin' && <button type="button" className="menu__item" role="menuitem" onClick={() => go('/admin')}><ShieldCheck size={17} aria-hidden="true" />Admin</button>}
                    <div className="menu__sep" />
                    <button type="button" className="menu__item" role="menuitem" onClick={() => go('/welcome')}><Repeat size={17} aria-hidden="true" />Switch to {mode === 'demo' ? 'real matches' : 'the simulator'}</button>
                    <button type="button" className="menu__item menu__item--danger" role="menuitem" onClick={() => { logout(); setMenu(false); toast('Signed out', 'info'); }}><LogOut size={17} aria-hidden="true" />Sign out</button>
                  </div>
                )}
              </div>
            ) : (
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => openAuth('login')}>Sign in</button>
            )}
          </div>
        </header>

        <main id="main" className="main">
          {mode === 'demo' && m.conn === 'offline' && <div className="banner" role="alert"><CloudOff size={16} aria-hidden="true" />You're offline. Scores will catch up when you reconnect.</div>}
          {mode === 'live' && real.error && !real.data && <div className="banner banner--err" role="alert">Matches couldn't load: {real.error}<button type="button" className="tbtn" onClick={() => real.refresh()}>Try again</button></div>}
          {mode === 'demo' && p.length === 0 && (
            <Hero rows={demoViews} onWatch={(id) => {
              openDemo(id, '/');
              setTimeout(() => {
                const el = document.querySelector('#main .hero + .page');
                if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
              }, 350);
            }} />
          )}
          {mode === 'demo' && p.length === 0 && <p className="simline">These matches are simulated, so one is always on. <button type="button" onClick={() => pick('live')}>Follow real matches</button></p>}
          {page}
          <footer className="foot">
            <span>{mode === 'demo' ? 'Simulated matches: real team names, made-up players. Logos from Wikipedia.' : 'Scores from CricketData.org. Flags from flagcdn.com.'} Ask Krik answers only from match data.</span>
            <Link to="/privacy">Privacy policy</Link>
            <span>Krikbuzz Live</span>
          </footer>
        </main>
      </div>

      <AskFab v={v} button={false} />
      <Tour user={user} home={p.length === 0} />
      <nav className="tabs" aria-label="Sections">
        {TABS.map((n) => (
          <Link key={n.to} to={n.to} className="tab" aria-current={tab === n.to || (n === NAV.fans && tab === '/leagues') ? 'page' : undefined}>
            <n.icon size={20} aria-hidden="true" />
            <span>{n.short || n.label}</span>
          </Link>
        ))}
        <button type="button" className="tab" aria-haspopup="dialog" aria-expanded={stats} aria-current={SEASON_PATHS.includes(tab) ? 'page' : undefined} onClick={() => setStats(true)}>
          <BarChart3 size={20} aria-hidden="true" />
          <span>Stats</span>
        </button>
      </nav>
      {stats && <StatsSheet here={tab} onClose={closeStats} />}
      {askName && !user && !dialog && <NamePrompt onSkip={skipName} />}
      <AuthDialog />
    </div>
  );
}
