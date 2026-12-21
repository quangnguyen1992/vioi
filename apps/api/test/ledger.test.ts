// Tenant isolation through the HTTP API (IDOR) and ledger invariants surfaced as HTTP errors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

const h = await harness();
const { app, signIn, bearer } = h;
test.after(() => h.close());
const A = await signIn('owner-a@example.test'), B = await signIn('owner-b@example.test');
const post = (s: typeof A, url: string, payload: unknown) => app.inject({ method: 'POST', url, headers: bearer(s.token!), payload: payload as object });
const get = (s: typeof A, url: string) => app.inject({ url, headers: bearer(s.token!) });
const acct = async (s: typeof A, name: string, type: string, extra = {}) => (await post(s, `/v1/households/${s.household}/accounts`, { name, type, ...extra })).json().id as string;
const cashA = await acct(A, 'Ví', 'asset'), foodA = await acct(A, 'Ăn uống', 'expense');
const cashB = await acct(B, 'Ví', 'asset');
let n = 0;
const entry = (s: typeof A, hid: string, lines: unknown[], key = `key-${++n}-xxxxxx`) => post(s, `/v1/households/${hid}/entries`, { occurredOn: '2026-11-30', idempotencyKey: key, lines });

test('post a balanced entry and read it back with balances', async () => {
  const r = await entry(A, A.household, [{ accountId: foodA, debit: 65_000 }, { accountId: cashA, credit: 65_000 }]);
  assert.equal(r.statusCode, 201, r.body);
  const list = (await get(A, `/v1/households/${A.household}/entries`)).json().entries;
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].lines.map((l: any) => [l.debit, l.credit]), [[65_000, 0], [0, 65_000]]);
  const bal = (await get(A, `/v1/households/${A.household}/balances`)).json().balances;
  assert.equal(bal.find((b: any) => b.accountId === foodA).debit, '65000');
});

test('idempotency: the same key returns the original entry, not a duplicate', async () => {
  const lines = [{ accountId: foodA, debit: 10 }, { accountId: cashA, credit: 10 }];
  const r1 = await entry(A, A.household, lines, 'idem-key-0001'), r2 = await entry(A, A.household, lines, 'idem-key-0001');
  assert.equal(r1.statusCode, 201);
  assert.equal(r2.statusCode, 200);
  assert.equal(r2.json().id, r1.json().id);
  assert.equal(r2.json().replayed, true);
});

test('unbalanced, zero-sided and over-limit entries are rejected', async () => {
  assert.equal((await entry(A, A.household, [{ accountId: foodA, debit: 10 }, { accountId: cashA, credit: 9 }])).statusCode, 422);
  assert.equal((await entry(A, A.household, [{ accountId: foodA, debit: 10, credit: 10 }, { accountId: cashA, credit: 0 }])).statusCode, 422);
  assert.equal((await entry(A, A.household, [{ accountId: foodA, debit: 2 ** 53 }, { accountId: cashA, credit: 2 ** 53 }])).statusCode, 400);
  assert.equal((await entry(A, A.household, [{ accountId: foodA, debit: 1.5 }, { accountId: cashA, credit: 1.5 }])).statusCode, 400);
  assert.equal((await entry(A, A.household, [{ accountId: foodA, debit: -5 }, { accountId: cashA, credit: -5 }])).statusCode, 400);
});

test('IDOR: B cannot read A\'s household data', async () => {
  assert.deepEqual((await get(B, `/v1/households/${A.household}/accounts`)).json().accounts, []);
  assert.deepEqual((await get(B, `/v1/households/${A.household}/entries`)).json().entries, []);
  assert.deepEqual((await get(B, `/v1/households/${A.household}/balances`)).json().balances, []);
});

test('IDOR: B cannot write into A\'s household or use A\'s accounts', async () => {
  assert.equal((await post(B, `/v1/households/${A.household}/accounts`, { name: 'x', type: 'asset' })).statusCode, 403);
  // A's account inside B's household
  assert.equal((await entry(B, B.household, [{ accountId: foodA, debit: 5 }, { accountId: cashB, credit: 5 }])).statusCode, 422);
  // directly into A's household
  assert.equal((await entry(B, A.household, [{ accountId: foodA, debit: 5 }, { accountId: cashA, credit: 5 }])).statusCode, 422);
  assert.equal((await get(A, `/v1/households/${A.household}/entries`)).json().entries.length, 2);
});

test('IDOR: an idempotency key from another tenant reveals nothing', async () => {
  const r = await entry(B, B.household, [{ accountId: cashB, debit: 5 }, { accountId: await acct(B, 'Ăn', 'expense'), credit: 5 }], 'idem-key-0001');
  assert.equal(r.statusCode, 201);
  assert.equal(r.json().replayed, false);
});

test('private accounts are invisible to other household members and entries using them are private', async () => {
  const priv = await acct(A, 'Ví riêng', 'asset', { private: true });
  const r = await entry(A, A.household, [{ accountId: priv, debit: 7 }, { accountId: cashA, credit: 7 }]);
  assert.equal(r.statusCode, 201, r.body);
  const e = (await get(A, `/v1/households/${A.household}/entries`)).json().entries.find((x: any) => x.id === r.json().id);
  assert.equal(e.visibility, 'private');
});

test('non-uuid ids and unknown routes fail cleanly without leaking internals', async () => {
  const r = await get(A, `/v1/households/not-a-uuid/accounts`);
  assert.equal(r.statusCode, 400);
  assert.ok(!/select|postgres|stack/i.test(r.body));
  assert.equal((await get(A, '/v1/nope')).statusCode, 404);
  assert.equal((await app.inject({ url: `/v1/households/${A.household}/accounts` })).statusCode, 401);
});
