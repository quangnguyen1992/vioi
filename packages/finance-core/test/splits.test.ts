// M3 Chia tiền: group balances, simplified settle-up transfers, VietQR payloads.
// Threats: rounding that creates or destroys money, a settle-up plan that does not clear every balance,
// non-deterministic plans (two devices showing different instructions), malformed QR fields (injection of
// extra EMV tags through the memo), amounts that overflow. Expected numbers are worked out by hand here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupBalances, settleUp, vietQr, crc16ccitt, FinanceError } from '../src/index.ts';

const P = ['an', 'binh', 'chi'];

test('balances: payer is credited, shares debited, settlements move both sides; total is zero', () => {
  const b = groupBalances(P, [
    { payer: 'an', shares: { an: 100_000, binh: 100_000, chi: 100_000 } },   // An paid 300k for three
    { payer: 'binh', shares: { an: 30_000, binh: 30_000 } },                    // Bình paid 60k for two
  ], [{ from: 'chi', to: 'an', amount: 50_000 }]);                              // Chi paid An back 50k
  // an: +300 -100 -30 -50 = 120; binh: +60 -100 -30 = -70; chi: -100 +50 = -50
  assert.deepEqual(b, { an: 120_000, binh: -70_000, chi: -50_000 });
  assert.equal(Object.values(b).reduce((s, x) => s + x, 0), 0);
});

test('balances refuse unknown participants and non-integer amounts', () => {
  assert.throws(() => groupBalances(P, [{ payer: 'dung', shares: { an: 1 } }], []), FinanceError);
  assert.throws(() => groupBalances(P, [{ payer: 'an', shares: { zed: 1 } }], []), FinanceError);
  assert.throws(() => groupBalances(P, [], [{ from: 'an', to: 'an', amount: 1 }]), FinanceError);
  assert.throws(() => groupBalances(P, [{ payer: 'an', shares: { binh: 1.5 } }], []), FinanceError);
});

test('settleUp clears every balance with at most n-1 transfers, deterministic', () => {
  const plan = settleUp({ an: 120_000, binh: -70_000, chi: -50_000 });
  assert.deepEqual(plan, [{ from: 'binh', to: 'an', amount: 70_000 }, { from: 'chi', to: 'an', amount: 50_000 }]);
  const b = { a: 500, b: -100, c: -100, d: -300, e: 0 };
  const p1 = settleUp(b), p2 = settleUp({ e: 0, d: -300, c: -100, b: -100, a: 500 });
  assert.deepEqual(p1, p2);
  assert.ok(p1.length <= 4);
  const after: Record<string, number> = { ...b };
  for (const t of p1) { after[t.from]! += t.amount; after[t.to]! -= t.amount; assert.ok(t.amount > 0); }
  assert.ok(Object.values(after).every(v => v === 0));
  assert.deepEqual(settleUp({ a: 0, b: 0 }), []);
  assert.throws(() => settleUp({ a: 10, b: -9 }), FinanceError);   // must sum to zero
});

test('crc16ccitt matches the CRC-16/CCITT-FALSE check value', () => {
  assert.equal(crc16ccitt('123456789'), '29B1');
});

const tlv = (s: string) => {   // parse EMV TLV back into [tag, value] pairs
  const out: [string, string][] = [];
  for (let i = 0; i < s.length;) { const t = s.slice(i, i + 2), n = Number(s.slice(i + 2, i + 4)); out.push([t, s.slice(i + 4, i + 4 + n)]); i += 4 + n; }
  return out;
};

test('vietQr builds a NAPAS VietQR transfer payload with a valid CRC', () => {
  const q = vietQr({ bin: '970436', account: '0123456789', amount: 70_000, memo: 'Chia tien an toi' });
  const f = Object.fromEntries(tlv(q));
  assert.equal(f['00'], '01');
  assert.equal(f['01'], '12');                                   // dynamic: has an amount
  const m = Object.fromEntries(tlv(f['38']!));
  assert.equal(m['00'], 'A000000727');
  assert.deepEqual(Object.fromEntries(tlv(m['01']!)), { '00': '970436', '01': '0123456789' });
  assert.equal(m['02'], 'QRIBFTTA');
  assert.equal(f['53'], '704'); assert.equal(f['54'], '70000'); assert.equal(f['58'], 'VN');
  assert.equal(Object.fromEntries(tlv(f['62']!))['08'], 'Chia tien an toi');
  assert.equal(f['63'], crc16ccitt(q.slice(0, -4)));
  assert.equal(Object.fromEntries(tlv(vietQr({ bin: '970436', account: '0123456789' })))['01'], '11');   // static
});

test('vietQr strips accents and refuses fields that could smuggle EMV data', () => {
  const q = vietQr({ bin: '970436', account: '0123456789', amount: 1, memo: 'Ăn tối 6304ABCD' });
  assert.equal(Object.fromEntries(tlv(Object.fromEntries(tlv(q))['62']!))['08'], 'An toi 6304ABCD');
  assert.equal(tlv(q).filter(([t]) => t === '63').length, 1);
  for (const bad of [{ bin: '97043', account: '1' }, { bin: '970436', account: '' }, { bin: '970436', account: '12-34' },
    { bin: '970436', account: '1'.repeat(20) }, { bin: '970436', account: '1', amount: 0 }, { bin: '970436', account: '1', amount: 1.5 }])
    assert.throws(() => vietQr(bad as any), FinanceError, JSON.stringify(bad));
  assert.equal(Object.fromEntries(tlv(Object.fromEntries(tlv(vietQr({ bin: '970436', account: '1', memo: 'x'.repeat(80) })))['62']!))['08']!.length, 25);
});
