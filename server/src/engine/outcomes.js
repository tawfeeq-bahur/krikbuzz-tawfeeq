// Random delivery outcomes, weighted by match phase so the demo feels like real T20 cricket.
import { currentInnings } from './cricket.js';

export function makeRng(seed) {
  if (!seed) return Math.random;
  // mulberry32 - deterministic when SIM_SEED is set (handy for demos and tests)
  let a = [...String(seed)].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0), 1337);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS = [['caught', 55], ['bowled', 20], ['lbw', 13], ['run out', 7], ['stumped', 5]];

function pick(rng, table) {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [v, w] of table) { if ((r -= w) < 0) return v; }
  return table[table.length - 1][0];
}

export function randomOutcome(state, rng = Math.random, fielders = []) {
  const inn = currentInnings(state);
  const maxBalls = state.oversPerInnings * 6;
  const ballsLeft = maxBalls - inn.legalBalls;
  const death = ballsLeft <= 6;
  const chasePressure = inn.target !== null ? (inn.target - inn.runs) / Math.max(1, ballsLeft) : 1.3;
  const aggression = Math.min(1.8, Math.max(0.7, (death ? 1.4 : 1) * (inn.target !== null ? chasePressure / 1.4 : 1)));

  const table = [
    ['dot', 32 / aggression],
    ['1', 30],
    ['2', 9],
    ['3', 1],
    ['4', 11 * aggression],
    ['6', 5 * aggression],
    ['W', 5 * (death ? 1.4 : 1) * Math.max(1, aggression * 0.8)],
    ['wide', 3],
    ['noball', 1],
  ];
  const v = pick(rng, table);
  if (v === 'wide') return { runs: 0, extraType: 'wide', isWicket: false };
  if (v === 'noball') return { runs: pick(rng, [[0, 4], [1, 4], [4, 2], [6, 1]]), extraType: 'noball', isWicket: false };
  if (v === 'W') {
    const wicketKind = pick(rng, KINDS);
    const fielder = ['caught', 'run out', 'stumped'].includes(wicketKind) && fielders.length
      ? fielders[Math.floor(rng() * fielders.length)] : null;
    return { runs: 0, extraType: null, isWicket: true, wicketKind, fielder };
  }
  return { runs: v === 'dot' ? 0 : Number(v), extraType: null, isWicket: false };
}
