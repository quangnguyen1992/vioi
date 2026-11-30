// Regressions for Codex review m0-3 (docs/reviews/m0-codex-review-3.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { migrations } from '../src/index.ts';

const rejects = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: any) => { assert.match(String(e.message), re); return true; });

async function fresh(setup = '') {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create schema extensions; create extension pgcrypto with schema extensions; grant usage on schema extensions to public; -- platform pre-installs it (0002)
    create role migrator nosuperuser nobypassrls createrole;
    grant usage, create on schema public to migrator with grant option;
    ${setup}
    set role migrator;`);
  const migrate = async () => { for (const m of await migrations()) await db.exec(m.sql); await db.exec('reset role'); };
  return { db, migrate };
}

// ---------- HIGH: effective privileges outside the allowlist ----------
test('HIGH: TRUNCATE arriving through default privileges is refused by the migration', async () => {
  const { db, migrate } = await fresh(`create role vioi_app nologin;
    alter default privileges for role migrator in schema public grant truncate on tables to vioi_app;`);
  await rejects(migrate(), /unsafe runtime role vioi_app: holds a table privilege outside the runtime allowlist/);
  await db.close();
});
test('HIGH: UPDATE/DELETE granted to PUBLIC by default is refused (PUBLIC counts for every role)', async () => {
  const { db, migrate } = await fresh(`alter default privileges for role migrator in schema public grant delete on tables to public;`);
  await rejects(migrate(), /outside the runtime allowlist/);
  await db.close();
});
test('HIGH: a role that can SET ROLE (without INHERIT) to a CREATEROLE role is refused', async () => {
  const { db, migrate } = await fresh(`create role roler nologin createrole; create role vioi_app nologin;
    grant roler to vioi_app with inherit false, set true;`);
  await rejects(migrate(), /CREATEROLE/);
  await db.close();
});
test('HIGH: membership in a predefined pg_* role is refused', async () => {
  const { db, migrate } = await fresh(`create role vioi_app nologin; grant pg_read_all_data to vioi_app;`);
  await rejects(migrate(), /predefined pg_\* role/);
  await db.close();
});

test('HIGH: pool logins that own schema public, own the database or hold pg_* roles fail the session guard', async () => {
  const { db, migrate } = await fresh();
  await migrate();
  await db.exec(`
    create role pool_ok login in role vioi_app;
    create role pool_schema login in role vioi_app;
    create role pool_prog login in role vioi_app;
    grant pg_execute_server_program to pool_prog;
    create role pool_create login in role vioi_app;
    grant create on schema public to pool_create;`);
  // PGlite quirk: a failed transaction can leave the session user switched, so all setup happens first.
  await db.exec(`alter schema public owner to pool_schema;`);
  const guard = (login: string, extra = '') => db.transaction(async tx => { await tx.exec(`set local session authorization ${login}; ${extra} select assert_runtime_session();`); });
  await guard('pool_ok');
  await rejects(guard('pool_prog', 'set local role vioi_app;'), /predefined pg_\* role/);
  await rejects(guard('pool_create'), /can create objects in schema public/);
  await rejects(guard('pool_schema'), /owner of, schema public|predefined/);
  await db.close();
});

test('HIGH: the runtime role cannot TRUNCATE ledger tables, and the safe login can still post and is RLS bound', async () => {
  const { db, migrate } = await fresh();
  await migrate();
  const u = '00000000-0000-4000-8000-0000000000d1', v = '00000000-0000-4000-8000-0000000000d2';
  const h = '10000000-0000-4000-8000-0000000000d1', h2 = '10000000-0000-4000-8000-0000000000d2';
  const a1 = '20000000-0000-4000-8000-0000000000d1', a2 = '20000000-0000-4000-8000-0000000000d2';
  await db.exec(`
    insert into users(id) values ('${u}'),('${v}');
    insert into households(id,name) values ('${h}','Nhà D'),('${h2}','Nhà E');
    insert into memberships values ('${h}','${u}','owner',now()),('${h2}','${v}','owner',now());
    insert into accounts(id,household_id,name,type) values ('${a1}','${h}','Ví','asset'),('${a2}','${h}','Ăn','expense');
    create role pool login in role vioi_app;`);
  const as = <T>(user: string, fn: (tx: any) => Promise<T>) => db.transaction(async tx => {
    await tx.exec(`set local session authorization pool; select assert_runtime_session(); select set_config('app.user_id', '${user}', true);`);
    return fn(tx);
  });
  await as(u, async tx => {
    const e = (await tx.query(`insert into journal_entries(household_id,created_by,occurred_on,idempotency_key) values ($1,$2,'2026-11-30','m03-post-0001') returning id`, [h, u])).rows[0].id;
    await tx.query(`insert into journal_lines(entry_id,household_id,account_id,currency,debit,credit) values ($1,$2,$3,'VND',10,0),($1,$2,$4,'VND',0,10)`, [e, h, a2, a1]);
  });
  assert.equal(await as(v, async tx => (await tx.query('select * from journal_lines')).rows.length), 0);
  await rejects(as(u, tx => tx.query('truncate journal_lines')), /permission denied/);
  await db.close();
});

// ---------- MEDIUM: shared accounts have no owner ----------
const db = new PGlite({ extensions: { pgcrypto } });
for (const m of await migrations()) await db.exec(m.sql);
const al = '00000000-0000-4000-8000-0000000000e1', mal = '00000000-0000-4000-8000-0000000000e2';
const h1 = '10000000-0000-4000-8000-0000000000e1', h2 = '10000000-0000-4000-8000-0000000000e2';
await db.exec(`
  insert into users(id) values ('${al}'),('${mal}');
  insert into households(id,name) values ('${h1}','Nhà F'),('${h2}','Nhà G');
  insert into memberships values ('${h1}','${al}','owner',now()),('${h2}','${mal}','owner',now());`);
const as = <T>(user: string, fn: (tx: any) => Promise<T>) => db.transaction(async tx => {
  await tx.exec(`set local role vioi_app; select set_config('app.user_id', '${user}', true);`);
  return fn(tx);
});
test('MEDIUM: a shared account cannot reference an owner (no cross-tenant user reference)', async () => {
  await rejects(as(al, tx => tx.query(`insert into accounts(household_id,owner_user_id,visibility,name,type) values ($1,$2,'shared','Fixture','asset')`, [h1, mal])), /check constraint/);
  await as(al, tx => tx.query(`insert into accounts(household_id,visibility,name,type) values ($1,'shared','Chung','asset')`, [h1]));
  await as(al, tx => tx.query(`insert into accounts(household_id,owner_user_id,visibility,name,type) values ($1,$2,'private','Riêng','asset')`, [h1, al]));
});

// ---------- MEDIUM: validation is linear in the number of lines ----------
test('MEDIUM: a 4,000-line posting validates in bounded time (statement-level check)', async () => {
  const [x, y] = await as(al, async tx => (await tx.query(`insert into accounts(household_id,name,type) values ($1,'A','asset'),($1,'B','expense') returning id`, [h1])).rows.map((r: any) => r.id));
  const t0 = performance.now();
  await as(al, async tx => {
    const e = (await tx.query(`insert into journal_entries(household_id,created_by,occurred_on,idempotency_key) values ($1,$2,'2026-11-30','m03-bulk-0001') returning id`, [h1, al])).rows[0].id;
    await tx.query(`insert into journal_lines(entry_id,household_id,account_id,currency,debit,credit)
      select $1, $2, case when g % 2 = 0 then $3::uuid else $4::uuid end, 'VND', case when g % 2 = 0 then 1 else 0 end, case when g % 2 = 0 then 0 else 1 end
      from generate_series(1, 4000) g`, [e, h1, y, x]);
  });
  const ms = performance.now() - t0;
  assert.ok(ms < 2000, `4,000-line posting took ${ms.toFixed(0)} ms`);
});
test('MEDIUM: an unbalanced statement is rejected immediately, later balancing statements cannot rescue it', async () => {
  const [x, y] = await as(al, async tx => (await tx.query(`insert into accounts(household_id,name,type) values ($1,'C','asset'),($1,'D','expense') returning id`, [h1])).rows.map((r: any) => r.id));
  await rejects(as(al, async tx => {
    const e = (await tx.query(`insert into journal_entries(household_id,created_by,occurred_on,idempotency_key) values ($1,$2,'2026-11-30','m03-split-0001') returning id`, [h1, al])).rows[0].id;
    await tx.query(`insert into journal_lines(entry_id,household_id,account_id,currency,debit) values ($1,$2,$3,'VND',5)`, [e, h1, y]);
  }), /unbalanced/);
  void x;
});
