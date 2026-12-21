import test from 'node:test';
import assert from 'node:assert/strict';
import { inviteLink, percentInput, switchLabel, tokenFromHash } from '../lib/invite.ts';

test('invite links put the token in the fragment and only accept well-formed tokens', () => {
  const t = 'a'.repeat(43);
  assert.equal(inviteLink('https://vioi.app', t), `https://vioi.app/app/moi#${t}`);
  assert.equal(tokenFromHash(`#${t}`), t);
  for (const bad of ['', '#', `#${t}x`, '#' + 'a'.repeat(42), `#${'a'.repeat(42)}/`]) assert.equal(tokenFromHash(bad), null, bad);
});

test('percent input accepts Vietnamese decimal comma, caps at 100 and 6 decimals', () => {
  assert.equal(percentInput('9,5'), '9.5');
  assert.equal(percentInput(' 50% '), '50');
  assert.equal(percentInput('100'), '100');
  for (const bad of ['', '101', '-1', '1.1234567', 'abc', '1e2']) assert.equal(percentInput(bad), null, bad);
});

test('switcher label drops a kind suffix that repeats the name', () => {
  assert.equal(switchLabel('Cá nhân', 'cá nhân'), 'Cá nhân');
  assert.equal(switchLabel('Nhà mình', 'gia đình'), 'Nhà mình (gia đình)');
});
