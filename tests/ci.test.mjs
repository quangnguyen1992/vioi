// Codex m0-1: CI workflows must parse and pin every action to a full commit SHA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const dir = new URL('../.github/workflows/', import.meta.url);
// Vercel's build excludes .github (.vercelignore); everywhere else a missing directory is a failure.
if (!existsSync(dir)) test('workflows present', { skip: process.env.VERCEL ? 'not uploaded to Vercel' : false }, () => assert.fail('.github/workflows missing'));
else for (const f of readdirSync(dir).filter(f => /\.ya?ml$/.test(f))) {
  const src = readFileSync(new URL(f, dir), 'utf8');
  test(`${f}: every uses: is pinned to a 40-hex SHA`, () => {
    const uses = [...src.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map(m => m[1]);
    assert.ok(uses.length > 0);
    for (const u of uses) assert.match(u, /@[0-9a-f]{40}$/, u);
  });
  test(`${f}: no unquoted \${{ }} inside a YAML flow mapping (breaks parsing)`, () => {
    for (const line of src.split('\n')) {
      const flow = line.match(/:\s*\{(.*)\}\s*(#.*)?$/);
      if (!flow) continue;
      for (const part of flow[1].split(',')) {
        const v = part.split(/:\s/).slice(1).join(': ').trim();
        if (v.includes('${{')) assert.match(v, /^(['"]).*\1$/, line.trim());
      }
    }
  });
}
