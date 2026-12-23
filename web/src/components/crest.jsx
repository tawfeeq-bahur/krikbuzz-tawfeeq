import { flagCode } from '../lib/flags.js';
import { ink } from '../lib/teamColor.js';
// Badges for the simulator's fictional sides and leagues. Drawn here, so every demo team has
// a logo without fetching anyone's artwork. Real teams keep their flag, their CricketData
// logo, or plain initials: we never invent a badge for a real side.
import {
  Tornado, CloudRain, Zap, Sparkles, Flame, Bird, Cat, PawPrint, Target, Sword, Swords, Shield, Crosshair, Sailboat,
  Anchor, Star, Feather, Crown, CloudLightning, Fish, Moon, Mountain, Skull, Wind, Snowflake, Spade, Hammer, Plane,
  Axe, Trees, Trophy, Waves, Gem, Orbit, Shell, Rabbit, Castle, MountainSnow, Leaf, Atom, Medal, Award,
} from 'lucide-react';

const BY_NICK = {
  cyclones: Tornado, monsoons: CloudRain, dynamos: Zap, comets: Orbit, blazers: Flame, hawks: Bird, panthers: PawPrint,
  jaguars: Cat, arrows: Target, lancers: Sword, invincibles: Shield, ninjas: Swords, strikers: Crosshair, voyagers: Sailboat,
  krakens: Anchor, mavericks: Star, chargers: Zap, eagles: Feather, stallions: Rabbit, thunder: CloudLightning,
  monarchs: Crown, marlins: Fish, gladiators: Swords, nighthawks: Moon, rhinos: Mountain, pirates: Skull, bulls: Flame,
  gliders: Wind, snowcats: Snowflake, aces: Spade, knights: Castle, vipers: Leaf, avengers: Hammer, unicorns: Sparkles,
  jets: Plane, raiders: Axe, vikings: Axe, dragons: Flame, sabres: Sword, titans: MountainSnow, dolphins: Shell,
  tuskers: Trees, warriors: Shield, toofans: Waves, hurricanes: Wind, falcons: Bird, royals: Gem, gryphons: Atom,
};
const SPARE = [Star, Shield, Crown, Flame, Zap, Gem];
const hash = (s) => [...String(s || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Demo teams carry a colour and have no flag or logo of their own. */
export const isDemoTeam = (team) => !!(team?.color && team?.code && !team?.img);

export function Crest({ team, size = 40 }) {
  // A simulator side named after a country (India, Sri Lanka...) wears that country's flag.
  const flag = flagCode(team?.name);
  if (flag) return <span className="logo logo--flag" style={{ width: size, height: size }} aria-hidden="true"><img src={`/flags/${flag}.webp`} alt="" width={size} height={size} /></span>;
  // Franchises carry their own logo (served from /teams).
  if (team?.img) return <span className="logo logo--logo" style={{ width: size, height: size }} aria-hidden="true"><img src={team.img} alt="" width={size} height={size} loading="lazy" /></span>;
  const nick = String(team?.name || '').trim().split(/\s+/).pop().toLowerCase();
  const Icon = BY_NICK[nick] || SPARE[hash(team?.name) % SPARE.length];
  const code = team?.code || team?.short || '';
  const showCode = size >= 56;
  return (
    <span className="crest" style={{ width: size, height: size, '--tc': ink(team?.color || '#1F55D6') }} aria-hidden="true">
      <Icon size={Math.round(size * (showCode ? 0.4 : 0.5))} strokeWidth={2.2} />
      {showCode && <b style={{ fontSize: Math.max(9, Math.round(size * 0.16)) }}>{code}</b>}
    </span>
  );
}

const LEAGUES = {
  'krikbuzz blitz league': { color: '#F7B93C', icon: Trophy, short: 'KBL' },
  'coastal smash cup': { color: '#3FA9C4', icon: Award, short: 'CSC' },
  'southern super sixes': { color: '#FF8A5B', icon: Medal, short: 'SSS' },
  'metro night series': { color: '#B58CFF', icon: Crown, short: 'MNS' },
};

export function leagueOf(name) {
  const k = String(name || '').toLowerCase();
  return LEAGUES[k] || { color: '#F7B93C', icon: Trophy, short: String(name || '').split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase() };
}

/** A trophy medallion in the league's colour. */
export function LeagueMark({ league, size = 36 }) {
  const L = leagueOf(league);
  return (
    <span className="lmark" style={{ width: size, height: size, '--lc': ink(L.color) }} aria-hidden="true">
      <L.icon size={Math.round(size * 0.52)} strokeWidth={2.2} />
    </span>
  );
}
