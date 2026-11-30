// Admin tools (0006): the runtime role reaches support grants, form submissions and the business P&L only through
// role-checked SECURITY DEFINER functions, and every read of personal data and every write is audited without PII.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { migrations } from '../src/index.ts';

const db = new PGlite({ extensions: { pgcrypto } });
for (const m of await migrations()) await db.exec(m.sql);
test.after(() => db.close());

const rejects = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: any) => { assert.match(String(e.message), re); return true; });
const asApp = <T>(fn: (tx: any) => Promise<T>, user: string | null = null) => db.transaction(async tx => {
  await tx.exec('set local role vioi_app');
  if (user) await tx.query(`select set_config('app.user_id', $1, true)`, [user]);
  return fn(tx);
});
const rows = async <T = any>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;

// ---------- fixtures (synthetic) ----------
const hashOf = (t: string) => createHash('sha256').update(t).digest();
async function admin(email: string, role: string) {
  const token = randomBytes(32).toString('base64url');
  const [a] = await rows<{ id: string }>(`insert into admin_users(email, role, totp_secret) values ($1,$2,$3) returning id`, [email, role, randomBytes(20)]);
  await db.query(`insert into admin_sessions(admin_id, token_hash, expires_at) values ($1,$2, now() + interval '1 hour')`, [a!.id, hashOf(token)]);
  return { id: a!.id, hash: hashOf(token), token };
}
const owner = await admin('o@vioi.test', 'owner'), support = await admin('s@vioi.test', 'support');
const finance = await admin('f@vioi.test', 'finance'), editor = await admin('e@vioi.test', 'editor');

const user = async () => (await rows<{ id: string }>(`insert into users default values returning id`))[0]!.id;
const alice = await user(), bob = await user();
async function household(u: string, kind = 'personal', role = 'owner') {
  const [h] = await rows<{ id: string }>(`insert into households(name, kind) values ('Nhà thử', $1) returning id`, [kind]);
  await db.query(`insert into memberships(household_id, user_id, role) values ($1,$2,$3)`, [h!.id, u, role]);
  return h!.id;
}
const hAlice = await household(alice), hAlice2 = await household(alice, 'family', 'member');
const hBob = await household(bob);
async function entry(h: string, u: string, key: string, amount: number, memo: string) {
  await db.transaction(async tx => {
    const [cash] = (await tx.query<any>(`insert into accounts(household_id, name, type) values ($1,'Ví','asset') returning id`, [h])).rows;
    const [food] = (await tx.query<any>(`insert into accounts(household_id, name, type) values ($1,'Ăn','expense') returning id`, [h])).rows;
    const [e] = (await tx.query<any>(`insert into journal_entries(household_id, created_by, occurred_on, memo, idempotency_key) values ($1,$2,'2026-11-01',$3,$4) returning id`, [h, u, memo, key])).rows;
    await tx.query(`insert into journal_lines(entry_id, household_id, account_id, currency, debit, credit) values
      ($1,$2,$3,'VND',$5,0), ($1,$2,$4,'VND',0,$5)`, [e.id, h, food.id, cash.id, amount]);
  });
}
await entry(hAlice, alice, 'alice-key-1', 123_456, 'SECRET-MEMO');
await entry(hAlice, alice, 'alice-key-2', 777_000, 'SECRET-MEMO-2');
await entry(hBob, bob, 'bob-key-0001', 5, 'bob memo');

const auditSince = async (id: number) => rows<any>(`select * from audit_events where id > $1 order by id`, [id]);
const lastAudit = async () => Number((await rows<{ m: string }>(`select coalesce(max(id),0)::text m from audit_events`))[0]!.m);

// ---------- runtime role: no direct access ----------
test('runtime role has no direct access to the new tables, and the guard still passes', async () => {
  for (const t of ['support_grants', 'biz_pnl_lines']) {
    await rejects(asApp(tx => tx.query(`select * from ${t}`)), /permission denied/);
    await rejects(asApp(tx => tx.query(`delete from ${t}`)), /permission denied/);
    await rejects(asApp(tx => tx.query(`update ${t} set id = id`)), /permission denied/);
  }
  await rejects(asApp(tx => tx.query(`insert into support_grants(user_id, expires_at) values ($1, now() + interval '1 hour')`, [alice])), /permission denied/);
  assert.equal((await rows(`select public.runtime_role_violation('vioi_app') v`))[0].v, null);
  // the internal helper is not callable by the runtime role
  await rejects(asApp(tx => tx.query(`select admin_require($1, array['owner'])`, [owner.hash])), /permission denied/);
});

// ---------- role checks fail closed ----------
const sub = (tok: Buffer | null, kind: string | null = null, limit = 50, at: string | null = null, id: string | null = null) =>
  asApp(tx => tx.query('select * from admin_site_submissions_list($1,$2,$3,$4,$5)', [tok, kind, limit, at, id]));

test('role checks fail closed: unknown, missing, expired, revoked, disabled and wrong-role sessions are refused', async () => {
  await rejects(sub(hashOf('nope')), /not signed in/);
  await rejects(sub(null), /not signed in/);
  await rejects(sub(editor.hash), /forbidden/);
  await rejects(sub(finance.hash), /forbidden/);
  await rejects(asApp(tx => tx.query('select * from admin_pnl_report($1,$2,$3,$4,false)', [support.hash, '2026-01', '2026-02', 'cash'])), /forbidden/);
  await rejects(asApp(tx => tx.query('select * from admin_pnl_report($1,$2,$3,$4,false)', [editor.hash, '2026-01', '2026-02', 'cash'])), /forbidden/);
  await rejects(asApp(tx => tx.query('select admin_pnl_line_add($1,$2,$3,$4,$5,$6,$7)', [support.hash, '2026-01', 'revenue_other', 1, 'cash', 'actual', null])), /forbidden/);
  await rejects(asApp(tx => tx.query('select * from admin_pnl_import($1,$2,$3)', [editor.hash, 'a.csv', '[]'])), /forbidden/);
  await rejects(asApp(tx => tx.query('select * from admin_user_overview($1,$2)', [finance.hash, alice])), /forbidden/);
  await rejects(asApp(tx => tx.query('select admin_site_submission_delete($1,$2)', [finance.hash, alice])), /forbidden/);
  const x = await admin('x@vioi.test', 'support');
  await db.query(`update admin_sessions set expires_at = now() - interval '1 second' where token_hash = $1`, [x.hash]);
  await rejects(sub(x.hash), /not signed in/);
  const y = await admin('y@vioi.test', 'support');
  await db.query(`update admin_sessions set revoked_at = now() where token_hash = $1`, [y.hash]);
  await rejects(sub(y.hash), /not signed in/);
  const z = await admin('z@vioi.test', 'support');
  await db.query(`update admin_users set disabled_at = now() where id = $1`, [z.id]);
  await rejects(sub(z.hash), /not signed in/);
});

// ---------- site submissions ----------
test('submissions: owner and support list newest first with keyset paging, filter by kind, audit holds no PII', async () => {
  for (let i = 0; i < 5; i++) await db.query(`insert into site_submissions(kind,email,consent_version,created_at) values ('waitlist',$1,'v1', now() - ($2 || ' minutes')::interval)`, [`w${i}@example.test`, String(i)]);
  await db.query(`insert into site_submissions(kind,email,name,topic,message,consent_version) values ('contact','c@example.test','An','support','TOP-SECRET-MESSAGE','v1')`);
  const before = await lastAudit();
  const p1: any = await sub(support.hash, 'waitlist', 2);
  assert.deepEqual(p1.rows.map((r: any) => r.email), ['w0@example.test', 'w1@example.test']);
  const [at, id] = p1.rows[1].cursor.split('~');
  const p2: any = await sub(owner.hash, 'waitlist', 2, at, id);
  assert.deepEqual(p2.rows.map((r: any) => r.email), ['w2@example.test', 'w3@example.test']);
  const p3: any = await sub(owner.hash, 'waitlist', 2, p2.rows[1].cursor.split('~')[0], p2.rows[1].cursor.split('~')[1]);
  assert.deepEqual(p3.rows.map((r: any) => r.email), ['w4@example.test']);
  const all: any = await sub(owner.hash, null, 100);
  assert.equal(all.rows[0].kind, 'contact');
  await rejects(sub(owner.hash, 'newsletter'), /invalid kind/);
  await rejects(sub(owner.hash, null, 10, at, null), /invalid cursor/);
  const audit = await auditSince(before);
  assert.equal(audit.filter(a => a.action === 'admin.site_submissions_list').length, 4);
  assert.deepEqual(audit[0].meta, { kind: 'waitlist', limit: 2, count: 2, paged: false });
  assert.equal(audit[0].actor_admin_id, support.id);
  const dump = JSON.stringify(audit);
  assert.ok(!dump.includes('example.test') && !dump.includes('TOP-SECRET'));
});

test('submissions: hard delete is audited with the kind only; unknown id returns false and writes nothing', async () => {
  const [s] = await rows<{ id: string }>(`insert into site_submissions(kind,email,consent_version) values ('waitlist','erase@example.test','v1') returning id`);
  const before = await lastAudit();
  assert.equal(((await asApp(tx => tx.query('select admin_site_submission_delete($1,$2) d', [support.hash, s!.id]))) as any).rows[0].d, true);
  assert.equal((await rows(`select 1 from site_submissions where id = $1`, [s!.id])).length, 0);
  assert.equal(((await asApp(tx => tx.query('select admin_site_submission_delete($1,$2) d', [support.hash, s!.id]))) as any).rows[0].d, false);
  const audit = await auditSince(before);
  assert.equal(audit.length, 1);
  assert.deepEqual([audit[0].action, audit[0].target, audit[0].meta], ['admin.site_submission_delete', s!.id, { kind: 'waitlist' }]);
  assert.ok(!JSON.stringify(audit).includes('erase@'));
});

// ---------- support grants ----------
const grant = (u: string, minutes: number, note: string | null = null) => asApp(tx => tx.query('select me_support_grant_create($1,$2) id', [minutes, note]), u).then((r: any) => r.rows[0].id as string);
const overview = (tok: Buffer, u: string) => asApp(tx => tx.query('select * from admin_user_overview($1,$2)', [tok, u])).then((r: any) => r.rows as any[]);

test('grants: bounds, ownership, listing; anonymous callers refused', async () => {
  await rejects(asApp(tx => tx.query('select me_support_grant_create(14, null)'), alice), /invalid minutes/);
  await rejects(asApp(tx => tx.query('select me_support_grant_create(1441, null)'), alice), /invalid minutes/);
  await rejects(asApp(tx => tx.query('select me_support_grant_create(30, $1)', ['x'.repeat(201)]), alice), /note too long/);
  await rejects(asApp(tx => tx.query('select me_support_grant_create(30, null)')), /not signed in/);
  await rejects(asApp(tx => tx.query('select * from me_support_grants_list()')), /not signed in/);
  await rejects(asApp(tx => tx.query('select me_support_grant_revoke($1)', [alice])), /not signed in/);
  const g = await grant(bob, 15, '  hello  ');
  const mine: any = await asApp(tx => tx.query('select * from me_support_grants_list()'), bob);
  assert.equal(mine.rows.length, 1);
  assert.deepEqual([mine.rows[0].id, mine.rows[0].note, mine.rows[0].active], [g, 'hello', true]);
  assert.equal((await asApp(tx => tx.query('select * from me_support_grants_list()'), alice) as any).rows.length, 0);
  await asApp(tx => tx.query('select me_support_grant_revoke($1)', [g]), bob);
});

test('grants: a grant owned by another user cannot be revoked by someone else', async () => {
  const g = await grant(alice, 60);
  const r: any = await asApp(tx => tx.query('select me_support_grant_revoke($1) r', [g]), bob);
  assert.equal(r.rows[0].r, false);
  assert.equal((await rows(`select revoked_at from support_grants where id = $1`, [g]))[0].revoked_at, null);
  assert.equal(((await asApp(tx => tx.query('select me_support_grant_revoke($1) r', [g]), alice)) as any).rows[0].r, true);
  assert.equal(((await asApp(tx => tx.query('select me_support_grant_revoke($1) r', [g]), alice)) as any).rows[0].r, false);   // already revoked
});

test('grants: at most 5 active grants per user', async () => {
  const c = await user();
  for (let i = 0; i < 5; i++) await grant(c, 15);
  await rejects(grant(c, 15), /too many active grants/);
});

test('overview: no grant, expired grant and revoked grant all deny (and the denial is audited)', async () => {
  const before = await lastAudit();
  assert.equal((await overview(support.hash, alice)).length, 0);
  const expired = await grant(alice, 15);
  await db.query(`update support_grants set created_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' where id = $1`, [expired]);
  assert.equal((await overview(support.hash, alice)).length, 0);
  const revoked = await grant(alice, 60);
  await asApp(tx => tx.query('select me_support_grant_revoke($1)', [revoked]), alice);
  assert.equal((await overview(support.hash, alice)).length, 0);
  const denied = (await auditSince(before)).filter(a => a.action === 'admin.user_overview_denied');
  assert.equal(denied.length, 3);
  assert.deepEqual(denied[0].meta, { reason: 'no_grant' });
  // a grant from a different user does not open this user's data
  await grant(bob, 60);
  assert.equal((await overview(support.hash, alice)).length, 0);
  await db.query(`update support_grants set revoked_at = now() where user_id = $1`, [bob]);
});

test('overview: with a live grant returns only roles, kinds and counts (no amounts, memos or entries) and audits the grant id', async () => {
  const g = await grant(alice, 30);
  const before = await lastAudit();
  const [o] = await overview(owner.hash, alice);
  assert.equal(o.grant_id, g);
  assert.equal(Number(o.account_count), 4);
  assert.equal(Number(o.entry_count), 2);
  assert.equal(o.households.length, 2);
  assert.deepEqual(o.households.map((h: any) => [h.kind, h.role]).sort(), [['family', 'member'], ['personal', 'owner']]);
  assert.match(String(o.last_activity_on instanceof Date ? o.last_activity_on.toISOString() : o.last_activity_on), /^\d{4}-\d{2}-\d{2}/);
  const dump = JSON.stringify(o);
  for (const bad of ['123456', '777000', 'SECRET', 'Nhà thử', 'memo']) assert.ok(!dump.includes(bad), bad);
  assert.deepEqual(Object.keys(o).sort(), ['account_count', 'entry_count', 'grant_expires_at', 'grant_id', 'households', 'last_activity_on', 'user_id']);
  const audit = await auditSince(before);
  assert.equal(audit.length, 1);
  assert.deepEqual([audit[0].action, audit[0].target, audit[0].meta, audit[0].actor_admin_id], ['admin.user_overview', alice, { grant: g }, owner.id]);
  // Bob's household is not in Alice's view
  assert.ok(!JSON.stringify(o).includes(hBob));
  // revoking closes it immediately
  await asApp(tx => tx.query('select me_support_grant_revoke($1)', [g]), alice);
  assert.equal((await overview(owner.hash, alice)).length, 0);
});

test('overview: a user with no activity reports zero counts and a null date', async () => {
  const e = await user(); await grant(e, 15);
  const [o] = await overview(support.hash, e);
  assert.deepEqual([Number(o.account_count), Number(o.entry_count), o.last_activity_on, o.households], [0, 0, null, []]);
});

// ---------- business P&L ----------
const add = (tok: Buffer, period: string, category: string, amount: unknown, basis = 'accrual', kind = 'actual', note: string | null = null) =>
  asApp(tx => tx.query('select admin_pnl_line_add($1,$2,$3,$4,$5,$6,$7) id', [tok, period, category, amount, basis, kind, note]));
const imp = (tok: Buffer, name: string, list: unknown[]) => asApp(tx => tx.query('select * from admin_pnl_import($1,$2,$3)', [tok, name, JSON.stringify(list)])).then((r: any) => r.rows[0]);
const rep = (tok: Buffer, from: string, to: string, basis: string) => asApp(tx => tx.query('select * from admin_pnl_report($1,$2,$3,$4,false)', [tok, from, to, basis])).then((r: any) => r.rows as any[]);
const row = (ref: string, over: object = {}) => ({ period: '2026-01', category: 'revenue_subscription', amount: '1000', basis: 'cash', kind: 'actual', ref, note: '', ...over });
const count = async (where = 'true') => Number((await rows(`select count(*)::int n from biz_pnl_lines where ${where}`))[0].n);

test('pnl manual line: stored with source manual, audited, constraints enforced', async () => {
  const before = await lastAudit();
  await add(finance.hash, '2026-01', 'revenue_other', 1_500_000, 'accrual', 'actual', ' consulting ');
  const [l] = await rows(`select * from biz_pnl_lines where period='2026-01' and category='revenue_other'`);
  assert.deepEqual([l.source, l.source_ref, l.note, l.created_by, String(l.amount)], ['manual', null, 'consulting', finance.id, '1500000']);
  const audit = await auditSince(before);
  assert.deepEqual([audit[0].action, audit[0].meta], ['admin.pnl_line_add', { period: '2026-01', category: 'revenue_other', basis: 'accrual', kind: 'actual' }]);
  assert.ok(!JSON.stringify(audit).includes('consulting') && !JSON.stringify(audit).includes('1500000'));
  await rejects(add(finance.hash, '2026-13', 'revenue_other', 1), /check/);
  await rejects(add(finance.hash, '2026-1', 'revenue_other', 1), /check/);
  await rejects(add(finance.hash, '2026-01', 'revenue', 1), /check/);
  await rejects(add(finance.hash, '2026-01', 'revenue_other', -1), /check/);
  await rejects(add(finance.hash, '2026-01', 'revenue_other', '9007199254740992'), /check/);
  await rejects(add(finance.hash, '2026-01', 'revenue_other', 1, 'barter'), /check/);
  await rejects(add(finance.hash, '2026-01', 'revenue_other', 1, 'cash', 'plan'), /check/);
});

test('pnl import: inserts, skips duplicates on re-import, scoped by filename, audited', async () => {
  const list = [row('r1'), row('r2', { category: 'cost_people', amount: '400' })];
  const before = await lastAudit();
  assert.deepEqual(await imp(owner.hash, 'jan.csv', list), { inserted: 2, skipped: 0 });
  assert.deepEqual(await imp(owner.hash, 'jan.csv', list), { inserted: 0, skipped: 2 });
  assert.deepEqual(await imp(owner.hash, 'jan.csv', [...list, row('r3')]), { inserted: 1, skipped: 2 });
  assert.equal(await count(`source = 'csv:jan.csv'`), 3);
  assert.deepEqual(await imp(owner.hash, 'jan-b.csv', [row('r1')]), { inserted: 1, skipped: 0 });   // another file is another source
  const audit = (await auditSince(before)).filter(a => a.action === 'admin.pnl_import');
  assert.deepEqual(audit.map(a => a.meta), [{ rows: 2, inserted: 2, skipped: 0 }, { rows: 2, inserted: 0, skipped: 2 }, { rows: 3, inserted: 1, skipped: 2 }, { rows: 1, inserted: 1, skipped: 0 }]);
});

test('pnl import: a bad row rejects the whole file atomically, naming the row', async () => {
  const n0 = await count();
  const a0 = await lastAudit();
  const bad = [row('b1'), row('b2'), row('b3', { category: 'cost_misc' }), row('b4')];
  await rejects(imp(owner.hash, 'bad.csv', bad), /invalid row 3: category/);
  await rejects(imp(owner.hash, 'bad.csv', [row('c1'), row('c2', { amount: '-5' })]), /invalid row 2: amount/);
  await rejects(imp(owner.hash, 'bad.csv', [row('c1'), row('c2', { amount: '1.5' })]), /invalid row 2: amount/);
  await rejects(imp(owner.hash, 'bad.csv', [row('c1'), row('c2', { amount: '9007199254740992' })]), /invalid row 2: amount/);
  await rejects(imp(owner.hash, 'bad.csv', [row('c1'), row('c2', { period: '2026-00' })]), /invalid row 2: period/);
  await rejects(imp(owner.hash, 'bad.csv', [row('c1'), row('c2', { ref: '' })]), /invalid row 2: ref/);
  await rejects(imp(owner.hash, 'bad.csv', [row('c1'), row('c2', { basis: 'x' })]), /invalid row 2: basis/);
  await rejects(imp(owner.hash, 'bad.csv', [row('c1'), row('c2', { kind: 'x' })]), /invalid row 2: kind/);
  await rejects(imp(owner.hash, 'bad.csv', [row('c1'), 'oops']), /invalid row 2/);
  await rejects(imp(owner.hash, 'bad.csv', []), /1 to 2000/);
  await rejects(imp(owner.hash, 'bad.csv', Array.from({ length: 2001 }, (_, i) => row(`m${i}`))), /1 to 2000/);
  await rejects(imp(owner.hash, '../x.csv', [row('c1')]), /invalid filename/);
  assert.equal(await count(), n0);
  assert.equal(await lastAudit(), a0);   // a refused import audits nothing: nothing happened
});

test('pnl report: missing month/category/kind yields no row (null, never zero); explicit zero is a row', async () => {
  const f = await admin('f2@vioi.test', 'finance');
  await imp(f.hash, 'rep.csv', [
    row('p1', { period: '2027-03', category: 'revenue_subscription', amount: '700', basis: 'accrual' }),
    row('p2', { period: '2027-03', category: 'revenue_subscription', amount: '300', basis: 'accrual' }),
    row('p3', { period: '2027-03', category: 'cost_people', amount: '0', basis: 'accrual' }),
    row('p4', { period: '2027-03', category: 'cost_people', amount: '90', basis: 'accrual', kind: 'forecast' }),
    row('p5', { period: '2027-03', category: 'cost_other', amount: '5', basis: 'cash' }),
  ]);
  const r = await rep(f.hash, '2027-03', '2027-03', 'accrual');
  assert.deepEqual(r.map(x => [x.month, x.category, x.kind, x.total]), [
    ['2027-03', 'cost_people', 'actual', '0'], ['2027-03', 'cost_people', 'forecast', '90'], ['2027-03', 'revenue_subscription', 'actual', '1000']]);
  assert.deepEqual((await rep(f.hash, '2027-03', '2027-03', 'cash')).map(x => x.category), ['cost_other']);
  assert.deepEqual(await rep(f.hash, '2030-01', '2030-02', 'cash'), []);
  await rejects(rep(f.hash, '2027-04', '2027-03', 'cash'), /invalid range/);
  await rejects(rep(f.hash, '2027-3', '2027-03', 'cash'), /invalid range/);
  await rejects(rep(f.hash, '2027-03', '2027-03', 'both'), /invalid basis/);
});

test('pnl report: sums stay exact beyond 2^53 in total and audit holds no amounts', async () => {
  const f = await admin('f3@vioi.test', 'owner');
  const max = '9007199254740991';
  await imp(f.hash, 'big.csv', [row('q1', { period: '2028-01', amount: max }), row('q2', { period: '2028-01', amount: max })]);
  const before = await lastAudit();
  const r = await rep(f.hash, '2028-01', '2028-01', 'cash');
  assert.equal(r[0].total, (BigInt(max) * 2n).toString());
  assert.deepEqual((await auditSince(before))[0].meta, { from: '2028-01', to: '2028-01', basis: 'cash' });
});

test('guard: the runtime role is still safe after 0006', async () => {
  assert.equal((await rows(`select public.runtime_role_violation('vioi_app') v`))[0].v, null);
  const [{ n }] = await rows(`select count(*)::int n from runtime_grants where table_name in ('support_grants','biz_pnl_lines')`);
  assert.equal(n, 0);
});
