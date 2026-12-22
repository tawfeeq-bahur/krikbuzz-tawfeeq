import { MatchHero, CreasePanel, ThisOver, PageTitle } from '../components/match-ui.jsx';
import { useRoomChat } from '../hooks/useRealDetail.js';
import Chat from '../components/Chat.jsx';

export default function ChatPage({ mode, v, m }) {
  const room = useRoomChat(mode === 'live' ? v?.chatId : null);
  const messages = mode === 'demo' ? m.chat : room.messages;
  return (
    <div className="page">
      <PageTitle back title="Fan Chat" sub={v ? `${v.teams[0].short || v.teams[0].name} vs ${v.teams[1].short || v.teams[1].name}${v.format ? ` · ${v.format}` : ''}` : 'Pick a match first'} />
      <div className="cols cols--chat">
        <div className="cols__main">
          {v && <MatchHero v={v} size={28} />}
          {v ? <div className="chatwrap"><Chat matchId={v.chatId} messages={messages} onSent={room.reload} /></div> : null}
        </div>
        <div className="cols__side">
          <CreasePanel v={v} />
          <ThisOver v={v} />
        </div>
      </div>
    </div>
  );
}
