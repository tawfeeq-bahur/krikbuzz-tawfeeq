// Hero illustration: a ball crashing into the stumps, bails flying, gold speed trails.
export default function HeroArt({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 520 420" role="img" aria-label="A cricket ball hitting the stumps" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="ha-ball" cx="38%" cy="32%" r="70%">
          <stop offset="0" stopColor="#ff7a7f" />
          <stop offset=".35" stopColor="#c8202c" />
          <stop offset=".8" stopColor="#6a0b14" />
          <stop offset="1" stopColor="#3a0309" />
        </radialGradient>
        <linearGradient id="ha-gold" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fff1c1" />
          <stop offset=".45" stopColor="#e8c561" />
          <stop offset="1" stopColor="#9c7414" />
        </linearGradient>
        <linearGradient id="ha-trail" x1="1" x2="0">
          <stop offset="0" stopColor="#f1d27a" stopOpacity=".95" />
          <stop offset="1" stopColor="#f1d27a" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="ha-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#f1d27a" stopOpacity=".45" />
          <stop offset="1" stopColor="#f1d27a" stopOpacity="0" />
        </radialGradient>
        <filter id="ha-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>

      <ellipse cx="330" cy="215" rx="210" ry="190" fill="url(#ha-glow)" />
      {/* light beams */}
      <g opacity=".5">
        <path d="M520 0 L300 420 L340 420 L520 70Z" fill="#f1d27a" opacity=".08" />
        <path d="M470 0 L210 420 L236 420 L496 0Z" fill="#f1d27a" opacity=".06" />
      </g>

      {/* stumps */}
      <g transform="translate(360 120)">
        <ellipse cx="44" cy="250" rx="80" ry="12" fill="#000" opacity=".35" filter="url(#ha-soft)" />
        <rect x="0" y="40" width="14" height="210" rx="6" fill="url(#ha-gold)" />
        <rect x="36" y="34" width="14" height="216" rx="6" fill="url(#ha-gold)" transform="rotate(7 43 250)" />
        <rect x="72" y="40" width="14" height="210" rx="6" fill="url(#ha-gold)" transform="rotate(-4 79 250)" />
        {/* flying bails */}
        <rect x="-26" y="-6" width="44" height="10" rx="5" fill="url(#ha-gold)" transform="rotate(-28 0 0)" />
        <rect x="64" y="-30" width="44" height="10" rx="5" fill="url(#ha-gold)" transform="rotate(22 86 -25)" />
        {/* impact sparks */}
        <g stroke="#fff1c1" strokeWidth="3" strokeLinecap="round" opacity=".9">
          <path d="M20 60 l-26 -22" /><path d="M24 92 l-34 4" /><path d="M30 120 l-22 20" /><path d="M10 40 l-6 -30" />
        </g>
      </g>

      {/* speed trails */}
      <g strokeLinecap="round">
        <path d="M40 250 C 150 230, 230 220, 300 214" stroke="url(#ha-trail)" strokeWidth="10" fill="none" />
        <path d="M70 290 C 170 262, 240 240, 300 232" stroke="url(#ha-trail)" strokeWidth="5" fill="none" opacity=".7" />
        <path d="M90 200 C 180 200, 250 200, 296 200" stroke="url(#ha-trail)" strokeWidth="4" fill="none" opacity=".6" />
      </g>

      {/* ball */}
      <g transform="translate(330 210)">
        <circle r="62" fill="url(#ha-ball)" />
        <circle r="62" fill="none" stroke="#000" strokeOpacity=".25" strokeWidth="2" />
        <path d="M-44 -43 C -8 -18, -8 18, -44 43" fill="none" stroke="#f7efe0" strokeWidth="3" strokeDasharray="5 5" opacity=".9" />
        <path d="M-36 -50 C 2 -20, 2 20, -36 50" fill="none" stroke="#f7efe0" strokeWidth="3" strokeDasharray="5 5" opacity=".9" />
        <ellipse cx="-20" cy="-26" rx="20" ry="11" fill="#fff" opacity=".28" transform="rotate(-30 -20 -26)" />
      </g>
    </svg>
  );
}
