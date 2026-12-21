// Vivi, the mascot (design/ui-kit-v2/brand/vivi.svg), drawn in theme colours. Decorative only: used sparingly,
// on welcome and empty moments, never next to money or warnings.
export function Vivi({ size = 120 }: { size?: number }) {
  return <svg className="vivi" width={size} height={size * 0.9} viewBox="0 0 200 180" aria-hidden="true" focusable="false">
    <ellipse cx="100" cy="165" rx="53" ry="6" fill="currentColor" opacity=".12" />
    <g stroke="currentColor" strokeWidth="6" strokeLinecap="round" fill="none"><path d="M58 111 31 91M142 111l27-20M81 138l-5 23H61m58-23 5 23h15" /></g>
    <path d="M35 30h37l28 70 28-70h37l-48 112q-17 25-34 0z" fill="currentColor" />
    <ellipse cx="84" cy="86" rx="5" ry="8" className="vivi-eye" /><ellipse cx="116" cy="86" rx="5" ry="8" className="vivi-eye" />
    <path d="M92 107q8 10 16 0" fill="none" className="vivi-smile" strokeWidth="4" strokeLinecap="round" />
    <circle cx="170" cy="144" r="10" className="vivi-dot" />
  </svg>;
}
