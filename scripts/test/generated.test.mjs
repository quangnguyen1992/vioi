// Codex m0-2: the generated-token CI check must fail when a generated export is missing from the commit,
// and the test runner must fail when it finds no tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkGenerated, GENERATED } from '../check-generated.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// A child `node --test` inherits NODE_TEST_CONTEXT and would report to this runner instead of exiting non-zero.
const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
const git = (cwd, ...a) => assert.equal(spawnSync('git', a, { cwd }).status, 0, `git ${a.join(' ')}`);

/** A throwaway repo with the token generator and its outputs; `omit` is left out of the commit. */
function fixture(omit) {
  const d = mkdtempSync(path.join(tmpdir(), 'vioi-gen-'));
  cpSync(path.join(root, 'brand'), path.join(d, 'brand'), { recursive: true });
  mkdirSync(path.join(d, 'packages/tokens'), { recursive: true });
  cpSync(path.join(root, 'packages/tokens/dist'), path.join(d, 'packages/tokens/dist'), { recursive: true });
  git(d, 'init', '-q'); git(d, 'add', '-A');
  if (omit) git(d, 'rm', '-q', '--cached', omit);
  git(d, '-c', 'user.email=ci@example.invalid', '-c', 'user.name=ci', 'commit', '-q', '-m', 'fixture');
  if (omit) rmSync(path.join(d, omit));
  return d;
}

test('check-generated passes on a complete commit', () => {
  const d = fixture();
  try { assert.equal(checkGenerated(d), null); } finally { rmSync(d, { recursive: true, force: true }); }
});
for (const omit of ['packages/tokens/dist/tokens.ts', 'packages/tokens/dist/tokens.css']) {
  test(`check-generated fails when ${omit} is missing from the commit`, () => {
    const d = fixture(omit);
    try { assert.match(checkGenerated(d) ?? '', /not committed/); } finally { rmSync(d, { recursive: true, force: true }); }
  });
}
test('GENERATED lists every file the generator writes', () => assert.equal(GENERATED.length, 6));

test('run-tests fails on an empty or missing test directory', () => {
  const d = mkdtempSync(path.join(tmpdir(), 'vioi-empty-'));
  try {
    for (const dir of [d, path.join(d, 'missing')]) {
      const r = spawnSync(process.execPath, [path.join(root, 'scripts/run-tests.mjs'), dir], { encoding: 'utf8', env });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /no \*\.test\.mjs/);
    }
    writeFileSync(path.join(d, 'a.test.mjs'), "import test from 'node:test'; test('fails', () => { throw new Error('x'); });");
    assert.notEqual(spawnSync(process.execPath, [path.join(root, 'scripts/run-tests.mjs'), d], { env }).status, 0);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

// Codex m0-3: a failed git call must fail the check, and the CLI must run from a path containing a space.
test('check-generated fails when git status exits non-zero', () => {
  const run = (_cwd, cmd, args) => (cmd === 'git' && args[0] === 'status'
    ? { status: 128, stdout: '', stderr: 'git failed' }
    : cmd === 'git' ? { status: 0, stdout: GENERATED.join('\n'), stderr: '' } : { status: 0, stdout: '', stderr: '' });
  assert.match(checkGenerated(root, run) ?? '', /git status failed/);
});
test('check-generated CLI runs (and fails on a missing export) from a checkout path with a space', () => {
  const base = mkdtempSync(path.join(tmpdir(), 'vioi review-'));
  const d = fixture('packages/tokens/dist/tokens.ts');
  try {
    const spaced = path.join(base, 'vioi review');
    cpSync(d, spaced, { recursive: true });
    mkdirSync(path.join(spaced, 'scripts'), { recursive: true });
    cpSync(path.join(root, 'scripts/check-generated.mjs'), path.join(spaced, 'scripts/check-generated.mjs'));
    const r = spawnSync(process.execPath, [path.join(spaced, 'scripts/check-generated.mjs')], { cwd: spaced, encoding: 'utf8', env });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /not committed/);
  } finally { rmSync(base, { recursive: true, force: true }); rmSync(d, { recursive: true, force: true }); }
});
