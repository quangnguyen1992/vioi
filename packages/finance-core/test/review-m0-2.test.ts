// Regressions for Codex review m0-2 (docs/reviews/m0-codex-review-2.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loanSchedule, affordability, netWorth, journalBalance, parseVietnamese, valuation, mulDivRound, percentUnits, FinanceError } from '../src/index.ts';

/**
 * Independent oracle: the exact real balance after each payment, by the recursion B_k = B_{k-1} * (1 + r) - M in
 * 60-digit fixed point (not the closed form the implementation uses). r = rate / 1200, M the exact level payment.
 */
function oracle(P: number, ratePct: number, n: number) {
  const S = 10n ** 60n, D = 1_200_000_000n, R = BigInt(Math.round(ratePct * 1e6)), A = D + R;
  const An = A ** BigInt(n), Dn = D ** BigInt(n);
  const M = BigInt(P) * R * An * S / (D * (An - Dn));      // level payment, scaled by S
  const balances: bigint[] = [];
  let B = BigInt(P) * S;
  for (let k = 1; k <= n; k++) { B = B * A / D - M; balances.push(B); }
  return { S, M, balances };
}

for (const rate of [75, 78, 39, 9.5]) {
  test(`H3: annuity at ${rate}% over 600 months matches the independent oracle, no balloon`, () => {
    const P = 1_000_000_000, n = 600;
    const s = loanSchedule(P, rate, n);
    const { S, M, balances } = oracle(P, rate, n);
    const tol = S / 2n + S / 10n ** 20n;                    // rounding to whole đồng, plus fixed-point noise
    s.rows.forEach((row, i) => {
      const diff = BigInt(row.balance) * S - (i === n - 1 ? 0n : balances[i]!);
      assert.ok((diff < 0n ? -diff : diff) <= tol, `month ${row.month}: balance ${row.balance}`);
    });
    const level = Number(M / S);
    for (const row of s.rows) assert.ok(row.payment >= level - 1 && row.payment <= level + 2, `month ${row.month}: payment ${row.payment} vs level ${level}`);
    assert.equal(s.rows.reduce((a, r) => a + r.principal, 0), P);
  });
}
test('H3: 75% example from the review: maximum payment is 62_500_001 đồng', () => {
  assert.equal(loanSchedule(1_000_000_000, 75, 600).max, 62_500_001);
});
test('H3: affordability no longer reports pressure from a fabricated balloon', () => {
  const r = affordability({ price: 1_000_000_000, cash: 0, reserve: 0, income: 500_000_000, living: 20_000_000, other: 0, feePct: 0, rate: 75, months: 600 });
  assert.equal(r.principal, 1_000_000_000);
  assert.ok(r.maxStressed <= 65_000_002, String(r.maxStressed));
  assert.equal(r.status, 'cashflow-possible');
});
test('H3: zero-rate and equal-principal at MAX_SAFE_INTEGER: exact equal installments', () => {
  const P = Number.MAX_SAFE_INTEGER, n = 600, lo = Math.floor(P / n), hi = Math.ceil(P / n);
  for (const [rate, method] of [[0, 'annuity'], [0, 'equal-principal']] as const) {
    const s = loanSchedule(P, rate, n, method);
    for (const row of s.rows) assert.ok(row.principal === lo || row.principal === hi, `${method} month ${row.month}: ${row.principal}`);
    assert.equal(s.rows.at(-1)!.balance, 0);
  }
});

test('MEDIUM: decimal inputs keep their precision up to 6 places', () => {
  assert.equal(netWorth([{ status: 'owned', value: 1e12, ownership: '12.345' }], []).gross, 123_450_000_000);
  assert.equal(loanSchedule(1_200_000_000, '0.00004', 1).rows[0]!.interest, 40);
  assert.equal(affordability({ price: 50_000, cash: 1_000_000, reserve: 0, income: 1, living: 0, other: 0, feePct: 1.005, rate: 0, months: 1 }).fees, 503);
  assert.equal(percentUnits('12.3450000', 0, 100), 12_345_000);
  assert.equal(percentUnits('0.000001', 0, 100), 1);
  assert.throws(() => percentUnits('0.0000001', 0, 100), FinanceError);
  assert.throws(() => netWorth([{ status: 'owned', value: 100, ownership: '33.3333333' }], []), FinanceError);
  assert.throws(() => percentUnits('1e-7', 0, 100), FinanceError);
});

test('MEDIUM: journal totals share the database limit (Number.MAX_SAFE_INTEGER)', () => {
  const MAX = Number.MAX_SAFE_INTEGER;
  assert.deepEqual(journalBalance([{ debit: MAX - 1 }, { debit: 1 }, { credit: MAX - 1 }, { credit: 1 }]), { debit: MAX, credit: MAX, balanced: true });
  assert.throws(() => journalBalance([{ debit: MAX }, { debit: 1 }, { credit: MAX }, { credit: 1 }]), FinanceError);
});

test('MEDIUM: quick entry rejects mixed notations, accepts one explicit đồng amount', () => {
  for (const t of ['ăn 50k + 60.000đ', 'ăn 50kđ + 60k', '60.000đ 70.000đ', 'ăn 50k 60000 đồng']) assert.equal(parseVietnamese(t), null, t);
  assert.equal(parseVietnamese('ăn trưa 60.000đ')!.amount, 60_000);
  assert.equal(parseVietnamese('cà phê 65kđ')!.amount, 65_000);
  assert.equal(parseVietnamese('tiền điện 1,250,000 đồng')!.amount, 1_250_000);
  assert.equal(parseVietnamese('1 triệu 2 ăn trưa')!.amount, 1_200_000);
  assert.equal(parseVietnamese('tiền nhà 5tr5')!.amount, 5_500_000);
  assert.equal(parseVietnamese('lương 2 củ rưỡi')!.amount, 2_500_000);
  assert.equal(parseVietnamese('2 đi chợ'), null);
});

test('MEDIUM: invalid comparable evidence is ignored, never a zero unit price', () => {
  const bad = { source: 'fixture', date: '2026-01-01', area: 1e300, price: 1e-300 };
  assert.equal(valuation({ area: 100, comparables: [bad] }).status, 'insufficient');
  const good = { source: 'fixture', date: '2026-01-01', area: 50, price: 2_500_000_000 };
  const v = valuation({ area: 100, comparables: [bad, good, { ...good, price: 2.5e9 + 0.5 }, { ...good, area: 0.5 }] });
  assert.equal(v.status, 'user-comparables');
  assert.equal(v.count, 1);
  assert.equal(v.value, 5_000_000_000);
});

test('LOW: mulDivRound validates operands consistently', () => {
  for (const args of [[1, -2, 3], [-1, 2, 3], [1.5, 2, 3], [1, 2, 0], [1, 2, -3], [2 ** 53, 1, 1], [1, 1, 0.5]] as [number, number, number][])
    assert.throws(() => mulDivRound(...args), FinanceError, String(args));
  assert.equal(mulDivRound(1, 1, 2), 1);
  assert.equal(mulDivRound(3, 1, 2), 2);
  assert.equal(mulDivRound(Number.MAX_SAFE_INTEGER, 3, 3), Number.MAX_SAFE_INTEGER);
});
