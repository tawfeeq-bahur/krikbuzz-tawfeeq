import { MapPin, CalendarClock } from 'lucide-react';
import { Link } from '../router.jsx';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { TeamBadge, StateTag, ScoreText, teamScore, fmtDay, fmtClock } from './kit.jsx';

export default function MatchCard({ m, compact = false }) {
  const { isFollowing } = usePrefs();
  const followed = m.teams.some((t) => isFollowing(t.name));
  return (
    <Link to={`/matches/${encodeURIComponent(m.id)}`} className={`mcard ${m.state === 'live' ? 'is-live' : ''} ${followed ? 'is-followed' : ''}`} aria-label={`${m.name}. ${m.status}`}>
      <div className="mcard__top">
        <StateTag state={m.state} />
        {m.format && <span className="tag tag--fmt">{m.format}</span>}
        <span className="mcard__series">{m.series || m.name}</span>
      </div>
      {m.teams.map((t) => (
        <div className="mcard__team" key={t.name}>
          <TeamBadge team={t} size={28} />
          <span className="mcard__name">{t.name}{isFollowing(t.name) && <span className="mcard__star" aria-label="following">★</span>}</span>
          <ScoreText inns={teamScore(m, t)} state={m.state} />
        </div>
      ))}
      <div className={`mcard__status ${m.state}`}>{m.state === 'upcoming' ? `${fmtDay(m.startsAt)} · ${fmtClock(m.startsAt)}` : m.status}</div>
      {!compact && (
        <div className="mcard__meta">
          {m.venue && <span><MapPin size={12} aria-hidden="true" />{m.venue}</span>}
          {m.startsAt && m.state !== 'upcoming' && <span><CalendarClock size={12} aria-hidden="true" />{fmtDay(m.startsAt)}, {fmtClock(m.startsAt)}</span>}
          {m.state === 'upcoming' && m.status && <span>{m.status}</span>}
        </div>
      )}
    </Link>
  );
}
