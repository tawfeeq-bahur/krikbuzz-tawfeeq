// One colour per team, used for logo rings, score edges, chart series and role chips.
// Demo teams carry a colour; real teams get a stable one hashed from their name.
// Colours are for fills and edges only. Text stays white for contrast on the burgundy surface.
const PALETTE = ['#4C8DFF', '#2DD4A7', '#B58CFF', '#FF8A5B', '#3FC1E0', '#F25F9C', '#9BD13F', '#F0BF5A'];

const hash = (s) => [...String(s || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Colours aligned with `teams`. The two teams of a match never share one. */
export function teamColors(teams = []) {
  const out = teams.map((t) => t?.color || PALETTE[hash(t?.name || t?.short) % PALETTE.length]);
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
