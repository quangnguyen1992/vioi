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
/** A finite decimal (number or string, optional sign and exponent) as an exact fraction [numerator, denominator]. */
function frac(v: unknown): [bigint, bigint] | null {
  const t = typeof v === 'number' ? (Number.isFinite(v) ? String(v) : '') : typeof v === 'string' ? v.trim() : '';
  const m = /^([+-]?)(\d+)(?:\.(\d*))?(?:e([+-]?\d{1,3}))?$/i.exec(t);
  if (!m) return null;
  const f = m[3] ?? '', e = Number(m[4] ?? 0) - f.length;
  let n = BigInt(m[2]! + f), d = 1n;
  if (e >= 0) n *= 10n ** BigInt(e); else d = 10n ** BigInt(-e);
  return [m[1] === '-' ? -n : n, d];
}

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
const fracOf = (x: number): [bigint, bigint] => frac(x) ?? fail('Giới hạn không hợp lệ');
export function percentUnits(v: unknown, min: number, max: number, name = 'Tỷ lệ'): number {
  const text = typeof v === 'number' ? (Number.isFinite(v) ? String(v) : '') : typeof v === 'string' ? v.trim() : '';
  const m = /^(\d+)(?:\.(\d*))?$/.exec(text);
  if (!m) return fail(`${name} không hợp lệ`);
  const frac = (m[2] ?? '').replace(/0+$/, '');
  if (frac.length > PERCENT_PLACES) fail(`${name}: tối đa ${PERCENT_PLACES} chữ số thập phân`);
  const units = BigInt(m[1]!) * BigInt(PCT) + BigInt(frac.padEnd(PERCENT_PLACES, '0') || '0');
  // bounds compared exactly as fractions (no rounding of min/max to the 10^-6 grid)
  const lo = fracOf(min), hi = fracOf(max);
  if (units * lo[1] < lo[0] * BigInt(PCT) || units * hi[1] > hi[0] * BigInt(PCT)) fail(`${name} không hợp lệ`);
  if (units > BigInt(Number.MAX_SAFE_INTEGER)) fail(`${name} vượt giới hạn`);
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
    .map(x => { const [an, ad] = frac(x.area)!; return { ...x, un: BigInt(Number(x.price)) * ad, ud: an }; })   // unit = price / area, exact
    .sort((p, q) => (p.un * q.ud < q.un * p.ud ? -1 : p.un * q.ud > q.un * p.ud ? 1 : 0));
  if (!rows.length && manualPrice == null) return { status: 'insufficient' as const, count: 0 };
  let mn: bigint, md: bigint;
  if (rows.length) {
    const p = rows[Math.floor((rows.length - 1) / 2)]!, q = rows[Math.ceil((rows.length - 1) / 2)]!;
    mn = p.un * q.ud + q.un * p.ud; md = 2n * p.ud * q.ud;                     // (p + q) / 2
  } else {
    [mn, md] = frac(num(manualPrice, 1, 1e12, 'Giá/m2'))!;
  }
  const [an, ad] = frac(a)!, [jn, jd] = frac(adj)!;
  // value = area * median * (100 + adj) / 100, rounded half-up once at the end
  const vn = an * mn * (100n * jd + jn), vd = ad * md * 100n * jd;
  if (vn * 2n < vd) return { status: 'insufficient' as const, count: rows.length, reason: 'below-resolution' as const };
  const exact = roundDiv(vn, vd);
  if (exact * 11n > BigInt(Number.MAX_SAFE_INTEGER) * 10n) fail('Giá trị ước tính vượt giới hạn');
  const value = Number(exact);
  return { status: rows.length ? 'user-comparables' as const : 'scenario' as const, count: rows.length, value, unit: Number(mn) / Number(md),
    low: Number(roundDiv(exact * 9n, 10n)), high: Number(roundDiv(exact * 11n, 10n)), rangeType: 'assumed +/-10%, not statistical' as const,
    sources: rows.map(({ un: _u, ud: _d, ...x }) => ({ ...x, unit: Number(x.price) / Number(x.area) })) };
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
  if (/[+*×=]/u.test(s) || /\d\s*[/x]\s*\d/u.test(s)) return null;                    // arithmetic is never guessed
  // Amount-like tokens. Large units may carry a colloquial digit suffix ("5tr5"); small units and đồng may not
  // be followed by a digit ("50đ50" is malformed). More than one candidate is ambiguous.
  const LARGE = '(?:triệu|củ|tr)(?![\\p{L}])', SMALL = '(?:nghìn|ngàn|k|cành)(?:\\s*(?:đồng|đ))?(?![\\p{L}\\d])', DONG = '(?:đồng|vnđ|vnd|đ)(?![\\p{L}\\d])';
  const candidates = [...s.matchAll(new RegExp(`\\d+(?:[.,]\\d+)*\\s*(?:${LARGE}|${SMALL}|${DONG})`, 'gu'))];
  if (candidates.length !== 1) return null;
  const c = candidates[0]!;
  let span = c[0].length, value: [bigint, bigint] | null = null;
  // A plain đồng amount: "60.000đ", "60,000 đồng", "60000đ".
  const plain = new RegExp(`^(\\d{1,3}(?:([.,])\\d{3})(?:\\2\\d{3})*|\\d+)\\s*${DONG}`, 'u').exec(c[0]);
  if (plain) value = [BigInt(plain[1]!.replace(/[.,]/g, '')), 1n];
  else {
    const m = new RegExp(`^(\\d+)(?:[.,](\\d+))?\\s*(triệu|củ|tr|nghìn|ngàn|k|cành)`, 'u').exec(c[0]);
    if (!m) return null;
    const f = m[2] ?? '', large = ['triệu', 'củ', 'tr'].includes(m[3]!);
    let n = BigInt(m[1]! + f), d = 10n ** BigInt(f.length);
    if (large) {
      const tail = s.slice(c.index! + span);
      const t = /^\s*(rưỡi|\d{1,3})(?!\d)/u.exec(tail);
      if (t) {
        const after = tail.slice(t[0].length);
        // "1 triệu 2 người": the digit is a quantity, not a fraction → ambiguous
        if (t[1] !== 'rưỡi' && /^\s*(?:người|cái|chiếc|ly|cốc|chai|lon|phần|suất|lần|tháng|ngày|năm|tuần|kg|gói|hộp|vé|bữa)(?![\p{L}])/u.test(after)) return null;
        if (f) return null;                                                    // "1.5 triệu 2" is not a valid form
        if (t[1] === 'rưỡi') { n = n * 2n + 1n; d = 2n; }
        else { const k = 10n ** BigInt(t[1]!.length); n = n * k + BigInt(t[1]!); d = k; }
        span += t[0].length;
      }
    }
    value = [n * (large ? 1_000_000n : 1_000n), d];
  }
  // Any other bare number that could be an amount (4+ digits or grouped digits) makes the text ambiguous.
  const rest = s.slice(0, c.index!) + ' ' + s.slice(c.index! + span);
  if (/\d{4,}|\d[.,]\d{3}(?!\d)/u.test(rest)) return null;
  const a = roundDiv(value[0], value[1]);
  if (a <= 0n || a > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return entry(Number(a), s, text);
}
// People often type without diacritics ("ca phe 45k"). The folded text is matched on whole words only, and
// words that fold into common unrelated ones are left out ("toi" is also "tôi", "I").
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
function entry(a: Money, s: string, text: string): ParsedEntry {
  const f = ` ${fold(s).replace(/[^a-z0-9]+/g, ' ')} `;
  const food = /cà phê|ăn|highlands|trưa|tối/.test(s) || / (ca phe|cafe|an|an trua|an toi|trua|highlands) /.test(f);
  const travel = /grab|xăng|taxi/.test(s) || / (grab|xang|taxi|be) /.test(f);
  return {
    amount: a,
    kind: /lương|thu nhập/.test(s) || / (luong|thu nhap) /.test(f) ? 'income' : 'expense',
    category: food ? 'Ăn uống' : travel ? 'Di chuyển' : 'Khác',
    note: text.trim(),
  };
}

// ---------- Chia tiền (M3) ----------
export interface SplitExpense { payer: string; shares: Readonly<Record<string, number>> }
export interface SplitSettlement { from: string; to: string; amount: number }
/**
 * Net position per participant in whole đồng: paid for others minus own shares, plus settlements sent minus
 * received. Positive = the group owes them. The total is always exactly zero when every expense's shares sum
 * to what the payer paid (the database enforces that; here the payer is credited with the shares' sum).
 */
export function groupBalances(participants: readonly string[], expenses: readonly SplitExpense[], settlements: readonly SplitSettlement[]): Record<string, Money> {
  const known = new Set(participants);
  const who = (p: string) => { if (!known.has(p)) fail('Người tham gia không hợp lệ'); return p; };
  const bal = new Map<string, Money>(participants.map(p => [p, 0]));
  const add = (p: string, v: number) => bal.set(p, sum([bal.get(p)!, v]));
  for (const e of expenses) {
    const payer = who(e.payer);
    for (const [p, s] of Object.entries(e.shares)) {
      const share = amount(s, 'Phần chia', { zero: true });
      add(who(p), -share); add(payer, share);
    }
  }
  for (const s of settlements) {
    if (who(s.from) === who(s.to)) fail('Không thể tự trả cho mình');
    const v = amount(s.amount, 'Số tiền trả');
    add(s.from, v); add(s.to, -v);
  }
  return Object.fromEntries(bal);
}

/**
 * Greedy settle-up: repeatedly the largest debtor pays the largest creditor (ties broken by id), so the plan
 * is deterministic, clears every balance, and uses at most n-1 transfers.
 */
export function settleUp(balances: Readonly<Record<string, number>>): SplitSettlement[] {
  const entries = Object.entries(balances).map(([k, v]) => { if (!Number.isSafeInteger(v)) fail('Số dư không hợp lệ'); return [k, v] as [string, number]; });
  if (sum(entries.map(([, v]) => v)) !== 0) fail('Tổng số dư phải bằng 0');
  const order = (a: [string, number], b: [string, number]) => Math.abs(b[1]) - Math.abs(a[1]) || (a[0] < b[0] ? -1 : 1);
  const cred = entries.filter(([, v]) => v > 0), debt = entries.filter(([, v]) => v < 0);
  const plan: SplitSettlement[] = [];
  while (cred.length && debt.length) {
    cred.sort(order); debt.sort(order);
    const c = cred[0]!, d = debt[0]!, v = Math.min(c[1], -d[1]);
    plan.push({ from: d[0], to: c[0], amount: v });
    c[1] -= v; d[1] += v;
    if (c[1] === 0) cred.shift();
    if (d[1] === 0) debt.shift();
  }
  return plan;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), as 4 uppercase hex digits — the EMVCo QR checksum. */
export function crc16ccitt(s: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(s)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const emv = (tag: string, value: string) => {
  if (value.length > 99) fail('Trường QR quá dài');
  return tag + String(value.length).padStart(2, '0') + value;
};
/** Accent-free ASCII (banking apps render VietQR memos as plain ASCII), letters/digits/space only. */
const asciiMemo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 25).trim();
export interface VietQrInput { bin: string; account: string; amount?: number; memo?: string }
/**
 * NAPAS VietQR (EMVCo merchant-presented) payload for a transfer to a bank account (service QRIBFTTA).
 * Display only: Vioi never initiates payments. Static (11) without an amount, dynamic (12) with one.
 */
export function vietQr({ bin, account, amount: amt, memo }: VietQrInput): string {
  if (typeof bin !== 'string' || !/^\d{6}$/.test(bin)) fail('Mã ngân hàng không hợp lệ');
  if (typeof account !== 'string' || !/^[0-9A-Za-z]{1,19}$/.test(account)) fail('Số tài khoản không hợp lệ');
  const value = amt === undefined ? null : amount(amt, 'Số tiền');
  const note = memo ? asciiMemo(memo) : '';
  const s = emv('00', '01') + emv('01', value === null ? '11' : '12')
    + emv('38', emv('00', 'A000000727') + emv('01', emv('00', bin) + emv('01', account)) + emv('02', 'QRIBFTTA'))
    + emv('53', '704') + (value === null ? '' : emv('54', String(value))) + emv('58', 'VN')
    + (note ? emv('62', emv('08', note)) : '') + '6304';
  return s + crc16ccitt(s);
}
