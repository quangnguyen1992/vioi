## Summary

**BLOCK** — Round 3 reviewed `822f707..8c9dfc8` and all 38 changed files in `main...HEAD` for `feat/m0-monorepo`. Two high-severity findings block merge. The database guard accepts runtime privileges that can erase ledger history across households, and the alpha upload excludes files required by its build tests.

The gross reversal fix passed checks for both the original and reversal after early constraint evaluation. The 600-month annuity checks conserved principal, kept balances nonincreasing, and ended at zero. The original 75% fixture peaked at **62,500,001 VND**, and its 78% stress case peaked at **65,000,001 VND**.

## Findings

### [HIGH] Runtime guard accepts privileges that can erase ledger history

- **Path:** [0001_tenancy_ledger.sql:12](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:12), [migration recheck](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:259), [session guard](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:267).
- **Reproduction:** In the existing PGlite `fresh(setup)` fixture, use `CREATE ROLE vioi_app NOLOGIN; ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT TRUNCATE ON TABLES TO vioi_app;`. The migration succeeds. `runtime_role_violation('vioi_app')` returns `NULL`, and `has_table_privilege('vioi_app', 'public.journal_lines', 'TRUNCATE')` returns `true`. Separate fixtures confirmed that the guard accepts a pool login that owns `public` through `pg_database_owner`, a login with `pg_execute_server_program` even after it switches to `vioi_app`, and a role that can assume `CREATEROLE` through a `SET TRUE, INHERIT FALSE` grant.
- **Impact:** `TRUNCATE` operates outside RLS and the update/delete immutability triggers. The admitted grant can erase every household’s journal lines and leave posted headers without lines. Schema ownership also allows destructive DDL against contained tables.
- **Fix:** Check effective ledger grants, database and schema ownership, and privileged predefined roles for the login, active role, and roles they can assume. Enforce an explicit runtime privilege allowlist and check the effective ACL after migration, including privileges introduced by default grants.
- **Regression test to add:** Reject the four unsafe configurations in synthetic PostgreSQL 16 fixtures. Keep the safe pool login test and verify authorized posting and denied cross-tenant reads under that login.

### [HIGH] The alpha upload omits files required by its build tests

- **Path:** [.vercelignore:2](/Users/alexnguyen/Code/vioi/vioi-build/.vercelignore:2), [tests/generated.test.mjs:22](/Users/alexnguyen/Code/vioi/vioi-build/tests/generated.test.mjs:22), [vercel.json:3](/Users/alexnguyen/Code/vioi/vioi-build/vercel.json:3).
- **Reproduction:** In a disposable copy shaped by `.vercelignore`, omit `packages/` and run `VERCEL=1 npm test`. The root runner discovers `tests/generated.test.mjs`, whose three token fixtures all copy `packages/tokens/dist`. A read-only simulation of the missing directory reproduced `ENOENT` in all three tests.
- **Impact:** The configured build exits before static generation.
- **Fix:** Run generated-token fixture tests through the workspace CI entry point and keep the alpha build’s test suite runnable with its uploaded files. Include both suites in `test:all`.
- **Regression test to add:** Run the configured build command against a local upload-shaped fixture. Verify that the alpha tests run, the static build completes, and an alpha test failure stops the build.

### [MEDIUM] Shared accounts can reference a user outside the household

- **Path:** [0001_tenancy_ledger.sql:84](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:84), [account insert policy](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:245).
- **Reproduction:** In `ledger.test.ts`, call `as(ids.alice, ...)` and insert a `shared` account with `household_id = ids.h1`, `owner_user_id = ids.mallory`, `name = 'Fixture'`, and `type = 'asset'`. The insert succeeds even though Mallory belongs only to H2. Confirmed with an equivalent in-memory fixture.
- **Impact:** A household writer can create a cross-tenant ownership reference. The foreign key also lets a writer distinguish a known user UUID from an absent one and can obstruct deletion of the referenced user.
- **Fix:** Enforce the column’s documented ownership model in the table constraint. Require a null owner for shared accounts and the authenticated owner for private accounts.
- **Regression test to add:** Reject a shared account with a foreign owner UUID. Verify that an ownerless shared account and a private account owned by the caller still post.

### [MEDIUM] Quick entry accepts partial amounts and misrounds decimal ties

- **Path:** [finance-core/src/index.ts:242](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:242), [amount conversion](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:250).
- **Reproduction:** `parseVietnamese('ăn 50k + 60000')` returns `50_000`, `parseVietnamese('50đ50')` returns `50`, and `parseVietnamese('ăn 1 triệu 2 người')` returns `1_200_000` by treating the headcount as part of the price. `parseVietnamese('4.0005k')` returns `4_000` for an exact `4_000.5` VND.
- **Impact:** The parser can fill a draft with a plausible but incorrect amount, including when the text contains an additional amount or a headcount.
- **Fix:** Validate the complete monetary expression, reject ambiguous arithmetic and malformed suffixes, and distinguish a quantity from a colloquial fractional suffix. Convert decimal digits to a scaled integer before rounding half-up.
- **Regression test to add:** Cover the four inputs above and preserve `1 triệu 2`, `5tr5`, `2 củ rưỡi`, and `60.000đ`.

### [MEDIUM] A positive comparable can still produce a sourced zero valuation

- **Path:** [finance-core/src/index.ts:213](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:213), [valuation rounding](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:221).
- **Reproduction:** `valuation({area:1, comparables:[{source:'fixture', date:'2026-01-01', area:100000, price:1}]})` returns `status: 'user-comparables'`, `count: 1`, and `value: 0`. Separately, `valuation({area:1, manualPrice:45, adjustment:-30})` returns `31` for an exact `31.5` VND.
- **Impact:** Evidence can produce an apparent known zero, and binary floating-point arithmetic can change a whole-đồng result at a rounding boundary.
- **Fix:** Define how to handle a positive estimate below the supported VND resolution. Apply exact decimal or rational arithmetic through the final adjustment and rounding.
- **Regression test to add:** Assert the documented result for the sub-đồng estimate and a value of `32` for the half-unit scenario. Retain coverage for invalid-only and mixed evidence.

### [MEDIUM] Deferred journal validation repeats full scans for every line

- **Path:** [0001_tenancy_ledger.sql:165](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:165), [deferred line trigger](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:187).
- **Reproduction:** For each of 250, 500, 1,000, and 2,000 rows, post one synthetic entry using `INSERT … SELECT` from `generate_series`, alternating a 1 VND debit and credit across two accounts. Time `COMMIT` separately from the insert. PGlite commit times were approximately **33, 72, 254, and 958 ms**, respectively, with ordinary entries that had no reversals.
- **Impact:** Each deferred line trigger aggregates the whole entry, so commit work grows quadratically with line count. Reversals can repeat the gross comparison as well.
- **Fix:** Validate each complete posting once through a restricted atomic posting routine that seals the line set. Preserve validation of both sides of a reversal.
- **Regression test to add:** Verify bounded validation work for a large valid posting and retain the two tests that reject line additions after early constraint evaluation.

### [MEDIUM] The generated-file guard can succeed without verifying the checkout

- **Path:** [scripts/check-generated.mjs:17](/Users/alexnguyen/Code/vioi/vioi-build/scripts/check-generated.mjs:17), [CLI entry point](/Users/alexnguyen/Code/vioi/vioi-build/scripts/check-generated.mjs:22).
- **Reproduction:** Stub successful tracking and generation, then return `{status:128, stdout:'', stderr:'git failed'}` for `git status`. `checkGenerated()` returns `null`. Separately, launch the script from a disposable checkout under `vioi review/` with a generated export missing. The encoded `import.meta.url` differs from the raw `file://` string, so the CLI exits successfully without running the check. Confirmed with an in-memory entry-point simulation.
- **Impact:** A failed Git check or a checkout path with spaces can yield a green result without verifying generated outputs.
- **Fix:** Check subprocess errors and exit codes before interpreting output. Use `pathToFileURL` for entry-point comparison or use a dedicated CLI entry point.
- **Regression test to add:** Require failure when `git status` exits nonzero and when a checkout path containing a space has a missing generated export.

### [LOW] `percentUnits` can return an inexact integer for custom bounds

- **Path:** [finance-core/src/index.ts:41](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:41).
- **Reproduction:** `percentUnits('9007199254.740993', 0, 1e10)` returns `9007199254740992`, one unit below the exact result. `percentUnits('0.000001', 0.0000014, 100)` also accepts a value below the requested minimum.
- **Impact:** The exported helper silently loses precision or widens caller-supplied bounds. Current loan, ownership, and fee callers use safe whole-percent bounds.
- **Fix:** Restrict the helper to its internal domain or validate exact scaled bounds and reject results above the safe-integer limit before converting to `number`.
- **Regression test to add:** Require `FinanceError` for unsafe scaled results and enforce the documented behavior for bounds between supported increments.

## Tests run

| Check | Result |
|---|---|
| `git diff --check 822f707..HEAD` and `git diff --check main...HEAD` | Both passed. |
| `pnpm typecheck` | 2 package checks passed. |
| `pnpm -r --if-present test` | 84 passed, 0 failed. DB 41, finance 36, tokens 7. |
| `pnpm test:all` | 29 passed, 5 failed. The sandbox denied four temporary-directory fixtures and the alpha loopback listener with `EPERM`. The command stopped before workspace tests. |
| Independent in-memory PGlite checks | 2 role-denial checks passed and 6 expected denials failed, including the distinct schema-owner and foreign-account-owner fixtures. Also measured four successful bulk-posting commits. |
| Independent finance assertions | 20 passed, 9 failed against expected behavior. Sampled 600-month schedules averaged about 0.3–6.8 ms per call on this machine. |
| Upload and generated-file checks | 3 reproduced upload-shaped failures. All 6 generated files were tracked and matched the generator byte for byte. Both missing-export checks stopped before generation. The runner exited 1 for both missing and empty test discovery. |
| Ruby Psych workflow parse | Both workflows parsed. |

Local runs used Node `26.4.0`, pnpm `10.28.0`, and PGlite `0.6.1`, reporting PostgreSQL `19.0`. Passing tests provide regression evidence. Security certification and release approval require separate evidence.

## Not reviewed / out of scope

- Native PostgreSQL 16 execution, concurrent sessions, deployed pool privileges, hosted CI, action provenance, advisory scanning, clean installs, and a hosted Vercel build remain unverified. G1 evidence is incomplete.
- The diff contains no end-to-end implementation to verify session, SSO and passkey recovery, MCP OAuth and PKCE, webhooks, uploads and SSRF, prompt injection, asset/debt deduplication, provider P&L reconciliation, or production responsive accessibility and SEO.
- The review was read-only and the report was delivered here. Public deployment and vendor changes were outside scope.
