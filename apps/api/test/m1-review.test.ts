// Regression tests for the interim M1 review (docs/reviews/m1-interim-review-1.md). Each reproduces a finding
// against the fixed design: the runtime role must not be able to mint sessions on its own, read codes, or
// forge audit entries; malformed input must not reach a 500.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { harness } from './helpers.ts';
import { hotp } from '../src/crypto.ts';

const h = await harness();
const { app, lastMail } = h;
test.after(() => h.close());

/** Runs SQL as the API runtime login (what a compromised API process could do). */
async function asRuntime<T = any>(sql: string, params: unknown[] = []) {
  return h.pg.transaction(async tx => { await tx.exec('set local session authorization vioi_api'); return (await tx.query<T>(sql, params)).rows; });
}
async function asMailer<T = any>(sql: string, params: unknown[] = []) {
  return h.pg.transaction(async tx => { await tx.exec('set local session authorization vioi_mail_login'); return (await tx.query<T>(sql, params)).rows; });
}
const sha = (s: string) => createHash('sha256').update(s).digest();

test('HIGH-1: the runtime role cannot mint a consumer session without the emailed code', async () => {
  const [{ id }] = await asRuntime(`select auth_challenge_issue('consumer', 'victim@example.test', 600) id`);
  // the old design accepted a caller-supplied code hash; now the code is generated and checked in the database
  for (const code of ['000000', '123456', '999999']) {
    const rows = await asRuntime(`select * from auth_email_sign_in($1, 'victim@example.test', $2, $3, 3600, '')`, [id, code, sha(code)]);
    assert.equal(rows.length === 0 || rows[0].session_id === null, true);
  }
  await h.owner('set session authorization postgres');
  const n = await h.owner(`select count(*)::int n from identities where provider = 'email' and subject = 'victim@example.test'`);
  assert.equal(n[0].n, 0);
});

test('HIGH-1: the runtime role cannot mint an admin session by choosing the TOTP step', async () => {
  const secret = randomBytes(20);
  await h.owner(`insert into admin_users(email, role, totp_secret) values ('boss@vioi.test', 'owner', $1)`, [secret]);
  const [{ id }] = await asRuntime(`select auth_challenge_issue('admin', 'boss@vioi.test', 600) id`);
  const rows = await asRuntime(`select * from admin_sign_in($1, 'boss@vioi.test', '000000', '000000', $2, 3600)`, [id, randomBytes(32)]);
  assert.equal(rows.length, 0);
  // a TOTP from far in the future (outside ±1 step of the database clock) is refused
  const future = hotp(secret, BigInt(Math.floor(Date.now() / 30_000) + 100));
  const [{ id: id2 }] = await asRuntime(`select auth_challenge_issue('admin', 'boss@vioi.test', 600) id`);
  const code = (await lastMail('boss@vioi.test'))!.vars.code!;
  assert.equal((await asRuntime(`select * from admin_sign_in($1, 'boss@vioi.test', $2, $3, $4, 3600)`, [id2, code, future, randomBytes(32)])).length, 0);
  await h.owner('set session authorization postgres');
  assert.equal((await h.owner(`select count(*)::int n from admin_sessions`))[0].n, 0);
});

test('the runtime role cannot read codes, the pepper, TOTP seeds, or drain the outbox', async () => {
  for (const sql of ['select * from mail_outbox', 'select * from auth_secrets', 'select * from auth_challenges', 'select totp_secret from admin_users',
    'select * from mail_outbox_claim(10)', `select auth_code_hash('consumer', 'a@b.test', '123456')`, `select hotp('\\x00'::bytea, 1)`]) {
    await assert.rejects(asRuntime(sql), /permission denied/, sql);
  }
});

test('the mailer role can only claim and mark mail; it cannot read sessions, users or ledger data', async () => {
  for (const sql of ['select * from sessions', 'select * from users', 'select * from auth_secrets', 'select * from journal_entries',
    `select auth_challenge_issue('consumer', 'x@example.test', 600)`, 'select * from admin_users']) {
    await assert.rejects(asMailer(sql), /permission denied/, sql);
  }
});

test('sent mail has its code erased from the outbox', async () => {
  await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email: 'erase@example.test' } });
  assert.ok((await lastMail('erase@example.test'))!.vars.code);
  await h.owner('set session authorization postgres');
  const rows = await h.owner(`select vars, sent_at from mail_outbox where to_email = 'erase@example.test'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].vars, null);
  assert.ok(rows[0].sent_at);
});

test('the runtime role cannot write audit events directly', async () => {
  await assert.rejects(asRuntime(`insert into audit_events(action) values ('forged')`), /permission denied/);
});

test('an address with 20 failed attempts in 24 hours is locked even with the right code', async () => {
  const email = 'locked@example.test';
  await h.owner('set session authorization postgres');
  await h.owner(`insert into auth_challenges(audience, email, code_hash, expires_at, attempts, created_at)
    select 'consumer', $1, null, now() + interval '10 minutes', 5, now() - interval '1 hour' from generate_series(1, 4)`, [email]);
  const s = (await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email } })).json();
  const code = (await lastMail(email))!.vars.code!;
  const r = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: s.challengeId, email, code } });
  assert.equal(r.statusCode, 401);
});

test('a malformed cookie is treated as no session (401), not a server error', async () => {
  for (const cookie of ['vioi_session=%E0%A4%A', 'vioi_session=%', 'vioi_admin=%zz']) {
    assert.equal((await app.inject({ url: '/v1/me', headers: { cookie } })).statusCode, 401, cookie);
    assert.equal((await app.inject({ url: '/v1/admin/me', headers: { cookie } })).statusCode, 401, cookie);
  }
});
