// M2 planning: budgets, goals, recurring rules and the runner. Threats: referencing private or foreign
// accounts, cross-household writes, double posting on re-run/concurrent run, rules that hide from co-members,
// posting into the future. Expected amounts are recomputed here from the fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';
import { advance, todayVN } from '../src/routes/planning.ts';

const h = await harness();
const { app, signIn, bearer } = h;
test.after(() => h.close());
const A = await signIn('plan-a@example.test'), B = await signIn('plan-b@example.test'), M = await signIn('plan-m@example.test');
await h.owner(`insert into memberships(household_id, user_id, role) values ($1, $2, 'member')`, [A.household, M.userId]);
type S = typeof A;
const H = `/v1/households/${A.household}`;
const req = (s: S, method: string, url: string, payload?: unknown) => app.inject({ method: method as 'GET', url, headers: bearer(s.token!), ...(payload ? { payload: payload as object } : {}) });
const acct = async (s: S, name: string, type: string, extra = {}) => (await req(s, 'POST', `${H}/accounts`, { name, type, ...extra })).json().id as string;
const bank = await acct(A, 'Ngân hàng', 'asset'), savings = await acct(A, 'Tiết kiệm', 'asset');
const rent = await acct(A, 'Tiền nhà', 'expense'), salary = await acct(A, 'Lương', 'income');
const mPrivate = await acct(M, 'Ví riêng', 'asset', { private: true });
const bExpense = (await req(B, 'POST', `/v1/households/${B.household}/accounts`, { name: 'Ăn', type: 'expense' })).json().id as string;

test('date helpers: monthly keeps the day, weekly adds 7, Vietnam today is UTC+7', () => {
  assert.equal(advance('2026-01-28', 'monthly', 28), '2026-02-28');
  assert.equal(advance('2026-12-05', 'monthly', 5), '2027-01-05');
  assert.equal(advance('2026-02-25', 'weekly', null), '2026-03-04');
  assert.equal(todayVN(Date.UTC(2026, 10, 30, 17, 30)), '2026-12-01');
});

test('budgets: upsert per category and month, private/foreign/non-expense accounts refused', async () => {
  const r1 = await req(A, 'PUT', `${H}/budgets`, { accountId: rent, month: '2026-11', limit: 8_000_000 });
  assert.equal(r1.statusCode, 200, r1.body);
  const r2 = await req(A, 'PUT', `${H}/budgets`, { accountId: rent, month: '2026-11', limit: 9_000_000 });
  assert.equal(r2.json().id, r1.json().id);
  assert.deepEqual((await req(A, 'GET', `${H}/budgets?month=2026-11`)).json().budgets.map((b: any) => b.limit), [9_000_000]);
  for (const accountId of [bank, mPrivate, bExpense]) assert.equal((await req(A, 'PUT', `${H}/budgets`, { accountId, month: '2026-11', limit: 1 })).statusCode, 422, accountId);
  assert.equal((await req(A, 'PUT', `${H}/budgets`, { accountId: rent, month: '2026-13', limit: 1 })).statusCode, 400);
  assert.equal((await req(B, 'PUT', `${H}/budgets`, { accountId: rent, month: '2026-11', limit: 1 })).statusCode, 422);
  assert.deepEqual((await req(B, 'GET', `${H}/budgets?month=2026-11`)).json().budgets, []);
  assert.equal((await req(B, 'DELETE', `${H}/budgets/${r1.json().id}`)).statusCode, 404);
});

test('goals: create, update, close; savings account must be shared and in the household', async () => {
  const g = await req(A, 'POST', `${H}/goals`, { name: 'Quỹ khẩn cấp', target: 60_000_000, accountId: savings, dueOn: '2027-06-30' });
  assert.equal(g.statusCode, 201, g.body);
  const id = g.json().id;
  assert.equal((await req(A, 'PATCH', `${H}/goals/${id}`, { target: 50_000_000, dueOn: null })).statusCode, 200);
  let goal = (await req(A, 'GET', `${H}/goals`)).json().goals.find((x: any) => x.id === id);
  assert.equal(goal.target, 50_000_000); assert.equal(goal.dueOn, null); assert.equal(goal.closed, false);
  assert.equal((await req(A, 'PATCH', `${H}/goals/${id}`, { closed: true })).statusCode, 200);
  goal = (await req(A, 'GET', `${H}/goals`)).json().goals.find((x: any) => x.id === id);
  assert.equal(goal.closed, true);
  assert.equal((await req(A, 'PATCH', `${H}/goals/${id}`, { closed: false })).statusCode, 200);
  assert.equal((await req(A, 'POST', `${H}/goals`, { name: 'x', target: 1, accountId: mPrivate })).statusCode, 422);
  assert.equal((await req(B, 'PATCH', `${H}/goals/${id}`, { target: 1 })).statusCode, 404);
  assert.equal((await req(A, 'PATCH', `${H}/goals/${id}`, {})).statusCode, 400);
});

test('recurring: monthly salary and rent post every due occurrence once, re-run is a no-op', async () => {
  const sal = await req(A, 'POST', `${H}/recurring`, { kind: 'income', amount: 25_000_000, fromAccountId: salary, toAccountId: bank, cadence: 'monthly', startOn: '2026-08-05', memo: 'Lương' });
  assert.equal(sal.statusCode, 201, sal.body);
  const rnt = await req(A, 'POST', `${H}/recurring`, { kind: 'expense', amount: 8_000_000, fromAccountId: bank, toAccountId: rent, cadence: 'monthly', startOn: '2026-08-10' });
  assert.equal(rnt.statusCode, 201, rnt.body);
  const run = await req(A, 'POST', `${H}/recurring/run`, { asOf: '2026-11-07' });
  assert.equal(run.statusCode, 200, run.body);
  // salary: Aug 5, Sep 5, Oct 5, Nov 5 = 4; rent: Aug 10, Sep 10, Oct 10 = 3
  assert.deepEqual(run.json(), { posted: 7, replayed: 0, rules: 2 });
  assert.deepEqual((await req(A, 'POST', `${H}/recurring/run`, { asOf: '2026-11-07' })).json(), { posted: 0, replayed: 0, rules: 0 });
  const s = (await req(A, 'GET', `${H}/summary?month=2026-10`)).json();
  assert.equal(s.income, 25_000_000);
  assert.equal(s.expense, 8_000_000);
  assert.equal(s.budgets.length, 0);
  const nov = (await req(A, 'GET', `${H}/summary?month=2026-11`)).json();
  assert.equal(nov.budgets[0].spent, 0);
  assert.equal(nov.budgets[0].remaining, 9_000_000);
  const bal = nov.netWorth.accounts.find((a: any) => a.accountId === bank).balance;
  assert.equal(bal, 4 * 25_000_000 - 3 * 8_000_000);
  const rules = (await req(A, 'GET', `${H}/recurring`)).json().rules;
  assert.deepEqual(rules.map((r: any) => r.nextOn).sort(), ['2026-11-10', '2026-12-05']);
});

test('recurring: paused rules do not run; asOf in the future is refused; shapes are checked', async () => {
  const id = (await req(A, 'GET', `${H}/recurring`)).json().rules.find((r: any) => r.nextOn === '2026-11-10').id;
  assert.equal((await req(A, 'PATCH', `${H}/recurring/${id}`, { active: false })).statusCode, 200);
  assert.equal((await req(A, 'POST', `${H}/recurring/run`, { asOf: '2026-11-12' })).json().posted, 0);
  assert.equal((await req(A, 'POST', `${H}/recurring/run`, { asOf: '2999-01-01' })).statusCode, 422);
  for (const body of [
    { kind: 'expense', amount: 1, fromAccountId: rent, toAccountId: bank, cadence: 'monthly', startOn: '2026-11-01' },   // reversed
    { kind: 'income', amount: 1, fromAccountId: salary, toAccountId: bank, cadence: 'monthly', startOn: '2026-11-30' },  // day 30
    { kind: 'expense', amount: 1, fromAccountId: bank, toAccountId: bExpense, cadence: 'weekly', startOn: '2026-11-01' },  // foreign
  ]) assert.equal((await req(A, 'POST', `${H}/recurring`, body)).statusCode, 422, JSON.stringify(body));
});

test('recurring: a rule on a private account is private to its owner; others cannot see, edit or run it', async () => {
  const r = await req(M, 'POST', `${H}/recurring`, { kind: 'expense', amount: 100_000, fromAccountId: mPrivate, toAccountId: rent, cadence: 'weekly', startOn: '2026-11-02' });
  assert.equal(r.statusCode, 201, r.body);
  const id = r.json().id;
  assert.equal((await req(M, 'GET', `${H}/recurring`)).json().rules.find((x: any) => x.id === id).private, true);
  assert.equal((await req(A, 'GET', `${H}/recurring`)).json().rules.some((x: any) => x.id === id), false);
  assert.equal((await req(A, 'PATCH', `${H}/recurring/${id}`, { amount: 1 })).statusCode, 404);
  assert.equal((await req(A, 'DELETE', `${H}/recurring/${id}`)).statusCode, 404);
  assert.equal((await req(A, 'POST', `${H}/recurring/run`, { asOf: '2026-11-12' })).json().rules, 0);
  // the database also refuses a rule that claims to be shared while touching a private account
  await assert.rejects(h.pg.transaction(async t => {
    await t.exec(`set local session authorization vioi_api`);
    await t.query(`select set_config('app.user_id', $1, true)`, [M.userId]);
    await t.query(`insert into recurring_rules(household_id, created_by, visibility, kind, amount_minor, from_account_id, to_account_id, cadence, next_on)
      values ($1, $2, 'shared', 'expense', 1, $3, $4, 'weekly', '2026-11-02')`, [A.household, M.userId, mPrivate, rent]);
  }), /row-level security/);
  await h.owner('select 1');
  const run = (await req(M, 'POST', `${H}/recurring/run`, { asOf: '2026-11-12' })).json();
  assert.equal(run.posted, 2);   // Nov 2 and Nov 9
});
