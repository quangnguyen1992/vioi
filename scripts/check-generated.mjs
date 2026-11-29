#!/usr/bin/env node
// CI guard (Codex m0-2): generated brand tokens must be committed. Checks, in order:
//  1. every generated file is tracked by git (before regenerating, so a missing export cannot be recreated),
//  2. regenerating changes nothing, including no new untracked files.
import { spawnSync } from 'node:child_process';

export const GENERATED = ['brand/dist/tokens.css', 'brand/dist/tokens.ts', 'brand/dist/Tokens.swift', 'brand/dist/VioiTokens.kt',
  'packages/tokens/dist/tokens.css', 'packages/tokens/dist/tokens.ts'];
const run = (cwd, cmd, args) => spawnSync(cmd, args, { cwd, encoding: 'utf8' });

export function checkGenerated(cwd = process.cwd()) {
  const tracked = new Set(run(cwd, 'git', ['ls-files', '--', ...GENERATED]).stdout.split('\n').filter(Boolean));
  const missing = GENERATED.filter(f => !tracked.has(f));
  if (missing.length) return `generated files not committed: ${missing.join(', ')}`;
  const gen = run(cwd, process.execPath, ['brand/build-tokens.mjs']);
  if (gen.status !== 0) return `token generation failed: ${gen.stderr}`;
  const dirty = run(cwd, 'git', ['status', '--porcelain', '--untracked-files=all', '--', 'brand/dist', 'packages/tokens/dist']).stdout.trim();
  if (dirty) return `regenerated tokens differ from the commit:\n${dirty}`;
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const err = checkGenerated();
  if (err) { console.error(`check-generated: ${err}`); process.exit(1); }
  console.log('check-generated: ok');
}
