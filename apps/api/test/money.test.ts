// M2 money: transactions, reversal, idempotency with payload digest, quick input, CSV import, monthly summary.
// Threats: double posting (retry/replay/duplicate import), payload swap under a reused key, cross-household
// references, private-account leakage into summaries, CSV injection/oversize/malformed input.
// Summary figures are recomputed independently from the posted fixtures, never from the API's own output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';
import { parseAmount, parseCsv, parseDate, readStatement } from '../src/ledger/csv.ts';

const h = await harness();
const { app, signIn, bearer } = h;
test.after(() => h.close());
const A = await signIn('money-a@example.test'), B = await signIn('money-b@example.test'), M = await signIn('money-m@example.test');
await h.owner(`insert into memberships(household_id, user_id, role) values ($1, $2, 'member')`, [A.household, M.userId]);

type S = typeof A;
const post = (s: S, url: string, payload: unknown) => app.inject({ method: 'POST', url, headers: bearer(s.token!), payload: payload as object });
const get = (s: S, url: string) => app.inject({ url, headers: bearer(s.token!) });
const acct = async (s: S, name: string, type: string, extra = {}) => {
  const r = await post(s, `/v1/households/${A.household}/accounts`, { name, type, ...extra });
  assert.equal(r.statusCode, 201, r.body); return r.json().id as string;
};
const H = `/v1/households/${A.household}`;
const cash = await acct(A, 'Ví', 'asset'), bank = await acct(A, 'Vietcombank', 'asset'), card = await acct(A, 'Thẻ tín dụng', 'liability');
const food = await acct(A, 'Ăn uống', 'expense'), coffee = await acct(A, 'Cà phê', 'expense'), salary = await acct(A, 'Lương', 'income'), other = await acct(A, 'Thu khác', 'income');
const mPrivate = await acct(M, 'Ví riêng', 'asset', { private: true });
const bCash = (await post(B, `/v1/households/${B.household}/accounts`, { name: 'Ví', type: 'asset' })).json().id as string;

let k = 0;
const key = () => `tx-key-${++k}-abcdef`;
const tx = (s: S, body: Record<string, unknown>) => post(s, `${H}/transactions`, { occurredOn: '2026-11-05', idempotencyKey: key(), ...body });

test('expense, income, refund and transfer map to balanced double entry', async () => {
  for (const [body, code] of [
    [{ kind: 'income', amount: 20_000_000, accountId: bank, otherAccountId: salary }, 201],
    [{ kind: 'expense', amount: 65_000, accountId: cash, otherAccountId: coffee }, 201],
    [{ kind: 'expense', amount: 250_000, accountId: card, otherAccountId: food }, 201],
    [{ kind: 'refund', amount: 50_000, accountId: card, otherAccountId: food }, 201],
    [{ kind: 'transfer', amount: 2_000_000, accountId: bank, otherAccountId: cash }, 201],
  ] as const) {
    const r = await tx(A, body);
    assert.equal(r.statusCode, code, `${body.kind} ${r.body}`);
  }
});

test('wrong account shapes are rejected', async () => {
  for (const body of [
    { kind: 'expense', amount: 1, accountId: cash, otherAccountId: salary },     // expense into an income account
    { kind: 'income', amount: 1, accountId: food, otherAccountId: salary },      // money side is an expense account
    { kind: 'transfer', amount: 1, accountId: cash, otherAccountId: cash },      // same account
  ]) assert.equal((await tx(A, body)).statusCode, 422, JSON.stringify(body));
  for (const amount of [0, -5, 1.5, Number.MAX_SAFE_INTEGER + 1]) assert.equal((await tx(A, { kind: 'expense', amount, accountId: cash, otherAccountId: food })).statusCode, 400, String(amount));
});

test('replay with the same key and payload returns the original; a different payload under the key is 409', async () => {
  const body = { kind: 'expense', amount: 30_000, accountId: cash, otherAccountId: food, occurredOn: '2026-11-06', idempotencyKey: 'replay-key-0001' };
  const r1 = await post(A, `${H}/transactions`, body), r2 = await post(A, `${H}/transactions`, body);
  assert.equal(r1.statusCode, 201); assert.equal(r2.statusCode, 200);
  assert.equal(r2.json().id, r1.json().id); assert.equal(r2.json().replayed, true);
  const swapped = await post(A, `${H}/transactions`, { ...body, amount: 3_000_000 });
  assert.equal(swapped.statusCode, 409); assert.equal(swapped.json().error, 'idempotency_mismatch');
  // clean-up so the summary fixture stays simple
  assert.equal((await post(A, `${H}/entries/${r1.json().id}/reverse`, { idempotencyKey: 'replay-key-0001-rev' })).statusCode, 201);
});

test('cross-household references are refused (IDOR)', async () => {
  assert.equal((await tx(A, { kind: 'transfer', amount: 1, accountId: cash, otherAccountId: bCash })).statusCode, 422);
  assert.equal((await post(B, `${H}/transactions`, { kind: 'expense', amount: 1, accountId: cash, otherAccountId: food, occurredOn: '2026-11-05', idempotencyKey: key() })).statusCode, 422);
  assert.equal((await get(B, `${H}/summary?month=2026-11`)).json().income ?? 0, 0);
  assert.equal((await post(B, `${H}/quick-parse`, { text: 'cà phê 65k' })).json().suggestedAccount, null);
  // another member's private account is invisible to the owner, so it cannot be used
  assert.equal((await tx(A, { kind: 'transfer', amount: 1, accountId: cash, otherAccountId: mPrivate })).statusCode, 422);
});

test('reversal restores balances and cannot be applied twice', async () => {
  const e = (await tx(A, { kind: 'expense', amount: 777_000, accountId: cash, otherAccountId: food, occurredOn: '2026-10-20' })).json().id;
  const before = (await get(A, `${H}/summary?month=2026-10`)).json();
  assert.equal(before.expense, 777_000);
  assert.equal((await post(A, `${H}/entries/${e}/reverse`, { idempotencyKey: 'rev-777-0001' })).statusCode, 201);
  const after = (await get(A, `${H}/summary?month=2026-10`)).json();
  assert.equal(after.expense, 0);
  assert.equal((await post(A, `${H}/entries/${e}/reverse`, { idempotencyKey: 'rev-777-0002' })).statusCode, 409);
  assert.equal((await post(B, `${H}/entries/${e}/reverse`, { idempotencyKey: 'rev-777-0003' })).statusCode, 404);
});

test('quick input parses Vietnamese amounts and never posts', async () => {
  const r = (await post(A, `${H}/quick-parse`, { text: 'cà phê 65k' })).json();
  assert.equal(r.parsed.amount, 65_000);
  assert.equal(r.parsed.kind, 'expense');
  assert.equal((await post(A, `${H}/quick-parse`, { text: 'ăn sáng 800' })).json().parsed, null);   // ambiguous raw number
  assert.equal((await post(A, `${H}/quick-parse`, { text: 'x'.repeat(501) })).statusCode, 400);
});

test('quick input suggests a category from history first, then keyword rules, never across books', async () => {
  const rules = (await post(A, `${H}/quick-parse`, { text: 'cà phê 65k' })).json();
  assert.deepEqual([rules.suggestedAccount.id, rules.source], [coffee, 'rules']);
  assert.equal((await post(A, `${H}/quick-parse`, { text: 'ca phe sua da 30k' })).json().suggestedAccount.id, coffee);
  assert.equal((await post(A, `${H}/quick-parse`, { text: 'lương tháng 11 20tr' })).json().suggestedAccount.id, salary);
  const none = (await post(A, `${H}/quick-parse`, { text: 'trà đá vỉa hè 15k' })).json();
  assert.deepEqual([none.suggestedAccount, none.source], [null, null]);
  // once the person files it under food, the same words (any amount, no accents) follow their choice
  const tea = await tx(A, { kind: 'expense', amount: 15_000, accountId: cash, otherAccountId: food, memo: 'Trà đá vỉa hè 15k', occurredOn: '2026-07-01' });
  assert.equal(tea.statusCode, 201);
  const learnt = (await post(A, `${H}/quick-parse`, { text: 'tra da via he 20k' })).json();
  assert.deepEqual([learnt.suggestedAccount.id, learnt.source, learnt.parsed.amount], [food, 'history', 20_000]);
  // a reversed entry is not history
  const wrong = (await tx(A, { kind: 'expense', amount: 9_000, accountId: cash, otherAccountId: coffee, memo: 'Bánh tráng trộn 9k', occurredOn: '2026-07-01' })).json().id;
  assert.equal((await post(A, `${H}/entries/${wrong}/reverse`, { idempotencyKey: 'rev-btt-0001' })).statusCode, 201);
  assert.equal((await post(A, `${H}/quick-parse`, { text: 'banh trang tron 9k' })).json().source, null);
  // another book's history and categories are never used
  assert.equal((await post(B, `/v1/households/${B.household}/quick-parse`, { text: 'tra da via he 20k' })).json().suggestedAccount, null);
  // leave the balances of the later summary tests untouched
  assert.equal((await post(A, `${H}/entries/${tea.json().id}/reverse`, { idempotencyKey: 'rev-tea-0001' })).statusCode, 201);
});

test('monthly summary matches an independent recomputation of the November fixtures', async () => {
  const s = (await get(A, `${H}/summary?month=2026-11`)).json();
  // fixtures: +20,000,000 salary; −65,000 coffee; −250,000 food on card; +50,000 refund on food; the 30,000 replay entry was reversed
  const income = 20_000_000, expense = 65_000 + 250_000 - 50_000;
  assert.equal(s.income, income);
  assert.equal(s.expense, expense);
  assert.equal(s.net, income - expense);
  assert.equal(s.categories.find((c: any) => c.accountId === food).amount, 200_000);
  // net worth includes all dates: bank 20,000,000 − 2,000,000; cash 2,000,000 − 65,000; card 250,000 − 50,000 owed
  const assets = (20_000_000 - 2_000_000) + (2_000_000 - 65_000), liabilities = 200_000;
  assert.equal(s.netWorth.assets, assets);
  assert.equal(s.netWorth.liabilities, liabilities);
  assert.equal(s.netWorth.net, assets - liabilities);
  assert.equal((await get(A, `${H}/summary?month=2026-13`)).statusCode, 400);
});

test('private-account activity is visible only to its owner in summaries', async () => {
  const mFood = food;   // shared category
  const r = await post(M, `${H}/transactions`, { kind: 'expense', amount: 123_000, accountId: mPrivate, otherAccountId: mFood, occurredOn: '2026-09-10', idempotencyKey: key() });
  assert.equal(r.statusCode, 201, r.body);
  const mine = (await get(M, `${H}/summary?month=2026-09`)).json();
  assert.equal(mine.netWorth.accounts.some((a: any) => a.accountId === mPrivate), true);
  const owners = (await get(A, `${H}/summary?month=2026-09`)).json();
  assert.equal(owners.netWorth.accounts.some((a: any) => a.accountId === mPrivate), false);
});

// ---------- CSV ----------
test('CSV parser: quoting, separators, BOM, limits', () => {
  assert.deepEqual(parseCsv('﻿a,b\n"x, y","he said ""hi"""\r\n'), [['a', 'b'], ['x, y', 'he said "hi"']]);
  assert.deepEqual(parseCsv('a;b\t c\n1;2\t3'), [['a', 'b', ' c'], ['1', '2', '3']]);
  assert.throws(() => parseCsv('a\n"open'), /unterminated/);
  assert.throws(() => parseCsv('h\n' + '1\n'.repeat(5), 3), /too many rows/);
});

test('CSV values: dates and whole-đồng amounts, nothing guessed', () => {
  assert.equal(parseDate('05/11/2026'), '2026-11-05');
  assert.equal(parseDate('2026-02-29'), null);
  assert.equal(parseDate('31/04/2026'), null);
  assert.equal(parseAmount('-1.250.000'), -1_250_000);
  assert.equal(parseAmount('2,000,000 đ'), 2_000_000);
  for (const bad of ['12.5', '1.25', '1,2345', '0', '', 'abc', '=1+1', '9007199254740993']) assert.equal(parseAmount(bad), null, bad);
});

test('CSV statement: Vietnamese headers, per-row errors, formula-looking text kept as text', () => {
  const { rows, errors } = readStatement('Ngày,Số tiền,Nội dung\n05/11/2026,-65.000,=HYPERLINK("x")\n32/11/2026,-1,bad\n06/11/2026,abc,bad');
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.description, '=HYPERLINK("x")');
  assert.deepEqual(errors.map(e => e.line), [3, 4]);
});

const csv = 'Ngày,Số tiền,Nội dung,Danh mục\n01/12/2025,-45.000,Phở,Ăn uống\n01/12/2025,-45.000,Phở,Ăn uống\n02/12/2025,1.500.000,Thưởng,\n03/12/2025,-30.000,Cà phê sáng,Cà phê\n';
const importBody = (extra = {}) => ({ accountId: bank, expenseAccountId: food, incomeAccountId: other, csv, ...extra });

test('CSV import: preview posts nothing; commit posts all; re-import is a no-op', async () => {
  const p = await post(A, `${H}/imports/csv`, importBody());
  assert.equal(p.statusCode, 200, p.body);
  assert.equal(p.json().committed, 0);
  assert.equal(p.json().preview.length, 4);
  assert.equal((await get(A, `${H}/summary?month=2025-12`)).json().expense, 0);
  const c = (await post(A, `${H}/imports/csv`, importBody({ commit: true }))).json();
  assert.equal(c.committed, 4);   // the two identical Phở rows are distinct purchases
  const s = (await get(A, `${H}/summary?month=2025-12`)).json();
  assert.equal(s.expense, 45_000 * 2 + 30_000);
  assert.equal(s.income, 1_500_000);
  assert.equal(s.categories.find((x: any) => x.accountId === coffee).amount, 30_000);   // category column matched by name
  const again = (await post(A, `${H}/imports/csv`, importBody({ commit: true }))).json();
  assert.equal(again.committed, 0);
  assert.ok(again.preview.every((r: any) => r.duplicate));
});

test('CSV import: any bad row blocks commit (all or nothing); bad accounts refused', async () => {
  const bad = 'Ngày,Số tiền\n04/12/2025,-10.000\n99/12/2025,-10.000\n';
  const r = await post(A, `${H}/imports/csv`, importBody({ csv: bad, commit: true }));
  assert.equal(r.statusCode, 422);
  assert.equal((await post(A, `${H}/imports/csv`, importBody({ csv: bad }))).json().errors.length, 1);
  assert.equal((await get(A, `${H}/summary?month=2025-12`)).json().expense, 120_000);   // unchanged
  assert.equal((await post(A, `${H}/imports/csv`, importBody({ expenseAccountId: salary }))).statusCode, 422);
  assert.equal((await post(A, `${H}/imports/csv`, importBody({ csv: 'a,b\n"x' }))).statusCode, 400);
  assert.equal((await post(B, `${H}/imports/csv`, importBody())).statusCode, 422);
});
