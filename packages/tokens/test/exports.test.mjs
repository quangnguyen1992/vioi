// Codex m0-1: both advertised entry points must resolve and exist (resolved via the package's own name).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

test('package root and CSS export resolve to files inside the package', async () => {
  for (const spec of ['@vioi/tokens', '@vioi/tokens/tokens.css']) {
    const file = fileURLToPath(import.meta.resolve(spec));
    assert.ok(existsSync(file), `${spec} -> ${file}`);
    assert.match(file, /packages\/tokens\/dist\//);
  }
  const mod = await import('@vioi/tokens');
  assert.ok(Object.keys(mod).length > 0);
});
