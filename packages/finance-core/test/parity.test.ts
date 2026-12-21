// Property-style parity: the TS port must match the alpha oracle on random inputs, including error behaviour.
// Intentional divergences (Codex review m0-1), checked by tolerance/invariants instead of equality:
//  - loanSchedule: cumulative-rounded principal (oracle can leave a final balloon) and exact half-up interest
//  - affordability: status judged on the largest scheduled payment; extra worst-case fields
//  - journalBalance: zero-only lines rejected like the database (generator uses positive sides only)
//  - parseVietnamese: amount and kind must match; the category now names the book's default categories
//    (categorize.ts, tested in categorize.test.ts) instead of the alpha's three buckets
import test from 'node:test';
import assert from 'node:assert/strict';
import * as port from '../src/index.ts';
import * as oracle from '../../../core/finance.mjs';

let seed = 0x5eed;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const int = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));
const pick = <T,>(xs: readonly T[]) => xs[int(0, xs.length - 1)]!;
const junk = [-1, 0, 1.5, NaN, Infinity, '', ' ', '12a', '-5', null, undefined, {}, [], 2 ** 60, '9007199254740993'];

function same(name: string, f: (m: any) => unknown) {
  let a: unknown, b: unknown, ea: string | undefined, eb: string | undefined;
  try { a = f(oracle); } catch (e) { ea = (e as Error).message; }
  try { b = f(port); } catch (e) { eb = (e as Error).message; }
  assert.equal(eb, ea, `${name}: error mismatch`);
  assert.deepEqual(b, a, `${name}: result mismatch`);
}

test('parity: amount/num on junk and valid inputs', () => {
  for (const v of [...junk, 1, '42', ' 7 ', 9007199254740991]) { same(`amount ${String(v)}`, m => m.amount(v)); same(`amount0 ${String(v)}`, m => m.amount(v, 'x', { zero: true })); same(`num ${String(v)}`, m => m.num(v, 0, 100)); }
});
test('parity: splitEqual and groupDebt (500 cases)', () => {
  for (let i = 0; i < 500; i++) { const total = int(1, 1e10), n = int(1, 101); same(`split ${total}/${n}`, m => m.splitEqual(total, n)); const members = Array.from({ length: int(2, 8) }, (_, k) => `m${k}`); const g = { amount: total, members, payer: int(-1, members.length), settled: [int(0, members.length - 1)] }; same('group', m => m.groupDebt(g)); }
});
test('parity: spending, journal, netWorth (500 cases)', () => {
  for (let i = 0; i < 500; i++) {
    const txs = Array.from({ length: int(0, 12) }, () => ({ amount: rnd() < .05 ? pick(junk) : int(1, 5e7), kind: pick(['income', 'expense', 'refund', 'transfer']), category: pick(['Ăn uống', '__proto__', 'constructor', 'Khác']) }));
    same('spending', m => m.spending(txs));
    const lines = Array.from({ length: int(1, 6) }, () => rnd() < .5 ? { debit: int(1, 1e6) } : { credit: int(1, 1e6) });
    same('journal', m => m.journalBalance(lines));
    const assets = Array.from({ length: int(0, 6) }, () => ({ status: pick(['owned', 'watchlist']), value: rnd() < .2 ? pick([null, '']) : int(0, 1e10), ownership: int(0, 100) }));
    const loans = Array.from({ length: int(0, 3) }, () => ({ balance: rnd() < .2 ? null : int(0, 5e9) }));
    same('netWorth', m => m.netWorth(assets, loans));
  }
});
test('parity: loanSchedule and affordability (300 cases)', () => {
  for (let i = 0; i < 300; i++) {
    const p = int(0, 1e10), r = pick([0, 0.5, 7.9, 12, 24, 101, -1]), mo = pick([1, 12, 120, 300, 601, 0, 1.5]), meth = pick(['annuity', 'equal-principal', 'bogus']);
    const run = (m: any) => { try { return { v: m.loanSchedule(p, r, mo, meth) }; } catch (e) { return { e: (e as Error).message }; } };
    const a = run(oracle), b = run(port);
    assert.equal(b.e, a.e, `loan ${p} ${r} ${mo} ${meth}: error mismatch`);
    if (a.v && b.v) {
      assert.equal(b.v.rows.length, a.v.rows.length);
      assert.equal(b.v.rows.at(-1).balance, 0);
      assert.equal(b.v.rows.reduce((s: number, x: any) => s + x.principal, 0), p, 'principal conserved');
      assert.ok(Math.abs(b.v.first - a.v.first) <= 1, `first ${b.v.first} vs ${a.v.first}`);
      assert.ok(Math.abs(b.v.totalInterest - a.v.totalInterest) <= Math.max(b.v.rows.length, a.v.totalInterest * 1e-5), `interest ${b.v.totalInterest} vs ${a.v.totalInterest}`);
    }
    const x = { price: int(1e8, 2e10), cash: int(0, 5e9), reserve: int(0, 5e8), income: int(1, 2e8), living: int(0, 5e7), other: int(0, 3e7), feePct: int(0, 31), rate: pick([6, 9.5, 12]), months: pick([120, 240, 300]) };
    const fa = (m: any) => { try { return { v: m.affordability(x) }; } catch (e) { return { e: (e as Error).message }; } };
    const oa = fa(oracle), pa = fa(port);
    assert.equal(pa.e, oa.e, 'afford: error mismatch');
    if (oa.v && pa.v) {
      for (const k of ['fees', 'down', 'principal', 'shortfall']) assert.equal(pa.v[k], oa.v[k], `afford ${k}`);
      for (const k of ['monthly', 'stressed']) assert.ok(Math.abs(pa.v[k] - oa.v[k]) <= 1, `afford ${k}`);
      if (Math.abs(pa.v.dti - .35) > .001 && Math.abs(pa.v.dti - .5) > .001) assert.equal(pa.v.status, oa.v.status, 'afford status');
    }
  }
});
test('parity: valuation, pnl, parseVietnamese', () => {
  const inputs = ['cà phê 65k', 'lương 2 củ rưỡi', '1 triệu 2 ăn trưa', 'grab 45 nghìn', '-50k', '50k 60k', 'tiền nhà 5tr5', 'xăng 1,5 triệu', '12', 'abc', 'ăn 0k', '9999999999 triệu', 'cành 2 cành'];
  for (const t of [...inputs, 42, null, 'x'.repeat(1001)]) same(`parse ${String(t)}`, m => { const r = m.parseVietnamese(t); return r && { ...r, category: undefined }; });
  for (let i = 0; i < 200; i++) {
    const comps = Array.from({ length: int(0, 5) }, () => ({ source: pick(['listing A', '', ' ']), date: pick(['2026-10-01', 'bad', '']), area: int(-1, 200), price: int(0, 2e10) }));
    const vin = { area: int(0, 500), comparables: comps, manualPrice: pick([null, 5e7]), adjustment: int(-31, 31) }; same('valuation', m => m.valuation(vin));
    const k = ['revenue', 'refunds', 'fees', 'ai', 'infra', 'email', 'affiliate', 'marketing', 'payroll', 'other'];
    const pin = Object.fromEntries(k.map(n => [n, rnd() < .03 ? -1 : int(0, 1e9)]));
    same('pnl', m => m.pnl(pin));
  }
});
