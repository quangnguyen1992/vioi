import test from 'node:test';
import assert from 'node:assert/strict';
import { vnd, parseAmountInput, currentMonth, shiftMonth, monthLabel, dateLabel, flow } from '../lib/format.ts';
import { api, ApiFailure, messageFor, CSRF_HEADER } from '../lib/api.ts';

test('vnd formats whole đồng exactly, with a real minus sign', () => {
  assert.equal(vnd(0), '0 ₫');
  assert.equal(vnd(1_250_000), '1.250.000 ₫');
  assert.equal(vnd(-65_000), '−65.000 ₫');
  assert.equal(vnd(500, { sign: true }), '+500 ₫');
  assert.equal(vnd(9_007_199_254_740_991), '9.007.199.254.740.991 ₫');
  assert.equal(vnd(123, { hidden: true }), '•••••• ₫');
  assert.throws(() => vnd(1.5)); assert.throws(() => vnd(Number.MAX_SAFE_INTEGER + 1));
});

test('amount input accepts plain, grouped and k forms; rejects decimals and junk', () => {
  for (const [s, v] of [['65000', 65_000], ['65.000', 65_000], ['1,250,000', 1_250_000], ['65k', 65_000], [' 2.000.000 đ ', 2_000_000], ['1,2tr', 1_200_000], ['1.5 triệu', 1_500_000], ['2 tỷ', 2_000_000_000], ['1,25tr', 1_250_000], ['250 nghìn', 250_000], ['0,5k', 500]] as const) assert.equal(parseAmountInput(s), v, s);
  for (const s of ['', '0', '1.5', '12.34', '-5', '1,2345tr', '1.000.000tr', 'tr', '0tr', '12345tr', 'abc', '1.0000', '9999999999999999']) assert.equal(parseAmountInput(s), null, s);
});

test('months and dates use Vietnam time', () => {
  assert.equal(currentMonth(Date.UTC(2026, 10, 30, 18)), '2026-12');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(monthLabel('2026-03'), 'Tháng 3/2026');
  assert.equal(dateLabel('2026-11-05'), '05/11/2026');
});

test('api client: CSRF header on unsafe methods only, errors become polite messages', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (status: number, body: unknown) => (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
  await api('/v1/me', {}, fake(200, {}));
  assert.equal((calls[0]!.init.headers as Record<string, string>)[CSRF_HEADER], undefined);
  await api('/v1/x', { method: 'POST', body: { a: 1 } }, fake(200, {}));
  assert.equal((calls[1]!.init.headers as Record<string, string>)[CSRF_HEADER], '1');
  assert.equal(calls[1]!.init.credentials, 'same-origin');
  await assert.rejects(api('/v1/x', { method: 'POST', body: {} }, fake(409, { error: 'idempotency_mismatch' })), (e: ApiFailure) => e.status === 409 && /nội dung khác/.test(e.message));
  assert.match(messageFor('weird', 503), /sự cố/);
  assert.match(messageFor('weird', 429), /hơi nhanh/);
});

test('flow reads from the credited account to the debited one', () => {
  assert.deepEqual(flow([{ account_id: 'food', debit: 65000, credit: 0 }, { account_id: 'wallet', debit: 0, credit: 65000 }]), ['wallet', 'food']);
});

test('pickHousehold: remembered if still a member, else personal, else first, else null', async () => {
  const { pickHousehold } = await import('../lib/pick.ts');
  const hs = [{ id: 'g', name: 'Nhóm', kind: 'group', role: 'member' }, { id: 'p', name: 'Cá nhân', kind: 'personal', role: 'owner' }];
  assert.equal(pickHousehold(hs, 'g')!.id, 'g');
  assert.equal(pickHousehold(hs, 'gone')!.id, 'p');
  assert.equal(pickHousehold([hs[0]!], null)!.id, 'g');
  assert.equal(pickHousehold([], null), null);
});

test('longDate: Vietnamese weekday and day of month', async () => {
  const { longDate } = await import('../lib/format.ts');
  assert.equal(longDate('2026-12-01'), 'Thứ ba, 1 tháng 12');
  assert.equal(longDate('2026-11-29'), 'Chủ nhật, 29 tháng 11');
  assert.equal(longDate('2024-02-29'), 'Thứ năm, 29 tháng 2');
});
