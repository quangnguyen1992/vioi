// Codex m0-3: the Vercel build runs against the uploaded files only (.vercelignore). Reproduce that shape
// locally and run the configured build command: alpha tests must run, the static build must complete, and an
// alpha test failure must stop the build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const env = { ...process.env, VERCEL: '1' }; delete env.NODE_TEST_CONTEXT;
const ignored = new Set(readFileSync(path.join(root, '.vercelignore'), 'utf8').split('\n').map(l => l.trim().replace(/^\/|\/$/g, '')).filter(l => l && !l.startsWith('#')));
const buildCommand = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8')).buildCommand;

function uploadShaped() {
  const d = mkdtempSync(path.join(tmpdir(), 'vioi-upload-'));
  for (const name of readdirSync(root)) {
    if (ignored.has(name) || name === '.git' || name === '.vercel' || name.startsWith('.env') || name === 'public') continue;
    cpSync(path.join(root, name), path.join(d, name), { recursive: true });
  }
  return d;
}

test('upload excludes the workspace packages (the shape Vercel builds)', () => {
  assert.ok(ignored.has('packages') && ignored.has('apps'));
});
test('configured build command succeeds on the upload-shaped tree', { timeout: 120_000 }, () => {
  const d = uploadShaped();
  try {
    assert.ok(!existsSync(path.join(d, 'packages')));
    const r = spawnSync('sh', ['-c', buildCommand], { cwd: d, env, encoding: 'utf8' });
    assert.equal(r.status, 0, (r.stdout + r.stderr).slice(-3000));
    assert.ok(existsSync(path.join(d, 'public', 'index.html')), 'static build wrote public/index.html');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('an alpha test failure stops the build', { timeout: 120_000 }, () => {
  const d = uploadShaped();
  try {
    writeFileSync(path.join(d, 'tests', 'zz-fail.test.mjs'), "import test from 'node:test'; test('fails', () => { throw new Error('x'); });");
    const r = spawnSync('sh', ['-c', buildCommand], { cwd: d, env, encoding: 'utf8' });
    assert.notEqual(r.status, 0);
    assert.ok(!existsSync(path.join(d, 'public', 'index.html')), 'no static output after a failing test');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
