// M3: shared households and invites, manual assets/loans, Chia tiền, public calculators.
// Threats: invite replay/expiry/revocation, privilege escalation through invites or role changes, removing the
// last owner, viewers writing, cross-tenant references, private items leaking to co-members, scope changes,
// redirecting someone's repayments to another bank account (QR hijack), unbalanced shares written straight to
// the database, money created or lost by rounding. Expected numbers are worked out by hand in comments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';
import { pct } from '../src/routes/assets.ts';

const h = await harness();
const { app, signIn, bearer } = h;
test.after(() => h.close());
const A = await signIn('m3-a@example.test'), B = await signIn('m3-b@example.test'), M = await signIn('m3-m@example.test'), X = await signIn('m3-x@example.test');
type S = typeof A;
const req = (s: S | null, method: string, url: string, payload?: unknown) => app.inject({ method: method as 'GET', url, headers: s ? bearer(s.token!) : {}, ...(payload ? { payload: payload as object } : {}) });
/** Runs SQL as the runtime login bound to a user, the way the API does, to probe the database directly. */
const asRuntime = (userId: string, fn: (t: any) => Promise<unknown>) => h.pg.transaction(async t => {
  await t.exec('set local session authorization vioi_api');
  await t.query(`select set_config('app.user_id', $1, true)`, [userId]);
  await fn(t);
}).finally(() => h.owner('select 1'));

// ---------- households ----------
let F = '';   // A's family household
const FH = () => `/v1/households/${F}`;

test('create a family household; /me lists it with the owner role; display names, never emails', async () => {
  const r = await req(A, 'POST', '/v1/households', { name: ' Nhà mình ', kind: 'family' });
  assert.equal(r.statusCode, 201, r.body);
  F = r.json().id;
  const me = (await req(A, 'GET', '/v1/me')).json();
  assert.deepEqual(me.households.find((x: any) => x.id === F), { id: F, name: 'Nhà mình', kind: 'family', role: 'owner' });
  assert.equal((await req(A, 'POST', '/v1/households', { name: 'x', kind: 'personal' })).statusCode, 400);
  assert.equal((await req(A, 'POST', '/v1/households', { name: '   ', kind: 'group' })).statusCode, 400);
  assert.equal((await req(A, 'PUT', '/v1/me/profile', { displayName: 'An' })).statusCode, 200);
  assert.equal((await req(A, 'GET', '/v1/me')).json().user.displayName, 'An');
});

test('invites: single use, hashed, same 404 for unknown/used/expired/revoked tokens', async () => {
  const inv = await req(A, 'POST', `${FH()}/invites`, { role: 'member' });
  assert.equal(inv.statusCode, 201, inv.body);
  const { token, id } = inv.json();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  const stored = await h.owner(`select encode(token_hash, 'hex') t from household_invites where id = $1`, [id]);
  assert.notEqual(stored[0].t, Buffer.from(token).toString('hex'));   // never the raw token
  assert.equal((await req(A, 'GET', `${FH()}/invites`)).json().invites.length, 1);
  assert.equal((await req(B, 'POST', '/v1/invites/accept', { token })).json().householdId, F);
  const replay = await req(M, 'POST', '/v1/invites/accept', { token });
  assert.equal(replay.statusCode, 404); assert.equal(replay.json().error, 'invalid_invite');
  assert.equal((await req(M, 'POST', '/v1/invites/accept', { token: 'A'.repeat(43) })).statusCode, 404);
  assert.equal((await req(M, 'POST', '/v1/invites/accept', { token: 'short' })).statusCode, 400);
  // expired
  const e = (await req(A, 'POST', `${FH()}/invites`, { role: 'viewer', ttlHours: 1 })).json();
  await h.owner(`update household_invites set expires_at = now() - interval '1 second' where id = $1`, [e.id]);
  assert.equal((await req(M, 'POST', '/v1/invites/accept', { token: e.token })).statusCode, 404);
  // revoked
  const rv = (await req(A, 'POST', `${FH()}/invites`, { role: 'viewer' })).json();
  assert.equal((await req(A, 'DELETE', `${FH()}/invites/${rv.id}`)).statusCode, 200);
  assert.equal((await req(A, 'DELETE', `${FH()}/invites/${rv.id}`)).statusCode, 404);
  assert.equal((await req(M, 'POST', '/v1/invites/accept', { token: rv.token })).statusCode, 404);
  assert.equal((await req(A, 'POST', `${FH()}/invites`, { role: 'member', ttlHours: 0 })).statusCode, 400);
  assert.equal((await req(A, 'POST', `${FH()}/invites`, { role: 'owner' })).statusCode, 400);
});

test('invite permissions: members cannot invite, admins cannot mint admins, personal households cannot be shared', async () => {
  assert.equal((await req(B, 'POST', `${FH()}/invites`, { role: 'viewer' })).statusCode, 403);
  assert.deepEqual((await req(B, 'GET', `${FH()}/invites`)).json().invites, []);   // hashes and list are admin-only
  assert.equal((await req(A, 'POST', `/v1/households/${A.household}/invites`, { role: 'member' })).statusCode, 403);
  assert.equal((await req(X, 'POST', `${FH()}/invites`, { role: 'member' })).statusCode, 403);
  assert.equal((await req(A, 'PATCH', `${FH()}/members/${B.userId}`, { role: 'admin' })).statusCode, 200);
  assert.equal((await req(B, 'POST', `${FH()}/invites`, { role: 'admin' })).statusCode, 403);
  const mInv = await req(B, 'POST', `${FH()}/invites`, { role: 'member' });
  assert.equal(mInv.statusCode, 201);
  assert.equal((await req(M, 'POST', '/v1/invites/accept', { token: mInv.json().token })).statusCode, 200);
  // only owners change roles
  assert.equal((await req(B, 'PATCH', `${FH()}/members/${M.userId}`, { role: 'admin' })).statusCode, 403);
  assert.equal((await req(A, 'PATCH', `${FH()}/members/${B.userId}`, { role: 'member' })).statusCode, 200);
});

test('open invites are capped at 20 per household', async () => {
  const before = (await req(A, 'GET', `${FH()}/invites`)).json().invites.length;
  for (let i = before; i < 20; i++) assert.equal((await req(A, 'POST', `${FH()}/invites`, { role: 'viewer' })).statusCode, 201);
  const over = await req(A, 'POST', `${FH()}/invites`, { role: 'viewer' });
  assert.equal(over.statusCode, 422); assert.equal(over.json().error, 'limit_reached');
  await h.owner(`update household_invites set revoked_at = now() where household_id = $1 and accepted_at is null`, [F]);
});

test('members: listed by display name only; there is always an owner; viewers read but cannot write; anyone can leave', async () => {
  const list = (await req(B, 'GET', `${FH()}/members`)).json().members;
  assert.deepEqual(list.map((m: any) => [m.displayName, m.role]), [['An', 'owner'], [null, 'member'], [null, 'member']]);
  assert.ok(list.every((m: any) => !('email' in m)));
  assert.equal(list.find((m: any) => m.me).userId, B.userId);
  assert.equal((await req(X, 'GET', `${FH()}/members`)).statusCode, 404);
  // last owner can neither step down nor leave
  assert.equal((await req(A, 'PATCH', `${FH()}/members/${A.userId}`, { role: 'admin' })).statusCode, 422);
  assert.equal((await req(A, 'DELETE', `/v1/me/households/${F}`)).statusCode, 422);
  // members cannot remove the owner; a personal household cannot be left
  assert.equal((await req(B, 'DELETE', `${FH()}/members/${A.userId}`)).statusCode, 403);
  assert.equal((await req(A, 'DELETE', `/v1/me/households/${A.household}`)).statusCode, 403);
  // viewer: reads, cannot write, can still leave
  assert.equal((await req(A, 'PATCH', `${FH()}/members/${B.userId}`, { role: 'viewer' })).statusCode, 200);
  assert.equal((await req(B, 'GET', `${FH()}/assets`)).statusCode, 200);
  assert.equal((await req(B, 'POST', `${FH()}/assets`, { name: 'x', kind: 'other' })).statusCode, 403);
  assert.equal((await req(B, 'DELETE', `/v1/me/households/${F}`)).statusCode, 200);
  assert.equal((await req(B, 'GET', `${FH()}/members`)).statusCode, 404);
  assert.equal((await req(B, 'GET', '/v1/me')).json().households.some((x: any) => x.id === F), false);
  assert.equal((await req(A, 'DELETE', `${FH()}/members/${B.userId}`)).statusCode, 404);   // already gone
});

// ---------- assets and loans ----------
test('net worth: ownership share, unknown values counted as missing (not zero), watchlist excluded, private stays private', async () => {
  const add = async (s: S, body: object) => { const r = await req(s, 'POST', `${FH()}/assets`, body); assert.equal(r.statusCode, 201, r.body); return r.json().id as string; };
  const house = await add(A, { name: 'Căn hộ (mẫu)', kind: 'property', value: 3_000_000_000, ownership: '50', valuedOn: '2026-11-01' });
  await add(A, { name: 'Xe máy', kind: 'vehicle', value: null });
  await add(A, { name: 'Căn đang xem', kind: 'property', status: 'watchlist', value: 5_000_000_000 });
  const mine = await add(M, { name: 'Sổ tiết kiệm riêng', kind: 'deposit', value: 100_000_000, private: true });
  const loan = await req(A, 'POST', `${FH()}/loans`, { name: 'Vay mua nhà', principal: 1_500_000_000, rate: '9.5', months: 240, startOn: '2025-01-15', balance: 1_200_000_000, assetId: house });
  assert.equal(loan.statusCode, 201, loan.body);
  assert.equal((await req(A, 'POST', `${FH()}/loans`, { name: 'Vay người thân', principal: 50_000_000, rate: '0', months: 12, startOn: '2026-01-01' })).statusCode, 201);

  const a = (await req(A, 'GET', `${FH()}/assets`)).json();
  // gross = 3e9 * 50% = 1.5e9; debt = 1.2e9 (+ one unknown balance); missing = car value + family loan balance
  assert.deepEqual(a.netWorth, { gross: 1_500_000_000, debt: 1_200_000_000, net: 300_000_000, missing: 2 });
  assert.equal(a.assets.some((x: any) => x.id === mine), false);
  assert.equal(a.assets.find((x: any) => x.id === house).ownership, '50');
  assert.equal(a.loans.find((x: any) => x.name === 'Vay mua nhà').rate, '9.5');
  const m = (await req(M, 'GET', `${FH()}/assets`)).json();
  assert.equal(m.netWorth.gross, 1_600_000_000);
  assert.equal(m.assets.find((x: any) => x.id === mine).private, true);
  // co-members cannot touch a private item
  assert.equal((await req(A, 'PATCH', `${FH()}/assets/${mine}`, { value: 1 })).statusCode, 404);
  assert.equal((await req(A, 'DELETE', `${FH()}/assets/${mine}`)).statusCode, 404);
  // a shared loan may not point at a private asset; the owner's private loan may
  assert.equal((await req(M, 'POST', `${FH()}/loans`, { name: 'x', principal: 1, rate: '1', months: 1, startOn: '2026-01-01', assetId: mine })).statusCode, 422);
  assert.equal((await req(M, 'POST', `${FH()}/loans`, { name: 'x', principal: 1, rate: '1', months: 1, startOn: '2026-01-01', assetId: mine, private: true })).statusCode, 201);
  assert.equal((await req(A, 'POST', `${FH()}/loans`, { name: 'x', principal: 1, rate: '1', months: 1, startOn: '2026-01-01', assetId: mine, private: true })).statusCode, 422);
  // edits; clearing a value makes it unknown again
  assert.equal((await req(A, 'PATCH', `${FH()}/assets/${house}`, { value: null })).statusCode, 200);
  assert.deepEqual((await req(A, 'GET', `${FH()}/assets`)).json().netWorth, { gross: 0, debt: 1_200_000_000, net: -1_200_000_000, missing: 3 });
  assert.equal((await req(A, 'PATCH', `${FH()}/assets/${house}`, {})).statusCode, 400);
  assert.equal((await req(A, 'PATCH', `${FH()}/assets/${house}`, { ownership: '100.5' })).statusCode, 422);
  assert.equal((await req(A, 'PATCH', `${FH()}/assets/${house}`, { ownership: '33.3333333' })).statusCode, 400);
});

test('assets: cross-tenant references and reads are refused; scope and owner are immutable in the database', async () => {
  const xAsset = (await req(X, 'POST', `/v1/households/${X.household}/assets`, { name: 'Của X', kind: 'gold', value: 1 })).json().id;
  assert.equal((await req(A, 'POST', `${FH()}/loans`, { name: 'x', principal: 1, rate: '1', months: 1, startOn: '2026-01-01', assetId: xAsset })).statusCode, 422);
  assert.equal((await req(X, 'GET', `${FH()}/assets`)).json().assets.length, 0);
  assert.equal((await req(X, 'POST', `${FH()}/assets`, { name: 'x', kind: 'other' })).statusCode, 422);   // RLS insert denial, as in planning
  const shared = (await req(A, 'GET', `${FH()}/assets`)).json().assets[0].id;
  assert.equal((await req(X, 'PATCH', `${FH()}/assets/${shared}`, { value: 1 })).statusCode, 404);
  await assert.rejects(asRuntime(M.userId, t => t.query(`update assets set visibility = 'private', owner_user_id = $2 where id = $1`, [shared, M.userId])), /immutable/);
  await assert.rejects(asRuntime(A.userId, t => t.query(`insert into assets(household_id, visibility, owner_user_id, name, kind, created_by) values ($1, 'private', $2, 'x', 'other', $3)`, [F, M.userId, A.userId])), /row-level security/);
});

test('loan schedule: stored loan and the public calculator agree; principal is conserved', async () => {
  const id = (await req(A, 'GET', `${FH()}/assets`)).json().loans.find((x: any) => x.name === 'Vay người thân').id;
  const s = (await req(A, 'GET', `${FH()}/loans/${id}/schedule`)).json();
  // 50,000,000 at 0% over 12 months: 4,166,667 x 8 and 4,166,666 x 4 (cumulative principal rounded half-up)
  assert.equal(s.rows.length, 12);
  assert.equal(s.totalInterest, 0);
  assert.equal(s.rows.reduce((t: number, r: any) => t + r.principal, 0), 50_000_000);
  assert.ok(s.rows.every((r: any) => r.payment === 4_166_667 || r.payment === 4_166_666));
  const pub = await req(null, 'POST', '/v1/calc/loan-schedule', { principal: 50_000_000, rate: '0', months: 12 });
  assert.equal(pub.statusCode, 200, pub.body);
  assert.deepEqual(pub.json(), s);
  const home = (await req(A, 'GET', `${FH()}/assets`)).json().loans.find((x: any) => x.name === 'Vay mua nhà').id;
  const hs = (await req(A, 'GET', `${FH()}/loans/${home}/schedule`)).json();
  assert.equal(hs.rows.reduce((t: number, r: any) => t + r.principal, 0), 1_500_000_000);
  assert.equal(hs.rows.at(-1).balance, 0);
  assert.equal((await req(X, 'GET', `${FH()}/loans/${home}/schedule`)).statusCode, 404);
  assert.equal(pct(9_500_000), '9.5'); assert.equal(pct(0), '0'); assert.equal(pct(33_333_333), '33.333333');
});

test('public calculators validate input and need no session', async () => {
  for (const body of [{ principal: 1, rate: '1.1234567', months: 12 }, { principal: 1, rate: '1', months: 601 }, { principal: 0, rate: '1', months: 1 }, { principal: 1, rate: '-1', months: 1 }])
    assert.equal((await req(null, 'POST', '/v1/calc/loan-schedule', body)).statusCode, 400, JSON.stringify(body));
  assert.equal((await req(null, 'POST', '/v1/calc/loan-schedule', { principal: 1, rate: '101', months: 1 })).statusCode, 422);
  const a = await req(null, 'POST', '/v1/calc/affordability', { price: 3_000_000_000, cash: 1_000_000_000, reserve: 100_000_000, income: 60_000_000, living: 20_000_000, other: 0, feePct: '2', rate: '9', months: 300 });
  assert.equal(a.statusCode, 200, a.body);
  // fees = 2% of 3e9 = 60,000,000; down = 1e9 - 1e8 - 6e7 = 840,000,000; principal = 2,160,000,000
  assert.equal(a.json().fees, 60_000_000); assert.equal(a.json().down, 840_000_000); assert.equal(a.json().principal, 2_160_000_000);
});

test('public calculators are rate limited per client', async () => {
  const h2 = await harness({ authRatePerMinute: 2 });
  try {
    const call = () => h2.app.inject({ method: 'POST', url: '/v1/calc/loan-schedule', payload: { principal: 1_000_000, rate: '10', months: 12 } });
    assert.equal((await call()).statusCode, 200); assert.equal((await call()).statusCode, 200);
    assert.equal((await call()).statusCode, 429);
  } finally { await h2.close(); }
});

// ---------- Chia tiền ----------
test('splits: equal and custom shares, settlements, balances that sum to zero and a settle-up plan with VietQR', async () => {
  await h.owner(`insert into memberships(household_id, user_id, role) values ($1, $2, 'viewer') on conflict (household_id, user_id) do update set role = 'viewer'`, [F, B.userId]);
  const g = await req(A, 'POST', `${FH()}/splits`, { name: 'Đà Lạt 12/2026', myName: 'An' });
  assert.equal(g.statusCode, 201, g.body);
  const G = `${FH()}/splits/${g.json().id}`;
  let d = (await req(A, 'GET', G)).json();
  const an = d.participants[0].id;
  assert.equal(d.participants[0].me, true);
  const binh = (await req(A, 'POST', `${G}/participants`, { displayName: 'Bình' })).json().id;
  const chi = (await req(M, 'POST', `${G}/participants`, { displayName: 'Chi', me: true })).json().id;

  const exp = async (s: S, body: object) => { const r = await req(s, 'POST', `${G}/expenses`, body); assert.equal(r.statusCode, 201, r.body); return r.json(); };
  await exp(A, { payerId: an, amount: 300_000, description: 'Phòng', occurredOn: '2026-12-01', split: { mode: 'equal', participantIds: [an, binh, chi] } });
  const odd = await exp(A, { payerId: binh, amount: 100_001, description: 'Cà phê', occurredOn: '2026-12-01', split: { mode: 'equal', participantIds: [an, binh] } });
  assert.deepEqual(odd.shares, { [an]: 50_001, [binh]: 50_000 });   // remainder đồng to the first listed
  await exp(M, { payerId: chi, amount: 90_000, description: 'Bánh căn', occurredOn: '2026-12-02', split: { mode: 'custom', shares: [{ participantId: an, amount: 30_000 }, { participantId: chi, amount: 60_000 }] } });
  assert.equal((await req(A, 'POST', `${G}/settlements`, { fromId: binh, toId: an, amount: 50_000, settledOn: '2026-12-03' })).statusCode, 201);
  assert.equal((await req(A, 'PATCH', `${G}/participants/${an}`, { qr: { bin: '970436', account: '0123456789', name: 'AN' } })).statusCode, 200);

  d = (await req(A, 'GET', G)).json();
  // An: +300,000 -100,000 -50,001 -30,000 -50,000 = 69,999 · Bình: +100,001 -100,000 -50,000 +50,000 = 1 · Chi: +90,000 -100,000 -60,000 = -70,000
  assert.deepEqual(d.balances, { [an]: 69_999, [binh]: 1, [chi]: -70_000 });
  const plan = [...d.plan].sort((x: any, y: any) => y.amount - x.amount);
  assert.deepEqual(plan.map((t: any) => [t.from, t.to, t.amount]), [[chi, an, 69_999], [chi, binh, 1]]);
  assert.match(plan[0].qr, /5405699995802VN/);   // amount tag then country tag
  assert.equal(plan[1].qr, null);                 // Bình saved no bank details
  assert.equal((await req(B, 'GET', G)).statusCode, 200);   // viewer reads
  assert.equal((await req(B, 'POST', `${G}/expenses`, { payerId: an, amount: 1, description: 'x', occurredOn: '2026-12-01', split: { mode: 'equal', participantIds: [an] } })).statusCode, 403);
  assert.equal((await req(X, 'GET', G)).statusCode, 404);
  assert.equal((await req(X, 'POST', `${G}/settlements`, { fromId: binh, toId: an, amount: 1, settledOn: '2026-12-03' })).statusCode, 422);
});

test('splits: QR hijack, linking someone else, foreign participants and unbalanced shares are refused', async () => {
  const G = `${FH()}/splits/${(await req(A, 'GET', `${FH()}/splits`)).json().groups[0].id}`;
  const d = (await req(A, 'GET', G)).json();
  const [an, binh, chi] = d.participants.map((p: any) => p.id);
  // Chi is linked to M: A can neither repoint Chi's QR nor rename/unlink/delete Chi
  assert.equal((await req(A, 'PATCH', `${G}/participants/${chi}`, { qr: { bin: '970436', account: '9999999999' } })).statusCode, 404);
  assert.equal((await req(A, 'PATCH', `${G}/participants/${chi}`, { me: false })).statusCode, 400);   // no claiming or unlinking by PATCH
  assert.equal((await req(A, 'DELETE', `${G}/participants/${chi}`)).statusCode, 404);
  assert.equal((await req(M, 'PATCH', `${G}/participants/${an}`, { qr: null })).statusCode, 404);
  await assert.rejects(asRuntime(A.userId, t => t.query(`insert into split_participants(group_id, household_id, display_name, user_id, created_by) values ($1, $2, 'giả M', $3, $4)`,
    [d.group.id, F, M.userId, A.userId])), /row-level security/);
  // a participant from another group, custom shares that do not add up, duplicate participants
  const other = (await req(A, 'POST', `${FH()}/splits`, { name: 'Khác' })).json().id;
  const stranger = (await req(A, 'POST', `${FH()}/splits/${other}/participants`, { displayName: 'Lạ' })).json().id;
  const bad = async (body: object, status: number) => assert.equal((await req(A, 'POST', `${G}/expenses`, { payerId: an, amount: 100, description: 'x', occurredOn: '2026-12-01', ...body })).statusCode, status, JSON.stringify(body));
  await bad({ split: { mode: 'equal', participantIds: [an, stranger] } }, 422);
  await bad({ payerId: stranger, split: { mode: 'equal', participantIds: [an] } }, 422);
  await bad({ split: { mode: 'custom', shares: [{ participantId: an, amount: 60 }, { participantId: binh, amount: 30 }] } }, 422);
  await bad({ split: { mode: 'custom', shares: [{ participantId: an, amount: 50 }, { participantId: an, amount: 50 }] } }, 400);
  await bad({ split: { mode: 'equal', participantIds: [] } }, 400);
  await bad({ split: { mode: 'equal', participantIds: [an, an] } }, 400);
  assert.equal((await req(A, 'POST', `${G}/settlements`, { fromId: an, toId: an, amount: 1, settledOn: '2026-12-03' })).statusCode, 400);
  assert.equal((await req(A, 'POST', `${G}/settlements`, { fromId: an, toId: stranger, amount: 1, settledOn: '2026-12-03' })).statusCode, 422);
  // the database itself refuses an expense whose shares do not add up, and share-level deletes
  await assert.rejects(asRuntime(A.userId, async t => {
    const [{ id }] = (await t.query(`insert into split_expenses(group_id, household_id, payer_id, amount_minor, description, occurred_on, created_by) values ($1, $2, $3, 100, 'x', '2026-12-01', $4) returning id`, [d.group.id, F, an, A.userId])).rows;
    await t.query(`insert into split_shares(expense_id, participant_id, group_id, household_id, share_minor) values ($1, $2, $3, $4, 99)`, [id, an, d.group.id, F]);
  }), /add up to/);
  await assert.rejects(asRuntime(A.userId, t => t.query(`delete from split_shares where group_id = $1`, [d.group.id])), /permission denied/);
  // someone who appears in an expense cannot be removed; deleting the expense removes its shares
  assert.equal((await req(A, 'DELETE', `${G}/participants/${binh}`)).statusCode, 422);
  const before = (await req(A, 'GET', G)).json();
  const coffee = before.expenses.find((e: any) => e.description === 'Cà phê').id;
  assert.equal((await req(A, 'DELETE', `${G}/expenses/${coffee}`)).statusCode, 200);
  const after = (await req(A, 'GET', G)).json();
  assert.equal(Object.values(after.balances as Record<string, number>).reduce((s, x) => s + x, 0), 0);
  // dropping Cà phê (Bình paid 100,001): An's share 50,001 and Bình's 50,000 drop: An 69,999 + 50,001 = 120,000; Bình 1 - 100,001 + 50,000 = -50,000
  assert.deepEqual(after.balances, { [an]: 120_000, [binh]: -50_000, [chi]: -70_000 });
  assert.equal((await h.owner(`select count(*)::int n from split_shares where expense_id = $1`, [coffee]))[0].n, 0);
  // archived groups take no new expenses
  assert.equal((await req(A, 'PATCH', G, { archived: true })).statusCode, 200);
  await bad({ split: { mode: 'equal', participantIds: [an] } }, 409);
  assert.equal((await req(A, 'GET', G)).json().group.archived, true);
});
