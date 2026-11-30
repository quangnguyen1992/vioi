// Public site forms (0005): the runtime role can only insert through site_submit and can never read back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { migrations } from '../src/index.ts';

const db = new PGlite({ extensions: { pgcrypto } });
for (const m of await migrations()) await db.exec(m.sql);
test.after(() => db.close());

const rejects = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: any) => { assert.match(String(e.message), re); return true; });
const asApp = <T>(fn: (tx: any) => Promise<T>) => db.transaction(async tx => { await tx.exec('set local role vioi_app'); return fn(tx); });
const submit = (args: unknown[]) => asApp(tx => tx.query('select site_submit($1,$2,$3,$4,$5,$6,$7,$8)', args));
const count = async (where = 'true') => (await db.query<{ n: number }>(`select count(*)::int n from site_submissions where ${where}`)).rows[0]!.n;
const wl = (email: string, over: Partial<Record<number, unknown>> = {}) => { const a: unknown[] = ['waitlist', email, null, null, null, 'vi', 'v1', true]; for (const [i, v] of Object.entries(over)) a[+i] = v; return a; };
const ct = (over: Partial<Record<number, unknown>> = {}) => { const a: unknown[] = ['contact', 'c@example.test', 'An', 'support', 'Xin chào', 'en', 'v1', true]; for (const [i, v] of Object.entries(over)) a[+i] = v; return a; };

test('runtime role cannot select, insert, update or delete the table directly', async () => {
  await submit(wl('seed@example.test'));
  await rejects(asApp(tx => tx.query('select * from site_submissions')), /permission denied/);
  await rejects(asApp(tx => tx.query(`insert into site_submissions(kind,email,consent_version) values ('waitlist','x@example.test','v1')`)), /permission denied/);
  await rejects(asApp(tx => tx.query('update site_submissions set email = email')), /permission denied/);
  await rejects(asApp(tx => tx.query('delete from site_submissions')), /permission denied/);
});

test('waitlist is idempotent per address (case/space-insensitive) and returns nothing either way', async () => {
  const a: any = await submit(wl('Dup@Example.test'));
  const b: any = await submit(wl('  dup@example.TEST '));
  assert.deepEqual(a.rows, b.rows);
  assert.equal(await count(`email = 'dup@example.test'`), 1);
  assert.equal(await count(`kind='waitlist' and email = 'dup@example.test' and email = lower(email)`), 1);
});

test('contact messages may repeat and store their fields; audit holds no address or message', async () => {
  await submit(ct()); await submit(ct());
  assert.equal(await count(`kind='contact' and email='c@example.test'`), 2);
  const [r] = (await db.query<any>(`select name, topic, message, locale, consent_version from site_submissions where kind='contact' limit 1`)).rows;
  assert.deepEqual(r, { name: 'An', topic: 'support', message: 'Xin chào', locale: 'en', consent_version: 'v1' });
  const audit = (await db.query<any>(`select action, target, meta from audit_events where action like 'site.%'`)).rows;
  assert.ok(audit.length >= 3);
  assert.ok(!JSON.stringify(audit).includes('example.test') && !JSON.stringify(audit).includes('Xin'));
});

test('duplicate waitlist signup writes no second audit event', async () => {
  const n = async () => (await db.query<any>(`select count(*)::int n from audit_events where action='site.waitlist'`)).rows[0].n;
  await submit(wl('audit@example.test')); const before = await n();
  await submit(wl('audit@example.test'));
  assert.equal(await n(), before);
});

test('kind, length, topic, locale and email checks', async () => {
  await rejects(submit(wl('k@example.test', { 0: 'newsletter' })), /invalid kind/);
  await rejects(submit(ct({ 4: 'x'.repeat(4001) })), /check/);
  await submit(ct({ 4: 'x'.repeat(4000), 1: 'max@example.test' }));
  await rejects(submit(ct({ 2: 'n'.repeat(121) })), /check/);
  await rejects(submit(ct({ 3: 'spam' })), /check/);
  await rejects(submit(ct({ 5: 'fr' })), /check/);
  await rejects(submit(wl('not-an-email')), /check/);
  await rejects(submit(wl('a@b.c' + 'x'.repeat(260) + '.test')), /check/);
  await rejects(submit(ct({ 2: null })), /check/);       // contact needs name, topic, message
  await rejects(submit(ct({ 4: '   ' })), /check/);
  await rejects(submit(wl('v@example.test', { 6: '' })), /check/);
});

test('waitlist ignores name/topic/message; consent is required', async () => {
  await submit(['waitlist', 'w2@example.test', 'Name', 'press', 'msg', 'vi', 'v1', true]);
  const [r] = (await db.query<any>(`select name, topic, message from site_submissions where email='w2@example.test'`)).rows;
  assert.deepEqual(r, { name: null, topic: null, message: null });
  const before = await count();
  await rejects(submit(wl('nc@example.test', { 7: false })), /consent required/);
  await rejects(submit(wl('nc@example.test', { 7: null })), /consent required/);
  assert.equal(await count(), before);
});
