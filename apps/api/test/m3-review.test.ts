// Regressions for the M3 interim review (docs/reviews/M3-interim-review.md). Each test reproduces a finding
// first, then checks the fix: participant takeover (#1), invites and links surviving a member's removal (#2),
// absurd amounts making shared totals unreadable (#3), archived groups still changing (#5), and calculator
// traffic locking people out of sign-in (#7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

const h = await harness();
const { app, signIn, bearer } = h;
test.after(() => h.close());
const A = await signIn('rv-a@example.test'), M = await signIn('rv-m@example.test'), C = await signIn('rv-c@example.test');
type S = typeof A;
const req = (s: S | null, method: string, url: string, payload?: unknown) => app.inject({ method: method as 'GET', url, headers: s ? bearer(s.token!) : {}, ...(payload ? { payload: payload as object } : {}) });
const asRuntime = (userId: string, fn: (t: any) => Promise<unknown>) => h.pg.transaction(async t => {
  await t.exec('set local session authorization vioi_api');
  await t.query(`select set_config('app.user_id', $1, true)`, [userId]);
  await fn(t);
}).finally(() => h.owner('select 1'));

const F = (await (await req(A, 'POST', '/v1/households', { name: 'Nhà', kind: 'family' })).json()).id as string;
const FH = `/v1/households/${F}`;
const join = async (s: S, role: string) => {
  const { token } = (await req(A, 'POST', `${FH}/invites`, { role })).json();
  assert.equal((await req(s, 'POST', '/v1/invites/accept', { token })).statusCode, 200);
};

test('#1 a co-member cannot claim or repoint someone else\'s participant; its creator still can', async () => {
  await join(M, 'member');
  const gid = (await req(A, 'POST', `${FH}/splits`, { name: 'Nhóm', myName: 'An' })).json().id;
  const G = `${FH}/splits/${gid}`;
  const binh = (await req(A, 'POST', `${G}/participants`, { displayName: 'Bình' })).json().id;
  assert.equal((await req(M, 'PATCH', `${G}/participants/${binh}`, { me: true, qr: { bin: '970436', account: '1111111111' } })).statusCode, 400);
  assert.equal((await req(M, 'PATCH', `${G}/participants/${binh}`, { qr: { bin: '970436', account: '1111111111' } })).statusCode, 404);
  assert.equal((await req(M, 'PATCH', `${G}/participants/${binh}`, { displayName: 'Bình (M)' })).statusCode, 404);
  await assert.rejects(asRuntime(M.userId, t => t.query('update split_participants set user_id = $1 where id = $2', [M.userId, binh])), /0 rows|row-level|set at creation/).catch(async () => {
    // RLS hides the row from M, so the update touches nothing: the link must be unchanged either way
  });
  // even the creator cannot link an existing participant to a user (trigger)
  await assert.rejects(asRuntime(A.userId, t => t.query('update split_participants set user_id = $1 where id = $2', [A.userId, binh])), /set at creation/);
  assert.equal((await h.owner('select user_id from split_participants where id = $1', [binh]))[0].user_id, null);
  assert.equal((await req(A, 'PATCH', `${G}/participants/${binh}`, { qr: { bin: '970436', account: '2222222222', name: 'BINH' } })).statusCode, 200);
  const d = (await req(A, 'GET', G)).json();
  assert.equal(d.participants.find((p: any) => p.id === binh).qr.account, '2222222222');
});

test('#2 removing a member kills their open invites and unlinks their participants (and payout details)', async () => {
  await h.owner(`update memberships set role = 'admin' where household_id = $1 and user_id = $2`, [F, M.userId]);
  const { token } = (await req(M, 'POST', `${FH}/invites`, { role: 'member' })).json();
  const gid = (await req(M, 'POST', `${FH}/splits`, { name: 'Của M', myName: 'Mai' })).json().id;
  const mine = (await req(M, 'GET', `${FH}/splits/${gid}`)).json().participants[0].id;
  assert.equal((await req(M, 'PATCH', `${FH}/splits/${gid}/participants/${mine}`, { qr: { bin: '970436', account: '3333333333' } })).statusCode, 200);
  assert.equal((await req(A, 'DELETE', `${FH}/members/${M.userId}`)).statusCode, 200);
  const r = await req(C, 'POST', '/v1/invites/accept', { token });
  assert.equal(r.statusCode, 404); assert.equal(r.json().error, 'invalid_invite');
  const [p] = await h.owner('select user_id, qr_bin, qr_account from split_participants where id = $1', [mine]);
  assert.deepEqual({ ...p }, { user_id: null, qr_bin: null, qr_account: null });
  // an invite whose creator was demoted below the invited role also dies (accept re-checks the inviter)
  await join(M, 'admin');
  const adminLink = (await req(M, 'POST', `${FH}/invites`, { role: 'member' })).json().token;
  await h.owner(`update memberships set role = 'member' where household_id = $1 and user_id = $2`, [F, M.userId]);
  assert.equal((await req(C, 'POST', '/v1/invites/accept', { token: adminLink })).statusCode, 404);
});

test('#3 per-item caps; totals that cannot be computed exactly leave the lists readable', async () => {
  const cap = 100_000_000_000_000;
  const add = (value: number) => req(A, 'POST', `${FH}/assets`, { name: 'x', kind: 'other', value });
  assert.equal((await add(cap + 1)).statusCode, 400);
  assert.equal((await add(cap)).statusCode, 201);
  // rows written before the cap existed (or by the owner role) must not brick the page
  await h.owner(`insert into assets(household_id, visibility, name, kind, status, value_minor, ownership_units, created_by)
                 values ($1, 'shared', 'cũ', 'other', 'owned', 9007199254740991, 100000000, $2)`, [F, A.userId]);
  const r = await req(A, 'GET', `${FH}/assets`);
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.json().netWorth, null);
  assert.equal(r.json().assets.length, 2);
  const gid = (await req(A, 'POST', `${FH}/splits`, { name: 'Lớn' })).json().id;
  const p = (await req(A, 'POST', `${FH}/splits/${gid}/participants`, { displayName: 'P' })).json().id;
  assert.equal((await req(A, 'POST', `${FH}/splits/${gid}/expenses`, { payerId: p, amount: 1_000_000_000_001, description: 'x', occurredOn: '2026-12-01', split: { mode: 'equal', participantIds: [p] } })).statusCode, 400);
});

test('#5 an archived group is frozen in the database; reopening it unfreezes; deleting it still works', async () => {
  const gid = (await req(A, 'POST', `${FH}/splits`, { name: 'Lưu trữ', myName: 'An' })).json().id;
  const G = `${FH}/splits/${gid}`;
  const an = (await req(A, 'GET', G)).json().participants[0].id;
  const bo = (await req(A, 'POST', `${G}/participants`, { displayName: 'Bố' })).json().id;
  const e = (await req(A, 'POST', `${G}/expenses`, { payerId: an, amount: 100, description: 'x', occurredOn: '2026-12-01', split: { mode: 'equal', participantIds: [an, bo] } })).json().id;
  const s = (await req(A, 'POST', `${G}/settlements`, { fromId: bo, toId: an, amount: 50, settledOn: '2026-12-02' })).json().id;
  assert.equal((await req(A, 'PATCH', G, { archived: true })).statusCode, 200);
  for (const [m, url, body] of [['POST', `${G}/participants`, { displayName: 'Mới' }], ['PATCH', `${G}/participants/${bo}`, { displayName: 'Bố già' }],
    ['DELETE', `${G}/participants/${bo}`, undefined], ['POST', `${G}/settlements`, { fromId: bo, toId: an, amount: 1, settledOn: '2026-12-03' }],
    ['DELETE', `${G}/settlements/${s}`, undefined], ['DELETE', `${G}/expenses/${e}`, undefined]] as const) {
    const r = await req(A, m, url, body);
    assert.equal(r.statusCode, 409, `${m} ${url}: ${r.body}`); assert.equal(r.json().error, 'archived');
  }
  assert.equal((await req(A, 'PATCH', G, { archived: false })).statusCode, 200);
  assert.equal((await req(A, 'DELETE', `${G}/settlements/${s}`)).statusCode, 200);
  assert.equal((await req(A, 'PATCH', G, { archived: true })).statusCode, 200);
  assert.equal((await req(A, 'DELETE', G)).statusCode, 200);
  assert.equal((await h.owner('select count(*)::int n from split_expenses where group_id = $1', [gid]))[0].n, 0);
});

test('#7 calculator traffic has its own rate bucket and cannot block sign-in', async () => {
  const h2 = await harness({ authRatePerMinute: 2 });
  try {
    const calc = () => h2.app.inject({ method: 'POST', url: '/v1/calc/loan-schedule', payload: { principal: 1_000_000, rate: '10', months: 12 } });
    await calc(); await calc();
    assert.equal((await calc()).statusCode, 429);
    const start = await h2.app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email: 'rv-rate@example.test' } });
    assert.equal(start.statusCode, 200, start.body);
  } finally { await h2.close(); }
});
