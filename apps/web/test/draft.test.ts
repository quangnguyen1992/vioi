import test from 'node:test';
import assert from 'node:assert/strict';
import { dayFromText, noteFromText } from '../lib/draft.ts';

test('dayFromText reads Vietnamese day words relative to today', () => {
  assert.equal(dayFromText('65k Highlands sáng nay', '2026-12-01'), '2026-12-01');
  assert.equal(dayFromText('Grab 45k tối qua', '2026-12-01'), '2026-11-30');
  assert.equal(dayFromText('HÔM QUA ăn phở 50k', '2026-01-01'), '2025-12-31');
  assert.equal(dayFromText('điện 800k hôm kia', '2026-03-01'), '2026-02-27');
  assert.equal(dayFromText('ăn phở tối hôm qua 50k', '2026-12-01'), '2026-11-30');
  assert.equal(dayFromText('cà phê 30k', '2026-12-01'), undefined);
  assert.equal(dayFromText('quán Hôm Quaxx 30k', '2026-12-01'), undefined);   // only whole words
});

test('noteFromText drops the amount and day words and keeps the rest', () => {
  assert.equal(noteFromText('65k Highlands sáng nay'), 'Highlands');
  assert.equal(noteFromText('lương 15 triệu'), 'Lương');
  assert.equal(noteFromText('tiền nhà 5tr5 hôm qua'), 'Tiền nhà');
  assert.equal(noteFromText('mua sách 1 triệu rưỡi'), 'Mua sách');
  assert.equal(noteFromText('ăn tối 200 nghìn đồng, tối qua'), 'Ăn tối');
  assert.equal(noteFromText('60.000đ gửi xe'), 'Gửi xe');
  assert.equal(noteFromText('ăn phở tối hôm qua 50k'), 'Ăn phở');
  assert.equal(noteFromText('sáng hôm nay cà phê 30k'), 'Cà phê');
  assert.equal(noteFromText('cà phê sáng 45k'), 'Cà phê sáng');
  assert.equal(noteFromText('65k'), '');
  assert.equal(noteFromText('phở 2 bát 100k'), 'Phở 2 bát');                    // small counts stay
});
