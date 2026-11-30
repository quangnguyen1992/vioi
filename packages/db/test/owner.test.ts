// Codex m0-1 H3: the migration must work under a least-privilege (non-superuser, no BYPASSRLS) owner,
// and helper functions must have locked-down ACLs and search_path.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { migrations } from '../src/index.ts';

const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`
  create schema extensions; create extension pgcrypto with schema extensions; grant usage on schema extensions to public; -- platform pre-installs it (0002)
  create role migrator nosuperuser nobypassrls createrole;
  grant usage, create on schema public to migrator with grant option;
  set role migrator;
`);
for (const m of await migrations()) await db.exec(m.sql);
await db.exec('reset role');

const u = '00000000-0000-4000-8000-0000000000a1', other = '00000000-0000-4000-8000-0000000000a2';
const h = '10000000-0000-4000-8000-0000000000a1', h2 = '10000000-0000-4000-8000-0000000000a2';
const cash = '20000000-0000-4000-8000-0000000000a1', food = '20000000-0000-4000-8000-0000000000a2';
await db.exec(`
  insert into users(id) values ('${u}'),('${other}');
  insert into households(id,name) values ('${h}','Nhà U'),('${h2}','Nhà khác');
  insert into memberships values ('${h}','${u}','owner',now()),('${h2}','${other}','owner',now());
  insert into accounts(id,household_id,name,type) values ('${cash}','${h}','Tiền mặt','asset'),('${food}','${h}','Ăn uống','expense');
`);
const as = <T>(user: string, fn: (tx: any) => Promise<T>) => db.transaction(async tx => {
  await tx.exec(`set local role vioi_app; select set_config('app.user_id', '${user}', true);`);
  return fn(tx);
});

test('authorized reads work with a non-superuser owner', async () => {
  const r = await as(u, async tx => ({
    h: (await tx.query('select id from households')).rows.length,
    m: (await tx.query('select * from memberships')).rows.length,
    a: (await tx.query('select id from accounts')).rows.length,
  }));
  assert.deepEqual(r, { h: 1, m: 1, a: 2 });
});
test('authorized write and denied cross-tenant read with a non-superuser owner', async () => {
  await as(u, async tx => {
    const e = (await tx.query(`insert into journal_entries(household_id,created_by,occurred_on,idempotency_key) values ($1,$2,'2026-11-30','owner-test-0001') returning id`, [h, u])).rows[0].id;
    await tx.query(`insert into journal_lines(entry_id,household_id,account_id,currency,debit,credit) values ($1,$2,$3,'VND',10,0),($1,$2,$4,'VND',0,10)`, [e, h, food, cash]);
  });
  const seen = await as(other, async tx => (await tx.query('select * from journal_entries')).rows.length + (await tx.query('select * from accounts')).rows.length);
  assert.equal(seen, 0);
});
test('helpers: owned by the migrator, no PUBLIC execute, pinned search_path', async () => {
  const rows = (await db.query(`
    select p.proname, pg_get_userbyid(p.proowner) owner, coalesce(array_to_string(p.proacl, ','), '') acl, array_to_string(p.proconfig, ',') cfg
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' order by 1`)).rows as any[];
  assert.ok(rows.length >= 3);
  for (const r of rows) {
    assert.equal(r.owner, 'migrator', r.proname);
    assert.ok(!/(^|,)=X/.test(r.acl), `${r.proname} executable by PUBLIC: ${r.acl}`);
    assert.equal(r.cfg, 'search_path=pg_catalog, pg_temp', r.proname);
  }
  for (const f of ['app_user_id', 'is_member', 'can_write']) assert.match(rows.find(r => r.proname === f).acl, /vioi_app=X/);
});
test('runtime role owns nothing and cannot bypass RLS', async () => {
  const role = (await db.query(`select rolsuper, rolbypassrls from pg_roles where rolname = 'vioi_app'`)).rows[0] as any;
  assert.deepEqual(role, { rolsuper: false, rolbypassrls: false });
  const owned = (await db.query(`select count(*)::int n from pg_class c join pg_roles r on r.oid = c.relowner where r.rolname = 'vioi_app'`)).rows[0] as any;
  assert.equal(owned.n, 0);
});
