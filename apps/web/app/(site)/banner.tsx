// Generated banners for feature pages and posts. Each one is drawn from a seed (the slug), so it is stable across
// builds, sharp at any size, follows the light/dark theme through the --vi-* tokens and costs no image request.
// Purely decorative: the text next to it carries the meaning, so the picture is hidden from screen readers.
import { Icon, type Glyph } from '../app/icons.tsx';

export type Tone = 'forest' | 'lime' | 'sand' | 'clay';
export const TONES: Tone[] = ['forest', 'lime', 'sand', 'clay'];

/** Small deterministic PRNG (mulberry32) seeded from a string hash. */
function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function Banner({ seed, glyph, tone = 'forest', size = 'wide', caption }: { seed: string; glyph: Glyph; tone?: Tone; size?: 'wide' | 'card'; caption?: string }) {
  const r = rng(seed);
  const W = 1200, H = size === 'wide' ? 520 : 630;
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
  // a few large soft shapes, a dotted grid, one ring and a couple of bars: enough variety, always on-brand
  const blobs = Array.from({ length: 3 }, (_, i) => ({ cx: W * (0.15 + r() * 0.75), cy: H * (0.1 + r() * 0.8), r: H * (0.28 + r() * 0.3), k: i }));
  const ring = { cx: W * (0.6 + r() * 0.3), cy: H * (0.2 + r() * 0.5), r: 60 + r() * 70 };
  const bars = Array.from({ length: 5 }, () => 0.25 + r() * 0.75);
  const dotsX = Math.floor(W * (0.05 + r() * 0.15)), dotsY = Math.floor(H * (0.55 + r() * 0.25));
  const tilt = pick([-8, -4, 4, 8]);
  return (
    <div className={`banner tone-${tone} ${size}`} aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" focusable="false" aria-hidden="true">
        <rect width={W} height={H} className="b-bg" />
        {blobs.map(b => <circle key={b.k} cx={b.cx} cy={b.cy} r={b.r} className={`b-blob b${b.k}`} />)}
        <g className="b-dots">{Array.from({ length: 6 * 4 }, (_, i) => <circle key={i} cx={dotsX + (i % 6) * 22} cy={dotsY + Math.floor(i / 6) * 22} r="3" />)}</g>
        <circle cx={ring.cx} cy={ring.cy} r={ring.r} className="b-ring" />
        <g transform={`translate(${W * 0.08} ${H * 0.18}) rotate(${tilt})`} className="b-bars">
          {bars.map((h, i) => <rect key={i} x={i * 26} y={(1 - h) * 120} width="16" height={h * 120} rx="8" />)}
        </g>
      </svg>
      <span className="b-tile"><Icon name={glyph} size={size === 'wide' ? 44 : 36} /></span>
      {caption && <span className="b-cap">{caption}</span>}
    </div>
  );
}
