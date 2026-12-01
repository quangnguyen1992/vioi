import assert from 'node:assert/strict';
import test from 'node:test';
import type { Entry, Report } from '../lib/api.ts';
import { cashflow, change, cumulative, dayOfMonth, pace, perDayLeft, recurring } from '../lib/insights.ts';

test('cumulative and pace against the same day last month', () => {
  const cur = cumulative([{ date: '2026-11-01', income: 0, expense: 100 }, { date: '2026-11-03', income: 500, expense: 50 }], '2026-11');
  assert.equal(cur.length, 30);
  assert.deepEqual(cur.slice(0, 4), [100, 100, 150, 150]);
  const prev = cumulative([{ date: '2026-02-02', income: 0, expense: 70 }], '2026-02');
  assert.equal(prev.length, 28);
  assert.deepEqual(pace(cur, prev, 3), { now: 150, then: 70, diff: 80 });
  assert.deepEqual(pace(cur, prev, 30), { now: 150, then: 70, diff: 80 });   // capped at February's 28 days
  assert.equal(pace(cur, prev, 0), null);
});

test('day of month and per day left', () => {
  assert.equal(dayOfMonth('2026-11', '2026-11-30'), 30);
  assert.equal(dayOfMonth('2026-10', '2026-11-30'), 31);
  assert.equal(dayOfMonth('2026-12', '2026-11-30'), 0);
  assert.deepEqual(perDayLeft(1_000_000, '2026-11', '2026-11-28'), { perDay: 333_333, daysLeft: 3 });   // floor, never more
  assert.equal(perDayLeft(-5, '2026-11', '2026-11-28'), null);
  assert.equal(perDayLeft(1000, '2026-10', '2026-11-28'), null);
});

test('change truncates and needs a base', () => {
  assert.equal(change(150, 100), 50);
  assert.equal(change(99, 300), -67);
  assert.equal(change(5, 0), null);
});

test('cash flow window crosses the year', () => {
  const rep = (year: number, f: (m: number) => number): Report => ({ year, categories: [], months: Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, '0')}`, income: f(i), expense: 1 })) });
  const w = cashflow([rep(2025, i => i), rep(2026, i => 100 + i)], '2026-02', 4);
  assert.deepEqual(w.map(x => [x.month, x.income]), [['2025-11', 10], ['2025-12', 11], ['2026-01', 100], ['2026-02', 101]]);
  assert.deepEqual(cashflow([], '2026-02', 2).map(x => x.income), [0, 0]);
});

test('recurring needs three months, similar amounts, and skips reversals', () => {
  const E = 'exp-1', W = 'wallet';
  const e = (id: string, date: string, amount: number, memo: string | null = null, reverses: string | null = null): Entry =>
    ({ id, occurred_on: date, memo, visibility: 'shared', reverses_entry_id: reverses, lines: [{ account_id: E, debit: amount, credit: 0 }, { account_id: W, debit: 0, credit: amount }] });
  const months = [
    { month: '2026-08', entries: [e('a', '2026-08-05', 200_000, 'Internet')] },
    { month: '2026-09', entries: [e('b', '2026-09-06', 205_000, 'Internet'), e('x', '2026-09-20', 1_000_000)] },
    { month: '2026-10', entries: [e('c', '2026-10-05', 200_000, 'Internet')] },
    { month: '2026-11', entries: [] },
  ];
  const r = recurring(months, new Set([E]));
  assert.equal(r.length, 1);
  assert.deepEqual({ ...r[0] }, { accountId: E, amount: 200_000, day: 5, months: 3, memo: 'Internet', seenThisMonth: false });
  // reversing one of the three breaks the pattern
  months[3]!.entries.push({ ...e('r', '2026-11-01', 200_000), reverses_entry_id: 'c', lines: [{ account_id: E, debit: 0, credit: 200_000 }, { account_id: W, debit: 200_000, credit: 0 }] });
  assert.equal(recurring(months, new Set([E])).length, 0);
  // a category spent on several times a month is everyday spending, even with one similar amount a month
  const food = [0, 1, 2].map(i => ({ month: `2026-0${7 + i}`, entries: [e(`f${i}a`, `2026-0${7 + i}-03`, 100_000), e(`f${i}b`, `2026-0${7 + i}-04`, 104_000), e(`f${i}c`, `2026-0${7 + i}-20`, 50_000 + i * 20_000)] }));
  assert.equal(recurring(food, new Set([E])).length, 0);
  // two bills in one category are found separately; days far apart are not monthly
  const two = [5, 6, 7].map(mo => ({ month: `2026-0${mo}`, entries: [e(`i${mo}`, `2026-0${mo}-05`, 220_000, 'Internet'), e(`n${mo}`, `2026-0${mo}-12`, 260_000, 'Netflix')] }));
  assert.deepEqual(recurring(two, new Set([E])).map(r => r.memo), ['Internet', 'Netflix']);
  const drift = [5, 6, 7].map((mo, i) => ({ month: `2026-0${mo}`, entries: [e(`d${mo}`, `2026-0${mo}-${String(2 + i * 10).padStart(2, '0')}`, 220_000)] }));
  assert.equal(recurring(drift, new Set([E])).length, 0);
  // amounts more than 10% apart do not count as the same bill
  assert.equal(recurring([months[0]!, months[1]!, { month: '2026-10', entries: [e('c2', '2026-10-05', 300_000)] }], new Set([E])).length, 0);
});

test('splitTotals: my side across open groups; unknown balances are not zero', async () => {
  const { splitTotals } = await import('../lib/insights.ts');
  assert.deepEqual(splitTotals([
    { archived: false, meId: 'a', balances: { a: 250_000, b: -250_000 } },
    { archived: false, meId: 'a', balances: { a: -40_000, c: 40_000 } },
    { archived: false, meId: 'a', balances: { a: 0, c: 0 } },
    { archived: true, meId: 'a', balances: { a: 999 } },
    { archived: false, meId: null, balances: { x: 5 } },
    { archived: false, meId: 'a', balances: null },
    { archived: false, meId: 'a', balances: { a: 1.5 } },
  ]), { owed: 250_000, owe: 40_000, open: 3, unknown: 3 });
  assert.deepEqual(splitTotals([
    { archived: false, meId: 'a', balances: { a: Number.MAX_SAFE_INTEGER } },
    { archived: false, meId: 'a', balances: { a: 1 } },
  ]), { owed: Number.MAX_SAFE_INTEGER, owe: 0, open: 1, unknown: 1 });
  assert.deepEqual(splitTotals([]), { owed: 0, owe: 0, open: 0, unknown: 0 });
});
