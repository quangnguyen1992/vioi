// Currencies on the web: names, minor units, display and the same integer conversion the API uses
// (apps/api/src/ledger/fx.ts). The preview shown while typing is therefore exactly what gets posted.
export const BASE = 'VND';
export interface Currency { code: string; exp: number; name: string }
export const CURRENCIES: Currency[] = [
  { code: 'VND', exp: 0, name: 'Đồng Việt Nam' }, { code: 'USD', exp: 2, name: 'Đô la Mỹ' }, { code: 'EUR', exp: 2, name: 'Euro' },
  { code: 'JPY', exp: 0, name: 'Yên Nhật' }, { code: 'KRW', exp: 0, name: 'Won Hàn Quốc' }, { code: 'CNY', exp: 2, name: 'Nhân dân tệ' },
  { code: 'SGD', exp: 2, name: 'Đô la Singapore' }, { code: 'THB', exp: 2, name: 'Baht Thái' }, { code: 'GBP', exp: 2, name: 'Bảng Anh' },
  { code: 'AUD', exp: 2, name: 'Đô la Úc' }, { code: 'CAD', exp: 2, name: 'Đô la Canada' }, { code: 'HKD', exp: 2, name: 'Đô la Hồng Kông' },
  { code: 'TWD', exp: 2, name: 'Đô la Đài Loan' }, { code: 'MYR', exp: 2, name: 'Ringgit Malaysia' }, { code: 'CHF', exp: 2, name: 'Franc Thuỵ Sĩ' },
  { code: 'NZD', exp: 2, name: 'Đô la New Zealand' },
];
const BY = new Map(CURRENCIES.map(c => [c.code, c]));
export const expOf = (code: string) => BY.get(code)?.exp ?? 0;
export const nameOf = (code: string) => BY.get(code)?.name ?? code;

const group = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Minor units in any currency, Vietnamese style: 125050 USD → "1.250,50 USD"; VND → "1.250.000 ₫". */
export function money(minor: number, code: string, opts: { sign?: boolean; hidden?: boolean } = {}): string {
  if (!Number.isSafeInteger(minor)) throw new RangeError('amount must be a safe integer');
  const unit = code === BASE ? '₫' : code;
  if (opts.hidden) return `•••••• ${unit}`;
  const exp = expOf(code), a = Math.abs(minor), sign = minor < 0 ? '−' : opts.sign && minor > 0 ? '+' : '';
  const int = Math.floor(a / 10 ** exp), frac = exp ? ',' + String(a % 10 ** exp).padStart(exp, '0') : '';
  return `${sign}${group(String(int))}${frac} ${unit}`;
}

/** A rate as people write it in Vietnam: "25.400" or "25.400,5" (dot groups thousands, comma is the decimal),
 *  or plain "25400.5". Returns the canonical decimal text the API takes, or null. */
export function parseRate(input: string): string | null {
  let t = input.trim().replace(/\s/g, '');
  if (!t) return null;
  if (t.includes(',')) {
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,8})?$|^\d+(,\d{1,8})?$/.test(t)) return null;
    t = t.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');     // 25.400 → 25400
  if (!/^\d{1,9}(\.\d{1,8})?$/.test(t)) return null;
  const [i, f = ''] = t.split('.') as [string, string?];
  const int = i.replace(/^0+(?=\d)/, ''), frac = f.replace(/0+$/, '');
  if (/^0+$/.test(int) && !frac) return null;
  return frac ? `${int}.${frac}` : int;
}

/** Canonical rate text → "25.400,5" for display. */
export function rateLabel(rate: string): string {
  const [i, f] = rate.split('.') as [string, string?];
  return group(i) + (f ? ',' + f : '');
}

/** Foreign minor units → whole đồng: round(amount × rate / 10^exp), half away from zero. Null when it rounds to 0. */
export function toBase(minor: number, rate: string, code: string): number | null {
  const m = /^(\d{1,9})(?:\.(\d{1,8}))?$/.exec(rate);
  if (!m || !Number.isSafeInteger(minor) || minor <= 0) return null;
  const scaled = BigInt(m[1]!) * 10n ** 8n + BigInt((m[2] ?? '').padEnd(8, '0'));
  const den = 10n ** 8n * 10n ** BigInt(expOf(code));
  const q = (BigInt(minor) * scaled * 2n + den) / (2n * den);
  return q > 0n && q <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(q) : null;
}

/** Signed minor amount typed in an account's currency: "12,50" → 1250 for USD; "-300.000" → −300000 for VND. */
export function parseMinor(input: string, code: string): number | null {
  const t = input.trim().replace(/\s/g, '').replace(/^[-−]/, '-');
  const neg = t.startsWith('-'), body = neg ? t.slice(1) : t, exp = expOf(code);
  let int: string, frac = '';
  if (exp === 0) {
    if (!/^\d{1,3}(\.\d{3})+$|^\d+$/.test(body)) return null;
    int = body.replace(/\./g, '');
  } else {
    const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(body) ?? /^(\d+)(?:\.(\d{1,2}))?$/.exec(body);
    if (!m) return null;
    int = m[1]!.replace(/\./g, ''); frac = m[2] ?? '';
  }
  const v = BigInt(int) * 10n ** BigInt(exp) + BigInt((frac || '0').padEnd(exp, '0').slice(0, exp) || '0');
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return neg ? -Number(v) : Number(v);
}
