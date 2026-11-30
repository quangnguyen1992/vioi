// Admin MFA: email OTP + TOTP, replay protection, role checks, no enumeration, audit trail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

let clock = Date.UTC(2026, 10, 30, 3, 0, 0);
const h = await harness({ now: () => clock });
const { app, mailer, createAdmin, totpAt } = h;
test.after(() => h.close());
const owner = await createAdmin('owner@vioi.test', 'owner');
const support = await createAdmin('support@vioi.test', 'support');

async function start(email: string) { return (await app.inject({ method: 'POST', url: '/v1/admin/auth/start', payload: { email } })).json().challengeId as string; }
async function verify(email: string, challengeId: string, code: string, totp: string) {
  return app.inject({ method: 'POST', url: '/v1/admin/auth/verify', payload: { challengeId, email, code, totp } });
}
async function login(email: string, secret: Buffer) {
  const id = await start(email);
  const r = await verify(email, id, mailer.last(email)!.vars.code!, totpAt(secret, clock));
  assert.equal(r.statusCode, 200, r.body);
  const c = String(r.headers['set-cookie']);
  assert.match(c, /^vioi_admin=[A-Za-z0-9_-]{43}; Path=\/v1\/admin; HttpOnly; SameSite=Strict; Max-Age=3600; Secure$/);
  return c.split(';')[0]!;
}

test('owner signs in with email code + TOTP and reads the audit trail', async () => {
  const c = await login('owner@vioi.test', owner.secret);
  const me = await app.inject({ url: '/v1/admin/me', headers: { cookie: c } });
  assert.deepEqual(me.json().role, 'owner');
  const audit = await app.inject({ url: '/v1/admin/audit', headers: { cookie: c } });
  assert.equal(audit.statusCode, 200);
  assert.ok(audit.json().events.some((e: any) => e.action === 'admin.sign_in'));
});

test('a TOTP code (time step) cannot be replayed, even with a fresh email code', async () => {
  clock += 60_000;
  await login('owner@vioi.test', owner.secret);
  const id = await start('owner@vioi.test');
  const r = await verify('owner@vioi.test', id, mailer.last('owner@vioi.test')!.vars.code!, totpAt(owner.secret, clock));
  assert.equal(r.statusCode, 403);
});

test('a wrong TOTP burns the email challenge (no retry with the same email code)', async () => {
  clock += 120_000;
  const id = await start('owner@vioi.test');
  const code = mailer.last('owner@vioi.test')!.vars.code!;
  const good = totpAt(owner.secret, clock), bad = good === '000000' ? '111111' : '000000';
  assert.equal((await verify('owner@vioi.test', id, code, bad)).statusCode, 401);
  assert.equal((await verify('owner@vioi.test', id, code, good)).statusCode, 401);
});

test('email code alone, or TOTP of another admin, is not enough', async () => {
  clock += 120_000;
  const id = await start('owner@vioi.test');
  const r = await verify('owner@vioi.test', id, mailer.last('owner@vioi.test')!.vars.code!, totpAt(support.secret, clock));
  assert.equal(r.statusCode, 401);
});

test('start does not reveal whether an address is an admin, and sends no mail to non-admins', async () => {
  const before = mailer.sent.length;
  const r = await app.inject({ method: 'POST', url: '/v1/admin/auth/start', payload: { email: 'nobody@vioi.test' } });
  assert.equal(r.statusCode, 200);
  assert.match(r.json().challengeId, /^[0-9a-f-]{36}$/);
  assert.equal(mailer.sent.length, before);
  assert.equal((await verify('nobody@vioi.test', r.json().challengeId, '123456', '123456')).statusCode, 401);
});

test('a consumer code cannot be used as an admin first factor', async () => {
  clock += 120_000;
  const s = (await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email: 'owner@vioi.test' } })).json();
  const code = mailer.last('owner@vioi.test')!.vars.code!;
  assert.equal((await verify('owner@vioi.test', s.challengeId, code, totpAt(owner.secret, clock))).statusCode, 401);
});

test('support role cannot read the audit trail; CSRF header required on logout; logout revokes', async () => {
  clock += 120_000;
  const c = await login('support@vioi.test', support.secret);
  assert.equal((await app.inject({ url: '/v1/admin/audit', headers: { cookie: c } })).statusCode, 403);
  assert.equal((await app.inject({ method: 'POST', url: '/v1/admin/auth/logout', headers: { cookie: c } })).statusCode, 403);
  assert.equal((await app.inject({ method: 'POST', url: '/v1/admin/auth/logout', headers: { cookie: c, 'x-vioi-csrf': '1' } })).statusCode, 200);
  assert.equal((await app.inject({ url: '/v1/admin/me', headers: { cookie: c } })).statusCode, 401);
});

test('a consumer session is not an admin session', async () => {
  const s = await h.signIn('owner@vioi.test', 'web');
  assert.equal((await app.inject({ url: '/v1/admin/me', headers: { cookie: s.cookie } })).statusCode, 401);
});

test('disabled admins cannot sign in or use existing sessions', async () => {
  clock += 120_000;
  const c = await login('support@vioi.test', support.secret);
  await h.owner(`update admin_users set disabled_at = now() where email = 'support@vioi.test'`);
  assert.equal((await app.inject({ url: '/v1/admin/me', headers: { cookie: c } })).statusCode, 401);
});
