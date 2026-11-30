import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVietnamese } from '../src/index.ts';

test('quick parse matches categories typed without diacritics', () => {
  assert.equal(parseVietnamese('ca phe 45k')!.category, 'Ăn uống');
  assert.equal(parseVietnamese('an trua 60k')!.category, 'Ăn uống');
  assert.equal(parseVietnamese('do xang 80k')!.category, 'Di chuyển');
  const pay = parseVietnamese('luong 15tr')!;
  assert.equal(pay.kind, 'income');
  assert.equal(pay.amount, 15_000_000);
});

test('folded matching uses whole words only', () => {
  assert.equal(parseVietnamese('tien nha 5tr')!.category, 'Khác');      // "nha" must not hit "an"
  assert.equal(parseVietnamese('ban ghe 2tr')!.category, 'Khác');       // "ban" is not "ăn"
  assert.equal(parseVietnamese('qua cho toi 100k')!.category, 'Khác');  // "toi" is ambiguous, left out
  assert.equal(parseVietnamese('cà phê 45k')!.category, 'Ăn uống');      // accented input unchanged
});
