// Overview insights, computed from figures the API already returns (whole đồng). Pure functions so they can
// be tested without a browser. Nothing here guesses money that is not in the book: pace and "per day" are
// simple arithmetic on recorded totals, and recurring items are labelled as a pattern, never as a bill.
import type { Calendar, Entry, Report } from './api.ts';

export const daysIn = (month: string) => { const [y, m] = month.split('-').map(Number) as [number, number]; return new Date(Date.UTC(y, m, 0)).getUTCDate(); };

/** Running expense total for each day of the month: index 0 is the end of day 1. */
export function cumulative(days: Calendar['days'], month: string): number[] {
  const per = new Array<number>(daysIn(month)).fill(0);
  for (const d of days) if (d.date.startsWith(month)) per[Number(d.date.slice(8)) - 1]! += d.expense;
  let run = 0;
  return per.map(v => (run += v));
}

/** Where the month stands today: the day number (1-based), or the whole month for past months, 0 for future. */
export function dayOfMonth(month: string, todayIso: string): number {
  const now = todayIso.slice(0, 7);
  return month < now ? daysIn(month) : month > now ? 0 : Number(todayIso.slice(8));
}

/** What is left to spend per day for the rest of the month, today included. Null when not meaningful. */
export function perDayLeft(net: number, month: string, todayIso: string): { perDay: number; daysLeft: number } | null {
  if (month !== todayIso.slice(0, 7) || net <= 0) return null;
  const daysLeft = daysIn(month) - Number(todayIso.slice(8)) + 1;
  return { perDay: Math.floor(net / daysLeft), daysLeft };
}

/** Spending so far against the same day last month. Same-day is capped at last month's length. */
export function pace(cur: number[], prev: number[], day: number): { now: number; then: number; diff: number } | null {
  if (day <= 0 || cur.length === 0) return null;
  const now = cur[Math.min(day, cur.length) - 1] ?? 0;
  const then = prev.length ? prev[Math.min(day, prev.length) - 1] ?? 0 : 0;
  return { now, then, diff: now - then };
}

/** Whole-percent change, truncated toward zero; null when there is nothing to compare with. */
export function change(now: number, before: number): number | null {
  if (before <= 0) return null;
  return Math.trunc((now - before) * 100 / before);
}

/** The months window ending at `month`, read from one or two yearly reports. */
export function cashflow(reports: Report[], month: string, n = 6): { month: string; income: number; expense: number }[] {
  const byMonth = new Map(reports.flatMap(r => r.months.map(m => [m.month, m] as const)));
  const out: { month: string; income: number; expense: number }[] = [];
  const [y, m] = month.split('-').map(Number) as [number, number];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7);
    const r = byMonth.get(d);
    out.push({ month: d, income: r?.income ?? 0, expense: r?.expense ?? 0 });
  }
  return out;
}

export interface Recurring { accountId: string; memo: string | null; amount: number; day: number; months: number; seenThisMonth: boolean }

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]!; };

/** Expenses that look monthly: in one category, an amount within 10% of the typical one, once a month (a month
 *  with two such amounts is everyday spending, not a bill), around the same day (±4), in at least three of the
 *  months given (oldest first, current month last). Reversed entries and reversals are left out. */
export function recurring(months: { month: string; entries: Entry[] }[], expenseIds: Set<string>): Recurring[] {
  const reversed = new Set(months.flatMap(m => m.entries.map(e => e.reverses_entry_id).filter((x): x is string => !!x)));
  const current = months.at(-1)?.month;
  type Hit = { id: string; month: string; day: number; amount: number; memo: string | null };
  const groups = new Map<string, Hit[]>();
  for (const { month, entries } of months) for (const e of entries) {
    if (e.reverses_entry_id || reversed.has(e.id)) continue;
    const line = e.lines.find(l => expenseIds.has(l.account_id) && l.debit > 0);
    if (!line) continue;
    const list = groups.get(line.account_id) ?? [];
    list.push({ id: e.id, month, day: Number(e.occurred_on.slice(8)), amount: line.debit - line.credit, memo: e.memo });
    groups.set(line.account_id, list);
  }
  const out: Recurring[] = [];
  for (const [accountId, hits] of groups) {
    const used = new Set<string>();
    const candidates = [...new Set(hits.map(h => h.amount))].map(anchor => {
      const near = hits.filter(h => Math.abs(h.amount - anchor) * 10 <= anchor);
      const perMonth = new Map<string, Hit[]>();
      for (const h of near) perMonth.set(h.month, [...(perMonth.get(h.month) ?? []), h]);
      const once = [...perMonth.values()].filter(l => l.length === 1).map(l => l[0]!);
      if (once.length < 3 || once.length < perMonth.size) return null;          // everyday spending, not a bill
      const day = median(once.map(h => h.day));
      return once.every(h => Math.abs(h.day - day) <= 4) ? { hits: once, day } : null;
    }).filter((c): c is { hits: Hit[]; day: number } => !!c).sort((a, b) => b.hits.length - a.hits.length);
    for (const c of candidates) {
      if (c.hits.some(h => used.has(h.id))) continue;
      c.hits.forEach(h => used.add(h.id));
      out.push({
        accountId, amount: median(c.hits.map(h => h.amount)), day: c.day, months: c.hits.length,
        memo: c.hits.findLast(h => h.memo)?.memo ?? null, seenThisMonth: c.hits.some(h => h.month === current),
      });
    }
  }
  return out.sort((a, b) => a.day - b.day);
}

/** Across open split groups, from my side: what others owe me and what I owe. A group that could not be loaded,
 *  has no balances, has no "me" participant or holds an out-of-range figure is counted as unknown, never as zero.
 *  `open` is every unarchived group I take part in. Whole đồng; the API already netted each group. */
export function splitTotals(groups: { archived: boolean; balances: Record<string, number> | null; meId: string | null }[]):
  { owed: number; owe: number; open: number; unknown: number } {
  let owed = 0, owe = 0, open = 0, unknown = 0;
  for (const g of groups) {
    if (g.archived) continue;
    const b = g.meId && g.balances ? g.balances[g.meId] ?? 0 : null;
    if (b === null || !Number.isSafeInteger(b)) { unknown++; continue; }
    const o = b > 0 ? owed + b : owed, w = b < 0 ? owe - b : owe;
    if (!Number.isSafeInteger(o) || !Number.isSafeInteger(w)) { unknown++; continue; }
    owed = o; owe = w; open++;
  }
  return { owed, owe, open, unknown };
}
