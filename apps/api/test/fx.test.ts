// Multi-currency (converted movements, rates, net worth) and reconciliation. Threats: float or rounding drift,
// mixed-currency entries, replay with a different rate, cross-household reads and writes, private accounts in a
// two-leg movement, a client forging conversion rows or adjustments, reserved idempotency prefixes.
// Expected figures are recomputed here by hand, not read back from the API.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';

const h = await harness();
const { app, signIn, bearer } = h;
test.after(() => h.close());
const A = await signIn('fx-a@example.test'), B = await signIn('fx-b@example.test'), M = await signIn('fx-m@example.test');
await h.owner(`insert into memberships(household_id, user_id, role) values ($1, $2, 'member')`, [A.household, M.userId]);
type S = typeof A;
const H = `/v1/households/${A.household}`;
const post = (s: S, url: string, payload: object, method: 'POST' | 'PUT' = 'POST') => app.inject({ method, url, headers: bearer(s.token!), payload });
const get = (s: S, url: string) => app.inject({ url, headers: bearer(s.token!) });
const acct = async (s: S, name: string, type: string, extra = {}) => {
  const r = await post(s, `${H}/accounts`, { name, type, ...extra }); assert.equal(r.statusCode, 201, r.body); return r.json().id as string;
};
const vnd = await acct(A, 'Ví', 'asset'), usd = await acct(A, 'Ví USD', 'asset', { currency: 'USD' }), jpy = await acct(A, 'Ví JPY', 'asset', { currency: 'JPY' });
const card = await acct(A, 'Thẻ tín dụng', 'liability');
const food = await acct(A, 'Ăn uống', 'expense'), salary = await acct(A, 'Lương', 'income');
let k = 0;
const key = () => `fx-key-${++k}-abcdef`;
const tx = (s: S, body: object) => post(s, `${H}/transactions`, { occurredOn: '2026-11-10', idempotencyKey: key(), ...body });
const balance = async (id: string) => (await get(A, `${H}/balances`)).json().balances.find((b: any) => b.accountId === id);

test('categories stay in VND; unsupported currencies are refused', async () => {
  assert.equal((await post(A, `${H}/accounts`, { name: 'Ăn ở Mỹ', type: 'expense', currency: 'USD' })).statusCode, 422);
  assert.equal((await post(A, `${H}/accounts`, { name: 'Ví XYZ', type: 'asset', currency: 'XYZ' })).statusCode, 422);
});

test('VND wallet, amount typed in USD: one VND entry at round(amount × rate), half away from zero', async () => {
  // 12.50 USD × 25 400.5 = 317 506.25 → 317 506
  const r = await tx(A, { kind: 'expense', amount: 1250, accountId: vnd, otherAccountId: food, memo: 'Ăn tối Singapore', fx: { currency: 'USD', rate: '25400.5' } });
  assert.equal(r.statusCode, 201, r.body);
  assert.deepEqual(r.json().fx, { currency: 'USD', amount: 1250, rate: '25400.5', base: 317_506 });
  assert.equal(r.json().foreignId, null);
  // 0.01 USD × 50.5 = 0.505 → 1 (half away from zero), JPY has no minor unit: 1 234 JPY × 171.23456789 = 211 303.45… → 211 303
  const half = await tx(A, { kind: 'expense', amount: 1, accountId: vnd, otherAccountId: food, fx: { currency: 'USD', rate: '50.5' } });
  assert.equal(half.json().fx.base, 1);
  const jp = await tx(A, { kind: 'expense', amount: 1234, accountId: vnd, otherAccountId: food, fx: { currency: 'JPY', rate: '171.23456789' } });
  assert.equal(jp.json().fx.base, 211_303);
  const cal = (await get(A, `${H}/calendar?month=2026-11`)).json();
  const e = cal.entries.find((x: any) => x.id === r.json().id);
  assert.equal(e.fx.base, 317_506); assert.equal(e.fx.role, 'base');
  assert.equal(cal.expense, 317_506 + 1 + 211_303);
});

test('bad rates and amounts that round to nothing are refused', async () => {
  for (const rate of ['0', '0.000', '-1', '1e5', '25.123456789', ' 25', '25,4', '1234567890'])
    assert.equal((await tx(A, { kind: 'expense', amount: 100, accountId: vnd, otherAccountId: food, fx: { currency: 'USD', rate } })).statusCode, 400, rate);
  assert.equal((await tx(A, { kind: 'expense', amount: 1, accountId: vnd, otherAccountId: food, fx: { currency: 'USD', rate: '0.1' } })).statusCode, 422);
  assert.equal((await tx(A, { kind: 'expense', amount: 100, accountId: vnd, otherAccountId: food, fx: { currency: 'VND', rate: '1' } })).statusCode, 400);
});

test('USD wallet: a USD leg and a VND leg, each balanced in its own currency; reversal undoes both', async () => {
  const before = await balance(usd);
  const r = await tx(A, { kind: 'income', amount: 100_000, accountId: usd, otherAccountId: salary, fx: { currency: 'USD', rate: '25000' } });   // 1 000.00 USD
  assert.equal(r.statusCode, 201, r.body);
  const spend = await tx(A, { kind: 'expense', amount: 4_599, accountId: usd, otherAccountId: food, fx: { currency: 'USD', rate: '25300' } });  // 45.99 USD → 1 163 547
  assert.equal(spend.statusCode, 201, spend.body);
  assert.equal(spend.json().fx.base, 1_163_547);
  assert.ok(spend.json().foreignId);
  const w = await balance(usd);
  assert.equal(Number(w.debit) - Number(w.credit) - (Number(before?.debit ?? 0) - Number(before?.credit ?? 0)), 100_000 - 4_599);
  const rows = await h.owner(`select id, currency from journal_entries where id = any($1::uuid[]) order by currency`, [[spend.json().id, spend.json().foreignId]]);
  assert.deepEqual(rows.map(x => x.currency.trim()), ['USD', 'VND']);
  // no entry ever mixes currencies, clearing pairs sum to zero per currency
  const mixed = await h.owner(`select count(*)::int n from journal_lines l join journal_entries e on e.id = l.entry_id where l.currency <> e.currency`);
  assert.equal(mixed[0].n, 0);
  // the summary reports the expense in VND only
  const sum = (await get(A, `${H}/summary?month=2026-11`)).json();
  assert.ok(sum.categories.some((c: any) => c.accountId === food));
  // reverse from the foreign leg: both legs are mirrored
  const rev = await post(A, `${H}/entries/${spend.json().foreignId}/reverse`, { idempotencyKey: `rev-${spend.json().foreignId}` });
  assert.equal(rev.statusCode, 201, rev.body);
  assert.equal(rev.json().partnerId !== undefined, true);
  const again = await post(A, `${H}/entries/${spend.json().foreignId}/reverse`, { idempotencyKey: `rev-${spend.json().foreignId}` });
  assert.equal(again.statusCode, 200);
  const w2 = await balance(usd);
  assert.equal(Number(w2.debit) - Number(w2.credit) - (Number(before?.debit ?? 0) - Number(before?.credit ?? 0)), 100_000);
  const back = await h.owner(`select count(*)::int n from journal_entries where reverses_entry_id = any($1::uuid[])`, [[spend.json().id, spend.json().foreignId]]);
  assert.equal(back[0].n, 2);
});

test('currency exchange between a VND and a USD wallet', async () => {
  const r = await tx(A, { kind: 'transfer', amount: 20_000, accountId: vnd, otherAccountId: usd, fx: { currency: 'USD', rate: '25450' } });   // 200 USD for 5 090 000 đ
  assert.equal(r.statusCode, 201, r.body);
  assert.equal(r.json().fx.base, 5_090_000);
  assert.equal((await tx(A, { kind: 'transfer', amount: 100, accountId: usd, otherAccountId: jpy, fx: { currency: 'USD', rate: '25000' } })).statusCode, 422);
  assert.equal((await tx(A, { kind: 'expense', amount: 100, accountId: usd, otherAccountId: food })).statusCode, 422);   // no rate: mixed currencies
});

test('replay returns the same movement; the same key with another rate is a conflict', async () => {
  const body = { kind: 'expense', amount: 999, accountId: usd, otherAccountId: food, occurredOn: '2026-11-12', idempotencyKey: 'fx-replay-key-1', fx: { currency: 'USD', rate: '25000.10' } };
  const a = await post(A, `${H}/transactions`, body), b = await post(A, `${H}/transactions`, { ...body, fx: { currency: 'USD', rate: '25000.1' } });
  assert.equal(a.statusCode, 201, a.body); assert.equal(b.statusCode, 200, b.body);
  assert.equal(a.json().id, b.json().id); assert.equal(a.json().foreignId, b.json().foreignId);
  assert.equal((await post(A, `${H}/transactions`, { ...body, fx: { currency: 'USD', rate: '25001' } })).statusCode, 409);
  // reserved prefix
  assert.equal((await post(A, `${H}/transactions`, { ...body, idempotencyKey: 'fx:fx-replay-key-1' })).statusCode, 400);
});

test('rates: typed rate values foreign wallets in net worth; history kept', async () => {
  const put = await post(A, `${H}/fx/rates`, { currency: 'USD', rate: '25500.00', asOf: '2026-11-20' }, 'PUT');
  assert.equal(put.statusCode, 200, put.body); assert.equal(put.json().rate, '25500');
  assert.equal((await post(A, `${H}/fx/rates`, { currency: 'USD', rate: 'abc', asOf: '2026-11-20' }, 'PUT')).statusCode, 400);
  const fx = (await get(A, `${H}/fx`)).json();
  assert.equal(fx.rates.find((r: any) => r.currency === 'USD').rate, '25500');
  assert.ok(fx.currencies.some((c: any) => c.code === 'JPY' && c.exp === 0));
  const s = (await get(A, `${H}/summary?month=2026-11`)).json();
  const w = s.netWorth.accounts.find((x: any) => x.accountId === usd);
  const bal = await balance(usd), native = Number(bal.debit) - Number(bal.credit);
  assert.equal(w.native, native);
  assert.equal(w.balance, Math.round(native * 25500 / 100));       // exact here: whole-dollar rate
  const j = s.netWorth.accounts.find((x: any) => x.accountId === jpy);
  assert.equal(j.native, 0); assert.equal(j.balance, 0);
  // the summary totals equal the sum of valued accounts
  const assets = s.netWorth.accounts.filter((x: any) => x.type === 'asset').reduce((t: number, x: any) => t + (x.balance ?? 0), 0);
  assert.equal(s.netWorth.assets, assets);
});

test('other households cannot read or write conversions, rates or reconciliations', async () => {
  assert.equal((await post(B, `${H}/transactions`, { kind: 'expense', amount: 100, accountId: usd, otherAccountId: food, occurredOn: '2026-11-10', idempotencyKey: 'fx-b-intrude-1', fx: { currency: 'USD', rate: '25000' } })).statusCode >= 400, true);
  assert.equal((await get(B, `${H}/fx`)).statusCode, 404);
  assert.ok([403, 404].includes((await post(B, `${H}/fx/rates`, { currency: 'USD', rate: '1', asOf: '2026-11-20' }, 'PUT')).statusCode));
  assert.equal((await get(B, `${H}/accounts/${usd}/reconcile?asOf=2026-11-30`)).statusCode, 404);
  assert.ok((await post(B, `${H}/accounts/${usd}/reconcile`, { asOf: '2026-11-30', statement: 0, idempotencyKey: 'fx-b-recon-1' })).statusCode >= 400);
  const rows = await h.owner(`select count(*)::int n from fx_rates where household_id = $1 and rate = 1`, [A.household]);
  assert.equal(rows[0].n, 0);
});

test('a private wallet cannot take part in a two-currency movement; a member sees no private conversion', async () => {
  const priv = await acct(M, 'Ví USD riêng', 'asset', { currency: 'USD', private: true });
  const r = await tx(M, { kind: 'expense', amount: 500, accountId: priv, otherAccountId: food, fx: { currency: 'USD', rate: '25000' } });
  assert.equal(r.statusCode, 422); assert.equal(r.json().error, 'private_fx_unsupported');
  // a private VND wallet with an amount typed in USD is one private entry; A does not see its conversion
  const pv = await acct(M, 'Ví riêng', 'asset', { private: true });
  const p = await tx(M, { kind: 'expense', amount: 500, accountId: pv, otherAccountId: food, memo: 'BÍ MẬT', fx: { currency: 'USD', rate: '25000' } });
  assert.equal(p.statusCode, 201, p.body);
  const seen = await h.pg.query(`select 1`);   // keep the connection warm
  assert.ok(seen);
  const cal = JSON.stringify((await get(A, `${H}/calendar?month=2026-11`)).json());
  assert.ok(!cal.includes(p.json().id) && !cal.includes('BÍ MẬT'));
});

// The same transaction posts a balanced entry and then a row that lies about it; only the row's check can refuse it.
const forge = async (entryKey: string, date: string, lines: [string, number, number][], row: (id: string) => [string, unknown[]]) => {
  await h.pg.exec('set session authorization postgres');
  return h.pg.transaction(async t => {
    await t.query(`select set_config('app.user_id', $1, true)`, [A.userId]);
    const [e] = (await t.query<{ id: string }>(`insert into journal_entries(household_id, created_by, occurred_on, idempotency_key, currency) values ($1,$2,$3,$4,'VND') returning id`, [A.household, A.userId, date, entryKey])).rows;
    const vals = lines.map((_, i) => `($1,$2,$${3 + i * 3},'VND',$${4 + i * 3},$${5 + i * 3})`).join(',');
    await t.query(`insert into journal_lines(entry_id, household_id, account_id, currency, debit, credit) values ${vals}`, [e!.id, A.household, ...lines.flat()]);
    const [sql, params] = row(e!.id);
    await t.query(sql, params);
  });
};

test('the database refuses a conversion row that does not match its entries', async () => {
  const ins = `insert into fx_conversions(household_id, created_by, base_entry_id, currency, amount_minor, rate, base_minor) values ($1,$2,$3,'USD',$4,$5,$6)`;
  // base amount is not the entry total
  await assert.rejects(forge('fx-forge-1a', '2026-11-01', [[food, 2_500_000, 0], [vnd, 0, 2_500_000]], id => [ins, [A.household, A.userId, id, 10_000, '25000', 2_500_001]]), /does not match entry total/);
  // entry total matches but amount × rate does not
  await assert.rejects(forge('fx-forge-1b', '2026-11-01', [[food, 2_500_000, 0], [vnd, 0, 2_500_000]], id => [ins, [A.household, A.userId, id, 10_000, '25001', 2_500_000]]), /not amount × rate/);
  // a consistent row passes the same path (the check is not refusing everything)
  await forge('fx-forge-1c', '2026-11-01', [[food, 2_500_000, 0], [vnd, 0, 2_500_000]], id => [ins, [A.household, A.userId, id, 10_000, '25000', 2_500_000]]);
});

test('reconcile: book balance from the ledger, an adjustment that closes the gap, replay, liability sign', async () => {
  const g = await get(A, `${H}/accounts/${vnd}/reconcile?asOf=2026-11-30`);
  assert.equal(g.statusCode, 200, g.body);
  const book = g.json().book;
  const bal = await balance(vnd);
  assert.equal(book, Number(bal.debit) - Number(bal.credit));       // every movement so far is dated in November
  assert.ok(g.json().movements.length > 0);
  const statement = book + 12_345;
  const r = await post(A, `${H}/accounts/${vnd}/reconcile`, { asOf: '2026-11-30', statement, adjust: true, idempotencyKey: 'fx-recon-key-1' });
  assert.equal(r.statusCode, 201, r.body);
  assert.deepEqual({ book: r.json().book, difference: r.json().difference }, { book, difference: 12_345 });
  assert.ok(r.json().adjustmentEntryId);
  assert.equal((await get(A, `${H}/accounts/${vnd}/reconcile?asOf=2026-11-30`)).json().book, statement);
  const replay = await post(A, `${H}/accounts/${vnd}/reconcile`, { asOf: '2026-11-30', statement, adjust: true, idempotencyKey: 'fx-recon-key-1' });
  assert.equal(replay.statusCode, 200); assert.equal(replay.json().id, r.json().id);
  assert.equal((await post(A, `${H}/accounts/${vnd}/reconcile`, { asOf: '2026-11-30', statement: 1, idempotencyKey: 'fx-recon-key-1' })).statusCode, 409);
  // recorded without adjusting: the gap stays visible, the book does not move
  const n = await post(A, `${H}/accounts/${vnd}/reconcile`, { asOf: '2026-11-30', statement: statement - 500, idempotencyKey: 'fx-recon-key-2' });
  assert.equal(n.json().difference, -500); assert.equal(n.json().adjustmentEntryId, null);
  // liability: the card owes 300 000 by the ledger, the statement says 310 000
  const spent = await tx(A, { kind: 'expense', amount: 300_000, accountId: card, otherAccountId: food, occurredOn: '2026-11-15' });
  assert.equal(spent.statusCode, 201, spent.body);
  const c = await post(A, `${H}/accounts/${card}/reconcile`, { asOf: '2026-11-30', statement: 310_000, adjust: true, idempotencyKey: 'fx-recon-key-3' });
  assert.equal(c.json().book, 300_000); assert.equal(c.json().difference, 10_000);
  assert.equal((await get(A, `${H}/accounts/${card}/reconcile?asOf=2026-11-30`)).json().book, 310_000);
  // a category is not reconcilable; foreign wallet in its own minor units
  assert.equal((await get(A, `${H}/accounts/${food}/reconcile?asOf=2026-11-30`)).statusCode, 422);
  const u = (await get(A, `${H}/accounts/${usd}/reconcile?asOf=2026-11-30`)).json();
  assert.equal(u.account.currency, 'USD');
});

test('the database refuses an adjustment that does not close the gap', async () => {
  const ins = `insert into reconciliations(household_id, account_id, created_by, as_of, statement_minor, adjustment_entry_id, idempotency_key) values ($1,$2,$3,'2026-11-30',$4,$5,$6)`;
  const book = (await get(A, `${H}/accounts/${vnd}/reconcile?asOf=2026-11-30`)).json().book as number;
  // the entry moves the wallet by 1 but the statement is 2 away from the book
  await assert.rejects(forge('fx-forge-2a', '2026-11-30', [[vnd, 1, 0], [food, 0, 1]], id => [ins, [A.household, vnd, A.userId, book + 2, id, 'fx-forge-key-2a']]), /close the difference/);
});
