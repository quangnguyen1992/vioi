import test from 'node:test';
import assert from 'node:assert/strict';
import { textConcept, nameConcept, suggestCategory, memoKey, parseVietnamese } from '../src/index.ts';

const BOOK = [
  { id: 'food', name: 'Ăn uống', type: 'expense' }, { id: 'coffee', name: 'Cà phê', type: 'expense' },
  { id: 'move', name: 'Đi lại', type: 'expense' }, { id: 'home', name: 'Nhà cửa', type: 'expense' },
  { id: 'bill', name: 'Hoá đơn', type: 'expense' }, { id: 'shop', name: 'Mua sắm', type: 'expense' },
  { id: 'health', name: 'Sức khoẻ', type: 'expense' }, { id: 'edu', name: 'Giáo dục', type: 'expense' },
  { id: 'fun', name: 'Giải trí', type: 'expense' }, { id: 'gift', name: 'Quà tặng', type: 'expense' },
  { id: 'pay', name: 'Lương', type: 'income' }, { id: 'bonus', name: 'Thưởng', type: 'income' }, { id: 'other', name: 'Thu khác', type: 'income' },
  { id: 'wallet', name: 'Tiền mặt', type: 'asset' },
];
const pick = (t: string) => { const p = parseVietnamese(t)!; return suggestCategory(t, p.kind, BOOK)?.account.id ?? null; };

test('every default category is reachable from everyday Vietnamese', () => {
  assert.equal(pick('phở bò 60k'), 'food');
  assert.equal(pick('grabfood 120k'), 'food');
  assert.equal(pick('highlands 59k'), 'coffee');
  assert.equal(pick('tra sua 45k'), 'coffee');
  assert.equal(pick('grab đi làm 72k'), 'move');
  assert.equal(pick('gui xe 5k'), 'move');
  assert.equal(pick('tiền nhà tháng 12 5tr'), 'home');
  assert.equal(pick('tien dien 1tr2'), 'bill');
  assert.equal(pick('nạp điện thoại 100k'), 'bill');        // phone falls back to bills
  assert.equal(pick('shopee 350k'), 'shop');
  assert.equal(pick('mua thuoc 80k'), 'health');
  assert.equal(pick('học phí tiếng anh 3tr'), 'edu');
  assert.equal(pick('netflix 260k'), 'fun');
  assert.equal(pick('khách sạn đà lạt 1tr5'), 'fun');        // travel falls back to entertainment
  assert.equal(pick('mừng cưới 500k'), 'gift');
  assert.equal(pick('lương tháng 11 25tr'), 'pay');
  assert.equal(pick('thưởng tết 10tr'), 'bonus');
});

test('ambiguous folded words are not guessed', () => {
  for (const t of ['qua nha ban 100k', 'toi tra 50k', 'thuong em 200k', 'thuoc ve nhom 300k', 'pho co 90k', 'nha sach lau 40k'])
    assert.notEqual(textConcept(t) === 'gift' || textConcept(t) === 'bonus' || textConcept(t) === 'health', true, t);
  assert.equal(textConcept('chuyển khoản 500k'), null);
  assert.equal(pick('ban ghe 2tr'), null);
});

test('a suggestion never crosses expense and income, and never lands on a wallet', () => {
  assert.equal(suggestCategory('lương 10tr', 'expense', BOOK), null);
  assert.equal(suggestCategory('cà phê 30k', 'income', BOOK), null);
  assert.equal(suggestCategory('cà phê 30k', 'expense', BOOK.filter(a => a.type !== 'expense')), null);
});

test('custom category names are matched by concept, an exact default name wins', () => {
  const book = [{ id: 'a', name: 'Cafe & trà sữa', type: 'expense' }, { id: 'b', name: 'Ăn ngoài', type: 'expense' }];
  assert.equal(suggestCategory('cf 35k', 'expense', book)!.account.id, 'a');
  assert.equal(suggestCategory('cà phê 35k', 'expense', [{ id: 'x', name: 'Đồ ăn', type: 'expense' }])!.account.id, 'x');   // coffee → food
  const two = [{ id: 'p', name: 'Phở', type: 'expense' }, { id: 'q', name: 'Ăn uống', type: 'expense' }];
  assert.equal(suggestCategory('bún chả 50k', 'expense', two)!.account.id, 'q');
  assert.equal(nameConcept('Sức khoẻ'), 'health');
  assert.equal(nameConcept('Linh tinh'), null);
});

test('memo key ignores amount and accents', () => {
  assert.equal(memoKey('Cà phê sáng 45k'), 'ca phe sang');
  assert.equal(memoKey('ca phe sang 50.000đ'), 'ca phe sang');
  assert.equal(memoKey('65k Highlands sáng nay'), 'highlands');
  assert.equal(memoKey('ăn phở tối hôm qua 50k'), 'an pho');
  assert.equal(memoKey('hoa quả 30k'), 'hoa qua');
  assert.equal(memoKey('Tiền nhà 5tr rưỡi'), 'tien nha');
  assert.equal(memoKey('1 triệu 2'), '');
});
