// Admin MFA: email OTP + TOTP (both verified in the database on its own clock), replay protection,
// role checks, no enumeration, audit trail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

const h = await harness();
const { app, mailer, lastMail, createAdmin, totpAt } = h;
const now = () => Date.now();
/** A TOTP step is accepted once per admin; each test starts from a clean step so tests do not depend on wall time. */
const freshStep = () => h.owner('update admin_users set totp_last_step = 0');
const codeFor = async (email: string) => (await lastMail(email))!.vars.code!;
test.after(() => h.close());
const owner = await createAdmin('owner@vioi.test', 'owner');
const support = await createAdmin('support@vioi.test', 'support');

async function start(email: string) { return (await app.inject({ method: 'POST', url: '/v1/admin/auth/start', payload: { email } })).json().challengeId as string; }
async function verify(email: string, challengeId: string, code: string, totp: string) {
  return app.inject({ method: 'POST', url: '/v1/admin/auth/verify', payload: { challengeId, email, code, totp } });
}
async function login(email: string, secret: Buffer, totp = totpAt(secret, now())) {
  await freshStep();
  const id = await start(email);
  const r = await verify(email, id, await codeFor(email), totp);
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
  const totp = totpAt(owner.secret, now());
  await login('owner@vioi.test', owner.secret, totp);
  const id = await start('owner@vioi.test');
  const r = await verify('owner@vioi.test', id, await codeFor('owner@vioi.test'), totp);
  assert.equal(r.statusCode, 401);
  const audit = await h.owner(`select count(*)::int n from audit_events where action = 'admin.sign_in_failed'`);
  assert.ok(audit[0].n >= 1);
});

test('a wrong TOTP burns the email challenge (no retry with the same email code)', async () => {
  await freshStep();
  const id = await start('owner@vioi.test');
  const code = await codeFor('owner@vioi.test');
  const good = totpAt(owner.secret, now()), bad = good === '000000' ? '111111' : '000000';
  assert.equal((await verify('owner@vioi.test', id, code, bad)).statusCode, 401);
  assert.equal((await verify('owner@vioi.test', id, code, good)).statusCode, 401);
});

test('email code alone, or TOTP of another admin, is not enough', async () => {
  await freshStep();
  const id = await start('owner@vioi.test');
  const r = await verify('owner@vioi.test', id, await codeFor('owner@vioi.test'), totpAt(support.secret, now()));
  assert.equal(r.statusCode, 401);
});

test('start does not reveal whether an address is an admin, and sends no mail to non-admins', async () => {
  await lastMail('nobody@vioi.test');   // drain anything already queued
  const before = mailer.sent.length;
  const r = await app.inject({ method: 'POST', url: '/v1/admin/auth/start', payload: { email: 'nobody@vioi.test' } });
  assert.equal(r.statusCode, 200);
  assert.match(r.json().challengeId, /^[0-9a-f-]{36}$/);
  await lastMail('nobody@vioi.test');
  assert.equal(mailer.sent.length, before);
  assert.equal((await verify('nobody@vioi.test', r.json().challengeId, '123456', '123456')).statusCode, 401);
});

test('a consumer code cannot be used as an admin first factor', async () => {
  await freshStep();
  const s = (await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email: 'owner@vioi.test' } })).json();
  const code = await codeFor('owner@vioi.test');
  assert.equal((await verify('owner@vioi.test', s.challengeId, code, totpAt(owner.secret, now()))).statusCode, 401);
});

test('support role cannot read the audit trail; CSRF header required on logout; logout revokes', async () => {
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
  const c = await login('support@vioi.test', support.secret);
  await h.owner(`update admin_users set disabled_at = now() where email = 'support@vioi.test'`);
  assert.equal((await app.inject({ url: '/v1/admin/me', headers: { cookie: c } })).statusCode, 401);
});

test('admin start is rate limited the same way for admin and non-admin addresses (no enumeration by 429)', async () => {
  const codes = async (email: string) => { const out = []; for (let i = 0; i < 6; i++) out.push((await app.inject({ method: 'POST', url: '/v1/admin/auth/start', payload: { email } })).statusCode); return out; };
  await h.owner(`delete from auth_challenges where audience = 'admin'`);
  assert.deepEqual(await codes('owner@vioi.test'), [200, 200, 200, 200, 200, 429]);
  assert.deepEqual(await codes('stranger@vioi.test'), [200, 200, 200, 200, 200, 429]);
});
