// One colour per team, used for logo rings, score edges, chart series and role chips.
// Demo teams carry a colour; real teams get a stable one hashed from their name.
// Colours are for fills, edges and chart marks on the light Scorebook surface, so every
// colour is darkened until it holds at least 3:1 against white (see ink()).
const PALETTE = ['#1F55D6', '#0F8A6C', '#7445D6', '#D9480F', '#0B7EA8', '#C2255C', '#4D7C0F', '#B7791F'];

/** Darken a team colour so marks stay visible on white paper. Keeps the hue. */
export function ink(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  let r = (n >> 16) / 255; let g = ((n >> 8) & 255) / 255; let b = (n & 255) / 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  let h = 0; let s = 0; let l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  // yellows and greens read lighter than they are, so they go darker
  const deg = h * 360;
  const cap = deg > 40 && deg < 170 ? 0.34 : 0.46;
  if (l <= cap) return `#${m[1]}`;
  l = cap; s = Math.min(1, s * 1.05);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s; const p = 2 * l - q;
  const f = (t) => { let x = t; if (x < 0) x += 1; if (x > 1) x -= 1; return x < 1 / 6 ? p + (q - p) * 6 * x : x < 1 / 2 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p; };
  const to = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${to(f(h + 1 / 3))}${to(f(h))}${to(f(h - 1 / 3))}`;
}

/** A fan's shirt colour: always the same for the same name. */
export const kitColor = (name) => PALETTE[hash(String(name || '').toLowerCase()) % PALETTE.length];

const hash = (s) => [...String(s || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Colours aligned with `teams`. The two teams of a match never share one. */
export function teamColors(teams = []) {
  const out = teams.map((t) => ink(t?.color || PALETTE[hash(t?.name || t?.short) % PALETTE.length]));
  if (out.length > 1 && out[0].toLowerCase() === out[1].toLowerCase()) {
    const i = PALETTE.findIndex((c) => c.toLowerCase() === out[1].toLowerCase());
    out[1] = PALETTE[((i < 0 ? 0 : i) + 3) % PALETTE.length];
  }
  return out;
}

/** Colour for an innings' batting side, by matching its short code or name against the match teams. */
export function inningsColor(inn, teams, colors, fallback) {
  const i = teams.findIndex((t) => t.short === inn.short || t.code === inn.short || (inn.team && t.name?.toLowerCase() === String(inn.team).toLowerCase()));
  return i >= 0 ? colors[i] : fallback;
}
