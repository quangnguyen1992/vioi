// Display helpers. Amounts are whole đồng integers from the API; formatting never rounds or converts.
const group = (n: number) => String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** 1250000 → "1.250.000 ₫"; negative values get a real minus sign. */
export function vnd(n: number, opts: { sign?: boolean; hidden?: boolean } = {}): string {
  if (!Number.isSafeInteger(n)) throw new RangeError('amount must be a safe integer');
  if (opts.hidden) return '•••••• ₫';
  const sign = n < 0 ? '−' : opts.sign && n > 0 ? '+' : '';
  return `${sign}${group(n)} ₫`;
}

const UNITS: [RegExp, number][] = [[/(tỷ|ty)$/, 1_000_000_000], [/(triệu|trieu|tr)$/, 1_000_000], [/(nghìn|nghin|ngàn|k)$/, 1_000]];
const ok = (n: number) => n > 0 && Number.isSafeInteger(n) ? n : null;

/** Parses what a person types in an amount field: "65000", "65.000", "65,000", "65k", "1,2tr", "2 tỷ".
 *  With a unit, one decimal separator and up to three decimals are allowed; the result is exact whole đồng
 *  (integer arithmetic, no floats). Same rules as the iOS Money.parse. Anything ambiguous returns null. */
export function parseAmountInput(v: string): number | null {
  const t = v.trim().toLowerCase().replace(/₫|vnd|đ$/g, '').trim();
  for (const [re, mult] of UNITS) {
    if (!re.test(t)) continue;
    const m = /^(\d{1,4})(?:[.,](\d{1,3}))?$/.exec(t.replace(re, '').trim());
    if (!m) return null;
    const frac = m[2] ?? '';
    return ok(Number(m[1]) * mult + (frac ? Number(frac) * mult / 10 ** frac.length : 0));
  }
  const m = /^(\d{1,3}(?:[.,]\d{3})+|\d+)$/.exec(t.replace(/\s/g, ''));
  return m ? ok(Number(m[1]!.replace(/[.,]/g, ''))) : null;
}

export function currentMonth(nowMs = Date.now()): string { return new Date(nowMs + 7 * 3600_000).toISOString().slice(0, 7); }
export function today(nowMs = Date.now()): string { return new Date(nowMs + 7 * 3600_000).toISOString().slice(0, 10); }
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}
export function monthLabel(month: string): string {
  const [y, m] = month.split('-');
  return `Tháng ${Number(m)}/${y}`;
}
export function dateLabel(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** Money moves from the credited accounts to the debited ones: returns account ids in that reading order. */
export function flow(lines: { account_id: string; debit: number; credit: number }[]): string[] {
  return [...lines.filter(l => l.credit > 0), ...lines.filter(l => l.debit > 0)].map(l => l.account_id);
}
