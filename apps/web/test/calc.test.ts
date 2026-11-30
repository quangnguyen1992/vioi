import test from 'node:test';
import assert from 'node:assert/strict';
import { press, evaluate, pretty, hasOp, type Key } from '../lib/calc.ts';
import { compact, dayLabel, shiftDay, monthGrid } from '../lib/format.ts';
import { categoryLook, rankTone, plain } from '../lib/categories.ts';

const type = (keys: Key[]) => keys.reduce(press, '');

test('keypad builds expressions: no leading operator or zeros, operator replaces operator, DEL and AC', () => {
  assert.equal(type(['+', '6', '5', '000']), '65000');
  assert.equal(type(['0', '0', '7']), '7');
  assert.equal(type(['000']), '0');
  assert.equal(type(['5', '+', '×']), '5×');
  assert.equal(type(['1', '2', 'DEL']), '1');
  assert.equal(type(['1', '+', '2', 'AC']), '');
  assert.equal(type(Array(20).fill('9') as Key[]).length, 15);   // one number holds at most 15 digits
  assert.ok(hasOp('1+2') && !hasOp('12'));
});

test('evaluate: precedence, exact integers, division rounds half away from zero, failures are null', () => {
  assert.equal(evaluate('65000+20000'), 85_000);
  assert.equal(evaluate('100000−20000×2'), 60_000);
  assert.equal(evaluate('100000÷3'), 33_333);
  assert.equal(evaluate('5÷2'), 3);
  assert.equal(evaluate('7÷2×2'), 7);                // exact within a term, rounded once
  assert.equal(evaluate('6÷4×2'), 3);
  assert.equal(evaluate('10÷3×3'), 10);
  assert.equal(evaluate('10÷3+10÷3'), 6);            // each term rounds once: 3 + 3
  assert.equal(evaluate('1000+'), 1_000);            // trailing operator ignored
  assert.equal(evaluate('5÷0'), null);
  assert.equal(evaluate('1000−5000'), null);         // not a positive amount
  assert.equal(evaluate('0'), null);
  assert.equal(evaluate(''), null);
  assert.equal(evaluate('999999999999999×999999999999999'), null); // beyond safe integers
  assert.equal(evaluate('9007199254740991'), Number.MAX_SAFE_INTEGER);
  assert.equal(pretty('65000+1250000'), '65.000 + 1.250.000');
});

test('compact amounts truncate, never round up', () => {
  assert.equal(compact(0), '0'); assert.equal(compact(950), '950');
  assert.equal(compact(65_000), '65k'); assert.equal(compact(65_900), '65,9k'); assert.equal(compact(1_999), '1,99k');
  assert.equal(compact(1_250_000), '1,25tr'); assert.equal(compact(15_000_000), '15tr'); assert.equal(compact(1_209_000), '1,2tr');
  assert.equal(compact(-2_000_000_000), '−2tỷ'); assert.equal(compact(5, true), '•••');
  assert.throws(() => compact(1.5));
});

test('calendar helpers: weekday labels, day shifts across months, Monday-first grid', () => {
  assert.equal(dayLabel('2026-10-06'), 'Thứ Ba, 06/10/2026');
  assert.equal(dayLabel('2026-11-29', false), 'Chủ nhật, 29/11');
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28'); assert.equal(shiftDay('2024-12-31', 1), '2025-01-01');
  const g = monthGrid('2026-10');                    // 1 October 2026 is a Thursday → three leading blanks
  assert.deepEqual(g.slice(0, 4), [null, null, null, '2026-10-01']);
  assert.equal(g.at(-1), '2026-10-31'); assert.equal(g.filter(Boolean).length, 31);
  assert.equal(monthGrid('2026-02').filter(Boolean).length, 28);
});

test('category look: Vietnamese names with or without diacritics, fallbacks by type', () => {
  assert.equal(plain('Đi lại'), 'di lai');
  assert.equal(categoryLook('Ăn uống', 'expense').glyph, 'food');
  assert.equal(categoryLook('an uong', 'expense').glyph, 'food');
  assert.equal(categoryLook('Nhà hàng', 'expense').glyph, 'food');
  assert.equal(categoryLook('Cà phê', 'expense').glyph, 'coffee');
  assert.equal(categoryLook('Đi lại', 'expense').glyph, 'car');
  assert.equal(categoryLook('Điện thoại', 'expense').glyph, 'phone');
  assert.equal(categoryLook('Tiền điện', 'expense').glyph, 'bill');
  assert.equal(categoryLook('Quần áo', 'expense').glyph, 'shopping');
  assert.equal(categoryLook('Lương', 'income').glyph, 'salary');
  assert.equal(categoryLook('Linh tinh', 'expense').glyph, 'tag');
  assert.equal(categoryLook('Thu khác', 'income').glyph, 'bonus');
  assert.equal(categoryLook('Vietcombank', 'asset').glyph, 'wallet');
  assert.deepEqual([0, 4, 5, 9].map(rankTone), [1, 6, 0, 0]);
});
