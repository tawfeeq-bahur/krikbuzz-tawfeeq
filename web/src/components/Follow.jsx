// Follow a team, and turn on phone alerts for the teams you follow.
import { Bell, Star } from 'lucide-react';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { usePush } from '../hooks/usePush.js';
import { useToast } from './ui.jsx';

export default function FollowButton({ name, label }) {
  const { isFollowing, toggleFollow } = usePrefs();
  const on = isFollowing(name);
  return (
    <button type="button" className="btn btn--secondary btn--sm" aria-pressed={on} onClick={() => toggleFollow(name)}>
      <Star size={16} aria-hidden="true" fill={on ? 'currentColor' : 'none'} />{on ? 'Following' : 'Follow'} {label}
    </button>
  );
}

/** Shows once a team on this page is followed and this device has no alerts yet. */
export function AlertsButton({ teams, matchId }) {
  const { isFollowing } = usePrefs();
  const toast = useToast();
  const push = usePush(matchId);
  if (!push.supported || push.on || !teams.some(isFollowing)) return null;
  const turnOn = async () => { try { await push.toggle(); toast('Alerts are on: match starts, wickets and results', 'ok'); } catch (e) { toast(e.message, 'err'); } };
  return <button type="button" className="btn btn--secondary btn--sm" onClick={turnOn}><Bell size={16} aria-hidden="true" />Get alerts</button>;
}
