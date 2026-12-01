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

/** Short amount for tight spaces (calendar cells): 65.000 → "65k", 1.250.000 → "1,25tr", 2.000.000.000 → "2tỷ".
 *  Display only: it truncates (never rounds up) to two decimals, and the full amount stays in the label. */
export function compact(n: number, hidden = false): string {
  if (!Number.isSafeInteger(n)) throw new RangeError('amount must be a safe integer');
  if (hidden) return '•••';
  const a = Math.abs(n), sign = n < 0 ? '−' : '';
  const unit = (v: number, u: string) => {
    const whole = Math.floor(a / v), frac = Math.floor((a % v) / (v / 100));
    const f = frac === 0 ? '' : ',' + String(frac).padStart(2, '0').replace(/0$/, '');
    return `${sign}${whole}${f}${u}`;
  };
  if (a >= 1_000_000_000) return unit(1_000_000_000, 'tỷ');
  if (a >= 1_000_000) return unit(1_000_000, 'tr');
  if (a >= 1_000) return unit(1_000, 'k');
  return `${sign}${a}`;
}

const WEEKDAY = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
/** "2026-10-06" → "Thứ Ba, 06/10/2026". Dates are calendar days; no time zone shift. */
export function dayLabel(iso: string, withYear = true): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  const wd = WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]!;
  return `${wd}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}${withYear ? `/${y}` : ''}`;
}
export function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}
/** Days of the month as a Monday-first grid: leading nulls for the days before the 1st. */
export function monthGrid(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [...Array<null>(first).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
}

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
/** "2026-12-01" → "Thứ ba, 1 tháng 12". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} tháng ${m}`;
}
