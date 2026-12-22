import { MatchHero, CreasePanel, ThisOver, PageTitle, StatePill } from '../components/match-ui.jsx';
import { useRoomChat } from '../hooks/useRealDetail.js';
import Chat from '../components/Chat.jsx';
import { Target } from 'lucide-react';

export default function ChatPage({ mode, v, m }) {
  const room = useRoomChat(mode === 'live' ? v?.chatId : null);
  const messages = mode === 'demo' ? m.chat : room.messages;
  return (
    <div className="page">
      <PageTitle back title="Fan Chat" sub={v ? `${v.teams[0].name} vs ${v.teams[1].name}${v.format ? ` · ${v.format}` : ''}` : 'Pick a match first'} right={v && <StatePill state={v.state} />} />
      <div className="cols">
        <div className="cols__side cols__side--first">
          {v && <MatchHero v={v} size={56} />}
          <CreasePanel v={v} />
          <ThisOver v={v} />
          {v?.state === 'live' && v.target && <div className="kcard needline"><Target size={22} aria-hidden="true" /><span>{v.line}</span></div>}
        </div>
        <div className="cols__main">
          {v ? <div className="chatwrap"><Chat matchId={v.chatId} messages={messages} onSent={room.reload} /></div> : null}
        </div>
      </div>
    </div>
  );
}
