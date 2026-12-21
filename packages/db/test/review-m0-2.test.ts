// Regressions for Codex review m0-2 (docs/reviews/m0-codex-review-2.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { migrations } from '../src/index.ts';

const MAX = 9007199254740991n;
const rejects = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: any) => { assert.match(String(e.message), re); return true; });

/** Fresh database; `setup` runs as the superuser first; the migration runs as a non-superuser migrator. */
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

// ---------- H1: runtime role is checked, fail closed ----------
for (const [name, setup] of [
  ['BYPASSRLS', 'create role vioi_app nologin bypassrls;'],
  ['superuser', 'create role vioi_app nologin superuser;'],
  ['member of a BYPASSRLS role', 'create role escape bypassrls; create role vioi_app nologin; grant escape to vioi_app;'],
  ['member of the migration owner', 'create role vioi_app nologin; grant migrator to vioi_app;'],
  ['CREATEROLE', 'create role vioi_app nologin createrole;'],
] as const) {
  test(`H1: migration refuses a pre-existing vioi_app that is ${name}`, async () => {
    const { db, migrate } = await fresh(setup);
    await rejects(migrate(), /unsafe runtime role vioi_app/);
    await db.close();
  });
}

test('H1: a safe pre-existing vioi_app is accepted', async () => {
  const { db, migrate } = await fresh('create role vioi_app nologin;');
  await migrate();
  await db.close();
});

test('H1: pool principals: safe login passes and RLS binds it; escalation paths fail closed', async () => {
  const { db, migrate } = await fresh();
  await migrate();
  const u = '00000000-0000-4000-8000-0000000000b1', v = '00000000-0000-4000-8000-0000000000b2';
  const h = '10000000-0000-4000-8000-0000000000b1', h2 = '10000000-0000-4000-8000-0000000000b2';
  await db.exec(`
    insert into users(id) values ('${u}'),('${v}');
    insert into households(id,name) values ('${h}','Nhà U'),('${h2}','Nhà V');
    insert into memberships values ('${h}','${u}','owner',now()),('${h2}','${v}','owner',now());
    insert into accounts(household_id,name,type) values ('${h}','Ví U','asset'),('${h2}','Ví V','asset');
    create role vioi_api login in role vioi_app;
    create role vioi_api_owner login in role vioi_app, migrator;
    create role vioi_api_stranger login;`);

  const guard = (setup: string) => db.transaction(async tx => { await tx.exec(`${setup}; select assert_runtime_session();`); });
  // the superuser that runs this test, acting as vioi_app, could RESET ROLE: refused
  await rejects(guard('set local role vioi_app'), /unsafe database session.*superuser/);

  // the intended pool login: guard passes, and RLS applies to it directly (no SET ROLE needed)
  const seen = await db.transaction(async tx => {
    await tx.exec(`set local session authorization vioi_api; select assert_runtime_session(); select set_config('app.user_id', '${u}', true);`);
    return (await tx.query<{ household_id: string }>('select household_id from accounts')).rows.map(r => r.household_id);
  });
  assert.deepEqual(seen, [h]);
  await rejects(db.transaction(async tx => {
    await tx.exec(`set local session authorization vioi_api; select set_config('app.user_id', '${u}', true);`);
    await tx.query(`insert into accounts(household_id,name,type) values ('${h2}','x','asset')`);
  }), /row-level security/);

  // a pool login that can become the table owner, a login outside vioi_app, and a superuser are refused
  // PGlite quirk: a failed transaction can leave the session user switched, so failure cases run last.
  await rejects(guard('set local session authorization vioi_api_owner'), /unsafe database session.*owner/);
  await rejects(guard('set local session authorization vioi_api_stranger'), /not a member of vioi_app|permission denied for function assert_runtime_session/);
  await db.close();
});

// ---------- MEDIUM: revoke only this migration's functions ----------
test('migration leaves unrelated functions in schema public executable by PUBLIC', async () => {
  const { db, migrate } = await fresh();
  await db.exec(`create function public.synthetic_unrelated() returns int language sql as 'select 1'`);
  await migrate();
  const r = (await db.query<{ unrelated: boolean; helper: boolean }>(`select
    has_function_privilege('public', 'public.synthetic_unrelated()', 'execute') unrelated,
    has_function_privilege('public', 'public.is_member(uuid)', 'execute') helper`)).rows[0];
  assert.deepEqual(r, { unrelated: true, helper: false });
  await db.close();
});

// ---------- H2 + MEDIUM aggregate: ledger invariants ----------
const db = new PGlite({ extensions: { pgcrypto } });
for (const m of await migrations()) await db.exec(m.sql);
const al = '00000000-0000-4000-8000-0000000000c1', h1 = '10000000-0000-4000-8000-0000000000c1';
const cash = '20000000-0000-4000-8000-0000000000c1', food = '20000000-0000-4000-8000-0000000000c2', bank = '20000000-0000-4000-8000-0000000000c3';
await db.exec(`
  insert into users(id) values ('${al}');
  insert into households(id,name) values ('${h1}','Nhà C');
  insert into memberships values ('${h1}','${al}','owner',now());
  insert into accounts(id,household_id,name,type) values ('${cash}','${h1}','Tiền mặt','asset'),('${food}','${h1}','Ăn uống','expense'),('${bank}','${h1}','Ngân hàng','asset');`);
let k = 0;
const as = <T>(fn: (tx: any) => Promise<T>) => db.transaction(async tx => {
  await tx.exec(`set local role vioi_app; select set_config('app.user_id', '${al}', true);`);
  return fn(tx);
});
async function header(tx: any, reverses: string | null = null) {
  return (await tx.query(`insert into journal_entries(household_id,created_by,occurred_on,idempotency_key,reverses_entry_id) values ($1,$2,'2026-11-30',$3,$4) returning id`, [h1, al, `m02-key-${++k}-xxxx`, reverses])).rows[0].id as string;
}
/** One INSERT statement for all lines (row triggers then fire together at statement end in IMMEDIATE mode). */
async function lines(tx: any, entry: string, ls: [string, bigint | number, bigint | number][]) {
  const values = ls.map((_, i) => `($1,$2,$${i * 3 + 3},'VND',$${i * 3 + 4},$${i * 3 + 5})`).join(',');
  await tx.query(`insert into journal_lines(entry_id,household_id,account_id,currency,debit,credit) values ${values}`, [entry, h1, ...ls.flatMap(([a, d, c]) => [a, String(d), String(c)])]);
}
async function post(ls: [string, number, number][], reverses: string | null = null) {
  return as(async tx => { const e = await header(tx, reverses); await lines(tx, e, ls); return e; });
}

test('H2: reversal may split the same gross legs differently', async () => {
  const o = await post([[food, 3000, 0], [cash, 0, 3000]]);
  await post([[cash, 1000, 0], [cash, 2000, 0], [food, 0, 2500], [food, 0, 500]], o);
});
test('H2: reversal with equal net but different gross legs is rejected, and the slot stays free', async () => {
  const o = await post([[food, 3000, 0], [cash, 0, 3000]]);
  await rejects(post([[cash, 3500, 0], [food, 0, 3000], [cash, 0, 500]], o), /does not exactly mirror/);
  await post([[cash, 3000, 0], [food, 0, 3000]], o);
});
test('H2: final reversal state is re-checked after early (IMMEDIATE) constraint evaluation', async () => {
  const o = await post([[food, 3000, 0], [cash, 0, 3000]]);
  await rejects(as(async tx => {
    const r = await header(tx, o);
    await lines(tx, r, [[cash, 3000, 0], [food, 0, 3000]]);
    await tx.exec('set constraints all immediate');          // exact at this point
    await lines(tx, r, [[bank, 700, 0], [cash, 0, 700]]);     // balanced pair added afterwards
  }), /does not exactly mirror/);
});
test('H2: adding lines to a same-transaction target after its reversal is re-checked', async () => {
  await rejects(as(async tx => {
    const o = await header(tx);
    await lines(tx, o, [[food, 3000, 0], [cash, 0, 3000]]);
    const r = await header(tx, o);
    await lines(tx, r, [[cash, 3000, 0], [food, 0, 3000]]);
    await tx.exec('set constraints all immediate');
    await lines(tx, o, [[food, 100, 0], [bank, 0, 100]]);
  }), /does not exactly mirror/);
});

test('aggregate limit matches finance-core: total at MAX_SAFE_INTEGER posts, one above is rejected', async () => {
  await as(async tx => { const e = await header(tx); await lines(tx, e, [[food, MAX - 1n, 0], [food, 1, 0], [cash, 0, MAX - 1n], [cash, 0, 1]]); });
  await rejects(as(async tx => { const e = await header(tx); await lines(tx, e, [[food, MAX, 0], [food, 1, 0], [cash, 0, MAX], [cash, 0, 1]]); }), /exceeds the supported maximum/);
});
