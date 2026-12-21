#!/usr/bin/env node
// CI guard (Codex m0-2, m0-3): generated brand tokens must be committed. Checks, in order:
//  1. every generated file is tracked by git (before regenerating, so a missing export cannot be recreated),
//  2. regenerating changes nothing, including no new untracked files.
// Every subprocess must succeed; a failed git call is a failure, never an empty (clean) result.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const GENERATED = ['brand/dist/tokens.css', 'brand/dist/tokens.ts', 'brand/dist/Tokens.swift', 'brand/dist/VioiTokens.kt',
  'packages/tokens/dist/tokens.css', 'packages/tokens/dist/tokens.ts'];
const spawn = (cwd, cmd, args) => spawnSync(cmd, args, { cwd, encoding: 'utf8' });

export function checkGenerated(cwd = process.cwd(), run = spawn) {
  const ok = (r, what) => (r.error || r.status !== 0 ? `${what} failed (status ${r.status ?? 'none'}): ${r.stderr || r.error?.message || ''}`.trim() : null);
  const ls = run(cwd, 'git', ['ls-files', '--error-unmatch', '--', ...GENERATED]);
  const tracked = new Set((ls.stdout ?? '').split('\n').filter(Boolean));
  const missing = GENERATED.filter(f => !tracked.has(f));
  if (missing.length) return `generated files not committed: ${missing.join(', ')}`;
  const lsErr = ok(ls, 'git ls-files'); if (lsErr) return lsErr;
  const gen = run(cwd, process.execPath, ['brand/build-tokens.mjs']);
  const genErr = ok(gen, 'token generation'); if (genErr) return genErr;
  const st = run(cwd, 'git', ['status', '--porcelain', '--untracked-files=all', '--', 'brand/dist', 'packages/tokens/dist']);
  const stErr = ok(st, 'git status'); if (stErr) return stErr;
  const dirty = st.stdout.trim();
  if (dirty) return `regenerated tokens differ from the commit:\n${dirty}`;
  return null;
}

const isMain = () => { try { return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; } catch { return false; } };
if (isMain()) {
  const err = checkGenerated();
  if (err) { console.error(`check-generated: ${err}`); process.exit(1); }
  console.log('check-generated: ok');
}
