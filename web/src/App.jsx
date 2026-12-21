import { useEffect, useMemo, useRef, useState } from 'react';
import { Home as HomeIcon, Radio, CalendarDays, Trophy, User, Bell, Sun, Moon, LogOut, Settings as Gear, BarChart3, WifiOff, CloudOff, RefreshCw, Users } from 'lucide-react';
import { useMatch } from './hooks/useMatch.js';
import { useAuth } from './hooks/useAuth.jsx';
import { usePrefs } from './hooks/usePrefs.jsx';
import { useNotifications } from './hooks/useNotifications.jsx';
import { useRoute, Link, navigate } from './router.jsx';
import AuthDialog from './components/AuthDialog.jsx';
import { Logo, useToast } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Live from './pages/Live.jsx';
import Matches from './pages/Matches.jsx';
import MatchDetail from './pages/MatchDetail.jsx';
import Insights from './pages/Insights.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Profile from './pages/Profile.jsx';
import Notifications from './pages/Notifications.jsx';
import Settings from './pages/Settings.jsx';
import NotFound from './pages/NotFound.jsx';

export const DEMO_ID = 'demo';

const NAV = [
  { to: '/', label: 'Home', icon: HomeIcon },
  { to: '/live', label: 'Live Match', short: 'Live', icon: Radio },
  { to: '/matches', label: 'Matches', icon: CalendarDays },
  { to: '/insights', label: 'Insights', icon: BarChart3 },
  { to: '/leaderboard', label: 'Leaderboard', short: 'Ranks', icon: Trophy },
];

function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('kb.theme') || 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#F7F5F0' : '#1C060C');
    localStorage.setItem('kb.theme', theme);
  }, [theme]);
  return [theme, setTheme];
}

const isActive = (path, to) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`));

export default function App() {
  const route = useRoute();
  const toast = useToast();
  const { user, openAuth, logout } = useAuth();
  const { prefs } = usePrefs();
  const notes = useNotifications();
  const [theme, setTheme] = useTheme();
  const [menu, setMenu] = useState(false);
  const [overTick, setOverTick] = useState(0);
  const [announce, setAnnounce] = useState('');

  const m = useMatch(DEMO_ID, {
    onOver: (o) => {
      setOverTick((t) => t + 1);
      if (o.settled && user && prefs.notify.predictions) {
        notes.add({ type: 'prediction', title: 'Prediction results are in', body: `Over ${o.over + 1} went for ${o.runs} runs (${o.bucket}). Check your points.`, to: '/profile', key: `over-${o.cycle}-${o.innings}-${o.over}` });
        toast(`Over ${o.over + 1} went for ${o.runs} (${o.bucket}). Points are in!`, 'info');
      }
    },
    onCaughtUp: (n) => toast(`Back online - caught up on ${n} ball${n === 1 ? '' : 's'}`, 'ok'),
  });
  const teams = useMemo(() => Object.fromEntries((m.match?.teams || []).map((t) => [t.code, t])), [m.match]);

  // Match moments -> notification centre + screen-reader announcements (live balls only).
  const seenSeq = useRef(null);
  useEffect(() => {
    const b = m.balls[m.balls.length - 1];
    if (!b) return;
    if (seenSeq.current === null) { seenSeq.current = b.seq; return; }
    if (b.seq <= seenSeq.current) return;
    seenSeq.current = b.seq;
    const t = teams[b.battingTeam];
    if (!t) return;
    const score = `${t.short} ${b.score.runs}/${b.score.wickets} (${b.score.overs})`;
    const fresh = !b.ts || Date.now() - b.ts < 60_000;
    if (b.isWicket) {
      setAnnounce(`Wicket! ${b.dismissed} is out. ${score}`);
      if (fresh && prefs.notify.wickets) notes.add({ type: 'wicket', title: `Wicket! ${b.dismissed} departs`, body: `${b.bowler} strikes. ${score}`, to: '/live', key: `b${b.seq}` });
    } else if (b.isSix || b.isFour) {
      setAnnounce(`${b.isSix ? 'Six' : 'Four'} by ${b.batter}. ${score}`);
      if (fresh && prefs.notify.boundaries) notes.add({ type: b.isSix ? 'six' : 'four', title: `${b.isSix ? 'SIX' : 'FOUR'}! ${b.batter}`, body: `Off ${b.bowler}. ${score}`, to: '/live', key: `b${b.seq}` });
    } else if (b.endOfOver) setAnnounce(`End of over. ${score}`);
    if (fresh && b.endOfOver && prefs.notify.overs && !b.endOfInnings) notes.add({ type: 'over', title: `End of over ${b.over + 1}`, body: `${b.overRuns ?? ''} runs off the over. ${score}`, to: '/live', key: `o${b.cycle}-${b.innings}-${b.over}` });
    if (fresh && b.endOfInnings && prefs.notify.innings) {
      notes.add({ type: 'innings', title: b.endOfMatch ? 'Match result' : 'Innings break', body: b.endOfMatch && b.result ? b.result : `${t.name} finish on ${b.score.runs}/${b.score.wickets} (${b.score.overs})`, to: '/live', key: `i${b.cycle}-${b.innings}` });
    }
  }, [m.lastSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = route.parts;
  const ctx = { m, teams, overTick };
  let page;
  if (p.length === 0) page = <Home {...ctx} />;
  else if (p[0] === 'live' && p.length === 1) page = <Live {...ctx} query={route.query} />;
  else if (p[0] === 'matches' && p.length === 1) page = <Matches query={route.query} />;
  else if (p[0] === 'matches' && p.length === 2) page = <MatchDetail id={decodeURIComponent(p[1])} />;
  else if (p[0] === 'insights' && p.length === 1) page = <Insights {...ctx} />;
  else if (p[0] === 'leaderboard' && p.length === 1) page = <Leaderboard {...ctx} />;
  else if (p[0] === 'profile' && p.length === 1) page = <Profile />;
  else if (p[0] === 'notifications' && p.length === 1) page = <Notifications />;
  else if (p[0] === 'settings' && p.length === 1) page = <Settings theme={theme} setTheme={setTheme} />;
  else page = <NotFound />;

  useEffect(() => { setMenu(false); }, [route.path]);
  useEffect(() => {
    const titles = { '': 'Krikbuzz Live', live: 'Live match', matches: 'Matches', insights: 'Match insights', leaderboard: 'Leaderboard', profile: 'My profile', notifications: 'Notifications', settings: 'Settings' };
    document.title = p[0] ? `${titles[p[0]] || 'Krikbuzz'} · Krikbuzz Live` : 'Krikbuzz Live · Cricket. Live. Like never before.';
  }, [route.path]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = m.live?.innings[m.live.current - 1];
  const conn = m.conn;
  const initials = user ? user.name.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase() : '';

  return (
    <div className="app">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="sr-only" aria-live="assertive" role="status">{announce}</div>

      <header className="topbar">
        <div className="container topbar__inner">
          <Link className="brand" to="/" aria-label="Krikbuzz Live home">
            <Logo />
            <span className="brand__name">Krik<b>buzz</b></span>
          </Link>

          <Link to="/live" className={`live-chip ${conn !== 'live' ? 'is-off' : ''}`} title={`Live demo match · connection: ${conn}`}>
            {conn === 'live' ? <span className="pulse" /> : conn === 'offline' ? <WifiOff size={12} aria-hidden="true" /> : <RefreshCw size={12} className="spin" aria-hidden="true" />}
            <span>{conn === 'live' ? 'Live' : conn === 'offline' ? 'Offline' : 'Connecting'}</span>
            {cur && <b className="num">{teams[cur.battingTeam]?.code} {cur.runs}/{cur.wickets}</b>}
          </Link>

          <nav className="topnav" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} className="topnav__link" aria-current={isActive(route.path, n.to) ? 'page' : undefined}>{n.label}</Link>
            ))}
          </nav>

          <div className="topbar__actions">
            {m.viewers > 0 && <span className="viewers" title="Fans watching the live match"><Users size={15} aria-hidden="true" /><span className="num">{m.viewers.toLocaleString()}</span></span>}
            <Link to="/notifications" className="icon-btn icon-btn--ghost" aria-label={`Notifications${notes.unread ? `, ${notes.unread} unread` : ''}`}>
              <Bell size={19} aria-hidden="true" />
              {notes.unread > 0 && <span className="dot-badge">{notes.unread > 9 ? '9+' : notes.unread}</span>}
            </Link>
            <button className="icon-btn icon-btn--ghost hide-sm" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${theme === 'light' ? 'maroon' : 'cream'} theme`}>
              {theme === 'light' ? <Moon size={19} aria-hidden="true" /> : <Sun size={19} aria-hidden="true" />}
            </button>
            {user ? (
              <div className="acct">
                <button className="avatar avatar--gold" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu} aria-label={`Account: ${user.name}`}>{initials}</button>
                {menu && (
                  <div className="menu" role="menu" onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}>
                    <div className="menu__who"><b>{user.name}</b><small>{user.email}</small><span className="role-tag">{user.role}</span></div>
                    <button className="menu__item" role="menuitem" autoFocus onClick={() => navigate('/profile')}><User size={16} aria-hidden="true" />My profile</button>
                    <button className="menu__item" role="menuitem" onClick={() => navigate('/settings')}><Gear size={16} aria-hidden="true" />Settings</button>
                    <button className="menu__item menu__item--danger" role="menuitem" onClick={() => { logout(); setMenu(false); toast('Signed out', 'info'); }}><LogOut size={16} aria-hidden="true" />Sign out</button>
                  </div>
                )}
              </div>
            ) : (
              <button className="btn btn--primary btn--sm" onClick={() => openAuth('login')}><User size={15} aria-hidden="true" />Sign in</button>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="container main" onClick={() => menu && setMenu(false)}>
        {conn === 'offline' && <div className="banner" role="alert"><CloudOff size={18} aria-hidden="true" />You're offline. Showing the last scorecard - we'll catch up the moment you're back.</div>}
        {m.phase === 'error' && route.path === '/live' && (
          <div className="banner banner--err" role="alert">
            <WifiOff size={18} aria-hidden="true" />{m.error}
            <button className="btn btn--sm" style={{ marginLeft: 'auto' }} onClick={() => location.reload()}><RefreshCw size={14} aria-hidden="true" />Retry</button>
          </div>
        )}
        {page}
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <span className="site-footer__brand"><Logo /> Krik<b>buzz</b></span>
          <span>Real scores: CricketData.org · Live demo match: fictional teams, simulated ball by ball · AI answers only from match data</span>
          <em>Cricket. Live. Like never before.</em>
        </div>
      </footer>

      <nav className="tabbar" aria-label="Sections">
        {[...NAV.slice(0, 3), NAV[4], { to: '/profile', label: user ? 'Me' : 'Profile', icon: User }].map((n) => (
          <Link key={n.to} to={n.to} className="tabbar__item" aria-current={isActive(route.path, n.to) ? 'page' : undefined}>
            <n.icon size={21} aria-hidden="true" />
            <span>{n.short || n.label}</span>
          </Link>
        ))}
      </nav>
      <AuthDialog />
    </div>
  );
}
