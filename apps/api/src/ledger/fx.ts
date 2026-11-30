// Currency conversion, integer only. A rate is a decimal string (VND per one major unit of the foreign currency,
// up to 8 decimals) and is never parsed as a float: it becomes a BigInt scaled by 10^8. The base amount is
// round(amount × rate / 10^exp), half away from zero, the same rule the database checks (0010 numeric round).
import { ApiError } from '../errors.ts';

export const BASE = 'VND';
export const EXP: Record<string, number> = {
  VND: 0, JPY: 0, KRW: 0,
  USD: 2, EUR: 2, GBP: 2, AUD: 2, CAD: 2, SGD: 2, HKD: 2, CNY: 2, THB: 2, TWD: 2, MYR: 2, CHF: 2, NZD: 2,
};
export const CURRENCIES = Object.keys(EXP);
export const RATE = { type: 'string', pattern: '^(?!0+(\\.0+)?$)\\d{1,9}(\\.\\d{1,8})?$' } as const;
const SCALE = 10n ** 8n;

/** "25400.5" → 2540050000000n (× 10^8). Throws on anything that is not a plain positive decimal. */
export function rateScaled(rate: string): bigint {
  const m = /^(\d{1,9})(?:\.(\d{1,8}))?$/.exec(rate);
  if (!m) throw new ApiError(400, 'invalid_rate');
  const v = BigInt(m[1]!) * SCALE + BigInt((m[2] ?? '').padEnd(8, '0'));
  if (v <= 0n) throw new ApiError(400, 'invalid_rate');
  return v;
}

/** Canonical text of a rate (no trailing zeros), so replays compare equal whatever the client typed. */
export function rateText(rate: string): string {
  const v = rateScaled(rate), int = v / SCALE, frac = (v % SCALE).toString().padStart(8, '0').replace(/0+$/, '');
  return frac ? `${int}.${frac}` : `${int}`;
}

/** Foreign minor units → VND, rounded half away from zero. Throws when the result is 0 or not a safe integer. */
export function toBase(amountMinor: number, rate: string, currency: string): number {
  const exp = EXP[currency];
  if (exp === undefined || currency === BASE) throw new ApiError(422, 'unsupported_currency');
  const den = SCALE * 10n ** BigInt(exp), num = BigInt(amountMinor) * rateScaled(rate);
  const q = (num * 2n + den) / (2n * den);
  if (q <= 0n) throw new ApiError(422, 'invalid_amount', 'converted amount rounds to zero');
  if (q > BigInt(Number.MAX_SAFE_INTEGER)) throw new ApiError(422, 'invariant_violation', 'amount exceeds safe range');
  return Number(q);
}

/** Value of a signed foreign balance in VND at a rate (for net worth); same rounding, sign kept. */
export function valueInBase(minor: number, rate: string, currency: string): number {
  if (minor === 0) return 0;
  const exp = EXP[currency]!, den = SCALE * 10n ** BigInt(exp), num = BigInt(Math.abs(minor)) * rateScaled(rate);
  const q = Number((num * 2n + den) / (2n * den));
  return minor < 0 ? -q : q;
}
