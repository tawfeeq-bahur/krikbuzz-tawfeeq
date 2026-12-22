// Team artwork. National sides get a crisp flag from flagcdn.com (free, no key),
// franchise sides use the logo CricketData.org sends, everything else falls back to initials.
const NATIONS = {
  india: 'in', pakistan: 'pk', australia: 'au', england: 'gb-eng', 'new zealand': 'nz', 'south africa': 'za',
  'sri lanka': 'lk', bangladesh: 'bd', afghanistan: 'af', ireland: 'ie', scotland: 'gb-sct', wales: 'gb-wls',
  netherlands: 'nl', zimbabwe: 'zw', nepal: 'np', oman: 'om', 'united arab emirates': 'ae', uae: 'ae',
  'united states of america': 'us', usa: 'us', 'united states': 'us', canada: 'ca', namibia: 'na', kenya: 'ke',
  uganda: 'ug', 'papua new guinea': 'pg', 'hong kong': 'hk', singapore: 'sg', malaysia: 'my', thailand: 'th',
  germany: 'de', italy: 'it', jersey: 'je', qatar: 'qa', kuwait: 'kw', bahrain: 'bh', 'saudi arabia': 'sa',
  japan: 'jp', china: 'cn', indonesia: 'id', rwanda: 'rw', nigeria: 'ng', tanzania: 'tz', denmark: 'dk',
  france: 'fr', spain: 'es', austria: 'at', belgium: 'be', 'isle of man': 'im', guernsey: 'gg', vanuatu: 'vu',
};
const SUFFIX = /\s+(women|men|a|u19|under[- ]19|u-19|xi|emerging|legends|masters)$/i;

export function flagCode(name) {
  let n = String(name || '').toLowerCase().replace(/\[.*?\]|\(.*?\)/g, '').trim();
  for (let i = 0; i < 3 && SUFFIX.test(n); i += 1) n = n.replace(SUFFIX, '').trim();
  return NATIONS[n] || null;
}

/** Best image URL for a team, or null for initials. */
export function teamArt(team, px = 80) {
  const code = flagCode(team?.name);
  if (code) return { src: `https://flagcdn.com/w${px <= 40 ? 80 : 160}/${code}.png`, kind: 'flag' };
  const img = team?.img;
  // CricketData returns a generic placeholder (…/0.png) for teams it has no logo for.
  if (img && !/\/0\.png|placeholder/i.test(img)) return { src: img, kind: 'logo' };
  return null;
}
