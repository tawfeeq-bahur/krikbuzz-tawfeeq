import { useEffect, useRef, useState } from 'react';
import { ListOrdered, ClipboardList, Target, MessagesSquare, Bot, Share2, BarChart3 } from 'lucide-react';
import ScoreHero from '../components/ScoreHero.jsx';
import Feed from '../components/Feed.jsx';
import Scorecard from '../components/Scorecard.jsx';
import Predict from '../components/Predict.jsx';
import Chat from '../components/Chat.jsx';
import Ask from '../components/Ask.jsx';
import AdminPanel from '../components/AdminPanel.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useToast } from '../components/ui.jsx';
import { Link } from '../router.jsx';
import { shareText } from '../components/kit.jsx';

const DEMO = 'demo';
const TABS = [
  { id: 'feed', label: 'Commentary', icon: ListOrdered },
  { id: 'card', label: 'Scorecard', icon: ClipboardList },
  { id: 'predict', label: 'Predict', icon: Target },
  { id: 'chat', label: 'Chat', icon: MessagesSquare },
  { id: 'ask', label: 'Ask AI', icon: Bot },
];
const SIDE = TABS.slice(2);

function useMedia(q) {
  const [v, setV] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const mq = window.matchMedia(q); const on = () => setV(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, [q]);
  return v;
}

export default function Live({ m, teams, overTick, query }) {
  const { user } = useAuth();
  const toast = useToast();
  const isDesktop = useMedia('(min-width: 1080px)');
  const fromQuery = TABS.some((t) => t.id === query.get('tab')) ? query.get('tab') : null;
  const [tab, setTab] = useState(fromQuery || 'feed');
  const [sideTab, setSideTab] = useState(SIDE.some((t) => t.id === fromQuery) ? fromQuery : 'predict');
  const [unread, setUnread] = useState(0);
  const heroRef = useRef(null);

  const chatLen = m.chat.length;
  const prevChat = useRef(chatLen);
  useEffect(() => {
    const open = isDesktop ? sideTab === 'chat' : tab === 'chat';
    if (open) setUnread(0);
    else if (chatLen > prevChat.current) setUnread((u) => u + (chatLen - prevChat.current));
    prevChat.current = chatLen;
  }, [chatLen, tab, sideTab, isDesktop]);

  const loading = m.phase === 'loading';
  const hero = <ScoreHero match={m.match} live={m.live} balls={m.balls} event={m.event} paused={m.paused} heroRef={heroRef} />;
  const feed = <Feed balls={m.balls} summaries={m.summaries} teams={teams} loading={loading && !m.balls.length} />;
  const scorecard = <Scorecard scorecard={m.scorecard} teams={teams} onOpen={m.refreshScorecard} />;
  const admin = user?.role === 'admin' ? <AdminPanel matchId={DEMO} paused={m.paused} intervalMs={m.match?.ballIntervalMs} /> : null;
  const side = (id) => ({
    predict: <Predict matchId={DEMO} live={m.live} poll={m.poll} leaderboard={m.leaderboard} overTick={overTick} />,
    chat: <Chat matchId={DEMO} messages={m.chat} />,
    ask: <Ask matchId={DEMO} />,
  }[id]);
  const sideTitle = { predict: 'Predict the next over', chat: 'Fan chat', ask: 'Ask the match' };

  async function onShare() {
    const cur = m.live?.innings[m.live.current - 1];
    if (!cur) return;
    const t = teams[cur.battingTeam];
    const names = (m.match?.teams || []).map((x) => x.name).join(' vs ');
    const r = await shareText({ title: 'Krikbuzz Live', text: `${names} (simulated demo)\n${t?.name} ${cur.runs}/${cur.wickets} (${cur.overs} ov)${cur.target ? `\nNeed ${cur.target - cur.runs} to win` : ''}` }).catch(() => 'error');
    if (r === 'copied') toast('Score copied - paste it anywhere', 'ok');
  }

  const onTabsKey = (list, current, set) => (e) => {
    const i = list.findIndex((t) => t.id === current);
    if (e.key === 'ArrowRight') { e.preventDefault(); set(list[(i + 1) % list.length].id); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); set(list[(i - 1 + list.length) % list.length].id); }
  };

  const tools = (
    <div className="live-tools">
      <Link to="/insights" className="btn btn--outline btn--sm"><BarChart3 size={15} aria-hidden="true" />Insights</Link>
      <button className="btn btn--outline btn--sm" onClick={onShare}><Share2 size={15} aria-hidden="true" />Share score</button>
    </div>
  );

  if (isDesktop) {
    return (
      <>
        <div className="page-head page-head--tight">
          <div>
            <div className="page-head__kicker">Match centre · always live</div>
            <h1 className="page-head__title">Live <em>match</em></h1>
          </div>
          <div className="page-head__side">{tools}</div>
        </div>
        <div className="grid">
          <div className="col">{hero}{scorecard}{admin}</div>
          <div className="col">{feed}</div>
          <div className="col col--sticky">
            <section className="card" aria-label={sideTitle[sideTab]} style={{ paddingTop: 12 }}>
              <div className="tabs" role="tablist" aria-label="Fan zone" onKeyDown={onTabsKey(SIDE, sideTab, setSideTab)}>
                {SIDE.map((t) => (
                  <button key={t.id} role="tab" id={`tab-${t.id}`} aria-controls={`panel-${t.id}`} aria-selected={sideTab === t.id} tabIndex={sideTab === t.id ? 0 : -1} className="tab" onClick={() => setSideTab(t.id)}>
                    <t.icon size={16} aria-hidden="true" />{t.label}{t.id === 'chat' && unread > 0 && <span className="count-badge">{unread}</span>}
                  </button>
                ))}
              </div>
              <div id={`panel-${sideTab}`} role="tabpanel" aria-labelledby={`tab-${sideTab}`} className="side-panel" style={{ flex: 1, minHeight: 0 }}>{side(sideTab)}</div>
            </section>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="live-m">
      {tab === 'feed' ? hero : <ScoreHero match={m.match} live={m.live} balls={m.balls} event={m.event} paused={m.paused} heroRef={heroRef} compact />}
      <div className="subtabs" role="tablist" aria-label="Match sections" onKeyDown={onTabsKey(TABS, tab, setTab)}>
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} tabIndex={tab === t.id ? 0 : -1} className="subtab" onClick={() => setTab(t.id)}>
            <t.icon size={15} aria-hidden="true" />{t.label}{t.id === 'chat' && unread > 0 && <span className="count-badge">{unread > 9 ? '9+' : unread}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'feed' && <>{admin}{feed}</>}
        {tab === 'card' && scorecard}
        {SIDE.some((s) => s.id === tab) && (
          <section className="card" aria-labelledby="side-heading">
            <div className="card__head"><h2 className="card__title" id="side-heading">{sideTitle[tab]}</h2></div>
            {side(tab)}
          </section>
        )}
      </div>
      {tools}
    </div>
  );
}
