// The Vioi wordmark; the letters take the text colour, the dot stays lime (the brand signature).
export function Wordmark({ height = 28 }: { height?: number }) {
  return (
    <svg viewBox="0 0 240 100" height={height} role="img" aria-label="Vioi" className="wordmark">
      <g fill="currentColor"><path d="M8 29h18l15 43 15-43h18L49 88H33z" /><rect x="84" y="29" width="16" height="59" rx="3" /><circle cx="92" cy="13" r="9" />
        <path fillRule="evenodd" d="M143 27a31 31 0 1 0 0 62 31 31 0 0 0 0-62zm0 15a16 16 0 1 1 0 32 16 16 0 0 1 0-32z" /><rect x="185" y="29" width="16" height="59" rx="3" /><circle cx="193" cy="13" r="9" /></g>
      <circle cx="222" cy="80" r="9" className="dot" />
    </svg>
  );
}
