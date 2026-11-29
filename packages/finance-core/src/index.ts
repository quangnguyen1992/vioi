// @vioi/finance-core: deterministic money arithmetic shared by API, web and mobile.
// Ported from alpha core/finance.mjs (the oracle; see test/parity.test.ts).
// Amounts are integer VND (minor unit = 1 đồng). All arithmetic fails closed on overflow.
// Never delegate any of this to AI.

export type Money = number; // safe integer, VND
export class FinanceError extends Error { override name = 'FinanceError'; }
const fail = (msg: string): never => { throw new FinanceError(msg); };

export function amount(v: unknown, name = 'Amount', { zero = false }: { zero?: boolean } = {}): Money {
  if (!(typeof v === 'number' || typeof v === 'string') || (typeof v === 'string' && !/^\d+$/.test(v.trim()))) fail(`${name}: số tiền không hợp lệ`);
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < (zero ? 0 : 1)) fail(`${name}: số tiền không hợp lệ`);
  return n;
}

export function num(v: unknown, min: number, max: number, name = 'Giá trị'): number {
  if (!(typeof v === 'number' || typeof v === 'string') || (typeof v === 'string' && !v.trim())) fail(`${name} không hợp lệ`);
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) fail(`${name} không hợp lệ`);
  return n;
}

const roundDiv = (num: bigint, den: bigint): bigint => (2n * num + den) / (2n * den); // half-up, num >= 0, den > 0

/** round(a * n / d) half-up, exact (BigInt). a, n: non-negative safe integers; d: positive safe integer. */
export function mulDivRound(a: number, n: number, d: number): Money {
  if (![a, n, d].every(Number.isSafeInteger) || a < 0 || n < 0 || d <= 0) fail('Tham số tính toán không hợp lệ');
  const v = Number(roundDiv(BigInt(a) * BigInt(n), BigInt(d)));
  if (!Number.isSafeInteger(v)) fail('Vượt giới hạn số tiền');
  return v;
}

/** Supported precision for percentages (ownership, interest rate, fees): 6 decimal places. */
export const PERCENT_PLACES = 6;
const PCT = 10 ** PERCENT_PLACES; // 1% = 1_000_000 units
/**
 * A non-negative decimal percentage ('12.345', 9.5) as an exact integer count of 10^-6 percent, parsed from its
 * decimal digits (no binary floating-point drift). More than 6 significant decimal places fails closed.
 */
export function percentUnits(v: unknown, min: number, max: number, name = 'Tỷ lệ'): number {
  const text = typeof v === 'number' ? (Number.isFinite(v) ? String(v) : '') : typeof v === 'string' ? v.trim() : '';
  const m = /^(\d+)(?:\.(\d*))?$/.exec(text);
  if (!m) return fail(`${name} không hợp lệ`);
  const frac = (m[2] ?? '').replace(/0+$/, '');
  if (frac.length > PERCENT_PLACES) fail(`${name}: tối đa ${PERCENT_PLACES} chữ số thập phân`);
  const units = BigInt(m[1]!) * BigInt(PCT) + BigInt(frac.padEnd(PERCENT_PLACES, '0') || '0');
  if (units < BigInt(Math.round(min * PCT)) || units > BigInt(Math.round(max * PCT))) fail(`${name} không hợp lệ`);
  return Number(units);
}

export const sum = (xs: readonly number[]): Money => xs.reduce((a, b) => {
  const v = a + b;
  if (!Number.isSafeInteger(v)) fail('Vượt giới hạn số tiền');
  return v;
}, 0);

export interface JournalLine { debit?: number | string | null; credit?: number | string | null }
export function journalBalance(lines: readonly JournalLine[]) {
  let d = 0, c = 0;
  for (const l of lines) {
    // Same rule as the database (journal_lines check): exactly one positive side per line.
    const ld = amount(l.debit ?? 0, 'Nợ', { zero: true }), lc = amount(l.credit ?? 0, 'Có', { zero: true });
    if (ld > 0 && lc > 0) fail('Một dòng không thể ghi Nợ và Có đồng thời');
    if (ld === 0 && lc === 0) fail('Mỗi dòng phải ghi Nợ hoặc Có một số tiền dương');
    d = sum([d, ld]);
    c = sum([c, lc]);
  }
  return { debit: d, credit: c, balanced: d === c && d > 0 };
}

export type TxKind = 'income' | 'expense' | 'refund' | 'transfer';
export interface Tx { amount: number | string; kind: TxKind | string; category?: unknown }
export function spending(transactions: readonly Tx[]) {
  const totals: { income: Money; expense: Money; categories: Record<string, Money> } = { income: 0, expense: 0, categories: {} };
  for (const t of transactions) {
    const a = amount(t.amount);
    if (t.kind === 'income') totals.income = sum([totals.income, a]);
    if (t.kind === 'expense' || t.kind === 'refund') {
      const v = t.kind === 'refund' ? -a : a;
      totals.expense = sum([totals.expense, v]);
      const key = String(t.category);
      // defineProperty so keys like "__proto__" cannot mutate prototypes
      Object.defineProperty(totals.categories, key, {
        value: sum([Object.hasOwn(totals.categories, key) ? totals.categories[key]! : 0, v]),
        writable: true, enumerable: true, configurable: true,
      });
    }
  }
  return totals;
}

export function splitEqual(total: number | string, n: number | string): Money[] {
  const t = amount(total);
  const k = num(n, 2, 100, 'Số người');
  if (!Number.isInteger(k)) fail('Số người phải là số nguyên');
  const base = Math.floor(t / k), rem = t % k;
  return Array.from({ length: k }, (_, i) => base + (i < rem ? 1 : 0));
}

export interface GroupInput { amount: number | string; members: readonly string[]; payer: number; settled?: readonly number[] }
export function groupDebt(group: GroupInput) {
  const shares = splitEqual(group.amount, group.members.length);
  if (!Number.isInteger(group.payer) || group.payer < 0 || group.payer >= shares.length) fail('Người trả không hợp lệ');
  return group.members.map((name, i) => ({
    name, share: shares[i]!,
    owes: i === group.payer ? 0 : Math.max(0, shares[i]! - (group.settled?.includes(i) ? shares[i]! : 0)),
  }));
}

export interface AssetInput { status: 'owned' | 'watchlist' | string; value?: number | string | null; ownership: number | string }
export interface LoanInput { balance?: number | string | null }
/** Unknown values are counted in `missing` and excluded, never treated as known zero. */
export function netWorth(assets: readonly AssetInput[], loans: readonly LoanInput[]) {
  let missing = 0;
  const values = assets.filter(a => a.status === 'owned').map(a => {
    if (a.value == null || a.value === '') { missing++; return 0; }
    // ownership in 10^-6 percent, exact integer arithmetic, half-up
    return mulDivRound(amount(a.value, 'Giá trị', { zero: true }), percentUnits(a.ownership, 0, 100, 'Tỷ lệ sở hữu'), 100 * PCT);
  });
  const debt = sum(loans.map(l => {
    if (l.balance == null || l.balance === '') { missing++; return 0; }
    return amount(l.balance, 'Dư nợ', { zero: true });
  }));
  const gross = sum(values);
  return { gross, debt, net: gross - debt, missing };
}

export type LoanMethod = 'annuity' | 'equal-principal';
export interface ScheduleRow { month: number; principal: Money; interest: Money; payment: Money; balance: Money }
/**
 * Amortization schedule in whole đồng, computed exactly with integer (BigInt) arithmetic.
 * The monthly rate is the rational R / (1200 * 10^6) with R the annual rate in 10^-6 percent, used for both
 * principal allocation and interest. Cumulative principal after k payments is the exact real schedule, rounded
 * half-up, so rounding never accumulates into a balloon and principal is conserved:
 *   annuity:          P * ((1+r)^k - 1) / ((1+r)^n - 1)
 *   equal-principal, or a 0% rate:  P * k / n
 * Interest is charged on the integer outstanding balance, rounded half-up.
 */
export function loanSchedule(principalIn: number | string, annualRate: number | string, monthsIn: number | string, method: LoanMethod | string = 'annuity') {
  const principal = amount(principalIn, 'Khoản vay', { zero: true });
  const rate = percentUnits(annualRate, 0, 100, 'Lãi suất');
  const months = num(monthsIn, 1, 600, 'Kỳ hạn');
  if (!Number.isInteger(months) || !['annuity', 'equal-principal'].includes(method)) fail('Kỳ hạn/phương thức không hợp lệ');
  return schedule(principal, rate, months, method as LoanMethod);
}

function schedule(principal: Money, rateUnits: number, months: number, method: LoanMethod) {
  const P = BigInt(principal), n = months, D = BigInt(1200 * PCT), A = D + BigInt(rateUnits);
  let cumulative: (k: number) => bigint;
  if (method === 'equal-principal' || rateUnits === 0) {
    cumulative = k => roundDiv(P * BigInt(k), BigInt(n));
  } else {
    const powA = [1n], powD = [1n];
    for (let i = 1; i <= n; i++) { powA.push(powA[i - 1]! * A); powD.push(powD[i - 1]! * D); }
    const den = powA[n]! - powD[n]!;
    cumulative = k => roundDiv(P * (powA[k]! - powD[k]!) * powD[n - k]!, den);
  }
  const rows: ScheduleRow[] = [];
  let paid = 0n;
  for (let k = 1; k <= n; k++) {
    const balanceBefore = Number(P - paid);
    const interest = mulDivRound(balanceBefore, rateUnits, 1200 * PCT);
    const target = k === n ? P : cumulative(k);
    const principalPaid = Number(target - paid);
    paid = target;
    rows.push({ month: k, principal: principalPaid, interest, payment: sum([principalPaid, interest]), balance: Number(P - paid) });
  }
  const payments = rows.map(x => x.payment);
  return { rows, totalInterest: sum(rows.map(x => x.interest)), totalPayment: sum(payments), first: rows[0]!.payment, max: Math.max(...payments) };
}

export interface AffordabilityInput { price: number | string; cash: number | string; reserve: number | string; income: number | string; living: number | string; other: number | string; feePct: number | string; rate: number | string; months: number | string }
export type AffordabilityStatus = 'pressure' | 'caution' | 'cashflow-possible';
export function affordability(x: AffordabilityInput) {
  const price = amount(x.price), cash = amount(x.cash, 'Tiền mặt', { zero: true }), reserve = amount(x.reserve, 'Dự phòng', { zero: true });
  const income = amount(x.income, 'Thu nhập'), living = amount(x.living, 'Sinh hoạt', { zero: true }), other = amount(x.other, 'Nợ khác', { zero: true });
  const fees = mulDivRound(price, percentUnits(x.feePct, 0, 30, 'Giá trị'), 100 * PCT);
  const down = Math.min(price, Math.max(0, sum([cash, -reserve, -fees])));
  const principal = price - down;
  const shortfall = Math.max(0, sum([reserve, fees, -cash]));
  const rate = percentUnits(x.rate, 0, 100, 'Lãi suất');
  const months = num(x.months, 1, 600, 'Kỳ hạn');
  if (!Number.isInteger(months)) fail('Kỳ hạn/phương thức không hợp lệ');
  const stressRate = rate + 3 * PCT; // stress test: +3 percentage points
  if (stressRate > 100 * PCT) fail('Lãi suất không hợp lệ');
  const base = schedule(principal, rate, months, 'annuity'), stress = schedule(principal, stressRate, months, 'annuity');
  const monthly = base.first, stressed = stress.first;
  const remaining = sum([income, -living, -other, -monthly]);
  const stressRemaining = sum([income, -living, -other, -stressed]);
  // Status is judged against the largest scheduled payment in each scenario, not only month one.
  const maxMonthly = base.max, maxStressed = stress.max;
  const worstRemaining = sum([income, -living, -other, -maxMonthly]);
  const worstStressRemaining = sum([income, -living, -other, -maxStressed]);
  const dti = (maxMonthly + other) / income;
  const status: AffordabilityStatus = shortfall > 0 || worstRemaining < 0 || worstStressRemaining < 0 || dti > .5 ? 'pressure' : dti > .35 ? 'caution' : 'cashflow-possible';
  return { fees, down, principal, shortfall, monthly, stressed, maxMonthly, maxStressed, remaining, stressRemaining, worstRemaining, worstStressRemaining, dti, status };
}

const finitePositive = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) && Number(v) > 0;
/** YYYY-MM-DD that is a real calendar date (Date.parse alone accepts 2026-02-31). */
const validDate = (v: unknown) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
export interface Comparable { source?: string; date?: string; area: number | string; price: number | string }
export function valuation({ area, comparables = [], manualPrice = null, adjustment = 0 }: { area: number | string; comparables?: readonly Comparable[]; manualPrice?: number | string | null; adjustment?: number | string }) {
  const a = num(area, 1, 100000, 'Diện tích');
  const adj = num(adjustment, -30, 30);
  // Evidence must be a dated, sourced sale: area in the same range as the subject, price a whole number of
  // đồng, and a finite positive unit price. Anything else is ignored, never counted as a zero.
  const rows = comparables
    .filter(x => x.source?.trim() && validDate(x.date) && finitePositive(x.area) && Number(x.area) >= 1 && Number(x.area) <= 100000
      && (typeof x.price === 'number' || /^\d+$/.test(String(x.price).trim())) && Number.isSafeInteger(Number(x.price)) && Number(x.price) > 0)
    .map(x => ({ ...x, unit: Number(x.price) / Number(x.area) }))
    .filter(x => Number.isFinite(x.unit) && x.unit > 0)
    .sort((p, q) => p.unit - q.unit);
  if (!rows.length && manualPrice == null) return { status: 'insufficient' as const, count: 0 };
  const median = rows.length ? (rows[Math.floor((rows.length - 1) / 2)]!.unit + rows[Math.ceil((rows.length - 1) / 2)]!.unit) / 2 : num(manualPrice, 1, 1e12, 'Giá/m2');
  const value = amount(Math.round(a * median * (1 + adj / 100)), 'Giá trị ước tính', { zero: true });
  if (!Number.isSafeInteger(Math.round(value * 1.1))) fail('Giá trị ước tính vượt giới hạn');
  return { status: rows.length ? 'user-comparables' as const : 'scenario' as const, count: rows.length, value, unit: median, low: Math.round(value * .9), high: Math.round(value * 1.1), rangeType: 'assumed +/-10%, not statistical' as const, sources: rows };
}

export interface PnlInput { revenue: number | string; refunds: number | string; fees: number | string; ai: number | string; infra: number | string; email: number | string; affiliate: number | string; marketing: number | string; payroll: number | string; other: number | string }
export function pnl({ revenue, refunds, fees, ai, infra, email, affiliate, marketing, payroll, other }: PnlInput) {
  const vals = [revenue, refunds, fees, ai, infra, email, affiliate, marketing, payroll, other].map(v => amount(v, 'PnL', { zero: true }));
  const [rev, ref, fee, ...costs] = vals as [number, number, number, ...number[]];
  const netRevenue = sum([rev, -ref, -fee]), expense = sum(costs), profit = sum([netRevenue, -expense]);
  return { gross: rev, netRevenue, expense, profit, margin: rev ? profit / rev : null };
}

export interface ParsedEntry { amount: Money; kind: 'income' | 'expense'; category: string; note: string }
/** Vietnamese quick input: "cà phê 65k", "lương 2 củ rưỡi", "1 triệu 2". Ambiguous input returns null (ask the user). */
export function parseVietnamese(text: unknown): ParsedEntry | null {
  if (typeof text !== 'string' || text.length > 1000) return null;
  const s = text.toLowerCase().normalize('NFC');
  if (/(?:^|\s)[-−]\s*\d/u.test(s)) return null;
  // Any amount-like token counts, even glued to punctuation ("50k+60k", "65k/70k", "50k + 60.000đ"),
  // including explicit đồng amounts: more than one is ambiguous.
  const candidates = [...s.matchAll(/\d+(?:[.,]\d+)*\s*(?:(?:triệu|củ|tr|nghìn|ngàn|k|cành)(?:\s*(?:đồng|đ))?|đồng|vnđ|vnd|đ)(?![\p{L}])/gu)];
  if (candidates.length !== 1) return null;
  // A plain đồng amount: "60.000đ", "60,000 đồng", "60000đ".
  const plain = s.match(/(?:^|\s)(\d{1,3}(?:([.,])\d{3})(?:\2\d{3})*|\d+)\s*(?:đồng|vnđ|vnd|đ)(?![\p{L}])/u);
  if (plain) {
    const a = Number(plain[1]!.replace(/[.,]/g, ''));
    return Number.isSafeInteger(a) && a > 0 ? entry(a, s, text) : null;
  }
  const m = s.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(triệu|củ|tr|nghìn|ngàn|k|cành)(?:\s*(?:đồng|đ))?(?![\p{L}])/u);
  if (!m || m.index === undefined) return null;
  let v = Number(m[1]!.replace(',', '.'));
  const large = ['triệu', 'củ', 'tr'].includes(m[2]!);
  if (large) {
    const tail = s.slice(m.index + m[0].length);
    const f = tail.match(/^\s*(rưỡi|\d{1,3})(?!\d)/u);
    if (f) { if (f[1] === 'rưỡi') v += .5; else v += Number(f[1]) / 10 ** f[1]!.length; }
  }
  const a = Math.round(v * (large ? 1e6 : 1e3));
  if (!Number.isSafeInteger(a) || a <= 0) return null;
  return entry(a, s, text);
}
function entry(a: Money, s: string, text: string): ParsedEntry {
  return {
    amount: a,
    kind: /lương|thu nhập/.test(s) ? 'income' : 'expense',
    category: /cà phê|ăn|highlands|trưa|tối/.test(s) ? 'Ăn uống' : /grab|xăng|taxi/.test(s) ? 'Di chuyển' : 'Khác',
    note: text.trim(),
  };
}
