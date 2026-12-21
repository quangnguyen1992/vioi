import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, fromAmount, press, pretty, type Key } from '../lib/calc.ts';
import { money, parseMinor, parseRate, rateLabel, toBase } from '../lib/fx.ts';

const type = (keys: Key[], exp: number) => keys.reduce((e, k) => press(e, k, exp), '');

test('keypad decimal comma only with minor units, at most exp digits, one per number', () => {
  assert.equal(type(['1', '2', ',', '5', '0', '7'], 2), '12,50');
  assert.equal(type(['1', ',', ','], 2), '1,');
  assert.equal(type([',', '5'], 2), '0,5');
  assert.equal(type(['1', ','], 0), '1');                       // VND has no comma
  assert.equal(type(['1', ',', '000'], 2), '1,');
  assert.equal(type(['1', ',', '+', '2', ',', '5'], 2), '1+2,5');
});

test('evaluate into minor units, exact and rounded once per term', () => {
  assert.equal(evaluate('12,5', 2), 1250);
  assert.equal(evaluate('12,50+0,05', 2), 1255);
  assert.equal(evaluate('10÷3', 2), 333);
  assert.equal(evaluate('0,5×0,5', 2), 25);
  assert.equal(evaluate('1,5÷0,5', 2), 300);
  assert.equal(evaluate('12,', 2), 1200);
  assert.equal(evaluate('12,505', 2), null);
  assert.equal(evaluate('0,00', 2), null);
  assert.equal(evaluate('65000', 0), 65000);
  assert.equal(pretty('1234,5+1000'), '1.234,5 + 1.000');
  assert.equal(fromAmount(1250, 2), '12,5');
  assert.equal(fromAmount(1200, 2), '12');
  assert.equal(fromAmount(5, 2), '0,05');
});

test('money formats minor units per currency', () => {
  assert.equal(money(125050, 'USD'), '1.250,50 USD');
  assert.equal(money(-5, 'EUR'), '−0,05 EUR');
  assert.equal(money(1250000, 'VND'), '1.250.000 ₫');
  assert.equal(money(1234, 'JPY', { sign: true }), '+1.234 JPY');
  assert.equal(money(1, 'USD', { hidden: true }), '•••••• USD');
});

test('rates parse Vietnamese and plain forms, and round-trip for display', () => {
  assert.equal(parseRate('25.400'), '25400');
  assert.equal(parseRate('25.400,5'), '25400.5');
  assert.equal(parseRate('25400.50'), '25400.5');
  assert.equal(parseRate('171,23456789'), '171.23456789');
  assert.equal(parseRate('0'), null);
  assert.equal(parseRate('abc'), null);
  assert.equal(parseRate('1,123456789'), null);
  assert.equal(rateLabel('25400.5'), '25.400,5');
});

test('toBase matches the server: half away from zero', () => {
  assert.equal(toBase(1250, '25400.5', 'USD'), 317506);
  assert.equal(toBase(1, '50.5', 'USD'), 1);
  assert.equal(toBase(1234, '171.23456789', 'JPY'), 211303);
  assert.equal(toBase(1, '0.1', 'USD'), null);
});

test('parseMinor reads signed amounts in the account currency', () => {
  assert.equal(parseMinor('12,50', 'USD'), 1250);
  assert.equal(parseMinor('1.234,5', 'USD'), 123450);
  assert.equal(parseMinor('-300.000', 'VND'), -300000);
  assert.equal(parseMinor('12,345', 'USD'), null);
  assert.equal(parseMinor('1,5', 'VND'), null);
});
