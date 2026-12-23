// Where each simulator ball pitched and where the shot went.
//
// The simulator decides runs, wickets, batter and bowler. It does not track the ball, so
// this file fills in a pitch spot, line, speed and shot direction that fit each outcome.
// The numbers are seeded from the ball itself, so every fan sees the same path for the
// same ball. Everything here is simulated and the UI says so wherever it is drawn.

const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
function rng(seed) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, table) => {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of table) { if ((x -= w) < 0) return v; }
  return table[table.length - 1][0];
};
const between = (r, a, b) => a + r() * (b - a);

/** A bowler is pace or spin, and a batter right or left handed, for good: seeded from the name. */
export const bowlerType = (name) => (hash(`bowl:${name}`) % 10 < 6 ? 'pace' : 'spin');
export const batHand = (name) => (hash(`hand:${name}`) % 4 === 0 ? 'left' : 'right');

// Fielding zones by angle from the batter. 0 is straight back past the bowler; positive is
// the off side, negative the leg side (mirrored for a left-hander when drawn).
export const ZONES = [
  { id: 'straight', name: 'Straight', from: -12, to: 12 },
  { id: 'midoff', name: 'Mid-off', from: 12, to: 40 },
  { id: 'cover', name: 'Cover', from: 40, to: 75 },
  { id: 'point', name: 'Point', from: 75, to: 110 },
  { id: 'thirdman', name: 'Third man', from: 110, to: 180 },
  { id: 'midon', name: 'Mid-on', from: -40, to: -12 },
  { id: 'midwicket', name: 'Mid-wicket', from: -75, to: -40 },
  { id: 'squareleg', name: 'Square leg', from: -110, to: -75 },
  { id: 'fineleg', name: 'Fine leg', from: -180, to: -110 },
];
export const zoneOf = (angle) => ZONES.find((z) => angle >= z.from && angle < z.to) || ZONES[0];

export const LENGTHS = [
  { id: 'yorker', name: 'Yorker', from: 0, to: 1.5 },
  { id: 'full', name: 'Full', from: 1.5, to: 4 },
  { id: 'good', name: 'Good length', from: 4, to: 7 },
  { id: 'short', name: 'Short', from: 7, to: 11 },
];
export const LINES = [
  { id: 'leg', name: 'Leg stump' },
  { id: 'stumps', name: 'Stumps' },
  { id: 'off', name: 'Off stump' },
  { id: 'wide', name: 'Outside off' },
];

const SHOTS = {
  defend: 'Defended', leave: 'Left alone', drive: 'Drive', cut: 'Cut', pull: 'Pull', sweep: 'Sweep',
  flick: 'Flick', glance: 'Glance', loft: 'Lofted', edge: 'Edge', slog: 'Slog', miss: 'Beaten',
};

/**
 * ball: a simulator ball record (runs, isWicket, wicketKind, extraType, batter, bowler, seq...).
 * Returns { length, lengthM, line, lineM, speed, type, hand, shot, shotName, angle, dist, aerial, zone }.
 * lengthM: metres from the batter's stumps where it pitched. lineM: metres across (+ off side).
 * angle/dist: where the ball ended up, from the batter (null when it was not hit).
 */
export function shotFor(ball) {
  const r = rng(`${ball.matchId || ''}:${ball.cycle}:${ball.innings}:${ball.seq ?? ball.label}:${ball.batter}`);
  const type = bowlerType(ball.bowler);
  const hand = batHand(ball.batter);
  const runs = ball.runs || 0;
  const w = ball.isWicket ? ball.wicketKind : null;

  // Where it pitched
  let length = pick(r, type === 'pace'
    ? [['yorker', 1], ['full', 3], ['good', 5], ['short', 2.5]]
    : [['full', 4], ['good', 6], ['short', 1.2]]);
  if (w === 'bowled' || w === 'lbw') length = pick(r, [['yorker', 3], ['full', 4], ['good', 3]]);
  if (w === 'stumped') length = 'full';
  if (runs === 6 && r() < 0.5) length = pick(r, [['short', 2], ['full', 3]]);
  const L = LENGTHS.find((x) => x.id === length);
  const lengthM = between(r, L.from + 0.15, L.to - 0.1);
  let line = pick(r, [['leg', 2], ['stumps', 4], ['off', 4], ['wide', 2]]);
  if (w === 'bowled' || w === 'lbw') line = 'stumps';
  if (ball.extraType === 'wide') line = 'wide';
  const lineM = { leg: between(r, -0.45, -0.2), stumps: between(r, -0.12, 0.12), off: between(r, 0.15, 0.35), wide: between(r, 0.45, 0.95) }[line]
    * (ball.extraType === 'wide' ? 1.6 : 1);
  const speed = Math.round(type === 'pace' ? between(r, 124, 148) : between(r, 78, 96));

  // What the batter did
  let shot = 'defend'; let angle = null; let dist = 0; let aerial = false;
  if (ball.extraType === 'wide') shot = 'leave';
  else if (w === 'bowled' || w === 'lbw') shot = 'miss';
  else if (w === 'stumped') shot = 'miss';
  else if (w === 'caught') {
    shot = pick(r, [['edge', 3], ['loft', 3], ['pull', 2], ['drive', 1]]);
    aerial = true;
    angle = shot === 'edge' ? between(r, 120, 160) : shot === 'pull' ? between(r, -110, -60) : between(r, -50, 50);
    dist = shot === 'edge' ? between(r, 14, 22) : between(r, 30, 62);
  } else if (w === 'run out') {
    shot = 'drive'; angle = between(r, -60, 60); dist = between(r, 12, 30);
  } else if (runs === 0) {
    shot = pick(r, [['defend', 5], ['leave', 2], ['miss', 1.5]]);
    if (shot === 'defend') { angle = between(r, -40, 40); dist = between(r, 2, 9); }
  } else {
    const off = line === 'off' || line === 'wide';
    const shortish = length === 'short' || length === 'good';
    if (runs === 6) {
      shot = pick(r, [['loft', 4], ['slog', 3], ['pull', shortish ? 3 : 0.5]]);
      aerial = true;
      angle = shot === 'pull' ? between(r, -100, -55) : shot === 'slog' ? between(r, -75, -25) : between(r, -35, 35);
      dist = between(r, 72, 92);
    } else if (runs === 4) {
      shot = pick(r, [['drive', off ? 4 : 2], ['cut', off && shortish ? 4 : 0.5], ['pull', shortish ? 3 : 0.5], ['flick', off ? 0.5 : 3], ['glance', 1.5], ['edge', 1]]);
      angle = { drive: between(r, -25, 60), cut: between(r, 75, 105), pull: between(r, -100, -60), flick: between(r, -75, -35), glance: between(r, -160, -120), edge: between(r, 120, 165) }[shot];
      dist = 66;
      aerial = r() < 0.12;
    } else {
      shot = pick(r, [['drive', 3], ['flick', 3], ['cut', 1.5], ['glance', 1.5], ['defend', 1.5]]);
      angle = { drive: between(r, -30, 55), flick: between(r, -80, -30), cut: between(r, 70, 110), glance: between(r, -150, -110), defend: between(r, -45, 45) }[shot];
      dist = runs === 1 ? between(r, 14, 32) : runs === 2 ? between(r, 34, 52) : between(r, 52, 62);
    }
  }
  const zone = angle === null ? null : zoneOf(angle);
  return { length, lengthName: L.name, lengthM, line, lineName: LINES.find((x) => x.id === line).name, lineM, speed, type, hand, shot, shotName: SHOTS[shot], angle, dist, aerial, zone };
}

/** Field position (metres, batter at the origin, +y towards the bowler, +x off side for a right-hander). */
export function landing(angle, dist, hand = 'right') {
  const a = (angle * Math.PI) / 180;
  const flip = hand === 'left' ? -1 : 1;
  return { x: Math.sin(a) * dist * flip, y: Math.cos(a) * dist };
}
