// Admin tools over HTTP: schemas, auth, role 403s, support grants, P&L import/report/export. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';
import { csvCell, parseCsv, parsePnlCsv, buildReport, reportCsv } from '../src/pnl.ts';

const h = await harness();
const { app, createAdmin, totpAt, lastMail, bearer } = h;
test.after(() => h.close());
const CSRF = { 'x-vioi-csrf': '1' };

async function login(email: string, secret: Buffer) {
  await h.owner('update admin_users set totp_last_step = 0');
  const s = await app.inject({ method: 'POST', url: '/v1/admin/auth/start', payload: { email } });
  const code = (await lastMail(email))!.vars.code!;
  const v = await app.inject({ method: 'POST', url: '/v1/admin/auth/verify', payload: { challengeId: s.json().challengeId, email, code, totp: totpAt(secret, Date.now()) } });
  assert.equal(v.statusCode, 200, v.body);
  return String(v.headers['set-cookie']).split(';')[0]!;
}
const roles = ['owner', 'support', 'finance', 'editor'] as const;
const ck: Record<string, string> = {};
for (const r of roles) { const a = await createAdmin(`${r}@vioi.test`, r); ck[r] = await login(`${r}@vioi.test`, a.secret); }
const aget = (role: string, url: string) => app.inject({ url, headers: { cookie: ck[role]! } });
const apost = (role: string, url: string, payload: unknown) => app.inject({ method: 'POST', url, headers: { cookie: ck[role]!, ...CSRF }, payload: payload as object });
const adel = (role: string, url: string) => app.inject({ method: 'DELETE', url, headers: { cookie: ck[role]!, ...CSRF } });
const audits = async (like: string) => h.owner<any>(`select actor_admin_id, actor_user_id, action, target, meta from audit_events where action like $1 order by id`, [like]);

// ---------- auth required, roles ----------
test('every admin tool route needs an admin session (401), and a consumer session is not enough', async () => {
  const u = await h.signIn('anon-check@example.test', 'web');
  const uid = '11111111-1111-4111-8111-111111111111';
  const calls: [string, string, object?][] = [
    ['GET', '/v1/admin/site-submissions'], ['DELETE', `/v1/admin/site-submissions/${uid}`], ['GET', `/v1/admin/users/${uid}/overview`],
    ['POST', '/v1/admin/pnl/lines', { period: '2026-01', category: 'cost_other', amount: 1, basis: 'cash', kind: 'actual' }], ['POST', '/v1/admin/pnl/import', { filename: 'a.csv', csv: 'x' }], ['GET', '/v1/admin/pnl?from=2026-01&to=2026-02&basis=cash'],
    ['GET', '/v1/admin/pnl/export.csv?from=2026-01&to=2026-02&basis=cash'],
  ];
  for (const [method, url, payload] of calls) {
    for (const cookie of [undefined, u.cookie]) {
      const r = await app.inject({ method: method as 'GET', url, payload, headers: { ...(cookie ? { cookie } : {}), ...CSRF } });
      assert.equal(r.statusCode, 401, `${method} ${url}`);
    }
  }
  // unsafe methods without the CSRF header are refused for a real admin session
  assert.equal((await app.inject({ method: 'DELETE', url: `/v1/admin/site-submissions/${uid}`, headers: { cookie: ck.owner! } })).statusCode, 403);
});

test('role matrix: submissions/overview owner+support; P&L owner+finance; editor nothing', async () => {
  const uid = '11111111-1111-4111-8111-111111111111';
  const pnl = '/v1/admin/pnl?from=2026-01&to=2026-02&basis=cash';
  for (const [role, sub, pl] of [['owner', 200, 200], ['support', 200, 403], ['finance', 403, 200], ['editor', 403, 403]] as const) {
    assert.equal((await aget(role, '/v1/admin/site-submissions')).statusCode, sub, `${role} submissions`);
    assert.equal((await aget(role, pnl)).statusCode, pl, `${role} pnl`);
    assert.equal((await aget(role, '/v1/admin/pnl/export.csv?from=2026-01&to=2026-02&basis=cash')).statusCode, pl, `${role} export`);
    assert.equal((await aget(role, `/v1/admin/users/${uid}/overview`)).statusCode, sub === 200 ? 403 : 403, `${role} overview`);
    assert.equal((await aget(role, `/v1/admin/users/${uid}/overview`)).json().error, sub === 200 ? 'no_grant' : 'forbidden');
    assert.equal((await apost(role, '/v1/admin/pnl/lines', { period: '2026-01', category: 'cost_other', amount: 1, basis: 'cash', kind: 'actual' })).statusCode, pl === 200 ? 201 : 403);
    assert.equal((await adel(role, `/v1/admin/site-submissions/${uid}`)).statusCode, sub === 200 ? 404 : 403);
  }
});

// ---------- 1. submissions ----------
test('site submissions: list newest first, filter, page with nextBefore, bad queries rejected, delete is audited', async () => {
  for (let i = 0; i < 3; i++) await h.owner(`insert into site_submissions(kind,email,consent_version,created_at) values ('waitlist',$1,'v1', now() - ($2 || ' minutes')::interval)`, [`p${i}@example.test`, String(i + 1)]);
  await h.owner(`insert into site_submissions(kind,email,name,topic,message,consent_version) values ('contact','c@example.test','An','support','Xin chào','v1')`);
  const r1 = (await aget('support', '/v1/admin/site-submissions?kind=waitlist&limit=2')).json();
  assert.deepEqual(r1.submissions.map((s: any) => s.email), ['p0@example.test', 'p1@example.test']);
  assert.ok(r1.nextBefore);
  const r2 = (await aget('support', `/v1/admin/site-submissions?kind=waitlist&limit=2&before=${encodeURIComponent(r1.nextBefore)}`)).json();
  assert.deepEqual(r2.submissions.map((s: any) => s.email), ['p2@example.test']);
  assert.equal(r2.nextBefore, null);
  const all = (await aget('owner', '/v1/admin/site-submissions')).json().submissions;
  assert.equal(all[0].kind, 'contact'); assert.equal(all[0].message, 'Xin chào');
  for (const bad of ['kind=x', 'limit=0', 'limit=101', 'limit=1.5', 'before=garbage', 'extra=1', `before=${encodeURIComponent('2026-01-01T00:00:00.000000Z~nope')}`]) {
    assert.equal((await aget('support', `/v1/admin/site-submissions?${bad}`)).statusCode, 400, bad);
  }
  const lists = await audits('admin.site_submissions_list');
  assert.ok(lists.some(x => x.meta.paged === true && x.meta.kind === 'waitlist' && x.meta.limit === 2 && x.meta.count === 1));
  assert.ok(!JSON.stringify(await audits('admin.site_%')).includes('example.test'));
  const id = all.find((s: any) => s.email === 'c@example.test').id;
  assert.equal((await adel('support', '/v1/admin/site-submissions/not-a-uuid')).statusCode, 400);
  assert.equal((await adel('support', `/v1/admin/site-submissions/${id}`)).statusCode, 200);
  assert.equal((await adel('support', `/v1/admin/site-submissions/${id}`)).statusCode, 404);
  assert.deepEqual((await audits('admin.site_submission_delete')).map(x => [x.target, x.meta]), [[id, { kind: 'contact' }]]);
});

// ---------- 2. support grants ----------
test('support grants: schema, auth, ownership; admin overview needs a live grant and shows no amounts or memos', async () => {
  const A = await h.signIn('grant-a@example.test'), B = await h.signIn('grant-b@example.test', 'web');
  const gpost = (s: any, payload: unknown) => app.inject({ method: 'POST', url: '/v1/me/support-grants', headers: bearer(s.token), payload: payload as object });
  assert.equal((await app.inject({ method: 'POST', url: '/v1/me/support-grants', payload: { minutes: 30 } })).statusCode, 401);
  for (const bad of [{}, { minutes: 14 }, { minutes: 1441 }, { minutes: 30.5 }, { minutes: 'soon' }, { minutes: 30, extra: 1 }, { minutes: 30, note: 'x'.repeat(201) }]) {
    assert.equal((await gpost(A, bad)).statusCode, 400, JSON.stringify(bad));
  }
  // web cookie sessions need the CSRF header
  assert.equal((await app.inject({ method: 'POST', url: '/v1/me/support-grants', headers: { cookie: B.cookie }, payload: { minutes: 30 } })).statusCode, 403);

  // seed some money so we can prove it is not exposed
  const acct = async (name: string, type: string) => (await app.inject({ method: 'POST', url: `/v1/households/${A.household}/accounts`, headers: bearer(A.token!), payload: { name, type } })).json().id;
  const cash = await acct('Ví', 'asset'), food = await acct('Ăn uống', 'expense');
  const e = await app.inject({ method: 'POST', url: `/v1/households/${A.household}/entries`, headers: bearer(A.token!),
    payload: { occurredOn: '2026-11-30', idempotencyKey: 'grant-entry-001', memo: 'PRIVATE-MEMO', lines: [{ accountId: food, debit: 987_654 }, { accountId: cash, credit: 987_654 }] } });
  assert.equal(e.statusCode, 201, e.body);

  const ov = () => aget('support', `/v1/admin/users/${A.userId}/overview`);
  const denied = await ov();
  assert.equal(denied.statusCode, 403); assert.deepEqual(denied.json(), { error: 'no_grant' });
  assert.equal((await aget('support', '/v1/admin/users/not-a-uuid/overview')).statusCode, 400);

  const g = await gpost(A, { minutes: 30, note: 'billing question' });
  assert.equal(g.statusCode, 201, g.body);
  const gid = g.json().id;
  const o = await ov();
  assert.equal(o.statusCode, 200, o.body);
  const j = o.json();
  assert.equal(j.grantId, gid);
  assert.deepEqual(j.households.map((x: any) => [x.kind, x.role]), [['personal', 'owner']]);
  assert.deepEqual([j.accountCount, j.entryCount, j.lastActivityOn], [2, 1, new Date().toISOString().slice(0, 10)]);
  assert.deepEqual(Object.keys(j).sort(), ['accountCount', 'entryCount', 'grantExpiresAt', 'grantId', 'households', 'lastActivityOn', 'userId']);
  for (const bad of ['987654', '987_654', 'PRIVATE-MEMO', 'Ăn uống', 'Ví']) assert.ok(!o.body.includes(bad), bad);

  // the grant list shows it; B cannot see or revoke it
  const mine = (await app.inject({ url: '/v1/me/support-grants', headers: bearer(A.token!) })).json().grants;
  assert.deepEqual(mine.map((x: any) => [x.id, x.active, x.note]), [[gid, true, 'billing question']]);
  assert.deepEqual((await app.inject({ url: '/v1/me/support-grants', headers: { cookie: B.cookie } })).json().grants, []);
  assert.equal((await app.inject({ method: 'DELETE', url: `/v1/me/support-grants/${gid}`, headers: { cookie: B.cookie, ...CSRF } })).statusCode, 404);
  assert.equal((await ov()).statusCode, 200);
  assert.equal((await app.inject({ method: 'DELETE', url: `/v1/me/support-grants/${gid}`, headers: bearer(A.token!) })).statusCode, 200);
  assert.equal((await app.inject({ method: 'DELETE', url: `/v1/me/support-grants/${gid}`, headers: bearer(A.token!) })).statusCode, 404);
  assert.equal((await ov()).statusCode, 403);

  // expiry
  const g2 = (await gpost(A, { minutes: 15 })).json().id;
  await h.owner(`update support_grants set created_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' where id = $1`, [g2]);
  assert.equal((await ov()).statusCode, 403);

  // audit: reads carry the grant id, denials are recorded, nothing personal
  const reads = await audits('admin.user_overview%');
  assert.ok(reads.some(x => x.action === 'admin.user_overview' && x.meta.grant === gid && x.target === A.userId));
  assert.ok(reads.filter(x => x.action === 'admin.user_overview_denied').length >= 3);
  assert.ok(!JSON.stringify(reads).includes('grant-a@') && !JSON.stringify(reads).includes('billing'));
  assert.ok((await audits('support.grant_%')).some(x => x.actor_user_id === A.userId && x.action === 'support.grant_revoke'));
});

// ---------- 3. P&L ----------
const csv = (...lines: string[]) => ['period,category,amount,basis,kind,ref,note', ...lines].join('\n') + '\n';
const imp = (role: string, filename: string, c: string) => apost(role, '/v1/admin/pnl/import', { filename, csv: c });
const pnl = (q: string, role = 'finance') => aget(role, `/v1/admin/pnl?${q}`);

test('P&L manual line: schema and role', async () => {
  const ok = { period: '2026-05', category: 'revenue_other', amount: 250_000, basis: 'accrual', kind: 'actual', note: 'workshop' };
  const r = await apost('finance', '/v1/admin/pnl/lines', ok);
  assert.equal(r.statusCode, 201, r.body);
  for (const bad of [{ ...ok, extra: 1 }, { ...ok, amount: -1 }, { ...ok, amount: 1.5 }, { ...ok, amount: Number.MAX_SAFE_INTEGER + 1 }, { ...ok, amount: 'five' },
    { ...ok, category: 'cost_misc' }, { ...ok, period: '2026-5' }, { ...ok, period: '2026-13' }, { ...ok, basis: 'x' }, { ...ok, kind: 'x' }, { ...ok, note: 'n'.repeat(501) }, { period: '2026-05' }]) {
    assert.equal((await apost('finance', '/v1/admin/pnl/lines', bad)).statusCode, 400, JSON.stringify(bad));
  }
  assert.equal((await apost('support', '/v1/admin/pnl/lines', ok)).statusCode, 403);
  const rep = (await pnl('from=2026-05&to=2026-05&basis=accrual')).json();
  assert.equal(rep.months[0].categories.revenue_other.actual, '250000');
  assert.equal(rep.months[0].categories.revenue_other.forecast, null);
});

test('P&L import: strict header and rows, row numbers in errors, all-or-nothing, re-import is a no-op', async () => {
  const good = csv('2026-06,revenue_subscription,1000,cash,actual,inv-1,June subs', '2026-06,cost_people,400,cash,actual,pay-1,"Salaries, June"');
  const r1 = await imp('finance', 'jun.csv', good);
  assert.deepEqual([r1.statusCode, r1.json()], [200, { inserted: 2, skipped: 0 }]);
  assert.deepEqual((await imp('owner', 'jun.csv', good)).json(), { inserted: 0, skipped: 2 });
  assert.equal((await h.owner<any>(`select note from biz_pnl_lines where source_ref='pay-1'`))[0].note, 'Salaries, June');

  const n = async () => (await h.owner<any>('select count(*)::int n from biz_pnl_lines'))[0].n;
  const before = await n();
  const bad = csv('2026-07,revenue_other,10,cash,actual,ok-1,fine', '2026-07,revenue_other,-10,cash,actual,ok-2,', '2026-13,revenue_other,10,cash,actual,ok-3,', '2026-07,cost_misc,1,cash,actual,ok-4,', '2026-07,cost_other,1.5,cash,actual,ok-5,', '2026-07,cost_other,1,cash,actual,,', '2026-07,cost_other,1,cash,actual,ok-1,', '2026-07,cost_other');
  const r = await imp('finance', 'bad.csv', bad);
  assert.equal(r.statusCode, 422);
  const rows = r.json().errors.map((e: any) => e.row);
  assert.deepEqual(rows, [3, 4, 5, 6, 7, 8, 9]);   // spreadsheet rows (header is row 1); row 2 is fine
  assert.equal(r.json().error, 'invalid_csv');
  assert.equal(await n(), before);
  assert.equal((await h.owner<any>(`select count(*)::int n from biz_pnl_lines where source_ref='ok-1'`))[0].n, 0);

  const cases: [string, string][] = [
    ['wrong header', 'period,category,amount\n2026-01,cost_other,1\n'],
    ['header only', csv()], ['empty line', csv('2026-01,cost_other,1,cash,actual,a,', '')],
    ['bad quote', csv('2026-01,cost_other,1,cash,actual,a,"unterminated')], ['stray quote', csv('2026-01,cost_other,1,cash,actual,a,x"y')],
    ['too many fields', csv('2026-01,cost_other,1,cash,actual,a,,extra')],
    ['too many rows', csv(...Array.from({ length: 2001 }, (_, i) => `2026-01,cost_other,1,cash,actual,r${i},`))],
    ['amount too big', csv('2026-01,cost_other,9007199254740992,cash,actual,a,')],
  ];
  for (const [name, c] of cases) assert.equal((await imp('finance', 'x.csv', c)).statusCode, 422, name);
  assert.equal(await n(), before);
  // 2000 rows is fine
  const big = await imp('finance', 'big.csv', csv(...Array.from({ length: 2000 }, (_, i) => `2026-02,cost_other,1,accrual,forecast,r${i},`)));
  assert.deepEqual(big.json(), { inserted: 2000, skipped: 0 });

  for (const payload of [{ csv: good }, { filename: 'a.csv' }, { filename: '../a.csv', csv: good }, { filename: 'a.csv', csv: good, extra: 1 }, { filename: 'a.csv', csv: '' }, { filename: 'x'.repeat(101), csv: good }]) {
    assert.equal((await apost('finance', '/v1/admin/pnl/import', payload)).statusCode, 400, JSON.stringify(payload).slice(0, 60));
  }
  assert.equal((await imp('editor', 'jun.csv', good)).statusCode, 403);
  assert.equal((await imp('support', 'jun.csv', bad)).statusCode, 403);   // role before content
  assert.ok((await audits('admin.pnl_import')).every(a => !JSON.stringify(a).includes('Salaries')));
});

test('P&L report: missing is null not zero; net only when every category has an actual (zero counts)', async () => {
  const f = csv(
    '2027-01,revenue_subscription,5000,cash,actual,a1,', '2027-01,revenue_other,0,cash,actual,a2,', '2027-01,cost_infrastructure,700,cash,actual,a3,',
    '2027-01,cost_people,1200,cash,actual,a4,', '2027-01,cost_marketing,0,cash,actual,a5,', '2027-01,cost_other,100,cash,actual,a6,', '2027-01,cost_other,50,cash,actual,a6b,',
    '2027-02,revenue_subscription,9000,cash,actual,b1,', '2027-02,cost_people,100,cash,actual,b2,',   // incomplete month
    '2027-02,cost_people,90,cash,forecast,b3,', '2027-01,revenue_subscription,1,accrual,actual,c1,');
  assert.equal((await imp('finance', 'rep.csv', f)).statusCode, 200);
  const r = (await pnl('from=2027-01&to=2027-03&basis=cash')).json();
  assert.deepEqual(r.months.map((m: any) => m.month), ['2027-01', '2027-02', '2027-03']);
  const [jan, feb, mar] = r.months;
  assert.equal(jan.categories.cost_other.actual, '150');                 // two rows summed
  assert.equal(jan.categories.revenue_other.actual, '0');                // explicit zero stays zero
  assert.equal(jan.net.actual, String(5000 + 0 - 700 - 1200 - 0 - 150)); // 2950
  assert.equal(jan.net.forecast, null);
  assert.equal(feb.categories.revenue_other.actual, null);               // missing, not zero
  assert.equal(feb.net.actual, null);
  assert.equal(feb.categories.cost_people.forecast, '90');
  assert.equal(feb.net.forecast, null);
  for (const c of Object.values(mar.categories) as any[]) assert.deepEqual(c, { actual: null, forecast: null });
  assert.deepEqual(mar.net, { actual: null, forecast: null });
  const acc = (await pnl('from=2027-01&to=2027-01&basis=accrual')).json();   // basis filter: only c1
  assert.equal(acc.months[0].categories.revenue_subscription.actual, '1');
  assert.equal(acc.months[0].net.actual, null);
  for (const q of ['from=2027-01&to=2027-03', 'from=2027-03&to=2027-01&basis=cash', 'from=2027-1&to=2027-03&basis=cash', 'from=2027-01&to=2027-03&basis=x',
    'from=2020-01&to=2027-01&basis=cash', 'from=2027-01&to=2027-03&basis=cash&x=1']) assert.equal((await pnl(q)).statusCode, 400, q);
});

test('P&L math is exact beyond 2^53 and the net can be negative', async () => {
  const M = '9007199254740991';
  const lines = [`2028-01,revenue_subscription,${M},cash,actual,m1,`, `2028-01,revenue_subscription,${M},cash,actual,m2,`, '2028-01,revenue_other,0,cash,actual,m3,',
    `2028-01,cost_infrastructure,${M},cash,actual,m4,`, `2028-01,cost_people,${M},cash,actual,m5,`, `2028-01,cost_marketing,${M},cash,actual,m6,`, `2028-01,cost_other,${M},cash,actual,m7,`];
  assert.equal((await imp('finance', 'big2.csv', csv(...lines))).statusCode, 200);
  const m = (await pnl('from=2028-01&to=2028-01&basis=cash')).json().months[0];
  assert.equal(m.categories.revenue_subscription.actual, (BigInt(M) * 2n).toString());
  assert.equal(m.net.actual, (BigInt(M) * 2n - BigInt(M) * 4n).toString());
});

test('P&L export.csv: text/csv, same numbers, nulls empty, audited as an export', async () => {
  const r = await aget('finance', '/v1/admin/pnl/export.csv?from=2027-01&to=2027-02&basis=cash');
  assert.equal(r.statusCode, 200);
  assert.match(String(r.headers['content-type']), /^text\/csv/);
  assert.match(String(r.headers['content-disposition']), /attachment; filename="pnl-2027-01-2027-02-cash\.csv"/);
  const lines = r.body.trimEnd().split('\r\n');
  assert.equal(lines[0], 'month,category,actual,forecast');
  assert.ok(lines.includes('2027-01,cost_other,150,'));
  assert.ok(lines.includes('2027-01,net,2950,'));
  assert.ok(lines.includes('2027-02,revenue_other,,'));
  assert.ok(lines.includes('2027-02,net,,'));
  assert.equal(lines.length, 1 + 2 * 7);
  assert.ok((await audits('admin.pnl_export')).length >= 1);
});

// ---------- pure helpers ----------
test('csvCell neutralises formulas and quotes specials; parser accepts RFC 4180 quoting', () => {
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+1'), "'+1"); assert.equal(csvCell('-5'), '-5'); assert.equal(csvCell('-1+cmd'), "'-1+cmd"); assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('\t=x'), "'\t=x");
  assert.equal(csvCell('a,b'), '"a,b"'); assert.equal(csvCell('say "hi"'), '"say ""hi"""'); assert.equal(csvCell('=a,b'), `"'=a,b"`);
  assert.equal(csvCell(null), ''); assert.equal(csvCell('plain'), 'plain'); assert.equal(csvCell('12'), '12');
  const neg = buildReport('2026-01', '2026-01', 'cash', ['revenue_subscription', 'revenue_other', 'cost_infrastructure', 'cost_people', 'cost_marketing', 'cost_other']
    .map(category => ({ month: '2026-01', category, kind: 'actual', total: category === 'cost_other' ? '10' : '0' })));
  assert.equal(neg.months[0]!.net.actual, '-10');
  assert.match(reportCsv(neg), /\r\n2026-01,net,-10,\r\n/);   // a plain negative integer stays a number; only formula-like text is quoted
  assert.deepEqual(parseCsv('a,"b,""c""",d\r\n"x\ny",,\n'), { records: [['a', 'b,"c"', 'd'], ['x\ny', '', '']] });
  assert.deepEqual(parseCsv('﻿a,b'), { records: [['a', 'b']] });
  assert.ok('error' in parseCsv('a,"b"c\n'));
  assert.ok('error' in parseCsv('a\rb\n'));
  assert.ok('errors' in parsePnlCsv(''));
});
