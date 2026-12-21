#!/usr/bin/env node
// Run every *.test.mjs in the given directory with node --test. Fails when the directory is missing or holds
// no test files: `node --test 'missing/*.test.mjs'` would otherwise exit 0 having run nothing (Codex m0-2).
import { readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const dir = process.argv[2] ?? 'tests';
const files = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort().map(f => path.join(dir, f)) : [];
if (files.length === 0) {
  console.error(`run-tests: no *.test.mjs files in ${dir}; refusing to report success`);
  process.exit(1);
}
const r = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exit(r.status ?? 1);
