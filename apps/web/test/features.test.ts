import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEATURES, MOBILE_TABS, NAV, PLATFORM_ICONS, isCurrent, shortName } from '../lib/features.ts';

test('every feature has a name, subtitle, icon and platform mapping; keys are unique', () => {
  assert.equal(new Set(FEATURES.map(f => f.key)).size, FEATURES.length);
  for (const f of FEATURES) {
    assert.ok(f.name && f.subtitle);
    assert.ok(PLATFORM_ICONS[f.icon].sf && PLATFORM_ICONS[f.icon].material);
    if (f.status === 'live') assert.ok(f.href, `${f.key} is live without a route`);
  }
});

test('nav shows only live features, never roadmap ones', () => {
  const later = FEATURES.filter(f => f.status === 'later').map(shortName);
  for (const n of NAV) assert.ok(!later.includes(n.label), `${n.label} is not shipped`);
  assert.deepEqual(NAV.map(n => n.label), ['Tổng quan', 'Money', 'Together', 'Plan', 'Assets', 'Sổ & thành viên', 'Cài đặt & dữ liệu']);
});

test('mobile keeps five tabs, all of them live', () => {
  assert.equal(MOBILE_TABS.length, 5);
  for (const k of MOBILE_TABS) if (k !== 'overview') assert.equal(FEATURES.find(f => f.key === k)?.status, 'live');
});

test('isCurrent: exact for overview, prefix for sections', () => {
  assert.equal(isCurrent('/app', '/app'), true);
  assert.equal(isCurrent('/app/thu-chi', '/app'), false);
  assert.equal(isCurrent('/app/chia-tien/abc', '/app/chia-tien'), true);
  assert.equal(isCurrent('/app/chia-tienx', '/app/chia-tien'), false);
});
