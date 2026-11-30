// Ledger invariants + tenant isolation, enforced by Postgres itself (not app code).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { migrations } from '../src/index.ts';

const db = new PGlite({ extensions: { pgcrypto } });
for (const m of await migrations()) await db.exec(m.sql);

// Fixtures (synthetic): Alice & Bob share household H1; Bob has a private account. Mallory owns H2.
const ids = { alice: '00000000-0000-4000-8000-00000000000a', bob: '00000000-0000-4000-8000-00000000000b', mallory: '00000000-0000-4000-8000-00000000000c', h1: '10000000-0000-4000-8000-000000000001', h2: '10000000-0000-4000-8000-000000000002', cash: '20000000-0000-4000-8000-000000000001', food: '20000000-0000-4000-8000-000000000002', bobPrivate: '20000000-0000-4000-8000-000000000003', bobPrivate2: '20000000-0000-4000-8000-000000000006', mCash: '20000000-0000-4000-8000-000000000004', usd: '20000000-0000-4000-8000-000000000005' };
await db.exec(`
  insert into users(id) values ('${ids.alice}'),('${ids.bob}'),('${ids.mallory}');
  insert into households(id,name,kind) values ('${ids.h1}','Nhà A','family'),('${ids.h2}','Nhà M','personal');
  insert into memberships values ('${ids.h1}','${ids.alice}','owner',now()),('${ids.h1}','${ids.bob}','member',now()),('${ids.h2}','${ids.mallory}','owner',now());
  insert into accounts(id,household_id,name,type) values ('${ids.cash}','${ids.h1}','Tiền mặt','asset'),('${ids.food}','${ids.h1}','Ăn uống','expense'),('${ids.mCash}','${ids.h2}','Ví M','asset');
  insert into accounts(id,household_id,name,type,currency) values ('${ids.usd}','${ids.h1}','USD','asset','USD');
  insert into accounts(id,household_id,owner_user_id,visibility,name,type) values ('${ids.bobPrivate}','${ids.h1}','${ids.bob}','private','Ví riêng Bob','asset'),('${ids.bobPrivate2}','${ids.h1}','${ids.bob}','private','Tiết kiệm riêng Bob','asset');
`);

/** Run fn as the app role with app.user_id set, inside a transaction (like the API will). */
async function as<T>(user: string, fn: (tx: any) => Promise<T>): Promise<T> {
  return db.transaction(async tx => {
    await tx.exec(`set local role vioi_app; select set_config('app.user_id', '${user}', true);`);
    return fn(tx);
  });
}
let k = 0;
const key = () => `idem-key-${++k}-xxxx`;
async function post(tx: any, h: string, by: string, lines: [string, number, number][], opts: { key?: string; currency?: string; reverses?: string; visibility?: 'shared' | 'private'; memo?: string } = {}) {
  const r = await tx.query(`insert into journal_entries(household_id,created_by,occurred_on,idempotency_key,currency,reverses_entry_id,visibility,memo) values ($1,$2,'2026-11-30',$3,$4,$5,$6,$7) returning id`, [h, by, opts.key ?? key(), opts.currency ?? 'VND', opts.reverses ?? null, opts.visibility ?? 'shared', opts.memo ?? null]);
  const id = r.rows[0].id;
  // contract: all lines of an entry in one INSERT statement (validated per statement)
  if (lines.length) {
    const values = lines.map((_, i) => `($1,$2,$${i * 3 + 4},$3,$${i * 3 + 5},$${i * 3 + 6})`).join(',');
    await tx.query(`insert into journal_lines(entry_id,household_id,account_id,currency,debit,credit) values ${values}`, [id, h, opts.currency ?? 'VND', ...lines.flat()]);
  }
  return id as string;
}
const rejects = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: any) => { assert.match(String(e.message), re); return true; });

test('balanced entry posts', async () => {
  const id = await as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 65000, 0], [ids.cash, 0, 65000]]));
  assert.ok(id);
});
test('unbalanced entry rejected at commit', () => rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 65000, 0], [ids.cash, 0, 60000]])), /unbalanced/));
test('single-line and empty entries rejected', async () => {
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 1, 0]])), /unbalanced/);
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [])), /no lines/);
});
test('line cannot be both debit and credit, nor zero, nor negative', async () => {
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 5, 5], [ids.cash, 0, 0]])), /check constraint/);
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, -5, 0], [ids.cash, 0, -5]])), /check constraint/);
});
test('idempotency: replayed key rejected', async () => {
  await as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 1000, 0], [ids.cash, 0, 1000]], { key: 'replay-key-0001' }));
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 1000, 0], [ids.cash, 0, 1000]], { key: 'replay-key-0001' })), /duplicate key/);
});
test('history is immutable: no update/delete, even for owner and superuser', async () => {
  await rejects(db.exec(`update journal_entries set memo='x'`), /append-only/);
  await rejects(db.exec(`delete from journal_lines`), /append-only/);
});
test('lines cannot be appended to an existing entry later', async () => {
  const id = await as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 2000, 0], [ids.cash, 0, 2000]]));
  await rejects(as(ids.alice, tx => tx.query(`insert into journal_lines(entry_id,household_id,account_id,currency,debit) values ($1,$2,$3,'VND',1)`, [id, ids.h1, ids.food])), /same transaction|transaction that creates/);
});
test('reversal posts once; second reversal rejected', async () => {
  const id = await as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 3000, 0], [ids.cash, 0, 3000]]));
  await as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.cash, 3000, 0], [ids.food, 0, 3000]], { reverses: id }));
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.cash, 3000, 0], [ids.food, 0, 3000]], { reverses: id })), /duplicate key/);
});
test('currency mixing rejected', () => rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 100, 0], [ids.usd, 0, 100]])), /foreign key|mixes currencies/));

// ---- tenant isolation (IDOR) ----
test('cross-tenant read: Mallory sees nothing of H1', async () => {
  const r = await as(ids.mallory, async tx => ({
    h: (await tx.query(`select * from households where id=$1`, [ids.h1])).rows.length,
    a: (await tx.query(`select * from accounts where household_id=$1`, [ids.h1])).rows.length,
    e: (await tx.query(`select * from journal_entries where household_id=$1`, [ids.h1])).rows.length,
    l: (await tx.query(`select * from journal_lines where household_id=$1`, [ids.h1])).rows.length,
    m: (await tx.query(`select * from memberships where household_id=$1`, [ids.h1])).rows.length,
  }));
  assert.deepEqual(r, { h: 0, a: 0, e: 0, l: 0, m: 0 });
});
test('cross-tenant write: Mallory cannot post into H1 or use H1 accounts', async () => {
  await rejects(as(ids.mallory, tx => post(tx, ids.h1, ids.mallory, [[ids.food, 1, 0], [ids.cash, 0, 1]])), /row-level security/);
  await rejects(as(ids.mallory, tx => post(tx, ids.h2, ids.mallory, [[ids.food, 1, 0], [ids.mCash, 0, 1]])), /row-level security|foreign key/);
});
test('impersonation: cannot post with created_by = someone else', () => rejects(as(ids.bob, tx => post(tx, ids.h1, ids.alice, [[ids.food, 1, 0], [ids.cash, 0, 1]])), /row-level security/));
test('household private scope: Alice cannot see Bob private account or its lines', async () => {
  await as(ids.bob, tx => post(tx, ids.h1, ids.bob, [[ids.food, 50000, 0], [ids.bobPrivate, 0, 50000]], { visibility: 'private' }));
  const alice = await as(ids.alice, async tx => ({
    acct: (await tx.query(`select * from accounts where id=$1`, [ids.bobPrivate])).rows.length,
    lines: (await tx.query(`select * from journal_lines where account_id=$1`, [ids.bobPrivate])).rows.length,
  }));
  assert.deepEqual(alice, { acct: 0, lines: 0 });
  const bob = await as(ids.bob, async tx => (await tx.query(`select * from journal_lines where account_id=$1`, [ids.bobPrivate])).rows.length);
  assert.equal(bob, 1);
});
test('Alice cannot create a private account owned by Bob, nor post to Bob private account', async () => {
  await rejects(as(ids.alice, tx => tx.query(`insert into accounts(household_id,owner_user_id,visibility,name,type) values ($1,$2,'private','x','asset')`, [ids.h1, ids.bob])), /row-level security/);
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 1, 0], [ids.bobPrivate, 0, 1]])), /row-level security/);
});
test('no app.user_id set: fail closed (sees nothing, writes nothing)', async () => {
  const n = await db.transaction(async tx => { await tx.exec('set local role vioi_app'); return (await tx.query('select * from journal_entries')).rows.length; });
  assert.equal(n, 0);
});
test('app role cannot update or delete anything (grants)', async () => {
  await rejects(as(ids.alice, tx => tx.exec(`delete from accounts`)), /permission denied/);
  await rejects(as(ids.alice, tx => tx.exec(`insert into memberships values ('${ids.h2}','${ids.alice}','owner',now())`)), /permission denied/);
});

// ---- Codex review m0-1 regressions ----
const visible = (user: string, entry: string) => as(user, async tx => ({
  header: (await tx.query(`select memo from journal_entries where id=$1`, [entry])).rows.length,
  lines: (await tx.query(`select account_id from journal_lines where entry_id=$1 order by id`, [entry])).rows.map((r: any) => r.account_id),
}));

test('H1: wholly private posting: Bob sees all, Alice sees neither header nor lines', async () => {
  const id = await as(ids.bob, tx => post(tx, ids.h1, ids.bob, [[ids.bobPrivate2, 7000, 0], [ids.bobPrivate, 0, 7000]], { visibility: 'private', memo: 'Synthetic personal memo' }));
  assert.deepEqual(await visible(ids.bob, id), { header: 1, lines: [ids.bobPrivate2, ids.bobPrivate] });
  assert.deepEqual(await visible(ids.alice, id), { header: 0, lines: [] });
});
test('H1: mixed private posting: household sees only the shared-side line, never the header', async () => {
  const id = await as(ids.bob, tx => post(tx, ids.h1, ids.bob, [[ids.food, 9000, 0], [ids.bobPrivate, 0, 9000]], { visibility: 'private', memo: 'Synthetic memo' }));
  assert.deepEqual(await visible(ids.alice, id), { header: 0, lines: [ids.food] });
});
test('H1: an entry touching a private account must be private; a private entry must touch one', async () => {
  await rejects(as(ids.bob, tx => post(tx, ids.h1, ids.bob, [[ids.food, 1, 0], [ids.bobPrivate, 0, 1]])), /must be private/);
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 1, 0], [ids.cash, 0, 1]], { visibility: 'private' })), /must touch a private account/);
});

test('H2: reversal must exactly mirror the original per account; rejects leave the slot free', async () => {
  const id = await as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 3000, 0], [ids.cash, 0, 3000]]));
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.cash, 1, 0], [ids.food, 0, 1]], { reverses: id })), /exactly mirror/);       // wrong amount
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 3000, 0], [ids.cash, 0, 3000]], { reverses: id })), /exactly mirror/); // same direction
  const other = '20000000-0000-4000-8000-0000000000aa';
  await db.exec(`insert into accounts(id,household_id,name,type) values ('${other}','${ids.h1}','Khác','expense')`);
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.cash, 3000, 0], [other, 0, 3000]], { reverses: id })), /exactly mirror/);     // wrong account
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.usd, 3000, 0], [ids.usd, 0, 3000]], { reverses: id, currency: 'USD' })), /match currency|exactly mirror/);
  await as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.cash, 3000, 0], [ids.food, 0, 3000]], { reverses: id }));                         // valid one still possible
});
test('H2: self-link, cross-household and invisible targets are rejected', async () => {
  const selfId = '30000000-0000-4000-8000-000000000001';
  await rejects(as(ids.alice, async tx => {
    await tx.query(`insert into journal_entries(id,household_id,created_by,occurred_on,idempotency_key,reverses_entry_id) values ($1,$2,$3,'2026-11-30',$4,$1)`, [selfId, ids.h1, ids.alice, key()]);
  }), /check constraint|foreign key|not found/);
  const h1Entry = await as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 500, 0], [ids.cash, 0, 500]]));
  await rejects(as(ids.mallory, tx => post(tx, ids.h2, ids.mallory, [[ids.mCash, 500, 0], [ids.mCash, 0, 500]], { reverses: h1Entry })), /not found|foreign key/);
  const bobPriv = await as(ids.bob, tx => post(tx, ids.h1, ids.bob, [[ids.food, 800, 0], [ids.bobPrivate, 0, 800]], { visibility: 'private' }));
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.cash, 800, 0], [ids.food, 0, 800]], { reverses: bobPriv })), /not found/);
});

test('M: posting inside a savepoint works; rolling back the savepoint leaves nothing', async () => {
  const before = (await db.query(`select count(*)::int n from journal_entries`)).rows[0] as { n: number };
  await as(ids.alice, async tx => {
    await tx.exec('savepoint s1');
    await post(tx, ids.h1, ids.alice, [[ids.food, 100, 0], [ids.cash, 0, 100]]);
    await tx.exec('release savepoint s1');
    await tx.exec('savepoint s2');
    await post(tx, ids.h1, ids.alice, [[ids.food, 200, 0], [ids.cash, 0, 200]]);
    await tx.exec('rollback to savepoint s2');
  });
  const after = (await db.query(`select count(*)::int n from journal_entries`)).rows[0] as { n: number };
  assert.equal(after.n, before.n + 1);
});
test('M: created_txid cannot be forged by the client', async () => {
  const id = await as(ids.alice, async tx => {
    const r = await tx.query(`insert into journal_entries(household_id,created_by,occurred_on,idempotency_key,created_txid) values ($1,$2,'2026-11-30',$3,'1') returning id`, [ids.h1, ids.alice, key()]);
    const e = r.rows[0].id;
    await tx.query(`insert into journal_lines(entry_id,household_id,account_id,currency,debit,credit) values ($1,$2,$3,'VND',5,0),($1,$2,$4,'VND',0,5)`, [e, ids.h1, ids.food, ids.cash]);
    return e;
  });
  assert.ok(id);
});
test('M: amounts above Number.MAX_SAFE_INTEGER are rejected by the database', async () => {
  await rejects(as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 9007199254740992, 0], [ids.cash, 0, 9007199254740992]])), /money_minor|check constraint/);
  await as(ids.alice, tx => post(tx, ids.h1, ids.alice, [[ids.food, 9007199254740991, 0], [ids.cash, 0, 9007199254740991]]));
});
