// Shared (Postgres) rate limits: 429 + Retry-After after the limit; different IPs and addresses are independent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

// rateScale 1: the real limits. The in-process limiter is set high so only the shared one is under test.
const h = await harness({ rateScale: 1, authRatePerMinute: 10_000 });
const { app } = h;
test.after(() => h.close());
const start = (email: string, ip: string) => app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email }, remoteAddress: ip });

test('auth start: per IP limit (30/15min) gives 429 with Retry-After; another IP is unaffected', async () => {
  for (let i = 0; i < 30; i++) assert.equal((await start(`ip${i}@example.test`, '10.9.0.1')).statusCode, 200);
  const r = await start('ip-over@example.test', '10.9.0.1');
  assert.equal(r.statusCode, 429); assert.equal(r.json().error, 'rate_limited');
  const ra = Number(r.headers['retry-after']); assert.ok(ra >= 1 && ra <= 900, `retry-after ${ra}`);
  assert.equal((await start('ip-other@example.test', '10.9.0.2')).statusCode, 200);
});

test('auth start: per address limit (10/hour) holds across different IPs; other addresses are independent', async () => {
  // the 0002 cap (5 codes per 15 min per address) also answers 429, so count the shared one via the bucket directly
  for (let i = 0; i < 10; i++) await h.app.inject({ method: 'POST', url: '/v1/site/waitlist', payload: { email: 'x@example.test', consent: true }, remoteAddress: `10.9.1.${i}` });
  const e = 'flood@example.test';
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) codes.push((await start(e, `10.9.2.${i}`)).statusCode);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429]);   // 5 per 15 min from 0002, from five different IPs
  assert.equal((await start('someone-else@example.test', '10.9.2.1')).statusCode, 200);
  const rows = await h.owner<{ hits: number }>(`select hits from rate_limits where bucket = 'auth.start.email' and key_hash = sha256('flood@example.test'::bytea)`);
  assert.equal(rows[0]!.hits, 6);   // every attempt counted in the shared table
});

test('auth verify: per challenge limit (10) then 429, even with wrong codes', async () => {
  const s = await start('verify@example.test', '10.9.3.1');
  const body = (code: string) => ({ challengeId: s.json().challengeId, email: 'verify@example.test', code });
  const res: number[] = [];
  for (let i = 0; i < 11; i++) res.push((await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: body('000000'), remoteAddress: `10.9.3.${10 + i}` })).statusCode);
  assert.deepEqual(res.slice(0, 10).every(c => c === 401), true, res.join());
  assert.equal(res[10], 429);
});

test('admin auth start: per IP limit (10/15min) then 429; other IP independent', async () => {
  const go = (i: number, ip: string) => app.inject({ method: 'POST', url: '/v1/admin/auth/start', payload: { email: `adm${i}@example.test` }, remoteAddress: ip });
  for (let i = 0; i < 10; i++) assert.equal((await go(i, '10.9.4.1')).statusCode, 200);
  const r = await go(99, '10.9.4.1');
  assert.equal(r.statusCode, 429); assert.ok(Number(r.headers['retry-after']) >= 1);
  assert.equal((await go(100, '10.9.4.2')).statusCode, 200);
});

test('site forms: per IP limit (10/hour) then 429; other IP independent; raw IP/address never stored', async () => {
  const go = (i: number, ip: string) => app.inject({ method: 'POST', url: '/v1/site/waitlist', payload: { email: `w${i}@example.test`, consent: true }, remoteAddress: ip });
  for (let i = 0; i < 10; i++) assert.equal((await go(i, '10.9.5.1')).statusCode, 200);
  assert.equal((await go(50, '10.9.5.1')).statusCode, 429);
  assert.equal((await go(51, '10.9.5.2')).statusCode, 200);
  const dump = JSON.stringify(await h.owner('select * from rate_limits'));
  assert.ok(!dump.includes('10.9.5.1') && !dump.includes('w1@example.test'));
});

test('me/delete: per user limit (5/hour); a wrong confirmation is a 400 but still counts; export keeps working', async () => {
  const me = await h.signIn('del@example.test');
  const del = () => app.inject({ method: 'POST', url: '/v1/me/delete', payload: { confirmEmail: 'wrong@example.test' }, headers: h.bearer(me.token!) });
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) codes.push((await del()).statusCode);
  assert.equal(codes[5], 429); assert.ok(codes.slice(0, 5).every(c => c !== 429), codes.join());
  const ex = await app.inject({ url: '/v1/me/export', headers: h.bearer(me.token!) });
  assert.equal(ex.statusCode, 200);
});

test('invite accept: per user limit (10/hour) then 429', async () => {
  const me = await h.signIn('inv@example.test');
  const tok = 'A'.repeat(43);
  const go = () => app.inject({ method: 'POST', url: '/v1/invites/accept', payload: { token: tok }, headers: h.bearer(me.token!) });
  const codes: number[] = [];
  for (let i = 0; i < 11; i++) codes.push((await go()).statusCode);
  assert.ok(codes.slice(0, 10).every(c => c === 404 || c === 400), codes.join());
  assert.equal(codes[10], 429);
});
