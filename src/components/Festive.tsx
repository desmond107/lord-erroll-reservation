/**
 * Christmas decoration for the menu page: pine garlands, holly berries, gold leaves,
 * a bauble and a ribbon bow. Drawn in SVG so it stays sharp and light on a phone.
 * All of it is ornament only, so every piece is hidden from screen readers.
 */

const GREENS = ["#0c2f1d", "#14432b", "#1f6b45", "#2f7d55"];

/** Small repeatable random source, so the server and the browser draw the same needles. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

const f = (n: number) => n.toFixed(1);

/** One pine branch: a gently bending stem with needles on both sides, grouped into one path per green. */
function branch(x0: number, y0: number, angle: number, len: number, bend: number, seed: number) {
  const r = rng(seed);
  const needles = GREENS.map(() => "");
  let x = x0;
  let y = y0;
  let stem = `M${f(x)} ${f(y)}`;
  const step = 4.5;
  const n = Math.floor(len / step);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = ((angle + bend * t) * Math.PI) / 180;
    x += Math.cos(a) * step;
    y += Math.sin(a) * step;
    stem += `L${f(x)} ${f(y)}`;
    for (const side of [-1, 1]) {
      const spread = ((34 + r() * 22) * Math.PI) / 180;
      const l = (15 + r() * 9) * (1 - 0.5 * t);
      const na = a + side * spread;
      needles[Math.floor(r() * GREENS.length)] += `M${f(x)} ${f(y)}L${f(x + Math.cos(na) * l)} ${f(y + Math.sin(na) * l)}`;
    }
  }
  return { stem, needles };
}

function Branch({ x = 0, y = 0, angle, len, bend = 0, seed }: { x?: number; y?: number; angle: number; len: number; bend?: number; seed: number }) {
  const b = branch(x, y, angle, len, bend, seed);
  return (
    <g strokeLinecap="round" fill="none">
      <path d={b.stem} stroke="#3a2a16" strokeWidth="2.2" />
      {b.needles.map((d, i) => <path key={i} d={d} stroke={GREENS[i]} strokeWidth="1.7" />)}
    </g>
  );
}

function Berries({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const at: [number, number, number][] = [[0, 0, 7.5], [12, 5, 6.5], [3, 13, 7], [-9, 8, 6]];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {at.map(([cx, cy, rad], i) => (
        <g key={i}>
          <circle cx={cx} cy={cy} r={rad} fill="url(#xm-berry)" />
          <circle cx={cx - rad * 0.3} cy={cy - rad * 0.35} r={rad * 0.22} fill="#fff" opacity="0.55" />
        </g>
      ))}
    </g>
  );
}

function GoldLeaf({ x, y, rotate, s = 1 }: { x: number; y: number; rotate: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${s})`}>
      <path d="M0 0C14 -15 40 -15 56 0C40 15 14 15 0 0Z" fill="url(#xm-gold)" stroke="#8a6a22" strokeWidth="0.6" />
      <path d="M3 0H52" stroke="#8a6a22" strokeWidth="0.8" opacity="0.7" />
    </g>
  );
}

function Bauble({ x, y, drop, r = 22 }: { x: number; y: number; drop: number; r?: number }) {
  const cy = y + drop + r + 7;
  return (
    <g>
      <path d={`M${x} ${y}V${y + drop}`} stroke="#c9a24b" strokeWidth="1.2" />
      <rect x={x - 5} y={y + drop} width="10" height="8" rx="1.5" fill="url(#xm-gold)" stroke="#8a6a22" strokeWidth="0.5" />
      <circle cx={x} cy={cy} r={r} fill="url(#xm-bauble)" />
      <g stroke="#f3dc8e" strokeWidth="1.1" strokeLinecap="round" opacity="0.9">
        {[0, 60, 120].map((a) => <path key={a} d={`M${x - r * 0.45} ${cy}H${x + r * 0.45}`} transform={`rotate(${a} ${x} ${cy})`} />)}
      </g>
      <ellipse cx={x - r * 0.35} cy={cy - r * 0.42} rx={r * 0.22} ry={r * 0.13} fill="#fff" opacity="0.45" transform={`rotate(-35 ${x - r * 0.35} ${cy - r * 0.42})`} />
    </g>
  );
}

/** The gradients every piece shares. Render once per page, before the pieces. */
export function FestiveDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="xm-berry" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#e8565a" />
          <stop offset="0.55" stopColor="#b3252b" />
          <stop offset="1" stopColor="#6a1216" />
        </radialGradient>
        <radialGradient id="xm-bauble" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#d9494e" />
          <stop offset="0.5" stopColor="#9a1f25" />
          <stop offset="1" stopColor="#4d0d10" />
        </radialGradient>
        <linearGradient id="xm-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a57d2c" />
          <stop offset="0.45" stopColor="#f3dc8e" />
          <stop offset="1" stopColor="#b38a35" />
        </linearGradient>
        <radialGradient id="xm-glow">
          <stop offset="0" stopColor="#ffe9a8" stopOpacity="0.85" />
          <stop offset="0.4" stopColor="#f3dc8e" stopOpacity="0.3" />
          <stop offset="1" stopColor="#f3dc8e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="xm-ribbon" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b3343a" />
          <stop offset="0.5" stopColor="#8e1f24" />
          <stop offset="1" stopColor="#5e1216" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** A garland for a corner, drawn for the top left. Mirror it with CSS for the other corners. */
export function PineCorner({ className = "", bauble = false, seed = 1 }: { className?: string; bauble?: boolean; seed?: number }) {
  return (
    <svg viewBox="0 0 300 300" className={className} aria-hidden="true" focusable="false">
      <Branch x={-8} y={-4} angle={4} len={270} bend={10} seed={seed * 11} />
      <Branch x={-8} y={-4} angle={22} len={225} bend={-8} seed={seed * 13} />
      <Branch x={-8} y={-4} angle={43} len={190} bend={6} seed={seed * 17} />
      <Branch x={-8} y={-4} angle={64} len={215} bend={8} seed={seed * 19} />
      <Branch x={-8} y={-4} angle={84} len={255} bend={-9} seed={seed * 23} />
      <Branch x={70} y={10} angle={38} len={95} bend={14} seed={seed * 29} />
      <Branch x={10} y={80} angle={52} len={90} bend={-12} seed={seed * 31} />
      <GoldLeaf x={26} y={30} rotate={18} s={1.25} />
      <GoldLeaf x={30} y={34} rotate={66} s={1.1} />
      <GoldLeaf x={24} y={26} rotate={-14} s={0.95} />
      <GoldLeaf x={120} y={22} rotate={8} s={0.8} />
      {bauble && <Bauble x={118} y={34} drop={46} />}
      {bauble && <Bauble x={58} y={96} drop={30} r={15} />}
      <Berries x={150} y={62} />
      <Berries x={48} y={150} s={0.9} />
      <Berries x={196} y={30} s={0.8} />
      <Berries x={20} y={212} s={0.75} />
      <circle cx="30" cy="32" r="9" fill="url(#xm-berry)" />
      <circle cx="27" cy="29" r="2" fill="#fff" opacity="0.55" />
    </svg>
  );
}

/** A red ribbon bow with two tails. */
export function RibbonBow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="-92 -44 184 132" className={className} aria-hidden="true" focusable="false">
      <g fill="url(#xm-ribbon)" stroke="#4d0d10" strokeWidth="0.8" strokeLinejoin="round">
        <path d="M-6 6C-16 30-32 46-46 72L-27 63L-23 82C-13 54-4 32 6 10Z" />
        <path d="M6 6C16 30 32 46 46 72L27 63L23 82C13 54 4 32-6 10Z" />
        <path d="M0 0C-30-36-82-32-78 0C-82 28-30 24 0 0Z" />
        <path d="M0 0C30-36 82-32 78 0C82 28 30 24 0 0Z" />
      </g>
      <g fill="none" stroke="#4d0d10" strokeWidth="1" opacity="0.45" strokeLinecap="round">
        <path d="M-10-2C-30-16-56-16-66-2" />
        <path d="M10-2C30-16 56-16 66-2" />
      </g>
      <g fill="none" stroke="#f3dc8e" strokeWidth="1" opacity="0.6">
        <path d="M-4-4C-30-32-74-28-72 0" />
        <path d="M4-4C30-32 74-28 72 0" />
      </g>
      <rect x="-12" y="-11" width="24" height="24" rx="6" fill="url(#xm-ribbon)" stroke="#4d0d10" strokeWidth="0.8" />
      <path d="M-6-8V10M6-8V10" stroke="#4d0d10" strokeWidth="0.8" opacity="0.4" />
    </svg>
  );
}

/** A small gold flourish to part one course from the next. */
export function FestiveRule({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 16" className={`mx-auto h-4 w-44 ${className}`} aria-hidden="true" focusable="false">
      <g fill="none" stroke="#c9a24b" strokeWidth="1" strokeLinecap="round">
        <path d="M4 8H86M134 8H216" />
        <path d="M86 8C92 2 98 2 100 8C98 14 92 14 86 8ZM134 8C128 2 122 2 120 8C122 14 128 14 134 8Z" />
      </g>
      <path d="M110 2L116 8L110 14L104 8Z" fill="#c9a24b" />
    </svg>
  );
}

/** Two holly leaves and three berries: a small mark for section headings. Self-contained, so it works on any page. */
export function HollyMark({ className = "" }: { className?: string }) {
  const leaf = "M2 0C6-3 8-9 12-7C13-3 17-4 19-8C22-5 25-4 29-1C25 1 23 4 20 8C17 4 13 4 12 8C8 9 6 3 2 0Z";
  return (
    <svg viewBox="-32 -14 64 28" className={`holly-mark ${className}`} aria-hidden="true" focusable="false">
      <g className="holly-leaf" strokeWidth="0.7" strokeLinejoin="round">
        <path d={leaf} transform="rotate(-8)" />
        <path d={leaf} transform="scale(-1 1) rotate(-8)" />
      </g>
      <g stroke="#c9a24b" strokeWidth="0.5" opacity="0.7" fill="none">
        <path d="M4 0L26-1" transform="rotate(-8)" />
        <path d="M4 0L26-1" transform="scale(-1 1) rotate(-8)" />
      </g>
      {[[0, -3.2], [-3.4, 2.6], [3.4, 2.6]].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="3.4" fill="#b3252b" stroke="#6a1216" strokeWidth="0.5" />
          <circle cx={x - 1} cy={y - 1.1} r="0.8" fill="#fff" opacity="0.6" />
        </g>
      ))}
    </svg>
  );
}

/** A draped string of warm fairy lights. Sits under the header on every page. Needs FestiveDefs on the page. */
export function LightString({ className = "" }: { className?: string }) {
  const bulbs: [number, number][] = [];
  for (const x0 of [0, 120]) for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) bulbs.push([x0 + 120 * t, 3 + 2 * (1 - t) * t * 24]);
  return (
    <div className={`fx-lights ${className}`} aria-hidden="true">
      {Array.from({ length: 12 }, (_, k) => (
        <svg key={k} viewBox="0 0 240 34" width="184" height="26" focusable="false">
          <path d="M0 3Q60 27 120 3T240 3" fill="none" stroke="#8a6a22" strokeWidth="1" />
          {bulbs.map(([x, y], i) => (
            <g key={i} className={`tw${(i + k) % 3}`}>
              <circle cx={x} cy={y + 6} r="10" fill="url(#xm-glow)" />
              <rect x={x - 1.6} y={y} width="3.2" height="3" fill="#5a4514" />
              <ellipse cx={x} cy={y + 6.4} rx="2.7" ry="3.8" fill="#ffefbf" />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}

/** Soft, slow snowfall for dark sections. Hidden when the visitor prefers reduced motion. */
export function Snow({ count = 34, seed = 7 }: { count?: number; seed?: number }) {
  const r = rng(seed);
  return (
    <div className="fx-snow" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const size = 2.5 + r() * 4.5;
        const dur = 11 + r() * 12;
        return <i key={i} style={{ left: `${f(r() * 100)}%`, width: `${f(size)}px`, height: `${f(size)}px`, opacity: Number((0.3 + r() * 0.5).toFixed(2)), animationDuration: `${f(dur)}s`, animationDelay: `-${f(r() * dur)}s`, ["--dx" as string]: `${f(r() * 80 - 40)}px` }} />;
      })}
    </div>
  );
}
