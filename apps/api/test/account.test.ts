// M6 self-service data rights over HTTP: consents, export, account deletion. Authorisation is the database's
// (0007); these tests cover the HTTP contract: auth, CSRF, error codes, headers, cookies, rate limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

const h = await harness({ now: () => Date.parse('2026-12-05T10:00:00Z') });
const { app, signIn, bearer, owner } = h;
test.after(() => h.close());
const CSRF = { 'x-vioi-csrf': '1' };

test('consents: auth required, defaults, record from app and web, validation, CSRF', async () => {
  assert.equal((await app.inject({ url: '/v1/me/consents' })).statusCode, 401);
  const s = await signIn('cons-app@example.test');
  const g = await app.inject({ url: '/v1/me/consents', headers: bearer(s.token!) });
  assert.equal(g.statusCode, 200);
  assert.deepEqual(g.json().consents.map((c: any) => [c.kind, c.granted, c.recorded]), [['terms', false, false], ['privacy', false, false], ['marketing_email', false, false], ['ai_assist', false, false]]);
  let r = await app.inject({ method: 'POST', url: '/v1/me/consents', headers: bearer(s.token!), payload: { kind: 'marketing_email', version: 'v1', granted: true } });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.json().consents[2], { kind: 'marketing_email', version: 'v1', granted: true, at: r.json().consents[2].at, source: 'app', recorded: true });
  // AI suggestions are opt-in and can be withdrawn like marketing email
  r = await app.inject({ method: 'POST', url: '/v1/me/consents', headers: bearer(s.token!), payload: { kind: 'ai_assist', version: 'v1', granted: true } });
  assert.equal(r.json().consents[3].granted, true);
  r = await app.inject({ method: 'POST', url: '/v1/me/consents', headers: bearer(s.token!), payload: { kind: 'ai_assist', version: 'v1', granted: false } });
  assert.deepEqual([r.statusCode, r.json().consents[3].granted, r.json().consents[3].recorded], [200, false, true]);
  r = await app.inject({ method: 'POST', url: '/v1/me/consents', headers: bearer(s.token!), payload: { kind: 'terms', version: '2026-11-30', granted: true } });
  assert.equal(r.json().consents[0].granted, true);
  for (const payload of [{ kind: 'terms', version: 'v1', granted: false }, { kind: 'bogus', version: 'v1', granted: true }, { kind: 'terms', version: 'bad version', granted: true }, { kind: 'terms', version: 'v1' }, { kind: 'terms', version: 'v1', granted: true, extra: 1 }])
    assert.equal((await app.inject({ method: 'POST', url: '/v1/me/consents', headers: bearer(s.token!), payload })).statusCode, 400);
  // web: CSRF needed, source is web, and users are isolated
  const w = await signIn('cons-web@example.test', 'web');
  const body = { kind: 'marketing_email', version: 'v1', granted: true };
  assert.equal((await app.inject({ method: 'POST', url: '/v1/me/consents', headers: { cookie: w.cookie }, payload: body })).statusCode, 403);
  const ok = await app.inject({ method: 'POST', url: '/v1/me/consents', headers: { cookie: w.cookie, ...CSRF }, payload: body });
  assert.equal(ok.json().consents[2].source, 'web');
  const again = await app.inject({ url: '/v1/me/consents', headers: bearer(s.token!) });
  assert.equal(again.json().consents[2].source, 'app');
});

test('sign-in accepts optional consent versions and records them; old clients are unaffected', async () => {
  const email = 'cons-signin@example.test';
  const st = await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email } });
  const code = (await h.lastMail(email))!.vars.code!;
  const v = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: st.json().challengeId, email, code, consent: { terms: '2026-11-30', privacy: '2026-11-30' } } });
  assert.equal(v.statusCode, 200);
  const c = await app.inject({ url: '/v1/me/consents', headers: bearer(v.json().token) });
  assert.deepEqual(c.json().consents.map((x: any) => x.granted), [true, true, false, false]);
  const bad = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: st.json().challengeId, email, code, consent: { marketing_email: 'v1' } } });
  assert.equal(bad.statusCode, 400);
});

test('export: auth, headers, content, no secrets, rate limit, cookie works', async () => {
  assert.equal((await app.inject({ url: '/v1/me/export' })).statusCode, 401);
  const s = await signIn('exp@example.test');
  const r = await app.inject({ url: '/v1/me/export', headers: bearer(s.token!) });
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['content-disposition'], 'attachment; filename="vioi-export-2026-12-05.json"');
  assert.match(String(r.headers['content-type']), /^application\/json/);
  assert.equal(r.headers['cache-control'], 'no-store');
  const j = JSON.parse(r.body);
  assert.equal(j.format, 'vioi-export'); assert.equal(j.profile.id, s.userId); assert.deepEqual(j.profile.emails, ['exp@example.test']);
  assert.equal(j.households.length, 1); assert.ok(j.sessions.length >= 1);
  assert.ok(!/token_hash|code_hash|pepper|totp|"token"/i.test(r.body));
  assert.ok(!r.body.includes(s.token!));
  // cookie session: GET needs no CSRF header
  const w = await signIn('exp-web@example.test', 'web');
  assert.equal((await app.inject({ url: '/v1/me/export', headers: { cookie: w.cookie } })).statusCode, 200);
  // rate limit: 5 per hour per user (one used above)
  for (let i = 0; i < 4; i++) assert.equal((await app.inject({ url: '/v1/me/export', headers: bearer(s.token!) })).statusCode, 200);
  const limited = await app.inject({ url: '/v1/me/export', headers: bearer(s.token!) });
  assert.equal(limited.statusCode, 429); assert.equal(limited.json().error, 'rate_limited');
  assert.equal((await app.inject({ url: '/v1/me/export', headers: { cookie: w.cookie } })).statusCode, 200);   // other users unaffected
});

test('export: only your own data over HTTP, including a shared household and not the other tenant', async () => {
  const a = await signIn('ex-a@example.test'), b = await signIn('ex-b@example.test');
  const acct = await app.inject({ method: 'POST', url: `/v1/households/${b.household}/accounts`, headers: bearer(b.token!), payload: { name: 'BOB-WALLET', type: 'asset' } });
  assert.ok(acct.statusCode < 300, acct.body);
  const ja = (await app.inject({ url: '/v1/me/export', headers: bearer(a.token!) })).body;
  assert.ok(!ja.includes('BOB-WALLET') && !ja.includes('ex-b@example.test') && !ja.includes(b.household));
  const jb = (await app.inject({ url: '/v1/me/export', headers: bearer(b.token!) })).body;
  assert.ok(jb.includes('BOB-WALLET'));
});

test('delete: auth, CSRF, validation, reauth_required, email_mismatch', async () => {
  assert.equal((await app.inject({ method: 'POST', url: '/v1/me/delete', payload: { confirmEmail: 'x@example.test' } })).statusCode, 401);
  const w = await signIn('del-web@example.test', 'web');
  assert.equal((await app.inject({ method: 'POST', url: '/v1/me/delete', headers: { cookie: w.cookie }, payload: { confirmEmail: 'del-web@example.test' } })).statusCode, 403);   // no CSRF
  const s = await signIn('del-a@example.test');
  const post = (payload: unknown) => app.inject({ method: 'POST', url: '/v1/me/delete', headers: bearer(s.token!), payload: payload as object });
  assert.equal((await post({})).statusCode, 400);
  assert.equal((await post({ confirmEmail: 'del-a@example.test', extra: true })).statusCode, 400);
  const bad = await post({ confirmEmail: 'someone-else@example.test' });
  assert.equal(bad.statusCode, 400); assert.equal(bad.json().error, 'email_mismatch');
  await owner(`update sessions set created_at = now() - interval '31 minutes' where user_id = $1`, [s.userId]);
  const re = await post({ confirmEmail: 'del-a@example.test' });
  assert.equal(re.statusCode, 403); assert.equal(re.json().error, 'reauth_required');
  assert.equal((await owner(`select count(*)::int n from users where id = $1 and deleted_at is null`, [s.userId]))[0].n, 1);
  // signing in again gives a fresh session, and deletion then works
  const fresh = await signIn('del-a@example.test');
  assert.equal(fresh.userId, s.userId);
  const ok = await app.inject({ method: 'POST', url: '/v1/me/delete', headers: bearer(fresh.token!), payload: { confirmEmail: '  DEL-A@Example.test ' } });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.deepEqual(ok.json(), { deleted: true, householdsDeleted: 1, householdsLeft: 0 });
});

test('delete: every old session stops working, sign-in makes a brand new account, data is gone', async () => {
  const a = await signIn('del-b@example.test'), a2 = await signIn('del-b@example.test');
  const hh = a.household;
  const r = await app.inject({ method: 'POST', url: '/v1/me/delete', headers: bearer(a.token!), payload: { confirmEmail: 'del-b@example.test' } });
  assert.equal(r.statusCode, 200);
  for (const t of [a.token!, a2.token!]) assert.equal((await app.inject({ url: '/v1/me', headers: bearer(t) })).statusCode, 401);
  assert.equal((await owner(`select count(*)::int n from households where id = $1`, [hh]))[0].n, 0);
  assert.equal((await owner(`select count(*)::int n from identities where subject = 'del-b@example.test'`))[0].n, 0);
  const again = await signIn('del-b@example.test');
  assert.notEqual(again.userId, a.userId);
  assert.notEqual(again.household, hh);
});

test('delete: web deletion clears the cookie; the cookie is dead afterwards', async () => {
  const w = await signIn('del-web2@example.test', 'web');
  const r = await app.inject({ method: 'POST', url: '/v1/me/delete', headers: { cookie: w.cookie, ...CSRF }, payload: { confirmEmail: 'del-web2@example.test' } });
  assert.equal(r.statusCode, 200);
  assert.match(String(r.headers['set-cookie']), /^vioi_session=; Path=\/; HttpOnly; SameSite=Strict; Max-Age=0; Secure$/);
  assert.equal((await app.inject({ url: '/v1/me', headers: { cookie: w.cookie } })).statusCode, 401);
});

test('delete: transfer_required for a sole owner with other members, and nothing is deleted; then it works after leaving', async () => {
  const o = await signIn('own@example.test'), m = await signIn('mem@example.test');
  const mk = await app.inject({ method: 'POST', url: '/v1/households', headers: bearer(o.token!), payload: { name: 'Nhà chung', kind: 'family' } });
  const hid = mk.json().id;
  const inv = await app.inject({ method: 'POST', url: `/v1/households/${hid}/invites`, headers: bearer(o.token!), payload: { role: 'member' } });
  assert.equal(inv.statusCode, 201, inv.body);
  const acc = await app.inject({ method: 'POST', url: '/v1/invites/accept', headers: bearer(m.token!), payload: { token: inv.json().token } });
  assert.equal(acc.statusCode, 200, acc.body);
  const r = await app.inject({ method: 'POST', url: '/v1/me/delete', headers: bearer(o.token!), payload: { confirmEmail: 'own@example.test' } });
  assert.equal(r.statusCode, 409); assert.deepEqual(r.json(), { error: 'transfer_required' });
  assert.equal((await owner(`select count(*)::int n from households where id = $1`, [hid]))[0].n, 1);
  assert.equal((await app.inject({ url: '/v1/me', headers: bearer(o.token!) })).statusCode, 200);
  // the member removes themself, the owner is now alone and can delete
  assert.equal((await app.inject({ method: 'DELETE', url: `/v1/me/households/${hid}`, headers: bearer(m.token!) })).statusCode, 200);
  assert.equal((await app.inject({ method: 'POST', url: '/v1/me/delete', headers: bearer(o.token!), payload: { confirmEmail: 'own@example.test' } })).statusCode, 200);
});

test('delete: a member can leave a shared household by deleting; the owner keeps the book', async () => {
  const o = await signIn('own2@example.test'), m = await signIn('mem2@example.test');
  const hid = (await app.inject({ method: 'POST', url: '/v1/households', headers: bearer(o.token!), payload: { name: 'Nhà 2', kind: 'family' } })).json().id;
  await owner(`insert into memberships(household_id, user_id, role) values ($1,$2,'member')`, [hid, m.userId]);
  const r = await app.inject({ method: 'POST', url: '/v1/me/delete', headers: bearer(m.token!), payload: { confirmEmail: 'mem2@example.test' } });
  assert.equal(r.statusCode, 200); assert.deepEqual(r.json(), { deleted: true, householdsDeleted: 1, householdsLeft: 1 });
  assert.equal((await app.inject({ url: `/v1/households/${hid}/members`, headers: bearer(o.token!) })).json().members.length, 1);
});
