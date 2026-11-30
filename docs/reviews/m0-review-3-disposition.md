# M0 — Codex review round 3: disposition

Review: `docs/reviews/m0-codex-review-3.md` (range `822f707..8c9dfc8`, verdict BLOCK). Owner: Claude (lead). Date: 2026-11-30.
Every finding has a regression test that failed before the fix.

| # | Severity | Finding | Disposition | Evidence |
|---|---|---|---|---|
| 1 | HIGH | Runtime guard accepts privileges that can erase ledger history (TRUNCATE via default privileges, PUBLIC grants, SET-only CREATEROLE, `pg_*` roles, schema/db ownership) | **Fixed.** Explicit allowlist `runtime_grants(table_name, privilege)`; `runtime_role_violation` (security definer) rejects any table privilege outside it (incl. PUBLIC and defaults), any sequence privilege, superuser/BYPASSRLS, CREATEROLE/CREATEDB/REPLICATION reachable via MEMBER (SET or INHERIT), any `pg_*` membership, db/schema ownership, CREATE on public, ownership of objects in public. Every migration granting to `vioi_app` must add allowlist rows and end with the recheck block. | `packages/db/test/review-m0-3.test.ts` (6 HIGH tests) |
| 2 | HIGH | Alpha upload omits files required by its build tests | **Fixed.** Tooling test moved to `scripts/test/` (outside the upload, runs in `test:all`/CI); new `scripts/test/upload.test.mjs` builds an upload-shaped copy honouring `.vercelignore`, runs the `vercel.json` buildCommand with `VERCEL=1`, asserts success and that a failing alpha test stops the build. | `scripts/test/upload.test.mjs` |
| 3 | MEDIUM | Shared accounts can reference a user outside the household | **Fixed.** Check: shared ⇒ `owner_user_id is null`; private ⇒ owner required. | review-m0-3 MEDIUM test |
| 4 | MEDIUM | Quick entry accepts partial amounts / misrounds ties | **Fixed.** Parser rejects arithmetic, malformed suffixes, quantity nouns after triệu digits, extra bare amounts; BigInt half-up rounding from exact digits. | `packages/finance-core/test/review-m0-3.test.ts` |
| 5 | MEDIUM | Positive comparable can produce sourced zero valuation | **Fixed.** Exact-rational valuation; < 0.5 đồng ⇒ `insufficient / below-resolution`. | same |
| 6 | MEDIUM | Deferred validation repeats full scans per line | **Fixed.** Statement-level AFTER INSERT trigger with transition table → `check_entries(uuid[])`, linear. Contract: all lines of an entry in one INSERT (later statements re-validate the whole entry). 4,000-line posting < 2 s. | review-m0-3 MEDIUM tests |
| 7 | MEDIUM | Generated-file guard can succeed without verifying the checkout | **Fixed.** Every git/generator call's status and error checked; entry point via `pathToFileURL(realpathSync(argv[1]))`. | `scripts/test/generated.test.mjs` (status 128, path with space) |
| 8 | LOW | `percentUnits` can return an inexact integer | **Fixed.** Exact fractional bounds; result must be a safe integer. | finance review-m0-3 LOW test |

## Verification (local, Node 26, PGlite 0.6.1)
`pnpm test:all`: alpha 29/29, tooling 10/10, tokens 7/7, finance-core 42/42, db 50/50. `pnpm typecheck` clean.
Not verified: native PostgreSQL 16, hosted CI (GitHub billing blocked — owner), a real Vercel build.
