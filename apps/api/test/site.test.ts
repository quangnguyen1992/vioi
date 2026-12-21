// Public site forms: validation, honeypot, own rate-limit bucket, and no enumeration. Nothing is mailed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

const h = await harness({ authRatePerMinute: 5 });
const { app } = h;
test.after(() => h.close());
let ip = 0;
const post = (url: string, payload: unknown, addr = `10.1.0.${++ip}`) => app.inject({ method: 'POST', url, payload: payload as object, remoteAddress: addr });
const rows = (where = 'true') => h.owner<{ n: number }>(`select count(*)::int n from site_submissions where ${where}`).then(r => r[0]!.n);
const contact = (over: object = {}) => ({ name: 'An', email: 'a@example.test', topic: 'support', message: 'Xin chào', consent: true, ...over });

test('waitlist stores once, replies the same for a new and a repeated address', async () => {
  const a = await post('/v1/site/waitlist', { email: 'W@Example.test', locale: 'en', consent: true });
  const b = await post('/v1/site/waitlist', { email: 'w@example.test', consent: true });
  assert.equal(a.statusCode, 200); assert.equal(b.statusCode, 200);
  assert.deepEqual(a.json(), { ok: true }); assert.equal(a.body, b.body);
  assert.equal(await rows(`email='w@example.test'`), 1);
});

test('contact stores the message and replies { ok: true }', async () => {
  const r = await post('/v1/site/contact', contact({ locale: 'vi' }));
  assert.deepEqual(r.json(), { ok: true });
  assert.equal(await rows(`kind='contact' and topic='support' and name='An'`), 1);
});

test('validation: consent must be literally true; unknown fields, bad topic/email/length are 400 invalid_request', async () => {
  const bad: [string, object][] = [
    ['/v1/site/waitlist', { email: 'x@example.test' }],
    ['/v1/site/waitlist', { email: 'x@example.test', consent: false }],
    ['/v1/site/waitlist', { email: 'x@example.test', consent: 'true' }],
    ['/v1/site/waitlist', { email: 'x@example.test', consent: true, extra: 1 }],
    ['/v1/site/waitlist', { email: 'nope', consent: true }],
    ['/v1/site/waitlist', { email: 'x@example.test', consent: true, locale: 'fr' }],
    ['/v1/site/contact', contact({ consent: false })],
    ['/v1/site/contact', contact({ topic: 'spam' })],
    ['/v1/site/contact', contact({ message: 'x'.repeat(4001) })],
    ['/v1/site/contact', contact({ message: '' })],
    ['/v1/site/contact', contact({ name: '' })],
    ['/v1/site/contact', { ...contact(), name: undefined }],
    ['/v1/site/contact', contact({ unknown: 1 })],
  ];
  const before = await rows();
  for (const [url, body] of bad) {
    const r = await post(url, body);
    assert.equal(r.statusCode, 400, `${url} ${JSON.stringify(body).slice(0, 60)}`);
    assert.equal(r.json().error, 'invalid_request');
  }
  assert.equal(await rows(), before);
  assert.equal((await post('/v1/site/contact', contact({ message: 'x'.repeat(4000), email: 'max@example.test' }))).statusCode, 200);
});

test('honeypot: a filled website field gets 200 { ok: true } and nothing is stored', async () => {
  const before = await rows();
  for (const [url, body] of [['/v1/site/waitlist', { email: 'bot@example.test', consent: true, website: 'http://spam.test' }], ['/v1/site/contact', contact({ email: 'bot2@example.test', website: 'x' })]] as const) {
    const r = await post(url, body); assert.equal(r.statusCode, 200); assert.deepEqual(r.json(), { ok: true });
  }
  assert.equal(await rows(), before);
  assert.equal((await post('/v1/site/waitlist', { email: 'human@example.test', consent: true, website: '' })).statusCode, 200);
  assert.equal(await rows(`email='human@example.test'`), 1);
});

test('rate limit: per IP and per address, in a bucket separate from sign-in and calculators', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await post('/v1/site/waitlist', { email: `ip${i}@example.test`, consent: true }, '10.9.9.9')).statusCode, 200);
  const limited = await post('/v1/site/waitlist', { email: 'ip9@example.test', consent: true }, '10.9.9.9');
  assert.equal(limited.statusCode, 429); assert.equal(limited.json().error, 'rate_limited');
  // sign-in and calculators still work from the throttled address
  const s = await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email: 'rl@example.test' }, remoteAddress: '10.9.9.9' });
  assert.equal(s.statusCode, 200);
  // same address from many IPs: stopped by the per-address bucket
  const codes: number[] = [];
  for (let i = 0; i < 7; i++) codes.push((await post('/v1/site/contact', contact({ email: 'flood@example.test' }))).statusCode);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429, 429]);
});

test('no enumeration: repeat and fresh addresses are indistinguishable (status and body)', async () => {
  await post('/v1/site/waitlist', { email: 'known@example.test', consent: true });
  const known = await post('/v1/site/waitlist', { email: 'known@example.test', consent: true });
  const fresh = await post('/v1/site/waitlist', { email: 'fresh@example.test', consent: true });
  assert.equal(known.statusCode, fresh.statusCode); assert.equal(known.body, fresh.body);
  assert.equal(await rows(`email='known@example.test'`), 1);
});

test('nothing is queued for mail', async () => {
  assert.equal((await h.owner<{ n: number }>(`select count(*)::int n from mail_outbox where to_email like '%@example.test' and template not in ('otp','admin-otp')`))[0]!.n, 0);
  assert.equal((await h.owner<{ n: number }>(`select count(*)::int n from mail_outbox where to_email in ('w@example.test','a@example.test')`))[0]!.n, 0);
});
