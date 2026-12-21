// Calendar (per-day totals and the month's entries) and the year report (per month, per category).
// Threats: cross-household reads, other members' private postings leaking into totals or the entry list,
// bad parameters, month edges. Expected figures are recomputed here from the fixtures, not from the API.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

const h = await harness();
const { app, signIn, bearer } = h;
test.after(() => h.close());
const A = await signIn('cal-a@example.test'), B = await signIn('cal-b@example.test'), M = await signIn('cal-m@example.test');
await h.owner(`insert into memberships(household_id, user_id, role) values ($1, $2, 'member')`, [A.household, M.userId]);

type S = typeof A;
const H = `/v1/households/${A.household}`;
const post = (s: S, url: string, payload: object) => app.inject({ method: 'POST', url, headers: bearer(s.token!), payload });
const get = (s: S, url: string) => app.inject({ url, headers: bearer(s.token!) });
const acct = async (s: S, name: string, type: string, extra = {}) => {
  const r = await post(s, `${H}/accounts`, { name, type, ...extra }); assert.equal(r.statusCode, 201, r.body); return r.json().id as string;
};
const cash = await acct(A, 'Ví', 'asset'), food = await acct(A, 'Ăn uống', 'expense'), fun = await acct(A, 'Giải trí', 'expense'), salary = await acct(A, 'Lương', 'income');
const mPrivWallet = await acct(M, 'Ví riêng', 'asset', { private: true }), mPrivCat = await acct(M, 'Riêng tư', 'expense', { private: true });
let k = 0;
const tx = async (s: S, kind: string, amount: number, accountId: string, otherAccountId: string, occurredOn: string, memo?: string) => {
  const r = await post(s, `${H}/transactions`, { kind, amount, accountId, otherAccountId, occurredOn, memo, idempotencyKey: `cal-key-${++k}-abcdef` });
  assert.equal(r.statusCode, 201, r.body); return r.json().id as string;
};

const F = [
  ['income', 15_000_000, cash, salary, '2026-10-01'], ['expense', 65_000, cash, food, '2026-10-01'],
  ['expense', 120_000, cash, fun, '2026-10-06'], ['refund', 20_000, cash, fun, '2026-10-06'],
  ['expense', 48_000, cash, food, '2026-10-31'], ['expense', 70_000, cash, food, '2026-11-01'],    // November: outside October
  ['expense', 300_000, cash, food, '2026-03-15'], ['income', 14_000_000, cash, salary, '2026-03-01'],
] as const;
for (const [kind, amt, a, o, d] of F) await tx(A, kind, amt, a, o, d, 'ghi chú');
// M's private posting: private wallet into a private category, and private wallet into the shared food category
const privEntry = await tx(M, 'expense', 999_000, mPrivWallet, mPrivCat, '2026-10-06', 'BÍ MẬT');
await tx(M, 'expense', 11_000, mPrivWallet, food, '2026-10-06');

test('calendar: per-day income and expense, month totals, entries of that month only (recomputed)', async () => {
  const r = await get(A, `${H}/calendar?month=2026-10`); assert.equal(r.statusCode, 200, r.body);
  const c = r.json();
  // independent: October expense = 65 000 + (120 000 − 20 000) + 48 000. M's postings from a private wallet are
  // private entries, invisible to A even when they touch the shared category (same rule as the summary).
  assert.equal(c.expense, 65_000 + 100_000 + 48_000);
  assert.equal(c.income, 15_000_000);
  assert.equal(c.net, c.income - c.expense);
  assert.deepEqual(c.days, [
    { date: '2026-10-01', income: 15_000_000, expense: 65_000 },
    { date: '2026-10-06', income: 0, expense: 100_000 },
    { date: '2026-10-31', income: 0, expense: 48_000 },
  ]);
  assert.ok(c.entries.every((e: any) => e.occurred_on >= '2026-10-01' && e.occurred_on <= '2026-10-31'));
  assert.deepEqual(c.entries.map((e: any) => e.occurred_on), [...c.entries.map((e: any) => e.occurred_on)].sort().reverse());
  for (const e of c.entries) assert.equal(e.lines.reduce((s: number, l: any) => s + l.debit - l.credit, 0), 0);
});

test('calendar and report: another member’s private category and memo never reach the owner', async () => {
  const c = (await get(A, `${H}/calendar?month=2026-10`)).json(), s = JSON.stringify(c);
  assert.ok(!s.includes('BÍ MẬT') && !s.includes(privEntry) && !s.includes(mPrivCat));
  const rep = (await get(A, `${H}/report?year=2026`)).json();
  assert.ok(!rep.categories.some((x: any) => x.accountId === mPrivCat));
  // M sees the private category in their own report
  const mine = (await get(M, `${H}/report?year=2026`)).json();
  assert.equal(mine.categories.find((x: any) => x.accountId === mPrivCat)?.total, 999_000);
});

test('report: months and categories recomputed from fixtures; categories sorted by total', async () => {
  const r = await get(A, `${H}/report?year=2026`); assert.equal(r.statusCode, 200, r.body);
  const rep = r.json();
  assert.equal(rep.months.length, 12);
  assert.deepEqual(rep.months[2], { month: '2026-03', income: 14_000_000, expense: 300_000 });
  assert.deepEqual(rep.months[9], { month: '2026-10', income: 15_000_000, expense: 213_000 });
  assert.deepEqual(rep.months[10], { month: '2026-11', income: 0, expense: 70_000 });
  const f = rep.categories.find((x: any) => x.accountId === food);
  assert.equal(f.total, 300_000 + 65_000 + 48_000 + 70_000);
  assert.equal(f.byMonth[2], 300_000); assert.equal(f.byMonth[9], 113_000); assert.equal(f.byMonth[10], 70_000);
  assert.equal(f.byMonth.reduce((s: number, v: number) => s + v, 0), f.total);
  assert.equal(rep.categories.find((x: any) => x.accountId === fun).total, 100_000);
  assert.equal(rep.categories.find((x: any) => x.accountId === salary).total, 29_000_000);
  const totals = rep.categories.map((x: any) => x.total);
  assert.deepEqual(totals, [...totals].sort((a, b) => b - a));
  assert.deepEqual((await get(A, `${H}/report?year=2025`)).json().categories, []);
});

test('cross-household reads are refused; bad parameters are 400; anonymous is 401', async () => {
  for (const u of [`${H}/calendar?month=2026-10`, `${H}/report?year=2026`]) {
    const r = await get(B, u);
    assert.equal(r.statusCode, 404, `${u} ${r.statusCode}`);
    assert.equal((await app.inject({ url: u })).statusCode, 401);
  }
  for (const u of ['calendar?month=2026-13', 'calendar?month=26-10', 'calendar', 'report?year=1999', 'report?year=abc', 'report', 'calendar?month=2026-10&x=1'])
    assert.equal((await get(A, `${H}/${u}`)).statusCode, 400, u);
});
