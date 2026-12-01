// The Vioi wordmark (Modern Editorial cut: thick/thin v, flag-cut i, vertical-stress o). The letters take the text
// colour, the full stop stays lime (the brand signature). Geometry matches brand/logo.svg.
export function Wordmark({ height = 28 }: { height?: number }) {
  return (
    <svg viewBox="0 0 236 100" height={height} role="img" aria-label="Vioi" className="wordmark">
      <g fill="currentColor"><path d="M4.4 30h19.6l22 49 18-49h8L47 90h-8z" /><path d="M84 36l16-6v58H84z" /><circle cx="92" cy="13" r="8.5" />
        <path fillRule="evenodd" d="M143 28.5a30 30.5 0 1 0 0 61 30 30.5 0 0 0 0-61zm0 8.5a15 22 0 1 1 0 44 15 22 0 0 1 0-44z" /><path d="M183 36l16-6v58h-16z" /><circle cx="191" cy="13" r="8.5" /></g>
      <circle cx="221" cy="79.5" r="9" className="dot" />
    </svg>
  );
}
