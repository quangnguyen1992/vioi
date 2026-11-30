// M6 (0007): consents, export and account deletion. Synthetic fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { migrations } from '../src/index.ts';

const db = new PGlite({ extensions: { pgcrypto } });
for (const m of await migrations()) await db.exec(m.sql);
test.after(() => db.close());

const rejects = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: any) => { assert.match(String(e.message) + ' ' + String(e.code), re); return true; });
const asApp = (fn: (tx: any) => Promise<any>, user: string | null = null): Promise<any> => db.transaction(async tx => {
  await tx.exec('set local role vioi_app');
  if (user) await tx.query(`select set_config('app.user_id', $1, true)`, [user]);
  return fn(tx);
});
const rows = async <T = any>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const count = async (sql: string, params: unknown[] = []) => Number((await rows<{ n: string }>(`select count(*)::text n from ${sql}`, params))[0]!.n);

let seq = 0;
async function user(email: string, name?: string, sessionAgeMin = 1) {
  const [u] = await rows<{ id: string }>(`insert into users(display_name) values ($1) returning id`, [name ?? null]);
  await db.query(`insert into identities(user_id, provider, subject) values ($1,'email',$2)`, [u!.id, email]);
  const tok = createHash('sha256').update(randomBytes(16)).digest();
  const [s] = await rows<{ id: string }>(`insert into sessions(user_id, token_hash, expires_at, created_at) values ($1,$2, now() + interval '1 day', now() - make_interval(mins => $3::int)) returning id`, [u!.id, tok, sessionAgeMin]);
  return { id: u!.id, session: s!.id, tok, email };
}
async function household(kind: string, members: [string, string][]) {
  const [h] = await rows<{ id: string }>(`insert into households(name, kind) values ($1,$2) returning id`, [`Nhà ${++seq}`, kind]);
  for (const [u, role] of members) await db.query(`insert into memberships(household_id, user_id, role) values ($1,$2,$3)`, [h!.id, u, role]);
  return h!.id;
}
async function account(h: string, name: string, type: string, priv?: string) {
  const [a] = await rows<{ id: string }>(`insert into accounts(household_id, name, type, visibility, owner_user_id) values ($1,$2,$3,$4,$5) returning id`,
    [h, name, type, priv ? 'private' : 'shared', priv ?? null]);
  return a!.id;
}
async function entry(h: string, by: string, debit: string, credit: string, amount: number, memo: string, priv = false) {
  const [e] = await rows<{ id: string }>(`insert into journal_entries(household_id, created_by, occurred_on, memo, idempotency_key, visibility) values ($1,$2,'2026-11-01',$3,$4,$5) returning id`,
    [h, by, memo, `k-${++seq}-${randomBytes(4).toString('hex')}`, priv ? 'private' : 'shared']);
  await db.query(`insert into journal_lines(entry_id, household_id, account_id, currency, debit, credit) values ($1,$2,$3,'VND',$5,0),($1,$2,$4,'VND',0,$5)`, [e!.id, h, debit, credit, amount]);
  return e!.id;
}
// one transaction so the deferred "entry has lines" constraint passes
async function entryTx(h: string, by: string, debit: string, credit: string, amount: number, memo: string, priv = false) {
  let id = '';
  await db.transaction(async tx => {
    const [e] = (await tx.query<any>(`insert into journal_entries(household_id, created_by, occurred_on, memo, idempotency_key, visibility) values ($1,$2,'2026-11-01',$3,$4,$5) returning id`,
      [h, by, memo, `k-${++seq}-${randomBytes(4).toString('hex')}`, priv ? 'private' : 'shared'])).rows;
    await tx.query(`insert into journal_lines(entry_id, household_id, account_id, currency, debit, credit) values ($1,$2,$3,'VND',$5,0),($1,$2,$4,'VND',0,$5)`, [e.id, h, debit, credit, amount]);
    id = e.id;
  });
  return id;
}

// ---------- consents ----------
test('consents: defaults, recording, history, opt-in marketing, no withdrawal of terms', async () => {
  const a = await user('consent-a@example.test'), b = await user('consent-b@example.test');
  let r = (await asApp(tx => tx.query('select * from me_consents()'), a.id)).rows;
  assert.deepEqual(r.map((x: any) => [x.kind, x.granted, x.recorded]), [['terms', false, false], ['privacy', false, false], ['marketing_email', false, false]]);
  await asApp(tx => tx.query(`select me_consent_record('terms','2026-11-30',true,'web')`), a.id);
  await asApp(tx => tx.query(`select me_consent_record('marketing_email','v1',true,'app')`), a.id);
  await asApp(tx => tx.query(`select me_consent_record('marketing_email','v1',true,'app')`), a.id);   // identical repeat: ignored
  assert.equal(await count(`consent_events where user_id = $1`, [a.id]), 2);
  await asApp(tx => tx.query(`select me_consent_record('marketing_email','v1',false,'web')`), a.id);
  r = (await asApp(tx => tx.query('select * from me_consents()'), a.id)).rows;
  assert.deepEqual(r.map((x: any) => [x.kind, x.version, x.granted, x.source]), [['terms', '2026-11-30', true, 'web'], ['privacy', null, false, null], ['marketing_email', 'v1', false, 'web']]);
  // another user sees only their own state
  r = (await asApp(tx => tx.query('select * from me_consents()'), b.id)).rows;
  assert.ok(r.every((x: any) => !x.recorded));
  await rejects(asApp(tx => tx.query(`select me_consent_record('terms','v1',false,'web')`), a.id), /cannot be withdrawn/);
  await rejects(asApp(tx => tx.query(`select me_consent_record('newsletter','v1',true,'web')`), a.id), /invalid consent/);
  await rejects(asApp(tx => tx.query(`select me_consent_record('terms','bad version!',true,'web')`), a.id), /invalid version/);
  await rejects(asApp(tx => tx.query(`select me_consent_record('terms','v1',true,'desktop')`), a.id), /invalid consent/);
  await rejects(asApp(tx => tx.query(`select me_consent_record('terms','v1',true,'web')`)), /not signed in/);
  await rejects(asApp(tx => tx.query(`select * from me_consents()`)), /not signed in/);
  const audit = JSON.stringify(await rows(`select * from audit_events where action = 'consent.record'`));
  assert.ok(!audit.includes('example.test'));
});

test('runtime role has no access to the new tables', async () => {
  for (const t of ['consent_events', 'erasure_scope']) {
    await rejects(asApp(tx => tx.query(`select * from ${t}`)), /permission denied/);
    await rejects(asApp(tx => tx.query(`insert into ${t} default values`)), /permission denied/);
  }
  assert.equal((await rows(`select public.runtime_role_violation('vioi_app') v`))[0].v, null);
  assert.equal(await count(`runtime_grants where table_name in ('consent_events','erasure_scope')`), 0);
});

test('the erasure bypass cannot be switched on by the runtime role', async () => {
  const a = await user('bypass@example.test');
  const h = await household('personal', [[a.id, 'owner']]);
  const cash = await account(h, 'Ví', 'asset'), food = await account(h, 'Ăn', 'expense');
  await entryTx(h, a.id, food, cash, 10, 'm');
  await rejects(asApp(tx => tx.query(`insert into erasure_scope default values`), a.id), /permission denied/);
  await rejects(asApp(async tx => { await tx.query(`select set_config('vioi.erasure','on',true)`); await tx.query('delete from journal_lines'); }, a.id), /permission denied|append-only/);
  await rejects(db.query(`update journal_entries set memo = 'x'`), /append-only/);     // even the owner is blocked outside an erasure
  await rejects(db.query(`delete from journal_lines`), /append-only/);
  await rejects(db.query(`delete from audit_events`), /append-only/);
});

// ---------- export ----------
const fixtures = async (tag = '') => {
  const alice = await user(`alice-x${tag}@example.test`, 'Alice'), bob = await user(`bob-x${tag}@example.test`, 'Bob');
  const hA = await household('personal', [[alice.id, 'owner']]), hB = await household('personal', [[bob.id, 'owner']]);
  const hS = await household('family', [[alice.id, 'owner'], [bob.id, 'member']]);
  const cashA = await account(hA, 'Ví Alice', 'asset'), foodA = await account(hA, 'Ăn Alice', 'expense');
  await entryTx(hA, alice.id, foodA, cashA, 111, 'ALICE-MEMO');
  const cashB = await account(hB, 'Ví Bob', 'asset'), foodB = await account(hB, 'Ăn Bob', 'expense');
  await entryTx(hB, bob.id, foodB, cashB, 222, 'BOB-SECRET-MEMO');
  const cashS = await account(hS, 'Ví chung', 'asset'), foodS = await account(hS, 'Ăn chung', 'expense');
  await entryTx(hS, bob.id, foodS, cashS, 333, 'SHARED-BY-BOB');
  const privB = await account(hS, 'BOB-PRIVATE-ACCOUNT', 'asset', bob.id);
  await entryTx(hS, bob.id, foodS, privB, 444, 'BOB-PRIVATE-MEMO', true);     // mixed: shared expense side, private asset side
  const privB2 = await account(hS, 'BOB-PRIVATE-2', 'asset', bob.id), privB3 = await account(hS, 'BOB-PRIVATE-3', 'expense', bob.id);
  await entryTx(hS, bob.id, privB3, privB2, 55, 'BOB-WHOLLY-PRIVATE', true);
  await db.query(`insert into assets(household_id, visibility, owner_user_id, name, kind, created_by) values ($1,'private',$2,'BOB-ASSET','gold',$2)`, [hS, bob.id]);
  await db.query(`insert into assets(household_id, name, kind, created_by) values ($1,'Nhà chung','property',$2)`, [hS, bob.id]);
  const [g] = await rows<{ id: string }>(`insert into split_groups(household_id, name, created_by) values ($1,'Chuyến đi',$2) returning id`, [hS, bob.id]);
  const [p1] = await rows<{ id: string }>(`insert into split_participants(group_id, household_id, display_name, user_id, qr_bin, qr_account, qr_name, created_by) values ($1,$2,'Bob chia',$3,'970436','123456','BOB QR',$3) returning id`, [g!.id, hS, bob.id]);
  const [p2] = await rows<{ id: string }>(`insert into split_participants(group_id, household_id, display_name, created_by) values ($1,$2,'Bạn của Bob',$3) returning id`, [g!.id, hS, bob.id]);
  await db.transaction(async tx => {
    const [x] = (await tx.query<any>(`insert into split_expenses(group_id, household_id, payer_id, amount_minor, description, occurred_on, created_by) values ($1,$2,$3,100,'Ăn tối','2026-11-02',$4) returning id`, [g!.id, hS, p1!.id, bob.id])).rows;
    await tx.query(`insert into split_shares(expense_id, participant_id, group_id, household_id, share_minor) values ($1,$2,$3,$4,50),($1,$5,$3,$4,50)`, [x.id, p1!.id, g!.id, hS, p2!.id]);
  });
  await db.query(`insert into consent_events(user_id, kind, version, granted, source) values ($1,'terms','v1',true,'web')`, [alice.id]);
  return { alice, bob, hA, hB, hS, privB, g: g!.id };
};
const F = await fixtures();
const exportOf = async (u: string) => (await asApp(tx => tx.query('select me_export() j'), u)).rows[0].j as any;

test('export: caller sees own data, shared household data and nothing of other tenants', async () => {
  const j = await exportOf(F.alice.id);
  const s = JSON.stringify(j);
  assert.equal(j.format, 'vioi-export'); assert.equal(j.profile.id, F.alice.id);
  assert.deepEqual(j.profile.emails, ['alice-x@example.test']);
  assert.equal(j.households.length, 2);
  for (const secret of ['BOB-SECRET-MEMO', 'BOB-PRIVATE-MEMO', 'BOB-PRIVATE-ACCOUNT', 'BOB-ASSET', 'BOB-WHOLLY-PRIVATE', 'bob-x@example.test', 'Ví Bob', F.hB]) {
    assert.ok(!s.includes(secret), `leaked ${secret}`);
  }
  const shared = j.households.find((h: any) => h.id === F.hS);
  assert.ok(shared.entries.some((e: any) => e.memo === 'SHARED-BY-BOB'));
  assert.equal(shared.entries.length, 1);                                         // Bob's two private entries are hidden
  assert.ok(shared.lines.length >= 2 && shared.lines.every((l: any) => l.accountId !== F.privB));   // mixed posting: shared side only
  assert.deepEqual(shared.members.map((m: any) => m.displayName).sort(), ['Alice', 'Bob']);
  assert.ok(shared.members.every((m: any) => !('email' in m)));
  assert.equal(shared.assets.length, 1);
  assert.equal(shared.splitGroups[0].expenses[0].shares.length, 2);
  assert.equal(j.consents[0].kind, 'terms');
});

test('export: Bob sees his private data, and an outsider gets an empty export', async () => {
  const jb = await exportOf(F.bob.id), sb = JSON.stringify(jb);
  for (const x of ['BOB-PRIVATE-MEMO', 'BOB-PRIVATE-ACCOUNT', 'BOB-ASSET', 'BOB-WHOLLY-PRIVATE', 'BOB-SECRET-MEMO']) assert.ok(sb.includes(x), x);
  assert.ok(!sb.includes('ALICE-MEMO') && !sb.includes('alice-x@example.test'));
  const out = await user('outsider@example.test');
  const jo = await exportOf(out.id);
  assert.deepEqual(jo.households, []);
  assert.ok(!JSON.stringify(jo).includes('SHARED-BY-BOB'));
});

test('export: no secrets, token hashes, pepper, OTP or TOTP material, and the audit row has no PII', async () => {
  const a = await user('secrets@example.test');
  await db.query(`insert into auth_challenges(audience,email,code_hash,expires_at) values ('consumer','secrets@example.test',$1, now() + interval '5 minutes')`, [randomBytes(32)]);
  const j = await exportOf(a.id), s = JSON.stringify(j);
  const pepper = (await rows<{ pepper: Buffer }>('select pepper from auth_secrets'))[0]!.pepper;
  assert.ok(!s.includes(Buffer.from(pepper).toString('hex')) && !s.includes(Buffer.from(pepper).toString('base64')));
  assert.ok(!s.includes(a.tok.toString('hex')) && !s.includes(a.tok.toString('base64')));
  assert.ok(!/token_hash|code_hash|pepper|totp/i.test(s));
  assert.equal(j.sessions.length, 1); assert.deepEqual(Object.keys(j.sessions[0]).sort(), ['createdAt', 'device', 'expiresAt', 'id', 'lastSeenAt', 'revokedAt']);
  const audit = JSON.stringify(await rows(`select * from audit_events where action = 'me.export'`));
  assert.ok(!audit.includes('example.test') && !audit.includes('MEMO'));
});

test('export: rate limited to 5 per hour per user, other users unaffected; anonymous refused', async () => {
  const a = await user('rate@example.test'), b = await user('rate2@example.test');
  for (let i = 0; i < 5; i++) await exportOf(a.id);
  await rejects(exportOf(a.id), /P0429|too many exports/);
  await exportOf(b.id);
  await rejects(asApp(tx => tx.query('select me_export()')), /not signed in/);
});

// ---------- deletion ----------
const del = (u: { id: string; session: string; email: string }, email = u.email) =>
  asApp(tx => tx.query('select me_account_delete($1,$2) r', [email, u.session]), u.id);

test('delete: needs a recent session (30 min), a matching email (case-insensitive), and changes nothing on refusal', async () => {
  const old = await user('old@example.test', 'Old', 31), fresh = await user('fresh@example.test', 'Fresh', 5);
  const hO = await household('personal', [[old.id, 'owner']]);
  await rejects(del(old), /P0401/);
  await rejects(del(fresh, 'someone-else@example.test'), /P0400/);
  await rejects(asApp(tx => tx.query('select me_account_delete($1,$2)', ['fresh@example.test', old.session]), fresh.id), /P0401/);   // not their session
  await rejects(asApp(tx => tx.query('select me_account_delete($1,$2)', ['fresh@example.test', null]), fresh.id), /P0401/);
  await rejects(asApp(tx => tx.query('select me_account_delete($1,$2)', ['fresh@example.test', fresh.session])), /not signed in/);
  assert.equal(await count(`households where id = $1`, [hO]), 1);
  assert.equal(await count(`users where id = $1 and deleted_at is null`, [fresh.id]), 1);
  const r = (await del(fresh, '  FRESH@Example.TEST ')).rows[0].r;
  assert.deepEqual(r, { householdsDeleted: 0, householdsLeft: 0 });
});

test('delete: solo household is removed with ledger, planning, assets and splits; tombstone keeps no PII; sessions die', async () => {
  const u = await user('solo@example.test', 'Solo Person', 2), other = await user('solo-other@example.test', 'Other');
  const h = await household('family', [[u.id, 'owner']]);
  const cash = await account(h, 'Ví', 'asset'), food = await account(h, 'Ăn', 'expense');
  const e1 = await entryTx(h, u.id, food, cash, 10, 'SOLO-MEMO');
  await db.query(`insert into budgets(household_id, account_id, month, limit_minor, created_by) values ($1,$2,'2026-11-01',5,$3)`, [h, food, u.id]);
  await db.query(`insert into goals(household_id, name, target_minor, created_by) values ($1,'G',5,$2)`, [h, u.id]);
  await db.query(`insert into assets(household_id, name, kind, created_by) values ($1,'A','gold',$2)`, [h, u.id]);
  await db.query(`insert into split_groups(household_id, name, created_by, archived_at) values ($1,'G',$2, now())`, [h, u.id]);   // archived: still erasable
  await db.query(`insert into household_invites(household_id, token_hash, role, created_by, expires_at) values ($1,$2,'member',$3, now() + interval '1 day')`, [h, randomBytes(32), u.id]);
  // reversal pair in the same household (self-referencing FK)
  await db.transaction(async tx => {
    const [r] = (await tx.query<any>(`insert into journal_entries(household_id, created_by, occurred_on, memo, idempotency_key, reverses_entry_id) values ($1,$2,'2026-11-02','rev','rev-key-0001',$3) returning id`, [h, u.id, e1])).rows;
    await tx.query(`insert into journal_lines(entry_id, household_id, account_id, currency, debit, credit) values ($1,$2,$3,'VND',10,0),($1,$2,$4,'VND',0,10)`, [r.id, h, cash, food]);
  });
  await db.query(`insert into consent_events(user_id, kind, version, granted, source) values ($1,'marketing_email','v1',true,'web')`, [u.id]);
  await db.query(`insert into support_grants(user_id, expires_at) values ($1, now() + interval '1 hour')`, [u.id]);
  await db.query(`insert into auth_challenges(audience,email,code_hash,expires_at) values ('consumer','solo@example.test',$1, now() + interval '5 minutes')`, [randomBytes(32)]);
  await db.query(`insert into mail_outbox(to_email, template, vars) values ('Solo@example.test','otp','{"code":"123456"}')`);
  await db.query(`insert into site_submissions(kind,email,consent_version) values ('waitlist','solo@example.test','v1')`);
  const second = await rows<{ id: string }>(`insert into sessions(user_id, token_hash, expires_at) values ($1,$2, now() + interval '1 day') returning id`, [u.id, randomBytes(32)]);
  assert.ok(second[0]);
  const before = await count(`households`), otherEntries = await count(`journal_entries`);

  const r = (await del(u)).rows[0].r;
  assert.deepEqual(r, { householdsDeleted: 1, householdsLeft: 0 });
  assert.equal(await count(`households`), before - 1);
  assert.equal(await count(`journal_entries where household_id = $1`, [h]), 0);
  assert.equal(await count(`journal_lines where household_id = $1`, [h]), 0);
  assert.equal(await count(`journal_entries`), otherEntries - 2);
  for (const t of ['accounts', 'budgets', 'goals', 'assets', 'split_groups', 'household_invites', 'memberships']) assert.equal(await count(`${t} where household_id = $1`, [h]), 0, t);
  for (const t of ['sessions', 'identities', 'consent_events', 'support_grants']) assert.equal(await count(`${t} where user_id = $1`, [u.id]), 0, t);
  assert.equal(await count(`auth_challenges where email = 'solo@example.test'`), 0);
  assert.equal(await count(`mail_outbox where lower(to_email) = 'solo@example.test'`), 0);
  assert.equal(await count(`site_submissions where email = 'solo@example.test'`), 0);
  const [t] = await rows<any>(`select * from users where id = $1`, [u.id]);
  assert.equal(t.display_name, null); assert.ok(t.deleted_at);
  assert.equal(await count(`users where id = $1`, [other.id]), 1);
  // nothing anywhere mentions the address or the name any more
  const dump = JSON.stringify([await rows('select * from users'), await rows('select * from identities'), await rows('select * from audit_events'), await rows('select * from mail_outbox'), await rows('select * from auth_challenges')]);
  assert.ok(!dump.includes('solo@example.test') && !dump.toLowerCase().includes('solo person'));
  // the old session no longer resolves, and no session can be created for the tombstone
  assert.equal((await asApp(tx => tx.query('select * from auth_session_resolve($1)', [u.tok]))).rows.length, 0);
  await rejects(db.query(`insert into sessions(user_id, token_hash, expires_at) values ($1,$2, now() + interval '1 day')`, [u.id, randomBytes(32)]), /account deleted/);
  await rejects(del(u), /not signed in|P0401/);        // idempotence: a second call cannot do anything
  // audit: no PII
  const [ev] = await rows<any>(`select * from audit_events where action = 'account.delete' and actor_user_id = $1`, [u.id]);
  assert.deepEqual(ev.meta, { households_deleted: 1, households_left: 0 });
  assert.equal(await count(`erasure_scope`), 0);
  // the ledger is append-only again afterwards
  await rejects(db.query(`delete from journal_lines`), /append-only/);
});

test('delete: refuses (P0409) when the user is the only owner of a household that has other members; nothing changes', async () => {
  const u = await user('owner-d@example.test', 'Owner', 1), m = await user('member-d@example.test', 'Mem');
  const hp = await household('personal', [[u.id, 'owner']]);
  const hs = await household('family', [[u.id, 'owner'], [m.id, 'member']]);
  await rejects(del(u), /P0409/);
  assert.equal(await count(`households where id in ($1,$2)`, [hp, hs]), 2);
  assert.equal(await count(`memberships where user_id = $1`, [u.id]), 2);
  assert.equal(await count(`users where id = $1 and deleted_at is null`, [u.id]), 1);
  // promoting someone else (a second owner) unblocks it
  await db.query(`update memberships set role = 'owner' where household_id = $1 and user_id = $2`, [hs, m.id]);
  await del(u);
  assert.equal(await count(`households where id = $1`, [hp]), 0);
  assert.equal(await count(`memberships where household_id = $1`, [hs]), 1);
});

test('delete: member of a shared household leaves; shared rows stay, personal references are detached; Alice is unaffected', async () => {
  const f = await fixtures('2');
  const bobAuth = { id: f.bob.id, session: f.bob.session, email: f.bob.email };
  const sharedBefore = await count(`journal_entries where household_id = $1 and visibility = 'shared'`, [f.hS]);
  await db.query(`insert into household_invites(household_id, token_hash, role, created_by, expires_at) values ($1,$2,'viewer',$3, now() + interval '1 day')`, [f.hS, randomBytes(32), f.bob.id]);
  await db.query(`update split_groups set archived_at = now() where id = $1`, [f.g]);       // archived group: the leaving user is still detached

  const r = (await del(bobAuth)).rows[0].r;
  assert.deepEqual(r, { householdsDeleted: 1, householdsLeft: 1 });
  assert.equal(await count(`households where id = $1`, [f.hB]), 0);
  assert.equal(await count(`households where id = $1`, [f.hS]), 1);
  assert.equal(await count(`memberships where household_id = $1`, [f.hS]), 1);
  assert.equal(await count(`journal_entries where household_id = $1 and visibility = 'shared'`, [f.hS]), sharedBefore);
  // private data of Bob is gone, except the postings other members' ledger depends on, which lose their memo
  assert.equal(await count(`assets where household_id = $1 and visibility = 'private'`, [f.hS]), 0);
  assert.equal(await count(`journal_entries where household_id = $1 and memo like 'BOB-WHOLLY%'`, [f.hS]), 0);
  assert.equal(await count(`journal_entries where household_id = $1 and visibility = 'private'`, [f.hS]), 1);
  assert.equal(await count(`journal_entries where household_id = $1 and visibility = 'private' and memo is not null`, [f.hS]), 0);
  // 0009: nothing the user typed survives on the kept posting (idempotency key, request digest)
  assert.equal(await count(`journal_entries where household_id = $1 and visibility = 'private' and (idempotency_key not like 'erased-%' or request_digest is not null)`, [f.hS]), 0);
  assert.equal(await count(`accounts where household_id = $1 and name like 'BOB-%'`, [f.hS]), 0);
  assert.equal(await count(`accounts where id = $1 and name = 'Tài khoản đã xoá'`, [f.privB]), 1);
  assert.equal(await count(`accounts where household_id = $1 and visibility = 'private'`, [f.hS]), 1);
  // split group: shared, kept; Bob's participant is detached from him and his payout details are gone
  const ps = await rows<any>(`select * from split_participants where group_id = $1 order by display_name`, [f.g]);
  assert.equal(ps.length, 2);
  assert.ok(ps.every((p: any) => p.user_id === null && p.qr_bin === null && p.qr_account === null && p.qr_name === null));
  assert.ok(!JSON.stringify(ps).includes('Bob chia') && !JSON.stringify(ps).includes('BOB QR'));
  assert.equal(await count(`split_expenses where group_id = $1`, [f.g]), 1);
  assert.equal(await count(`household_invites where household_id = $1 and created_by = $2 and revoked_at is null`, [f.hS, f.bob.id]), 0);
  // Alice still sees and exports the shared book, but nothing identifying Bob
  const j = await exportOf(f.alice.id), s = JSON.stringify(j);
  assert.ok(s.includes('SHARED-BY-BOB'));          // the shared memo is shared content and stays
  assert.ok(!s.includes('bob-x2@example.test') && !s.includes('"Bob"') && !s.includes('BOB-PRIVATE') && !s.includes('BOB QR'));
  assert.equal(j.households.find((h: any) => h.id === f.hS).members.length, 1);
  assert.equal(await count(`households where id = $1`, [f.hA]), 1);
  assert.equal(await count(`journal_entries where household_id = $1`, [f.hA]), 1);
  const ledgerBalanced = (await rows<any>(`select sum(debit) d, sum(credit) c from journal_lines where household_id = $1`, [f.hS]))[0];
  assert.equal(ledgerBalanced.d, ledgerBalanced.c);
});

test('0009: export shows VietQR payout details only for the caller own participant row', async () => {
  const f = await fixtures('q');
  const aliceView = JSON.stringify(await exportOf(f.alice.id));
  assert.ok(aliceView.includes('Bob chia'));                       // the shared group and its names stay visible
  assert.ok(!aliceView.includes('BOB QR') && !aliceView.includes('123456'));
  const bobView = JSON.stringify(await exportOf(f.bob.id));
  assert.ok(bobView.includes('BOB QR') && bobView.includes('123456'));
});

test('0009: a session left on a deleted (tombstone) user never resolves', async () => {
  const u = await user('tomb-race@example.test');
  const live = await asApp(tx => tx.query('select * from auth_session_resolve($1)', [u.tok]));
  assert.equal(live.rows.length, 1);
  await db.query(`update users set deleted_at = now() where id = $1`, [u.id]);   // simulates the sign-in/deletion race
  const dead = await asApp(tx => tx.query('select * from auth_session_resolve($1)', [u.tok]));
  assert.equal(dead.rows.length, 0);
});

test('delete: cross-tenant — A cannot delete or export B (identity comes only from app_user_id)', async () => {
  const a = await user('xa@example.test', 'XA', 1), b = await user('xb@example.test', 'XB', 1);
  const hb = await household('personal', [[b.id, 'owner']]);
  // A with B's session id and B's email: refused (session is not A's)
  await rejects(asApp(tx => tx.query('select me_account_delete($1,$2)', [b.email, b.session]), a.id), /P0401/);
  // A with own session but B's email: refused
  await rejects(asApp(tx => tx.query('select me_account_delete($1,$2)', [b.email, a.session]), a.id), /P0400/);
  assert.equal(await count(`households where id = $1`, [hb]), 1);
  assert.equal(await count(`users where id = $1 and deleted_at is null`, [b.id]), 1);
  assert.ok(!JSON.stringify(await exportOf(a.id)).includes('xb@example.test'));
});

test('delete: atomic — a failure part-way rolls everything back', async () => {
  const u = await user('atomic@example.test', 'Atomic', 1);
  const h = await household('personal', [[u.id, 'owner']]);
  const cash = await account(h, 'Ví', 'asset'), food = await account(h, 'Ăn', 'expense');
  await entryTx(h, u.id, food, cash, 10, 'ATOMIC-MEMO');
  // sabotage the last step (the audit insert) so the function fails after everything else was done
  await db.exec(`create function pg_temp_fail() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$;
    create trigger zz_boom before insert on audit_events for each row when (new.action = 'account.delete') execute function pg_temp_fail();`);
  try {
    await rejects(del(u), /boom/);
  } finally { await db.exec(`drop trigger zz_boom on audit_events; drop function pg_temp_fail();`); }
  assert.equal(await count(`households where id = $1`, [h]), 1);
  assert.equal(await count(`journal_entries where household_id = $1`, [h]), 1);
  assert.equal(await count(`identities where user_id = $1`, [u.id]), 1);
  assert.equal(await count(`sessions where user_id = $1`, [u.id]), 1);
  assert.equal(await count(`users where id = $1 and deleted_at is null and display_name = 'Atomic'`, [u.id]), 1);
  assert.equal(await count(`erasure_scope`), 0);
  await del(u);                                              // and it works once the fault is gone
  assert.equal(await count(`households where id = $1`, [h]), 0);
});

test('guard: runtime role is still safe and the new functions are not executable by PUBLIC', async () => {
  assert.equal((await rows(`select public.runtime_role_violation('vioi_app') v`))[0].v, null);
  for (const f of ['forbid_ledger_mutation()', 'sessions_live_user()', 'me_export()', 'me_account_delete(text,uuid)', 'me_consents()', 'me_consent_record(text,text,boolean,text)']) {
    const [r] = await rows<any>(`select has_function_privilege('public', '${f}', 'execute') p, has_function_privilege('vioi_app', '${f}', 'execute') a`);
    assert.equal(r.p, false, `${f} public`);
    assert.equal(r.a, !['forbid_ledger_mutation()', 'sessions_live_user()'].includes(f), `${f} app`);
  }
});
