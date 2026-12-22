import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home as HomeIcon, BarChart3, Trophy, MessageCircle, HelpCircle, Bell, LogOut, Settings as Gear, User, Users, WifiOff, CloudOff, RefreshCw, CalendarDays, Repeat } from 'lucide-react';
import { useMatch } from './hooks/useMatch.js';
import { useAuth } from './hooks/useAuth.jsx';
import { usePrefs } from './hooks/usePrefs.jsx';
import { useMode } from './hooks/useMode.jsx';
import { useNotifications } from './hooks/useNotifications.jsx';
import { useRealMatches } from './hooks/useRealMatches.js';
import { useRealDetail } from './hooks/useRealDetail.js';
import { useRoute, Link, navigate } from './router.jsx';
import { realView, demoView } from './lib/match.js';
import AuthDialog from './components/AuthDialog.jsx';
import { Logo, useToast } from './components/ui.jsx';
import { AskFab } from './components/AskKrik.jsx';
import Welcome from './pages/Welcome.jsx';
import Home from './pages/Home.jsx';
import Matches from './pages/Matches.jsx';
import Scorecard from './pages/Scorecard.jsx';
import Predict from './pages/Predict.jsx';
import ChatPage from './pages/ChatPage.jsx';
import AskPage from './pages/AskPage.jsx';
import Live from './pages/Live.jsx';
import Insights from './pages/Insights.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Profile from './pages/Profile.jsx';
import Notifications from './pages/Notifications.jsx';
import Settings from './pages/Settings.jsx';
import NotFound from './pages/NotFound.jsx';

export const DEMO_ID = 'demo';

const TABS = [
  { to: '/', label: 'Home', icon: HomeIcon },
  { to: '/scorecard', label: 'Scorecard', icon: BarChart3 },
  { to: '/predict', label: 'Predict', icon: Trophy },
  { to: '/chat', label: 'Chat', icon: MessageCircle },
  { to: '/ask', label: 'Ask', icon: HelpCircle },
];
const TOPNAV = [TABS[0], { to: '/matches', label: 'Matches', icon: CalendarDays }, TABS[1], TABS[2], TABS[3], { to: '/leaderboard', label: 'Leaderboard', icon: Trophy }, TABS[4]];
const isActive = (path, to) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`));
const STATE_ORDER = { live: 0, upcoming: 1, result: 2 };

export default function App() {
  const route = useRoute();
  const toast = useToast();
  const { user, openAuth, logout, dialog } = useAuth();
  const { prefs, toggleWatch } = usePrefs();
  const { mode, setMode, focusId, setFocusId } = useMode();
  const notes = useNotifications();
  const [menu, setMenu] = useState(false);
  const [overTick, setOverTick] = useState(0);
  const [announce, setAnnounce] = useState('');
  const [wantLive, setWantLive] = useState(false);

  useEffect(() => { document.documentElement.dataset.theme = 'dark'; }, []);

  // ---- demo match (always connected: live chip, online count, notifications)
  const m = useMatch(DEMO_ID, {
    onOver: (o) => {
      setOverTick((t) => t + 1);
      if (mode === 'demo' && o.settled && user && prefs.notify.predictions) {
        notes.add({ type: 'prediction', title: 'Prediction results are in', body: `Over ${o.over + 1} went for ${o.runs} runs (${o.bucket}). Check your points.`, to: '/predict', key: `over-${o.cycle}-${o.innings}-${o.over}` });
        toast(`Over ${o.over + 1} went for ${o.runs} (${o.bucket}). Points are in!`, 'info');
      }
    },
    onCaughtUp: (n) => mode === 'demo' && toast(`Back online - caught up on ${n} ball${n === 1 ? '' : 's'}`, 'ok'),
  });
  const demo = useMemo(() => demoView(m), [m]);
  const teamName = useCallback((code) => m.match?.teams.find((t) => t.code === code)?.name || code, [m.match]);

  // ---- real matches
  const real = useRealMatches();
  const views = useMemo(() => (real.data?.matches || []).map((x) => realView(x))
    .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || (a.state === 'result' ? Date.parse(b.startsAt || 0) - Date.parse(a.startsAt || 0) : Date.parse(a.startsAt || 0) - Date.parse(b.startsAt || 0))), [real.data]);
  const p = route.parts;
  const routeId = (p[0] === 'scorecard' || p[0] === 'matches') && p[1] ? decodeURIComponent(p[1]) : null;
  useEffect(() => { if (routeId && routeId !== focusId) setFocusId(routeId); }, [routeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const autoFocus = views.find((x) => x.state === 'live' && x.teams.some((t) => prefs.follow.some((f) => f.toLowerCase() === t.name.toLowerCase()))) || views.find((x) => x.state === 'live' && x.target) || views.find((x) => x.state === 'live') || views.find((x) => x.state === 'upcoming') || views[0];
  const focusRow = views.find((x) => x.id === (routeId || focusId)) || (routeId ? null : autoFocus);
  const detail = useRealDetail(mode === 'live' ? (routeId || focusRow?.id) : null);
  const liveV = useMemo(() => {
    const row = (real.data?.matches || []).find((x) => x.id === (routeId || focusRow?.id)) || detail.data?.match;
    return row ? realView(row, detail.data?.scorecard || null) : null;
  }, [real.data, routeId, focusRow?.id, detail.data]);
  const v = mode === 'demo' ? demo : liveV;
  const openMatch = useCallback((id, to) => { setFocusId(id); navigate(to || `/scorecard/${encodeURIComponent(id)}`); }, [setFocusId]);

  // ---- mode: live data needs an account
  const pick = (next) => {
    if (next === 'live' && !user) { setWantLive(true); openAuth('signup'); return; }
    setMode(next);
    if (route.path === '/welcome') navigate('/', { replace: true });
  };
  useEffect(() => { if (wantLive && user) { setWantLive(false); setMode('live'); if (route.path === '/welcome') navigate('/', { replace: true }); } }, [wantLive, user]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (wantLive && !dialog && !user) setWantLive(false); }, [dialog]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- alerts: watched real matches going live
  useEffect(() => {
    for (const x of views) {
      if (x.state === 'live' && (prefs.watch || []).includes(x.id)) {
        notes.add({ type: 'innings', title: `${x.teams[0].short} v ${x.teams[1].short} has started`, body: x.series, to: `/scorecard/${x.id}`, key: `watch-${x.id}` });
        toast(`${x.teams[0].name} v ${x.teams[1].name} has started`, 'info');
        toggleWatch(x.id);
      }
    }
  }, [views]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- demo match moments -> notification centre + screen-reader announcements
  const seenSeq = useRef(null);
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
    const fresh = !b.ts || Date.now() - b.ts < 60_000;
    if (b.isWicket) {
      setAnnounce(`Wicket! ${b.dismissed} is out. ${score}`);
      if (fresh && prefs.notify.wickets) notes.add({ type: 'wicket', title: `Wicket! ${b.dismissed} departs`, body: `${b.bowler} strikes. ${score}`, to: '/', key: `b${b.seq}` });
    } else if (b.isSix || b.isFour) {
      setAnnounce(`${b.isSix ? 'Six' : 'Four'} by ${b.batter}. ${score}`);
      if (fresh && prefs.notify.boundaries) notes.add({ type: b.isSix ? 'six' : 'four', title: `${b.isSix ? 'SIX' : 'FOUR'}! ${b.batter}`, body: `Off ${b.bowler}. ${score}`, to: '/', key: `b${b.seq}` });
    } else if (b.endOfOver) setAnnounce(`End of over. ${score}`);
    if (fresh && b.endOfOver && prefs.notify.overs && !b.endOfInnings) notes.add({ type: 'over', title: `End of over ${b.over + 1}`, body: `${b.overRuns ?? ''} runs off the over. ${score}`, to: '/', key: `o${b.cycle}-${b.innings}-${b.over}` });
    if (fresh && b.endOfInnings && prefs.notify.innings) notes.add({ type: 'innings', title: b.endOfMatch ? 'Match result' : 'Innings break', body: b.endOfMatch && b.result ? b.result : `${t.name} finish on ${b.score.runs}/${b.score.wickets} (${b.score.overs})`, to: '/', key: `i${b.cycle}-${b.innings}` });
  }, [m.lastSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setMenu(false); }, [route.path]);
  useEffect(() => {
    const titles = { '': 'Home', matches: 'Matches', scorecard: 'Scorecard', predict: 'Predictions', chat: 'Fan chat', ask: 'Ask Krik AI', live: 'Ball by ball', insights: 'Match insights', leaderboard: 'Leaderboard', profile: 'My profile', notifications: 'Notifications', settings: 'Settings', welcome: 'Welcome' };
    document.title = `${titles[p[0] || ''] || 'Krikbuzz'} · Krikbuzz Live`;
    window.scrollTo(0, 0);
  }, [route.path]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsChoice = !mode || route.path === '/welcome' || (mode === 'live' && !user);
  const liveCount = real.data?.configured ? views.filter((x) => x.state === 'live').length : null;

  if (needsChoice) {
    return (
      <div className="app app--welcome">
        <Welcome current={mode} live={liveCount} onPick={pick} />
        {mode === 'live' && !user && <p className="welcome__warn">Live data needs an account. Sign in again, or watch the demo simulator.</p>}
        <AuthDialog />
      </div>
    );
  }

  const ctx = { mode, v, views, m, real, demo, overTick, openMatch, onSwitchMode: () => navigate('/welcome') };
  let page;
  if (p.length === 0) page = <Home {...ctx} />;
  else if (p[0] === 'matches' && p.length === 1) page = <Matches {...ctx} query={route.query} />;
  else if ((p[0] === 'scorecard' && p.length <= 2) || (p[0] === 'matches' && p.length === 2)) page = <Scorecard mode={mode} v={v} detail={detail} teamName={teamName} />;
  else if (p[0] === 'predict' && p.length === 1) page = <Predict {...ctx} />;
  else if (p[0] === 'chat' && p.length === 1) page = <ChatPage {...ctx} />;
  else if (p[0] === 'ask' && p.length === 1) page = <AskPage {...ctx} />;
  else if (p[0] === 'live' && p.length === 1) page = <Live m={m} teams={Object.fromEntries((m.match?.teams || []).map((t) => [t.code, t]))} overTick={overTick} query={route.query} />;
  else if (p[0] === 'insights' && p.length === 1) page = <Insights m={m} teams={Object.fromEntries((m.match?.teams || []).map((t) => [t.code, t]))} />;
  else if (p[0] === 'leaderboard' && p.length === 1) page = <Leaderboard overTick={overTick} mode={mode} query={route.query} />;
  else if (p[0] === 'profile' && p.length === 1) page = <Profile mode={mode} />;
  else if (p[0] === 'notifications' && p.length === 1) page = <Notifications />;
  else if (p[0] === 'settings' && p.length === 1) page = <Settings mode={mode} onSwitchMode={() => navigate('/welcome')} />;
  else page = <NotFound />;
  const showFab = p.length === 0 || p[0] === 'scorecard' || (p[0] === 'matches' && p.length === 2);
  const conn = m.conn;
  const initials = user ? user.name.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase() : '';

  return (
    <div className="app">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="sr-only" aria-live="assertive" role="status">{announce}</div>

      <header className="kbar">
        <div className="container kbar__inner">
          <Link className="kbrand" to="/" aria-label="Krikbuzz home"><Logo size={40} /><span>Krikbuzz</span></Link>
          <span className="kbar__sep" aria-hidden="true" />
          <Link to="/welcome" className={`modepill ${mode === 'demo' ? 'modepill--demo' : ''} ${mode === 'demo' && conn !== 'live' ? 'is-off' : ''}`} title={mode === 'demo' ? `Demo simulator · ${conn} · tap to switch` : 'Live data · tap to switch'}>
            {mode === 'demo' && conn === 'offline' ? <WifiOff size={13} aria-hidden="true" /> : mode === 'demo' && conn !== 'live' ? <RefreshCw size={13} className="spin" aria-hidden="true" /> : <span className="kdot" />}
            {mode === 'demo' ? 'Demo' : 'Live'}
          </Link>
          {m.viewers > 0 && <span className="kbar__online" title="Fans online now"><Users size={20} aria-hidden="true" /><span className="num">{m.viewers.toLocaleString()}</span></span>}
          <nav className="knav" aria-label="Main">
            {TOPNAV.map((n) => <Link key={n.to} to={n.to} className="knav__link" aria-current={isActive(route.path, n.to) ? 'page' : undefined}>{n.label}</Link>)}
          </nav>
          <div className="kbar__end">
            <span className="kbar__sep kbar__sep--end" aria-hidden="true" />
            <Link to="/notifications" className="kbell" aria-label={`Notifications${notes.unread ? `, ${notes.unread} unread` : ''}`}>
              <Bell size={26} aria-hidden="true" />
              {notes.unread > 0 && <span className="kbell__n">{notes.unread > 9 ? '9+' : notes.unread}</span>}
            </Link>
            {user ? (
              <div className="acct">
                <button className="kavatar" onClick={() => setMenu((x) => !x)} aria-haspopup="menu" aria-expanded={menu} aria-label={`Account: ${user.name}`}>{initials}</button>
                {menu && (
                  <div className="menu" role="menu" onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}>
                    <div className="menu__who"><b>{user.name}</b><small>{user.email}</small></div>
                    <button className="menu__item" role="menuitem" autoFocus onClick={() => navigate('/profile')}><User size={16} aria-hidden="true" />My profile</button>
                    <button className="menu__item" role="menuitem" onClick={() => navigate('/welcome')}><Repeat size={16} aria-hidden="true" />Switch to {mode === 'demo' ? 'live data' : 'demo simulator'}</button>
                    <button className="menu__item" role="menuitem" onClick={() => navigate('/settings')}><Gear size={16} aria-hidden="true" />Settings</button>
                    <button className="menu__item menu__item--danger" role="menuitem" onClick={() => { logout(); setMenu(false); toast('Signed out', 'info'); }}><LogOut size={16} aria-hidden="true" />Sign out</button>
                  </div>
                )}
              </div>
            ) : (
              <button className="kavatar kavatar--guest" onClick={() => openAuth('login')} aria-label="Sign in"><User size={22} aria-hidden="true" /></button>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="container main" onClick={() => menu && setMenu(false)}>
        {mode === 'demo' && conn === 'offline' && <div className="banner" role="alert"><CloudOff size={18} aria-hidden="true" />You're offline. Showing the last score - we'll catch up the moment you're back.</div>}
        {mode === 'live' && real.error && !real.data && <div className="banner banner--err" role="alert"><WifiOff size={18} aria-hidden="true" />Could not load matches: {real.error}<button className="btn btn--sm" style={{ marginLeft: 'auto' }} onClick={() => real.refresh()}><RefreshCw size={14} aria-hidden="true" />Retry</button></div>}
        {page}
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <span className="site-footer__brand"><Logo size={26} /> Krikbuzz</span>
          <span>{mode === 'demo' ? 'Demo simulator: fictional teams, simulated ball by ball.' : 'Official scores from CricketData.org.'} AI answers only from match data.</span>
        </div>
      </footer>

      {showFab && <AskFab v={v} />}
      <nav className="ktabs" aria-label="Sections">
        {TABS.map((n) => (
          <Link key={n.to} to={n.to} className="ktab" aria-current={isActive(route.path, n.to) || (n.to === '/scorecard' && route.path.startsWith('/matches/')) ? 'page' : undefined}>
            <n.icon size={26} aria-hidden="true" />
            <span>{n.label}</span>
          </Link>
        ))}
      </nav>
      <AuthDialog />
    </div>
  );
}
