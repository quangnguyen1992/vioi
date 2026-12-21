// Shared rate limits (0008): counting, window reset, key hashing, no direct table access for the runtime role.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { migrations } from '../src/index.ts';

const db = new PGlite({ extensions: { pgcrypto } });
for (const m of await migrations()) await db.exec(m.sql);
test.after(() => db.close());

const rejects = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: any) => { assert.match(String(e.message), re); return true; });
const asApp = <T>(fn: (tx: any) => Promise<T>) => db.transaction(async tx => { await tx.exec('set local role vioi_app'); return fn(tx); });
const hit = async (bucket: string, key: string, limit: number, win = 60) =>
  ((await asApp(tx => tx.query('select rate_limit_hit($1,$2,$3,$4) w', [bucket, key, limit, win]))) as any).rows[0].w as number;
const owner = async (sql: string, p: unknown[] = []) => { await db.exec('reset role'); return (await db.query<any>(sql, p)).rows; };

test('allows up to the limit, then returns seconds until the window ends', async () => {
  for (let i = 0; i < 3; i++) assert.equal(await hit('t.count', 'k', 3, 3600), 0);
  const w = await hit('t.count', 'k', 3, 3600);
  assert.ok(w >= 1 && w <= 3600, `retry-after ${w}`);
  assert.ok(await hit('t.count', 'k', 3, 3600) >= 1, 'stays blocked');
});

test('buckets and keys are independent', async () => {
  for (let i = 0; i < 2; i++) await hit('t.ind.a', 'x', 2);
  assert.ok(await hit('t.ind.a', 'x', 2) > 0);
  assert.equal(await hit('t.ind.a', 'y', 2), 0);   // other key
  assert.equal(await hit('t.ind.b', 'x', 2), 0);   // other bucket
});

test('a new window starts a fresh count; expired windows are cleaned up', async () => {
  for (let i = 0; i < 2; i++) await hit('t.win', 'k', 2);
  assert.ok(await hit('t.win', 'k', 2) > 0);
  // age the row into the past (owner), as if the window had ended
  await owner(`update rate_limits set window_start = window_start - interval '2 hours', window_end = window_end - interval '2 hours' where bucket = 't.win'`);
  assert.equal(await hit('t.win', 'k', 2), 0);
  assert.equal((await owner(`select count(*)::int n from rate_limits where bucket = 't.win'`))[0].n, 1, 'old window deleted');
});

test('stores only sha256(key), never the raw IP or address', async () => {
  await hit('t.hash', '203.0.113.7', 5); await hit('t.hash', 'alice@example.test', 5);
  const rows = await owner(`select encode(key_hash,'hex') h from rate_limits where bucket = 't.hash'`);
  const want = ['203.0.113.7', 'alice@example.test'].map(v => createHash('sha256').update(v).digest('hex')).sort();
  assert.deepEqual(rows.map((r: any) => r.h).sort(), want);
  const all = JSON.stringify(await owner(`select * from rate_limits`));
  assert.ok(!all.includes('203.0.113.7') && !all.includes('alice@example.test'));
});

test('runtime role cannot touch the table directly; function is not callable by public', async () => {
  await hit('t.priv', 'k', 5);
  await rejects(asApp(tx => tx.query('select * from rate_limits')), /permission denied/);
  await rejects(asApp(tx => tx.query(`insert into rate_limits(bucket,key_hash,window_start,window_end,hits) values ('a',sha256('x'::bytea),now(),now(),1)`)), /permission denied/);
  await rejects(asApp(tx => tx.query('update rate_limits set hits = 0')), /permission denied/);
  await rejects(asApp(tx => tx.query('delete from rate_limits')), /permission denied/);
  assert.equal((await owner(`select relrowsecurity r from pg_class where relname = 'rate_limits'`))[0].r, true);
  const acl = await owner(`select has_function_privilege('public','rate_limit_hit(text,text,int,int)','execute') p, has_function_privilege('vioi_app','rate_limit_hit(text,text,int,int)','execute') a`);
  assert.deepEqual(acl[0], { p: false, a: true });
  assert.equal((await owner(`select public.runtime_role_violation('vioi_app') v`))[0].v, null);
});

test('rejects invalid arguments', async () => {
  await rejects(hit('Bad Bucket!', 'k', 1), /invalid bucket/);
  await rejects(hit('t.arg', '', 1), /invalid key/);
  await rejects(hit('t.arg', 'k', 0), /invalid limit/);
  await rejects(hit('t.arg', 'k', 1, 0), /invalid window/);
  await rejects(hit('t.arg', 'k', 1, 86401), /invalid window/);
});
