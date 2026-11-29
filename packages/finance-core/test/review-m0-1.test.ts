// Regressions for Codex review m0-1 (docs/reviews/m0-codex-review-1.md). Expected values computed by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loanSchedule, affordability, netWorth, journalBalance, parseVietnamese, valuation, amount } from '../src/index.ts';

test('H4: 39%/600 months amortizes without a balloon; principal conserved', () => {
  const s = loanSchedule(1_000_000_000, 39, 600);
  assert.equal(s.rows.reduce((a, x) => a + x.principal, 0), 1_000_000_000);
  assert.equal(s.rows.at(-1)!.balance, 0);
  assert.ok(s.max - s.first <= Math.max(2, s.first * 1e-6), `max ${s.max} vs first ${s.first}`);   // was a 1.03e9 balloon
  for (const method of ['annuity', 'equal-principal']) for (const [p, r, m] of [[1_000_000_000, 39, 600], [2_000_000_000, 8.5, 240], [7, 12, 600], [999_999_999, 0, 7]] as const) {
    const t = loanSchedule(p, r, m, method);
    assert.equal(t.rows.reduce((a, x) => a + x.principal, 0), p, `${method} ${p} ${r} ${m}`);
    assert.ok(t.rows.every(x => x.principal >= 0 && x.balance >= 0));
  }
});
test('H4: affordability judges every scheduled payment in both scenarios', () => {
  const a = affordability({ price: 1_000_000_000, cash: 0, reserve: 0, income: 100_000_000, living: 20_000_000, other: 0, feePct: 0, rate: 39, months: 600 });
  // no balloon any more: the worst payment is within 1 ppm of the first, and status reflects it
  assert.ok(a.maxMonthly - a.monthly <= Math.max(2, a.monthly * 1e-6));
  assert.equal(a.worstRemaining, 100_000_000 - 20_000_000 - a.maxMonthly);
  assert.equal(a.status, a.worstRemaining < 0 || a.worstStressRemaining < 0 || a.dti > .5 ? 'pressure' : a.dti > .35 ? 'caution' : 'cashflow-possible');
});
test('M: exact half-up rounding for decimal rates and ownership, exact at 100%', () => {
  assert.equal(netWorth([{ status: 'owned', value: 250, ownership: '64.60' }], []).gross, 162);   // 161.5 -> 162
  assert.equal(loanSchedule(1000, '10.20', 1).rows[0]!.interest, 9);                              // 8.5 -> 9
  assert.equal(netWorth([{ status: 'owned', value: 9007199254740990, ownership: 100 }], []).gross, 9007199254740990);
  assert.equal(amount('9007199254740991'), 9007199254740991);                                     // DB money_minor max
  assert.throws(() => amount('9007199254740992'));
});
test('M: journal validation agrees with SQL (exactly one positive side per line)', () => {
  assert.deepEqual(journalBalance([{ debit: '1', credit: '0' }, { debit: '0', credit: '1' }]), { debit: 1, credit: 1, balanced: true });
  assert.throws(() => journalBalance([{ debit: 1 }, { credit: 1 }, {}]), /một số tiền dương/);
  assert.throws(() => journalBalance([{ debit: 1, credit: 1 }]), /đồng thời/);
});
test('M: quick entry with several amounts is ambiguous', () => {
  for (const t of ['ăn 50k+60k', 'cà phê 65k/70k', '50k,60k']) assert.equal(parseVietnamese(t), null, t);
  assert.equal(parseVietnamese('1 triệu 2 ăn trưa')!.amount, 1_200_000);
  assert.equal(parseVietnamese('tiền nhà 5tr5')!.amount, 5_500_000);
  assert.equal(parseVietnamese('lương 2 củ rưỡi')!.amount, 2_500_000);
});
test('M: invalid comparables are not evidence', () => {
  const base = { source: 'fixture', date: '2026-01-01', area: 50, price: 2_500_000_000 };
  assert.equal(valuation({ area: 100, comparables: [{ ...base, area: 'Infinity' }] }).status, 'insufficient');
  assert.equal(valuation({ area: 100, comparables: [{ ...base, date: '2026-02-31' }] }).status, 'insufficient');
  const mixed = valuation({ area: 100, comparables: [base, { ...base, price: 'NaN' }, { ...base, date: 'bad' }] });
  assert.equal(mixed.count, 1);
  assert.equal(mixed.value, 5_000_000_000);
});
