// Vietnamese formatting for email bodies. Fixed UTC+7 (Vietnam has no daylight saving), no Intl dependency, so output is
// identical on every host.
const pad = (n: number) => String(n).padStart(2, '0');

/** "1250000" -> "1.250.000 ₫" (integer VND, never floats). */
export function moneyVi(v: string): string {
  return `${v.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₫`;
}
/** "2026-11-30" -> "30/11/2026" */
export function dateVi(d: string): string {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}
/** "2026-11-30T09:15:00Z" -> "16:15, 30/11/2026 (GMT+7)" */
export function dateTimeVi(iso: string): string {
  const t = new Date(Date.parse(iso) + 7 * 3600_000);
  return `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}, ${pad(t.getUTCDate())}/${pad(t.getUTCMonth() + 1)}/${t.getUTCFullYear()} (GMT+7)`;
}
