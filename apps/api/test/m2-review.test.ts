// Regressions for the interim M2 review (docs/reviews/m2-interim-review-1.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

const h = await harness();
test.after(() => h.close());
const A = await h.signIn('m2r-a@example.test'), V = await h.signIn('m2r-v@example.test');
await h.owner(`insert into memberships(household_id, user_id, role) values ($1, $2, 'viewer')`, [A.household, V.userId]);
const H = `/v1/households/${A.household}`;
const req = (s: typeof A, method: string, url: string, payload?: object) => h.app.inject({ method: method as 'POST', url, headers: h.bearer(s.token!), ...(payload ? { payload } : {}) });
const bank = (await req(A, 'POST', `${H}/accounts`, { name: 'NH', type: 'asset' })).json().id;
const food = (await req(A, 'POST', `${H}/accounts`, { name: 'Ăn', type: 'expense' })).json().id;

test('#1 clients cannot use the server-reserved rec:/csv: idempotency key prefixes', async () => {
  for (const key of ['rec:00000000-0000-0000-0000-000000000000:2026-11-05', 'csv:abcdefgh']) {
    const r = await req(A, 'POST', `${H}/transactions`, { kind: 'expense', amount: 1, accountId: bank, otherAccountId: food, occurredOn: '2026-11-05', idempotencyKey: key });
    assert.equal(r.statusCode, 400, key);
    const e = await req(A, 'POST', `${H}/entries`, { occurredOn: '2026-11-05', idempotencyKey: key, lines: [{ accountId: food, debit: 1 }, { accountId: bank, credit: 1 }] });
    assert.equal(e.statusCode, 400, key);
  }
  const ok = await req(A, 'POST', `${H}/transactions`, { kind: 'expense', amount: 1, accountId: bank, otherAccountId: food, occurredOn: '2026-11-05', idempotencyKey: 'client-key-1' });
  assert.equal(ok.statusCode, 201, ok.body);
});

test('#4 a viewer gets 403 for writes, not a misleading 404/422; reads still work', async () => {
  assert.equal((await req(V, 'PUT', `${H}/budgets`, { accountId: food, month: '2026-11', limit: 1 })).statusCode, 403);
  assert.equal((await req(V, 'POST', `${H}/goals`, { name: 'x', target: 1 })).statusCode, 403);
  assert.equal((await req(V, 'POST', `${H}/transactions`, { kind: 'expense', amount: 1, accountId: bank, otherAccountId: food, occurredOn: '2026-11-05', idempotencyKey: 'viewer-key-1' })).statusCode, 403);
  assert.equal((await req(V, 'GET', `${H}/summary?month=2026-11`)).statusCode, 200);
});

test('#10 a recurring memo can be cleared', async () => {
  const r = await req(A, 'POST', `${H}/recurring`, { kind: 'expense', amount: 5, fromAccountId: bank, toAccountId: food, cadence: 'weekly', startOn: '2026-11-02', memo: 'Chợ' });
  assert.equal(r.statusCode, 201, r.body);
  assert.equal((await req(A, 'PATCH', `${H}/recurring/${r.json().id}`, { memo: null })).statusCode, 200);
  assert.equal((await req(A, 'GET', `${H}/recurring`)).json().rules.find((x: any) => x.id === r.json().id).memo, null);
});

test('#3 sign-in starts are also limited per address, whatever the client IP', async () => {
  const t = await harness({ authRatePerMinute: 3 });
  try {
    const start = (ip: string) => t.app.inject({ method: 'POST', url: '/v1/auth/email/start', remoteAddress: ip, payload: { email: 'flood@example.test' } });
    for (const ip of ['10.0.0.1', '10.0.0.2', '10.0.0.3']) assert.equal((await start(ip)).statusCode, 200);
    assert.equal((await start('10.0.0.4')).statusCode, 429);
    assert.equal((await t.app.inject({ method: 'POST', url: '/v1/auth/email/start', remoteAddress: '10.0.0.5', payload: { email: 'other@example.test' } })).statusCode, 200);
  } finally { await t.close(); }
});
