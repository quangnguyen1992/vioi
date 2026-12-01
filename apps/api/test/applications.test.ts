// Job applications: public apply endpoint, confirmation + inbox mail, admin console, day-3 follow-up, VNIS CRM sync
// (with a fake fetch, never the real CRM), retention. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';
import { pgliteDatabase } from '../src/db.ts';
import { runJobsTick, crmSettings, crmForm } from '../src/jobs-worker.ts';

const JOBS = { 'software-developer': 'Software Developer', 'ui-ux-tester': 'UI/UX Tester' };
const h = await harness({}, { jobs: JOBS });
const { app, createAdmin, totpAt, lastMail } = h;
const db = pgliteDatabase(h.pg);
test.after(() => h.close());
const CSRF = { 'x-vioi-csrf': '1' };
let ip = 0;
const apply = (over: object = {}) => app.inject({ method: 'POST', url: '/v1/site/apply', remoteAddress: `10.7.0.${++ip}`,
  payload: { job: 'software-developer', name: 'Lê Thu Trang', email: 'trang@example.test', phone: '0901 234 567', cvUrl: 'https://drive.example.test/cv-trang', note: 'Em đã làm React 2 năm.', consent: true, locale: 'vi', ...over } });
const apps = (where = 'true') => h.owner<any>(`select * from job_applications where ${where} order by created_at`);

async function login(email: string, secret: Buffer) {
  await h.owner('update admin_users set totp_last_step = 0');
  const s = await app.inject({ method: 'POST', url: '/v1/admin/auth/start', payload: { email } });
  const code = (await lastMail(email))!.vars.code!;
  const v = await app.inject({ method: 'POST', url: '/v1/admin/auth/verify', payload: { challengeId: s.json().challengeId, email, code, totp: totpAt(secret, Date.now()) } });
  assert.equal(v.statusCode, 200, v.body);
  return String(v.headers['set-cookie']).split(';')[0]!;
}
const ck: Record<string, string> = {};
for (const r of ['owner', 'support', 'finance'] as const) { const a = await createAdmin(`${r}-jobs@vioi.test`, r); ck[r] = await login(`${r}-jobs@vioi.test`, a.secret); }

test('apply stores the application, mails a confirmation to the applicant and a notice to hello@vioi.app', async () => {
  const r = await apply();
  assert.equal(r.statusCode, 200, r.body); assert.deepEqual(r.json(), { ok: true });
  const [a] = await apps(`email='trang@example.test'`);
  assert.match(a.ref, /^UV-[A-Z0-9]{6}$/); assert.equal(a.job_title, 'Software Developer'); assert.equal(a.status, 'new'); assert.equal(a.crm_state, 'pending');
  const mine = await lastMail('trang@example.test');
  assert.equal(mine!.template, 'apply-received'); assert.equal(mine!.vars.ref, a.ref); assert.equal(mine!.vars.job, 'Software Developer');
  const inbox = h.mailer.last('hello@vioi.app');
  assert.equal(inbox!.template, 'apply-new'); assert.equal(inbox!.vars.ref, a.ref);
  assert.ok(!('email' in inbox!.vars) && !('phone' in inbox!.vars), 'the inbox notice carries no contact details');
  // audit row carries the role only
  const [ev] = await h.owner<any>(`select meta from audit_events where action='site.apply' order by id desc limit 1`);
  assert.deepEqual(ev.meta, { job: 'software-developer' });
});

test('a repeat for the same role within 24h answers the same and stores/mails nothing; another role is a new application', async () => {
  const before = h.mailer.sent.length;
  const r = await apply({ email: 'TRANG@example.test' });
  assert.deepEqual(r.json(), { ok: true });
  assert.equal((await apps(`email='trang@example.test'`)).length, 1);
  await lastMail('nobody@example.test');
  assert.equal(h.mailer.sent.length, before);
  await apply({ job: 'ui-ux-tester' });
  assert.equal((await apps(`email='trang@example.test'`)).length, 2);
});

test('validation: unknown or draft role 404, consent, https CV link, phone, hostile text, unknown fields', async () => {
  assert.equal((await apply({ job: 'financial-supervisor' })).statusCode, 404);       // not in the published map
  assert.equal((await apply({ job: 'constructor' })).statusCode, 404);                // prototype keys are not roles
  for (const bad of [{ consent: false }, { cvUrl: 'http://drive.example.test/cv' }, { cvUrl: 'javascript:alert(1)' }, { cvUrl: 'https://a b.test/x' },
    { phone: '12' }, { phone: 'call me' }, { email: 'nope' }, { name: '' }, { note: 'x'.repeat(3001) }, { extra: 1 }, { job: 'Bad Slug' }]) {
    const r = await apply({ email: `v${ip}@example.test`, ...bad });
    assert.equal(r.statusCode, 400, JSON.stringify(bad));
  }
  for (const bad of [{ name: 'An‮evil' }, { name: 'An\u0007' }, { note: 'ok​hidden' }]) assert.equal((await apply({ email: `t${ip}@example.test`, ...bad })).statusCode, 400);
  assert.equal((await apply({ email: 'nophone@example.test', phone: '' })).statusCode, 200);
});

test('honeypot: pretend success, store nothing', async () => {
  const r = await apply({ email: 'bot@example.test', website: 'x' });
  assert.deepEqual(r.json(), { ok: true });
  assert.equal((await apps(`email='bot@example.test'`)).length, 0);
});

test('the runtime role cannot read or write applications directly', async () => {
  await assert.rejects(db.tx(null, q => q.query('select * from job_applications')), /permission denied/);
  await assert.rejects(db.tx(null, q => q.query(`select * from admin_job_applications_list('\\x00'::bytea,null,null,10,null,null)`)), /not signed in|admin/i);
});

test('admin: list/read need owner or support; finance is refused; no session is 401', async () => {
  assert.equal((await app.inject({ url: '/v1/admin/applications' })).statusCode, 401);
  assert.equal((await app.inject({ url: '/v1/admin/applications', headers: { cookie: ck.finance! } })).statusCode, 403);
  const l = await app.inject({ url: '/v1/admin/applications?job=software-developer', headers: { cookie: ck.support! } });
  assert.equal(l.statusCode, 200, l.body);
  const row = l.json().applications.find((a: any) => a.email === 'trang@example.test');
  assert.equal(row.jobTitle, 'Software Developer');
  const d = await app.inject({ url: `/v1/admin/applications/${row.id}`, headers: { cookie: ck.owner! } });
  assert.equal(d.json().application.cvUrl, 'https://drive.example.test/cv-trang'); assert.equal(d.json().application.crm.state, 'pending');
  assert.equal((await app.inject({ url: '/v1/admin/applications/11111111-1111-4111-8111-111111111111', headers: { cookie: ck.owner! } })).statusCode, 404);
  const audits = await h.owner<any>(`select action, meta from audit_events where action like 'admin.job_application%'`);
  assert.ok(audits.length >= 2);
  for (const a of audits) assert.ok(!JSON.stringify(a.meta).includes('trang'), 'audit has no personal data');
});

test('admin: a status change mails the applicant once; a note alone or notify:false sends nothing; CSRF required', async () => {
  const [a] = await apps(`email='trang@example.test' and job_slug='software-developer'`);
  const patch = (payload: object, headers: object = CSRF) => app.inject({ method: 'PATCH', url: `/v1/admin/applications/${a.id}`, headers: { cookie: ck.support!, ...headers }, payload });
  assert.equal((await patch({ status: 'interview' }, {})).statusCode, 403);
  await lastMail('nobody@example.test');           // drain earlier mail so the count below is only this test's
  const before = h.mailer.sent.length;
  const r = await patch({ status: 'interview', adminNote: 'Hẹn thứ Năm' });
  assert.deepEqual(r.json(), { status: 'interview', changed: true, mailed: true });
  const m = await lastMail('trang@example.test');
  assert.equal(m!.template, 'apply-update'); assert.equal(m!.vars.status, 'interview');
  assert.equal(h.mailer.sent.length, before + 1);
  assert.deepEqual((await patch({ adminNote: 'Đã gọi điện' })).json(), { status: 'interview', changed: false, mailed: false });
  assert.deepEqual((await patch({ status: 'offer', notify: false })).json(), { status: 'offer', changed: true, mailed: false });
  await lastMail('nobody@example.test');
  assert.equal(h.mailer.sent.length, before + 1);
  assert.equal((await patch({ status: 'maybe' })).statusCode, 400);
  assert.equal((await patch({})).statusCode, 400);
  assert.equal((await apps(`id='${a.id}'`))[0].admin_note, 'Đã gọi điện');
});

test('follow-up: day-3 undecided applications get exactly one mail; decided or fresh ones get none', async () => {
  await apply({ email: 'cu@example.test', name: 'Phạm Cù' });
  await apply({ email: 'moi@example.test', name: 'Mới Nộp' });
  await h.owner(`update job_applications set created_at = now() - interval '4 days' where email = 'cu@example.test' or (email = 'trang@example.test' and job_slug = 'software-developer')`);
  const r1 = await runJobsTick(db);
  assert.equal(r1.followups, 1); assert.equal(r1.crm, 'off');            // trang is 'offer' already: no follow-up
  assert.equal((await lastMail('cu@example.test'))!.template, 'apply-followup');
  assert.equal((await lastMail('moi@example.test'))!.template, 'apply-received');
  assert.equal((await runJobsTick(db)).followups, 0);
  // CRM off: nothing claimed
  assert.equal((await apps(`crm_state <> 'pending'`)).length, 0);
});

test('CRM sync: posts multipart with the key header, stores the candidate code; 5xx retries, 401 releases uncounted, 404 fails, resync re-queues', async () => {
  assert.equal(crmSettings({}), null);
  assert.equal(crmSettings({ VNIS_CRM_URL: 'http://crm.example.test', VNIS_CRM_ATS_KEY: 'k' }), null);   // https only
  const crm = crmSettings({ VNIS_CRM_URL: 'https://crm.example.test/', VNIS_CRM_ATS_KEY: 'test-key-not-real' })!;
  assert.equal(crm.url, 'https://crm.example.test');
  const calls: { url: string; key: string | null; form: FormData }[] = [];
  let mode: 'ok' | '500' | '401' | '404' = '500';
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, key: new Headers(init.headers).get('x-vnis-api-key'), form: init.body as FormData });
    if (mode === '500') return new Response('boom', { status: 500 });
    if (mode === '401') return new Response('{}', { status: 401 });
    if (mode === '404') return new Response('{}', { status: 404 });
    return Response.json({ ok: true, candidate_code: `CAND-${calls.length}` });
  }) as unknown as typeof fetch;
  const pending = (await apps(`crm_state='pending'`)).length;
  const r1 = await runJobsTick(db, { crm, fetch: fake });
  assert.equal(r1.retry, pending); assert.equal(calls[0]!.url, 'https://crm.example.test/api/v2/public-jobs/apply'); assert.equal(calls[0]!.key, 'test-key-not-real');
  assert.ok((await apps(`crm_state='pending' and crm_error='http 500' and crm_attempts=1`)).length === pending);
  mode = 'ok';
  const r2 = await runJobsTick(db, { crm, fetch: fake });
  assert.equal(r2.synced, pending);
  const t = (await apps(`email='trang@example.test' and job_slug='software-developer'`))[0];
  assert.equal(t.crm_state, 'synced'); assert.match(t.crm_ref, /^CAND-\d+$/);
  const f = calls.find(c => c.form.get('email') === 'trang@example.test' && String(c.form.get('desired_position')).includes('Software'))!.form;
  assert.equal(f.get('full_name'), 'Lê Thu Trang'); assert.equal(f.get('consent'), 'true'); assert.equal(f.get('public_token'), '');
  assert.equal(f.get('desired_position'), 'Vioi – Software Developer');
  assert.match(String(f.get('cover_note')), /Nguồn: vioi\.app \(mã hồ sơ UV-/); assert.match(String(f.get('cover_note')), /CV: https:\/\/drive\.example\.test\/cv-trang/);
  // a new one meets a bad key (401): released, the attempt not counted, nothing failed
  await apply({ email: 'later@example.test', name: 'Hậu Lai' });
  mode = '401';
  const r401 = await runJobsTick(db, { crm, fetch: fake });
  assert.equal(r401.failed, 0); assert.equal(r401.retry, 0);
  const [rel] = await apps(`email='later@example.test'`);
  assert.equal(rel.crm_state, 'pending'); assert.equal(rel.crm_attempts, 0); assert.equal(rel.crm_error, 'http 401');
  // 404 is permanent: failed at once, then an admin re-queues it
  mode = '404';
  assert.equal((await runJobsTick(db, { crm, fetch: fake })).failed, 1);
  const [late] = await apps(`email='later@example.test'`);
  assert.equal(late.crm_state, 'failed'); assert.equal(late.crm_error, 'http 404');
  const rs = (id: string, cookie = ck.owner!) => app.inject({ method: 'POST', url: `/v1/admin/applications/${id}/resync`, headers: { cookie, ...CSRF } });
  assert.equal((await rs(late.id, ck.finance!)).statusCode, 403);
  assert.equal((await rs(late.id)).statusCode, 200);
  assert.equal((await rs(late.id)).statusCode, 409);         // already pending
  mode = 'ok';
  assert.equal((await runJobsTick(db, { crm, fetch: fake })).synced, 1);
  // a network error retries, up to 5 attempts in all
  await apply({ email: 'flaky@example.test', name: 'Mạng Chập' });
  const boom = (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch;
  for (let i = 0; i < 5; i++) await runJobsTick(db, { crm, fetch: boom });
  const [fl] = await apps(`email='flaky@example.test'`);
  assert.equal(fl.crm_state, 'failed'); assert.equal(fl.crm_attempts, 5); assert.equal(fl.crm_error, 'network');
  // a claim lost on its last attempt (crashed run) ends as failed, not stuck in pending
  await apply({ email: 'stuck@example.test', name: 'Treo Máy' });
  await h.owner(`update job_applications set crm_state='claimed', crm_attempts=5, crm_claimed_at=now()-interval '11 minutes' where email='stuck@example.test'`);
  await runJobsTick(db, { crm, fetch: fake });
  const [st] = await apps(`email='stuck@example.test'`);
  assert.equal(st.crm_state, 'failed'); assert.equal(st.crm_error, 'timeout');
});

test('crmForm sends a LinkedIn CV link as linkedin_url too', () => {
  const f = crmForm({ id: 'x', ref: 'UV-AAAAAA', job_slug: 's', job_title: 'T', name: 'N', email: 'n@example.test', phone: null, cv_url: 'https://www.linkedin.com/in/someone', note: null, locale: 'en' });
  assert.equal(f.get('linkedin_url'), 'https://www.linkedin.com/in/someone'); assert.equal(f.get('language'), 'en'); assert.equal(f.get('phone'), null);
});

test('admin delete and 12-month retention', async () => {
  const [m] = await apps(`email='moi@example.test'`);
  const del = (cookie: string, headers: object = CSRF) => app.inject({ method: 'DELETE', url: `/v1/admin/applications/${m.id}`, headers: { cookie, ...headers } });
  assert.equal((await del(ck.owner!, {})).statusCode, 403);
  assert.equal((await del(ck.owner!)).statusCode, 200);
  assert.equal((await del(ck.owner!)).statusCode, 404);
  await h.owner(`update job_applications set created_at = now() - interval '13 months' where email = 'cu@example.test'`);
  assert.equal((await runJobsTick(db)).purged, 1);
  assert.equal((await apps(`email='cu@example.test'`)).length, 0);
});
