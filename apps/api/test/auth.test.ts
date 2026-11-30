// M1 identity: email OTP, sessions, CSRF, revocation. Threats: code guessing, replay, token theft, CSRF,
// session fixation, enumeration, cross-user session control.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

const h = await harness();
const { app, lastMail, signIn, bearer } = h;
test.after(() => h.close());

test('app sign-in returns a bearer token that resolves /v1/me with a personal household', async () => {
  const s = await signIn('an@example.test');
  assert.equal(s.res.json().created, true);
  assert.match(s.token!, /^[A-Za-z0-9_-]{43}$/);
  const me = await app.inject({ url: '/v1/me', headers: bearer(s.token!) });
  assert.equal(me.statusCode, 200);
  assert.equal(me.json().households.length, 1);
  assert.equal(me.json().households[0].role, 'owner');
  assert.equal(me.headers['cache-control'], 'no-store');
  // second sign-in links to the same user
  const again = await signIn('an@example.test');
  assert.equal(again.userId, s.userId);
  assert.equal(again.res.json().created, false);
});

test('web sign-in sets an HttpOnly, Secure, SameSite=Strict cookie and never returns the token', async () => {
  const s = await signIn('binh@example.test', 'web');
  const c = String(s.res.headers['set-cookie']);
  assert.match(c, /^vioi_session=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=3600; Secure$/);
  assert.equal(s.res.json().token, undefined);
  assert.equal((await app.inject({ url: '/v1/me', headers: { cookie: s.cookie } })).statusCode, 200);
});

test('cookie sessions need the CSRF header on unsafe methods; bearer does not', async () => {
  const s = await signIn('chi@example.test', 'web');
  assert.equal((await app.inject({ method: 'POST', url: '/v1/sessions/revoke-others', headers: { cookie: s.cookie } })).statusCode, 403);
  assert.equal((await app.inject({ method: 'POST', url: '/v1/sessions/revoke-others', headers: { cookie: s.cookie, 'x-vioi-csrf': '1' } })).statusCode, 200);
});

test('a wrong code is rejected and five wrong codes burn the challenge (right code then fails)', async () => {
  const email = 'dung@example.test';
  const s = (await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email } })).json();
  const code = (await lastMail(email))!.vars.code!;
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) {
    const r = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: s.challengeId, email, code: wrong } });
    assert.equal(r.statusCode, 401);
  }
  const r = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: s.challengeId, email, code } });
  assert.equal(r.statusCode, 401);
});

test('a code is single use (replay fails) and is bound to its email', async () => {
  const email = 'giang@example.test';
  const s = (await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email } })).json();
  const code = (await lastMail(email))!.vars.code!;
  const other = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: s.challengeId, email: 'attacker@example.test', code } });
  assert.equal(other.statusCode, 401);
  const ok = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: s.challengeId, email, code } });
  assert.equal(ok.statusCode, 200);
  const replay = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: s.challengeId, email, code } });
  assert.equal(replay.statusCode, 401);
});

test('more than five codes per email in 15 minutes is rate limited', async () => {
  const email = 'ha@example.test';
  for (let i = 0; i < 5; i++) assert.equal((await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email } })).statusCode, 200);
  assert.equal((await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email } })).statusCode, 429);
});

test('per-IP limiter on auth endpoints', async () => {
  const h2 = await (await import('./helpers.ts')).harness({ authRatePerMinute: 3 });
  try {
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await h2.app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email: `ip${i}@example.test` } })).statusCode);
    assert.deepEqual(codes, [200, 200, 200, 429]);
  } finally { await h2.close(); }
});

test('malformed input is rejected before reaching the database', async () => {
  for (const payload of [{ email: 'not-an-email' }, { email: 'a@b.test', extra: 1 }, {}]) {
    assert.equal((await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload })).statusCode, 400);
  }
  assert.equal((await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: 'x', email: 'a@b.test', code: '12' } })).statusCode, 400);
  assert.equal((await app.inject({ url: '/v1/me', headers: { authorization: 'Bearer short' } })).statusCode, 401);
  assert.equal((await app.inject({ url: '/v1/me', headers: { authorization: `Bearer ${'A'.repeat(43)}` } })).statusCode, 401);
  assert.equal((await app.inject({ url: '/v1/me' })).statusCode, 401);
});

test('logout revokes the token; revoke-others keeps only the current session', async () => {
  const a1 = await signIn('khanh@example.test'), a2 = await signIn('khanh@example.test'), a3 = await signIn('khanh@example.test');
  const list = (await app.inject({ url: '/v1/sessions', headers: bearer(a1.token!) })).json().sessions;
  assert.equal(list.length, 3);
  assert.equal(list.filter((s: any) => s.current).length, 1);
  assert.ok(list.every((s: any) => !('token_hash' in s)));
  assert.equal((await app.inject({ method: 'POST', url: '/v1/auth/logout', headers: bearer(a3.token!) })).statusCode, 200);
  assert.equal((await app.inject({ url: '/v1/me', headers: bearer(a3.token!) })).statusCode, 401);
  const r = await app.inject({ method: 'POST', url: '/v1/sessions/revoke-others', headers: bearer(a1.token!) });
  assert.equal(r.json().revoked, 1);
  assert.equal((await app.inject({ url: '/v1/me', headers: bearer(a2.token!) })).statusCode, 401);
  assert.equal((await app.inject({ url: '/v1/me', headers: bearer(a1.token!) })).statusCode, 200);
});

test('a user cannot revoke or see another user\'s session', async () => {
  const victim = await signIn('lan@example.test'), attacker = await signIn('minh@example.test');
  const vid = (await app.inject({ url: '/v1/sessions', headers: bearer(victim.token!) })).json().sessions[0].id;
  const r = await app.inject({ method: 'DELETE', url: `/v1/sessions/${vid}`, headers: bearer(attacker.token!) });
  assert.equal(r.statusCode, 404);
  assert.equal((await app.inject({ url: '/v1/me', headers: bearer(victim.token!) })).statusCode, 200);
  const mine = (await app.inject({ url: '/v1/sessions', headers: bearer(attacker.token!) })).json().sessions;
  assert.ok(!mine.some((s: any) => s.id === vid));
});

test('the session token never reaches the database in clear', async () => {
  const s = await signIn('nga@example.test');
  const rows = await h.owner<{ n: number }>(`select count(*)::int n from sessions where token_hash = convert_to($1, 'UTF8')`, [s.token]);
  assert.equal(rows[0]!.n, 0);
  const otp = await h.owner<{ n: number }>(`select count(*)::int n from auth_challenges where email = 'nga@example.test' and length(code_hash) = 32`);
  assert.ok(otp[0]!.n >= 1);
});

test('the runtime role cannot read auth tables directly', async () => {
  await assert.rejects(h.pg.transaction(async tx => { await tx.exec('set local session authorization vioi_api'); await tx.query('select * from sessions'); }), /permission denied/);
});
