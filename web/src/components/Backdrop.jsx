// The app's background: near-black with two flowing gold ribbons, top right and bottom left.
// Pure decoration, fixed behind everything, never takes pointer events.
const strands = (n, d0, spread) => Array.from({ length: n }, (_, i) => {
  const o = i * spread;
  return d0(o);
});

export default function Backdrop() {
  // Top-right ribbon: strands sweep from the top edge down the right side.
  const top = strands(9, (o) => `M ${980 - o * 2} -40 C ${1180 - o} ${120 + o}, ${1250 + o} ${260 + o * 1.4}, ${1500} ${420 + o * 2.2}`, 7);
  // Bottom-left ribbon: strands rise from the bottom edge across the left side.
  const bottom = strands(9, (o) => `M -60 ${700 - o * 2} C ${160 + o} ${760 - o}, ${300 + o * 1.5} ${880 - o * 0.5}, ${560 + o * 2} ${980}`, 7);
  return (
    <div className="bg" aria-hidden="true">
      <svg className="bg__svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="bgGoldA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFD37A" stopOpacity="0" />
            <stop offset=".45" stopColor="#F5B529" stopOpacity=".9" />
            <stop offset="1" stopColor="#B8730F" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bgGoldB" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#B8730F" stopOpacity="0" />
            <stop offset=".5" stopColor="#F5B529" stopOpacity=".85" />
            <stop offset="1" stopColor="#FFD37A" stopOpacity="0" />
          </linearGradient>
          <filter id="bgBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18" /></filter>
        </defs>
        {/* soft glow under each ribbon */}
        <path d={top[4]} stroke="#E89B1A" strokeOpacity=".35" strokeWidth="70" fill="none" filter="url(#bgBlur)" />
        <path d={bottom[4]} stroke="#E89B1A" strokeOpacity=".3" strokeWidth="70" fill="none" filter="url(#bgBlur)" />
        {top.map((d, i) => <path key={`t${i}`} d={d} stroke="url(#bgGoldA)" strokeWidth={i === 4 ? 1.6 : 0.8} strokeOpacity={0.25 + (i === 4 ? 0.6 : i % 3 === 0 ? 0.25 : 0.1)} fill="none" />)}
        {bottom.map((d, i) => <path key={`b${i}`} d={d} stroke="url(#bgGoldB)" strokeWidth={i === 4 ? 1.6 : 0.8} strokeOpacity={0.2 + (i === 4 ? 0.6 : i % 3 === 0 ? 0.25 : 0.1)} fill="none" />)}
      </svg>
    </div>
  );
}
