import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe2, FlaskConical, Radio, ClipboardList, Target, MessagesSquare, Bot, Sun, Moon, Bell, BellOff, Users, WifiOff, LogOut, User, CloudOff, RefreshCw } from 'lucide-react';
import { useMatch } from './hooks/useMatch.js';
import { useAuth } from './hooks/useAuth.jsx';
import { api } from './api.js';
import ScoreHero from './components/ScoreHero.jsx';
import Feed from './components/Feed.jsx';
import Scorecard from './components/Scorecard.jsx';
import Predict from './components/Predict.jsx';
import Chat from './components/Chat.jsx';
import Ask from './components/Ask.jsx';
import AuthDialog from './components/AuthDialog.jsx';
import AdminPanel from './components/AdminPanel.jsx';
import RealMatches from './components/RealMatches.jsx';
import { Logo, Avatar, useToast } from './components/ui.jsx';

const MATCH_ID = new URLSearchParams(location.search).get('match') || 'demo';
const MOBILE_TABS = [
  { id: 'live', label: 'Live', icon: Radio },
  { id: 'card', label: 'Scorecard', icon: ClipboardList },
  { id: 'predict', label: 'Predict', icon: Target },
  { id: 'chat', label: 'Chat', icon: MessagesSquare },
  { id: 'ask', label: 'Ask', icon: Bot },
];
const SIDE_TABS = MOBILE_TABS.slice(2);

function useMedia(q) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('kb.theme') || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f3f5fa' : '#070b14');
    localStorage.setItem('kb.theme', theme);
  }, [theme]);
  return [theme, () => setTheme((t) => (t === 'light' ? 'dark' : 'light'))];
}

const urlB64 = (s) => Uint8Array.from(atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function usePush(matchId) {
  const supported = import.meta.env.PROD && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => setOn(!!s)).catch(() => {});
  }, [supported]);
  const toggle = useCallback(async () => {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    if (existing) {
      await api('/push/unsubscribe', { method: 'POST', body: { endpoint: existing.endpoint } }).catch(() => {});
      await existing.unsubscribe();
      setOn(false);
      return 'off';
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications are blocked in your browser settings');
    const { publicKey } = await api('/push/key');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(publicKey) });
    await api(`/matches/${matchId}/push`, { method: 'POST', body: { subscription: sub.toJSON() } });
    setOn(true);
    return 'on';
  }, [matchId]);
  return { supported, on, toggle };
}

function useView() {
  const read = () => (location.hash === '#real' ? 'real' : 'demo');
  const [view, setView] = useState(read);
  useEffect(() => {
    const on = () => setView(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = (v) => { history.replaceState(null, '', v === 'real' ? '#real' : location.pathname + location.search); setView(v); window.scrollTo({ top: 0 }); };
  return [view, go];
}

export default function App() {
  const toast = useToast();
  const { user, openAuth, logout } = useAuth();
  const [theme, toggleTheme] = useTheme();
  const isDesktop = useMedia('(min-width: 1080px)');
  const [tab, setTab] = useState('live');
  const [view, setView] = useView();
  const [sideTab, setSideTab] = useState('predict');
  const [overTick, setOverTick] = useState(0);
  const [menu, setMenu] = useState(false);
  const [heroVisible, setHeroVisible] = useState(true);
  const [announce, setAnnounce] = useState('');
  const [unread, setUnread] = useState(0);
  const heroRef = useRef(null);
  const push = usePush(MATCH_ID);

  const m = useMatch(MATCH_ID, {
    onOver: (o) => {
      setOverTick((t) => t + 1);
      if (user && o.settled) toast(`Over ${o.over + 1} went for ${o.runs} (${o.bucket}). Points are in!`, 'info');
    },
    onCaughtUp: (n) => toast(`Back online - caught up on ${n} ball${n === 1 ? '' : 's'}`, 'ok'),
  });
  const teams = useMemo(() => Object.fromEntries((m.match?.teams || []).map((t) => [t.code, t])), [m.match]);

  // Screen-reader announcements for the moments that matter.
  useEffect(() => {
    const b = m.balls[m.balls.length - 1];
    if (!b || !teams[b.battingTeam]) return;
    const score = `${teams[b.battingTeam].short} ${b.score.runs} for ${b.score.wickets}, ${b.score.overs} overs`;
    if (b.isWicket) setAnnounce(`Wicket! ${b.dismissed} is out. ${score}`);
    else if (b.isSix || b.isFour) setAnnounce(`${b.isSix ? 'Six' : 'Four'} by ${b.batter}. ${score}`);
    else if (b.endOfOver) setAnnounce(`End of over. ${score}`);
  }, [m.lastSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  // Unread chat badge.
  const chatLen = m.chat.length;
  const prevChat = useRef(chatLen);
  useEffect(() => {
    const chatOpen = isDesktop ? sideTab === 'chat' : tab === 'chat';
    if (chatOpen) setUnread(0);
    else if (chatLen > prevChat.current) setUnread((u) => u + (chatLen - prevChat.current));
    prevChat.current = chatLen;
  }, [chatLen, tab, sideTab, isDesktop]);

  // Mini score in the header once the hero scrolls away.
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setHeroVisible(e.isIntersecting), { rootMargin: '-60px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [m.phase, tab]);

  const cur = m.live?.innings[m.live.current - 1];
  const connPill = {
    live: <span className="pill pill--live"><span className="pulse" />Live</span>,
    connecting: <span className="pill"><RefreshCw size={12} className="spin" aria-hidden="true" />Connecting</span>,
    reconnecting: <span className="pill pill--warn"><RefreshCw size={12} className="spin" aria-hidden="true" />Reconnecting</span>,
    offline: <span className="pill pill--off"><WifiOff size={12} aria-hidden="true" />Offline</span>,
  }[m.conn];

  const loading = m.phase === 'loading';
  const hero = <ScoreHero match={m.match} live={m.live} balls={m.balls} event={m.event} paused={m.paused} heroRef={heroRef} />;
  const feed = <Feed balls={m.balls} summaries={m.summaries} teams={teams} loading={loading && !m.balls.length} />;
  const scorecard = <Scorecard scorecard={m.scorecard} teams={teams} onOpen={m.refreshScorecard} />;
  const admin = user?.role === 'admin' ? <AdminPanel matchId={MATCH_ID} paused={m.paused} intervalMs={m.match?.ballIntervalMs} /> : null;
  const side = (id) => ({
    predict: <Predict matchId={MATCH_ID} live={m.live} poll={m.poll} leaderboard={m.leaderboard} overTick={overTick} />,
    chat: <Chat matchId={MATCH_ID} messages={m.chat} />,
    ask: <Ask matchId={MATCH_ID} />,
  }[id]);
  const sideTitle = { predict: 'Predict the next over', chat: 'Fan chat', ask: 'Ask the match' };

  const onTabsKey = (list, current, set) => (e) => {
    const i = list.findIndex((t) => t.id === current);
    if (e.key === 'ArrowRight') { e.preventDefault(); set(list[(i + 1) % list.length].id); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); set(list[(i - 1 + list.length) % list.length].id); }
  };

  async function onBell() {
    try {
      const r = await push.toggle();
      toast(r === 'on' ? "Wicket alerts on - we'll ping you when one falls" : 'Wicket alerts off', 'ok');
    } catch (e) { toast(e.message || 'Could not enable alerts', 'err'); }
  }

  return (
    <div className="app">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="sr-only" aria-live="assertive" role="status">{announce}</div>

      <header className="header">
        <div className="container header__inner">
          <a className="brand" href="/" aria-label="Krikbuzz Live home">
            <Logo />
            <span className="brand__name">Krik<b>buzz</b></span>
          </a>
          {cur && view === 'demo' && (
            <span className={`mini-score ${!heroVisible ? 'is-visible' : ''}`} aria-hidden={heroVisible}>
              {teams[cur.battingTeam]?.code} <span className="num">{cur.runs}/{cur.wickets}</span>
              <span className="num" style={{ color: 'var(--text-3)', fontWeight: 600, fontSize: 12 }}>({cur.overs})</span>
            </span>
          )}
          <span role="status" aria-label={`Connection: ${m.conn}`}>{connPill}</span>
          {m.viewers > 0 && <span className="viewers" title="Fans watching now"><Users size={14} aria-hidden="true" /><span className="num">{m.viewers.toLocaleString()}</span></span>}
          {push.supported && (
            <button className="icon-btn" onClick={onBell} aria-pressed={push.on} aria-label={push.on ? 'Turn off wicket alerts' : 'Turn on wicket alerts'} title="Wicket alerts">
              {push.on ? <Bell size={18} aria-hidden="true" /> : <BellOff size={18} aria-hidden="true" />}
            </button>
          )}
          <button className="icon-btn" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>
            {theme === 'light' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
          </button>
          {user ? (
            <div style={{ position: 'relative' }}>
              <button className="avatar" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu} aria-label={`Account: ${user.name}`}>
                {user.name.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()}
              </button>
            </div>
          ) : (
            <button className="btn btn--primary btn--sm" onClick={() => openAuth('login')}><User size={15} aria-hidden="true" />Sign in</button>
          )}
        </div>
        {menu && user && (
          <div className="menu" role="menu" onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}>
            <div className="menu__who"><b>{user.name}</b><small>{user.email}</small><br /><span className="role-tag">{user.role}</span></div>
            <button className="btn btn--ghost" role="menuitem" autoFocus onClick={() => { logout(); setMenu(false); toast('Signed out', 'info'); }}><LogOut size={16} aria-hidden="true" />Sign out</button>
          </div>
        )}
      </header>

      <main id="main" className="container" onClick={() => menu && setMenu(false)}>
        {m.conn === 'offline' && <div className="banner" role="alert"><CloudOff size={18} aria-hidden="true" />You're offline. Showing the last scorecard - we'll catch up the moment you're back.</div>}
        {m.phase === 'error' && (
          <div className="banner banner--err" role="alert">
            <WifiOff size={18} aria-hidden="true" />{m.error}
            <button className="btn btn--sm" style={{ marginLeft: 'auto' }} onClick={() => location.reload()}><RefreshCw size={14} aria-hidden="true" />Retry</button>
          </div>
        )}

        <div className="view-switch" role="group" aria-label="Choose view">
          <button aria-pressed={view === 'demo'} onClick={() => setView('demo')}><FlaskConical size={15} aria-hidden="true" />Live demo<span className="sim-tag">Simulated</span></button>
          <button aria-pressed={view === 'real'} onClick={() => setView('real')}><Globe2 size={15} aria-hidden="true" />Real cricket</button>
        </div>

        {view === 'real' ? (
          <RealMatches />
        ) : isDesktop ? (
          <div className="grid">
            <div className="col">{hero}{scorecard}{admin}</div>
            <div className="col">{feed}</div>
            <div className="col col--sticky">
              <section className="card" aria-label={sideTitle[sideTab]} style={{ paddingTop: 12 }}>
                <div className="tabs" role="tablist" aria-label="Fan zone" onKeyDown={onTabsKey(SIDE_TABS, sideTab, setSideTab)}>
                  {SIDE_TABS.map((t) => (
                    <button key={t.id} role="tab" id={`tab-${t.id}`} aria-controls={`panel-${t.id}`} aria-selected={sideTab === t.id} tabIndex={sideTab === t.id ? 0 : -1} className="tab" onClick={() => setSideTab(t.id)}>
                      <t.icon size={16} aria-hidden="true" />{t.label}{t.id === 'chat' && unread > 0 && <span className="pill pill--live" style={{ height: 18, padding: '0 6px', fontSize: 10 }}>{unread}</span>}
                    </button>
                  ))}
                </div>
                <div id={`panel-${sideTab}`} role="tabpanel" aria-labelledby={`tab-${sideTab}`} className="side-panel" style={{ flex: 1, minHeight: 0 }}>{side(sideTab)}</div>
              </section>
            </div>
          </div>
        ) : (
          <div className="grid">
            <div className="col">
              {tab === 'live' ? hero : <ScoreHero match={m.match} live={m.live} balls={m.balls} event={m.event} paused={m.paused} heroRef={heroRef} compact />}
              {tab === 'live' && admin}
            </div>
            <div className="col" role="tabpanel" id={`panel-${tab}`}>
              {tab === 'live' && feed}
              {tab === 'card' && scorecard}
              {['predict', 'chat', 'ask'].includes(tab) && (
                <section className="card" aria-labelledby="side-heading">
                  <div className="card__head"><h2 className="card__title" id="side-heading">{sideTitle[tab]}</h2></div>
                  {side(tab)}
                </section>
              )}
            </div>
          </div>
        )}
        <footer className="footer">{view === 'real' ? 'Real cricket: official scores from CricketData.org · AI answers only from that data' : 'Live demo: fictional teams, simulated ball by ball for the always-on match · AI answers only from match data'}</footer>
      </main>

      {!isDesktop && view === 'demo' && (
        <nav className="bottom-nav" aria-label="Sections">
          {MOBILE_TABS.map((t) => (
            <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => { setTab(t.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
              <t.icon size={21} aria-hidden="true" />
              {t.label}
              {t.id === 'chat' && unread > 0 && <span className="badge">{unread > 9 ? '9+' : unread}</span>}
            </button>
          ))}
        </nav>
      )}
      <AuthDialog />
    </div>
  );
}
