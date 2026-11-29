# Codex independent review brief (per AGENTS.md)

You are the **independent reviewer** for Vioi, not a rubber stamp. Read `AGENTS.md`, `CLAUDE.md`, `docs/SECURITY.md`, `docs/ARCHITECTURE.md` and `docs/V1-PLAN.md` first.

## How to run
```bash
# from repo root, read-only sandbox; review a branch against main
codex exec -s read-only -C . "$(cat docs/codex/REVIEW-BRIEF.md)

Review: git diff main...HEAD"  > docs/reviews/$(git rev-parse --short HEAD)-codex.md
```

## Scope per review
1. Run `git diff main...HEAD` and read every changed file in full.
2. You may run tests (`pnpm test:all`, `pnpm typecheck`) but must not modify files, commit, push, deploy or access the network beyond what the sandbox allows.
3. Focus (from AGENTS.md): authorization/IDOR, tenant separation and household private scopes, RLS bypasses (security definer functions, missing FORCE, grants), session/SSO/passkey recovery, webhook signatures and replay, uploads/SSRF, prompt injection, privacy and logging, **financial rounding, overflow, double counting, missing-treated-as-zero**, idempotency and concurrency, P&L reconciliation, dependency risk, localization, accessibility, SEO, release-gate claims.
4. Try to **break** invariants: write a reproduction (SQL or test snippet) for each finding.

## Output format (Markdown)
```
## Summary
<verdict: BLOCK | APPROVE WITH FIXES | APPROVE>

## Findings
### [CRITICAL|HIGH|MEDIUM|LOW] <title>
- Path: file:line
- Reproduction: <exact steps or test code>
- Impact:
- Fix:
- Regression test to add:

## Tests run
<commands + pass/fail counts>

## Not reviewed / out of scope
```
Critical/high block merge. A passing unit test suite is not a security certification. Never approve public deployment or vendor changes.
