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

export const sum = (xs: readonly number[]): Money => xs.reduce((a, b) => {
  const v = a + b;
  if (!Number.isSafeInteger(v)) fail('Vượt giới hạn số tiền');
  return v;
}, 0);

export interface JournalLine { debit?: number | string | null; credit?: number | string | null }
export function journalBalance(lines: readonly JournalLine[]) {
  let d = 0, c = 0;
  for (const l of lines) {
    d = sum([d, amount(l.debit ?? 0, 'Nợ', { zero: true })]);
    c = sum([c, amount(l.credit ?? 0, 'Có', { zero: true })]);
    if (l.debit && l.credit) fail('Một dòng không thể ghi Nợ và Có đồng thời');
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
    return Math.round(amount(a.value, 'Giá trị', { zero: true }) * num(a.ownership, 0, 100, 'Tỷ lệ sở hữu') / 100);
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
export function loanSchedule(principalIn: number | string, annualRate: number | string, monthsIn: number | string, method: LoanMethod | string = 'annuity') {
  const principal = amount(principalIn, 'Khoản vay', { zero: true });
  const r = num(annualRate, 0, 100, 'Lãi suất') / 1200;
  const months = num(monthsIn, 1, 600, 'Kỳ hạn');
  if (!Number.isInteger(months) || !['annuity', 'equal-principal'].includes(method)) fail('Kỳ hạn/phương thức không hợp lệ');
  const payment = r === 0 ? principal / months : principal * r / (-Math.expm1(-months * Math.log1p(r)));
  let balance = principal;
  const rows: ScheduleRow[] = [];
  for (let i = 1; i <= months; i++) {
    const interest = amount(Math.round(balance * r), 'Lãi vay', { zero: true });
    const principalPaid = i === months ? balance : Math.min(balance, Math.max(0, Math.round(method === 'equal-principal' ? principal / months : payment - interest)));
    balance -= principalPaid;
    rows.push({ month: i, principal: principalPaid, interest, payment: sum([principalPaid, interest]), balance });
  }
  return { rows, totalInterest: sum(rows.map(x => x.interest)), totalPayment: sum(rows.map(x => x.payment)), first: rows[0]!.payment };
}

export interface AffordabilityInput { price: number | string; cash: number | string; reserve: number | string; income: number | string; living: number | string; other: number | string; feePct: number | string; rate: number | string; months: number | string }
export type AffordabilityStatus = 'pressure' | 'caution' | 'cashflow-possible';
export function affordability(x: AffordabilityInput) {
  const price = amount(x.price), cash = amount(x.cash, 'Tiền mặt', { zero: true }), reserve = amount(x.reserve, 'Dự phòng', { zero: true });
  const income = amount(x.income, 'Thu nhập'), living = amount(x.living, 'Sinh hoạt', { zero: true }), other = amount(x.other, 'Nợ khác', { zero: true });
  const fees = amount(Math.round(price * num(x.feePct, 0, 30) / 100), 'Chi phí', { zero: true });
  const down = Math.min(price, Math.max(0, sum([cash, -reserve, -fees])));
  const principal = price - down;
  const shortfall = Math.max(0, sum([reserve, fees, -cash]));
  const monthly = loanSchedule(principal, x.rate, x.months).first;
  const stressed = loanSchedule(principal, Number(x.rate) + 3, x.months).first;
  const remaining = sum([income, -living, -other, -monthly]);
  const stressRemaining = sum([income, -living, -other, -stressed]);
  const dti = (monthly + other) / income;
  const status: AffordabilityStatus = shortfall > 0 || remaining < 0 || stressRemaining < 0 || dti > .5 ? 'pressure' : dti > .35 ? 'caution' : 'cashflow-possible';
  return { fees, down, principal, shortfall, monthly, stressed, remaining, stressRemaining, dti, status };
}

export interface Comparable { source?: string; date?: string; area: number | string; price: number | string }
export function valuation({ area, comparables = [], manualPrice = null, adjustment = 0 }: { area: number | string; comparables?: readonly Comparable[]; manualPrice?: number | string | null; adjustment?: number | string }) {
  const a = num(area, 1, 100000, 'Diện tích');
  const adj = num(adjustment, -30, 30);
  const rows = comparables
    .filter(x => x.source?.trim() && x.date && Number.isFinite(Date.parse(x.date)) && Number(x.area) > 0 && Number(x.price) > 0)
    .map(x => ({ ...x, unit: Number(x.price) / Number(x.area) }))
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
  const matches = [...s.matchAll(/(?:^|\s)\d+(?:[.,]\d+)?\s*(?:triệu|củ|tr|nghìn|ngàn|k|cành)(?![\p{L}])/gu)];
  if (matches.length !== 1) return null;
  const m = s.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(triệu|củ|tr|nghìn|ngàn|k|cành)(?![\p{L}])/u);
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
  return {
    amount: a,
    kind: /lương|thu nhập/.test(s) ? 'income' : 'expense',
    category: /cà phê|ăn|highlands|trưa|tối/.test(s) ? 'Ăn uống' : /grab|xăng|taxi/.test(s) ? 'Di chuyển' : 'Khác',
    note: text.trim(),
  };
}
