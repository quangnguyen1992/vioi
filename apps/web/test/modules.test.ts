import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MODULES, MODULE_GROUPS, MOBILE_TABS, QUICK_ADD, currentModule, currentTab, moreModules } from '../lib/modules.ts';
import { FEATURES } from '../lib/features.ts';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const routeExists = (href: string) => {
  const path = href.split('#')[0]!.replace(/^\//, '');
  return existsSync(`${APP}${path}/page.tsx`);
};

test('the sidebar lists exactly the 21 Design Kit v2 modules, in order, unique', () => {
  assert.deepEqual(MODULES.map(m => m.label), [
    'Dashboard', 'Money', 'Accounts', 'Cash Flow', 'Budgets', 'Recurring',
    'Assets', 'Property', 'Property Compare', 'Investments', 'Vehicles', 'Loans', 'Vault',
    'Together', 'Plan', 'Inbox', 'Digest', 'Ask Vioi',
    'Connect', 'Rewards', 'Settings',
  ]);
  assert.equal(new Set(MODULES.map(m => m.key)).size, 21);
  for (const m of MODULES) {
    assert.ok(m.vi, `${m.key} needs a Vietnamese subtitle`);
    assert.ok(MODULE_GROUPS.some(g => g.key === m.group), `${m.key} has an unknown group`);
  }
});

test('a module is a link only when its screen exists; the rest are marked as coming', () => {
  for (const m of MODULES) {
    if (m.href) assert.ok(routeExists(m.href), `${m.key} links to ${m.href}, which has no page`);
  }
  // shipped screens today
  assert.deepEqual(MODULES.filter(m => m.href).map(m => m.key),
    ['dashboard', 'money', 'accounts', 'cashflow', 'budgets', 'assets', 'loans', 'together', 'plan', 'settings']);
});

test('roadmap features from features.ts never get a live module link', () => {
  const later = new Set(FEATURES.filter(f => f.status === 'later').map(f => f.key));
  const map: Record<string, string> = { property: 'property', vehicles: 'vehicles', invest: 'investments', inbox: 'inbox', ask: 'ask', vault: 'vault', connect: 'connect' };
  for (const [feature, mod] of Object.entries(map)) {
    if (later.has(feature)) assert.equal(MODULES.find(m => m.key === mod)?.href, undefined, `${mod} is not shipped`);
  }
});

test('mobile: five tabs Home, Money, Assets, Together, More, all reachable; quick add goes to the entry pad', () => {
  assert.deepEqual(MOBILE_TABS.map(t => t.label), ['Home', 'Money', 'Assets', 'Together', 'More']);
  for (const t of MOBILE_TABS) assert.ok(routeExists(t.href), `${t.label} -> ${t.href}`);
  assert.equal(QUICK_ADD.href, '/app/thu-chi#ghi');
  // More lists every module that is not already a tab, so nothing is unreachable on a phone
  const tabbed = new Set(['dashboard', 'money', 'assets', 'together']);
  assert.deepEqual(moreModules().map(m => m.key), MODULES.filter(m => !tabbed.has(m.key)).map(m => m.key));
});

test('currentModule: one module at a time, hash-aware inside a screen', () => {
  assert.equal(currentModule('/app', '')?.key, 'dashboard');
  assert.equal(currentModule('/app/thu-chi', '')?.key, 'money');
  assert.equal(currentModule('/app/thu-chi', '#ghi')?.key, 'money');
  assert.equal(currentModule('/app/thu-chi', '#danh-muc')?.key, 'accounts');
  assert.equal(currentModule('/app/thu-chi', '#bao-cao')?.key, 'cashflow');
  assert.equal(currentModule('/app/tai-san', '#khoan-vay')?.key, 'loans');
  assert.equal(currentModule('/app/tai-san', '')?.key, 'assets');
  assert.equal(currentModule('/app/ke-hoach', '')?.key, 'plan');
  assert.equal(currentModule('/app/chia-tien/abc', '')?.key, 'together');
  assert.equal(currentModule('/app/cai-dat', '')?.key, 'settings');
  assert.equal(currentModule('/app/gia-dinh', ''), undefined);
  assert.equal(currentModule('/app/chia-tienx', ''), undefined);
});

test('currentTab: by route, so a tab stays lit inside its own screen; More lights for the rest', () => {
  assert.equal(currentTab('/app'), 'dashboard');
  assert.equal(currentTab('/app/thu-chi'), 'money');
  assert.equal(currentTab('/app/tai-san'), 'assets');
  assert.equal(currentTab('/app/chia-tien/abc'), 'together');
  for (const p of ['/app/them', '/app/ke-hoach', '/app/cai-dat', '/app/gia-dinh']) assert.equal(currentTab(p), 'more', p);
  assert.equal(currentTab('/app/chia-tienx'), undefined);
});

test('every #hash a module links to exists on its screen (a section id or a Thu chi tab)', () => {
  for (const m of MODULES) {
    if (!m.href?.includes('#')) continue;
    const [path, id] = m.href.split('#') as [string, string];
    const src = readFileSync(`${APP}${path.replace(/^\//, '')}/page.tsx`, 'utf8');
    assert.ok(src.includes(`id="${id}"`) || src.includes(`id: '${id}'`), `${m.key}: #${id} not found in ${path}`);
  }
  const thuChi = readFileSync(`${APP}app/thu-chi/page.tsx`, 'utf8');
  assert.ok(thuChi.includes(`id: '${QUICK_ADD.href.split('#')[1]}'`), 'quick add tab exists');
});
