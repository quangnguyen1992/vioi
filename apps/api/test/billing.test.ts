// Vioi Plus via the App Store. The verifier is a fake that "signs" with a third segment of 'ok'; the real one
// (apple-store.ts) is exercised against Apple's chain in its own test. Threats covered: forged or tampered
// payloads, a transaction bought for another Vioi account, one Apple subscription claimed by two accounts,
// replay of an older transaction after a newer one, refunds and expiry, notifications for unknown subscriptions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';
import { AI_FREE_MONTHLY, AI_PLUS_MONTHLY } from '../src/ai.ts';
import type { StoreTransaction, StoreVerifier } from '../src/routes/billing.ts';

let now = Date.parse('2026-12-05T10:00:00Z');
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (t: Partial<StoreTransaction>, sig = 'ok') => `hdr.${b64(t)}.${sig}`;
const read = (jws: string): StoreTransaction => {
  const [, body, sig] = jws.split('.');
  if (sig !== 'ok') throw new Error('bad signature');
  return JSON.parse(Buffer.from(body!, 'base64url').toString()) as StoreTransaction;
};
const fake: StoreVerifier = {
  async transaction(jws) { return read(jws); },
  async notification(jws) { const n = read(jws) as unknown as { tx: StoreTransaction | null }; return n.tx; },
};

const h = await harness({ now: () => now }, { storeVerifier: fake });
const { app, signIn, bearer } = h;
test.after(() => h.close());
const A = await signIn('plus-a@example.test'), B = await signIn('plus-b@example.test');
type S = typeof A;
const day = 86_400_000;
const tx = (s: S, over: Partial<StoreTransaction> = {}): Partial<StoreTransaction> => ({
  originalTransactionId: '2000000123456789', productId: 'app.vioi.ios.plus.monthly', environment: 'Sandbox',
  expiresAt: Date.now() + 30 * day, revokedAt: null, signedAt: Date.now(), appAccountToken: s.userId, type: 'Auto-Renewable Subscription', ...over });
const buy = (s: S, jws: string) => app.inject({ method: 'POST', url: '/v1/billing/apple/transactions', headers: bearer(s.token!), payload: { signedTransaction: jws } });
const plan = async (s: S) => (await app.inject({ url: '/v1/me/plan', headers: bearer(s.token!) })).json();
const notify = (t: Partial<StoreTransaction> | null, sig = 'ok') => app.inject({ method: 'POST', url: '/v1/billing/apple/notifications', payload: { signedPayload: `hdr.${b64({ tx: t })}.${sig}` } });

test('free by default, with the free AI allowance', async () => {
  assert.equal((await app.inject({ url: '/v1/me/plan' })).statusCode, 401);
  assert.deepEqual(await plan(A), { plan: 'free', expiresAt: null, productId: null, sandbox: false, ai: { used: 0, limit: AI_FREE_MONTHLY } });
});

test('a forged, foreign-product or wrong-account transaction is refused and stores nothing', async () => {
  assert.equal((await app.inject({ method: 'POST', url: '/v1/billing/apple/transactions', payload: { signedTransaction: sign(tx(A)) } })).statusCode, 401);
  assert.equal((await buy(A, sign(tx(A), 'forged'))).statusCode, 400);
  assert.equal((await buy(A, 'not-a-jws')).statusCode, 400);
  assert.equal((await buy(A, sign(tx(A, { productId: 'com.other.app.gold' })))).statusCode, 422);
  assert.equal((await buy(A, sign(tx(A, { type: 'Consumable' })))).statusCode, 422);
  assert.equal((await buy(A, sign(tx(B)))).statusCode, 403);                       // bought for B, sent by A
  assert.equal((await buy(A, sign(tx(A, { appAccountToken: null })))).statusCode, 403);
  assert.equal((await plan(A)).plan, 'free');
  assert.equal((await h.owner('select count(*)::int n from app_store_subscriptions'))[0].n, 0);
});

test('a verified purchase makes the buyer Plus, raises the AI allowance and is audited', async () => {
  const r = await buy(A, sign(tx(A)));
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual([r.json().plan, r.json().sandbox, r.json().ai.limit], ['plus', true, AI_PLUS_MONTHLY]);
  assert.equal((await plan(B)).plan, 'free');
  assert.equal((await h.owner(`select count(*)::int n from audit_events where action = 'billing.apple.link' and actor_user_id = $1`, [A.userId]))[0].n, 1);
  // the same Apple subscription cannot be claimed by another Vioi account, even with a token for that account
  assert.equal((await buy(B, sign(tx(B)))).statusCode, 409);
  assert.equal((await plan(B)).plan, 'free');
  // resending (restore) is idempotent
  assert.equal((await buy(A, sign(tx(A)))).statusCode, 200);
});

test('an older transaction never overwrites a newer one; refunds and expiry end Plus', async () => {
  const base = tx(A, { originalTransactionId: '2000000999000001', environment: 'Production' });
  const newer = { ...base, signedAt: Date.now() + 1000, expiresAt: Date.now() + 60 * day };
  assert.equal((await buy(A, sign(newer))).statusCode, 200);
  assert.equal((await buy(A, sign({ ...base, signedAt: Date.now() - 1000, expiresAt: Date.now() - day }))).statusCode, 200);   // stale: ignored
  assert.equal(new Date((await h.owner(`select expires_at from app_store_subscriptions where original_transaction_id = '2000000999000001'`))[0].expires_at).getTime(), newer.expiresAt);
  // refund via notification on both subscriptions
  for (const id of ['2000000123456789', '2000000999000001'])
    assert.equal((await notify({ ...tx(A, { originalTransactionId: id }), signedAt: Date.now() + 5000, revokedAt: Date.now() })).statusCode, 200);
  assert.equal((await plan(A)).plan, 'free');
});

test('notifications: forged ones are refused, unknown subscriptions are ignored, expiry applies', async () => {
  assert.equal((await notify(tx(A), 'forged')).statusCode, 400);
  assert.equal((await notify({ ...tx(A), originalTransactionId: '2000000555000001' })).statusCode, 200);
  assert.equal((await h.owner(`select count(*)::int n from app_store_subscriptions where original_transaction_id = '2000000555000001'`))[0].n, 0);
  assert.equal((await notify(null)).statusCode, 200);                             // TEST notification
  // B buys, then Apple reports the subscription expired
  const t = tx(B, { originalTransactionId: '2000000777000001', environment: 'Production', productId: 'app.vioi.ios.plus.yearly', expiresAt: Date.now() + 365 * day });
  assert.equal((await buy(B, sign(t))).json().plan, 'plus');
  assert.equal((await notify({ ...t, expiresAt: Date.now() - 1000, signedAt: Date.now() + 9000 })).statusCode, 200);
  assert.equal((await plan(B)).plan, 'free');
});

test('a refund Apple reported first is applied when the buyer later posts the older, pre-refund transaction', async () => {
  const C = await signIn('plus-c@example.test');
  const t = tx(C, { originalTransactionId: '2000000888000001', environment: 'Production', productId: 'app.vioi.ios.plus.yearly',
    expiresAt: Date.now() + 365 * day, signedAt: Date.now() });
  // the refund notification arrives while Vioi does not know the subscription yet
  assert.equal((await notify({ ...t, revokedAt: Date.now(), signedAt: Date.now() + 5000 })).statusCode, 200);
  const r = await buy(C, sign(t));
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.json().plan, 'free');
  assert.equal((await plan(C)).plan, 'free');
});

test('a Sandbox purchase (TestFlight, App Review) grants at most one day of Plus', async () => {
  const D = await signIn('plus-d@example.test');
  const t = tx(D, { originalTransactionId: '2000000444000001', environment: 'Sandbox', productId: 'app.vioi.ios.plus.yearly', expiresAt: Date.now() + 365 * day });
  const r = await buy(D, sign(t));
  assert.equal(r.json().plan, 'plus');
  assert.ok(Date.parse(r.json().expiresAt) <= t.signedAt! + day);
  const p = await buy(D, sign({ ...t, environment: 'Production', originalTransactionId: '2000000444000002' }));
  assert.ok(Date.parse(p.json().expiresAt) > Date.now() + 300 * day);   // production keeps Apple's date
});

test('the billing functions are not callable without the API role', async () => {
  await assert.rejects(h.owner(`set role vioi_app; select billing_apple_record('1','app.vioi.ios.plus.monthly','Sandbox',now(),null,now())`));
  await h.owner('reset role');
});
