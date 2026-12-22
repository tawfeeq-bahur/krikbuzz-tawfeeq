import { MessagesSquare } from 'lucide-react';
import { useRoomChat } from '../hooks/useRealDetail.js';
import Chat from '../components/Chat.jsx';
import { PageHeader, Empty } from '../components/ui.jsx';
import { MatchSwitch, ScoreCard } from '../components/match.jsx';
import { Link } from '../router.jsx';

export default function ChatPage({ mode, v, m, fresh }) {
  const room = useRoomChat(mode === 'live' ? v?.chatId : null);
  const messages = mode === 'demo' ? m.chat : room.messages;
  return (
    <div className="page">
      <PageHeader title="Fan chat" sub="One room per match" />
      {!v ? (
        <div className="group"><Empty icon={MessagesSquare} title="Choose a match to chat about" action={<Link to="/matches" className="btn btn--primary">Browse matches</Link>} /></div>
      ) : (
        <div className="cols">
          <div className="stack">
            <MatchSwitch v={v} to={mode === 'demo' ? '/scorecard' : '/matches'} note={v.teams.map((t) => t.score).some(Boolean) ? <span className="num">{v.batIdx >= 0 ? `${v.teams[v.batIdx].short} ${v.runs ?? ''}${v.wickets !== null && v.wickets !== undefined ? `/${v.wickets}` : ''}` : ''}</span> : null} />
            <Chat matchId={v.chatId} messages={messages} onSent={room.reload} viewers={mode === 'demo' ? m.viewers : null} />
          </div>
          <div className="hide-mobile"><ScoreCard v={v} fresh={fresh} /></div>
        </div>
      )}
    </div>
  );
}
