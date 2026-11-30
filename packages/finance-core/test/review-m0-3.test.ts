// Regressions for Codex review m0-3 (docs/reviews/m0-codex-review-3.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVietnamese, valuation, percentUnits, FinanceError } from '../src/index.ts';

test('MEDIUM: quick entry rejects partial amounts, malformed suffixes and headcounts', () => {
  for (const t of ['ăn 50k + 60000', '50đ50', 'ăn 1 triệu 2 người', 'ăn 300k chia 2x3', 'ăn 50k 60000', 'cà phê 50k 1.200']) assert.equal(parseVietnamese(t), null, t);
});
test('MEDIUM: quick entry rounds decimal ties half-up from the exact digits', () => {
  assert.equal(parseVietnamese('4.0005k')!.amount, 4_001);
  assert.equal(parseVietnamese('4.0004k')!.amount, 4_000);
  assert.equal(parseVietnamese('1,5tr')!.amount, 1_500_000);
});
test('MEDIUM: preserved forms still parse', () => {
  assert.equal(parseVietnamese('1 triệu 2 ăn trưa')!.amount, 1_200_000);
  assert.equal(parseVietnamese('tiền nhà 5tr5')!.amount, 5_500_000);
  assert.equal(parseVietnamese('lương 2 củ rưỡi')!.amount, 2_500_000);
  assert.equal(parseVietnamese('ăn trưa 60.000đ')!.amount, 60_000);
  assert.equal(parseVietnamese('cà phê 65kđ')!.amount, 65_000);
  assert.equal(parseVietnamese('ăn tối 3 người 300k')!.amount, 300_000);
});

test('MEDIUM: a positive estimate below one đồng is insufficient, never a sourced zero', () => {
  const v = valuation({ area: 1, comparables: [{ source: 'fixture', date: '2026-01-01', area: 100000, price: 1 }] });
  assert.equal(v.status, 'insufficient');
});
test('MEDIUM: valuation rounds half-up once from exact arithmetic', () => {
  assert.equal((valuation({ area: 1, manualPrice: 45, adjustment: -30 }) as { value: number }).value, 32);
  // 3 comparables at 33.333... and 66.666... per m2: exact median 50, area 3 → 150
  const v = valuation({ area: 3, comparables: [
    { source: 'a', date: '2026-01-01', area: 3, price: 100 }, { source: 'b', date: '2026-01-01', area: 3, price: 200 },
  ] }) as { value: number; count: number };
  assert.equal(v.value, 150);
  assert.equal(v.count, 2);
});

test('LOW: percentUnits never returns an inexact integer and honours exact bounds', () => {
  assert.throws(() => percentUnits('9007199254.740993', 0, 1e10), FinanceError);
  assert.throws(() => percentUnits('0.000001', 0.0000014, 100), FinanceError);
  assert.equal(percentUnits('0.000002', 0.0000014, 100), 2);
  assert.equal(percentUnits('100', 0, 100), 100_000_000);
});
