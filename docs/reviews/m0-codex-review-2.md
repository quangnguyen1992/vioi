## Summary

**BLOCK** — Round 2 of `git diff main...HEAD` for `feat/m0-monorepo` at `822f707` against `main` at `b2c517b`. Reviewed all 31 changed files. Three high-severity findings block merge. The migration does not enforce the runtime role assumptions that tenant isolation depends on, reversal checks can accept incorrect accounting, and a supported loan input still creates a fabricated billion-đồng balloon.

### Round 1 verification

| # | Finding | Round 2 result |
|---|---|---|
| 1 | Private journal headers | Verified in PGlite. The owner sees the private posting, another household member sees neither header nor lines for wholly private postings, and mixed postings expose only the shared line. |
| 2 | Invalid reversals | Partial. The round-one fixtures pass. Gross debit and credit totals and validation timing still have gaps. |
| 3 | Non-superuser migration owner and helper hardening | Partial. Authorized and denied paths pass under the test migrator, and helper `PUBLIC EXECUTE` and search paths check out. Runtime role provisioning remains unenforced. |
| 4 | Loan balloon and affordability | Partial. The original 39% fixture amortizes and affordability uses maximum payments. The 75% fixture still produces a balloon. |
| 5 | Invalid workflow YAML | Verified. Ruby Psych parsed both workflows. |
| 6 | Savepoint posting | Verified in PGlite. Savepoint posting, rollback, transaction stamping, and later-append rejection pass. |
| 7 | Decimal rounding and money range | Partial. The original half-up and single-line boundary cases pass. Accepted decimal inputs and journal aggregate ranges still disagree. |
| 8 | Journal line rules | Verified. The original string-zero and zero-only fixtures now agree with SQL. |
| 9 | Ambiguous quick entry | Partial. The original `50k+60k` and `65k/70k` cases return `null`. Mixed currency notation still slips through. |
| 10 | Invalid valuation evidence | Partial. Infinite area and invalid calendar dates are rejected. Finite inputs can still produce an invalid unit price that counts as evidence. |
| 11 | Token exports | Verified for this commit. Both exports resolve and match the generated brand files. |
| 12 | SHA pins, SAST, and SBOM | Both workflows use full-length SHA references, and CodeQL and SBOM jobs are present. Action provenance and hosted execution remain unverified. G1 evidence is incomplete. |

## Findings

### [HIGH] Tenant isolation depends on an unchecked runtime role

- **Path** [0001_tenancy_ledger.sql:8](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:8), [RLS ownership policy](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:187), [owner.test.ts:60](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/test/owner.test.ts:60)
- **Reproduction** Static role and grant inspection. The migration accepts an existing `vioi_app` unchanged and grants it tenant-table access. The test checks the attributes and direct ownership of a freshly created role. It does not verify the pre-existing-role path or the effective pool principal.
- **Impact** An existing role with `BYPASSRLS`, or a pool principal with effective access as a table owner, can operate outside tenant policies. Removing `FORCE` makes isolation depend on keeping owner access out of runtime. The clean PGlite fixture satisfies that assumption.
- **Fix** Fail closed during provisioning and startup if the runtime role or login can inherit or assume owner or bypass privileges. Give migration ownership and runtime access distinct roles.
- **Regression test to add** Assert that unsafe pre-provisioned roles and pool memberships fail provisioning. Run allowed and denied tenant reads and writes using the intended PostgreSQL 16 pool principal.

### [HIGH] Reversals do not enforce an exact inverse of the final posting

- **Path** [0001_tenancy_ledger.sql:148](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:148), [header trigger](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:159), [line trigger](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:134)
- **Reproduction** Static invariant review. The reversal check compares `SUM(debit - credit)` per account, so equal net movement can conceal different debit and credit totals. The check is queued only on header insertion. If a deferred check runs before the transaction ends, subsequent same-transaction line inserts queue balance validation without rechecking the reversal.
- **Impact** A posting can occupy the original entry’s only reversal slot while changing gross turnover. Early constraint evaluation can also leave the committed reversal’s net movement unchecked against its target.
- **Fix** Compare grouped debit and credit totals independently, requiring an exact swap for every account. Seal both line sets through atomic posting, or ensure changes on either side trigger validation against the final state.
- **Regression test to add** Accept equivalent splits of the same gross legs. Reject unmatched gross legs and assert that the final reversal remains exact under both normal and early constraint evaluation.

### [HIGH] A supported annuity still produces a fabricated balloon

- **Path** [finance-core/src/index.ts:125](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:125)
- **Reproduction** Run `loanSchedule(1_000_000_000, 75, 600)`. The first payment is `62_500_000` VND and the last is `1_062_500_000` VND. An independent exact BigInt calculation gives a maximum payment of `62_500_001` VND. With the same loan terms, no cash or fees, monthly income of `500_000_000` VND, and living costs of `20_000_000` VND, `affordability` returns `pressure`. The exact stressed maximum at 78% is `65_000_001` VND.
- **Impact** Subtracting nearly equal floating-point values erases early principal repayment. The schedule then charges the full principal in month 600, and affordability uses that artificial peak.
- **Fix** Compute cumulative annuity principal directly using a numerically stable formula or exact arithmetic. Use exact cumulative division for zero-rate and equal-principal schedules.
- **Regression test to add** Compare every payment against an independent oracle for 75% and 78% over 600 months. Include zero-rate equal-principal repayment at `Number.MAX_SAFE_INTEGER`, where the current final installment is 87 VND low.

### [MEDIUM] Accepted decimal inputs lose precision before monetary rounding

- **Path** [finance-core/src/index.ts:32](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:32), [loan rate calculation](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:124), [closing fees](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:149)
- **Reproduction** `netWorth([{status:'owned',value:1e12,ownership:'12.345'}], [])` returns `123_500_000_000` instead of `123_450_000_000`. `loanSchedule(1_200_000_000, '0.00004', 1)` charges `0` interest instead of `40`. A `1.005%` fee on `50_000` rounds to `502` instead of `503`.
- **Impact** Ownership percentages and rates are silently quantized. Loan allocation and interest can use different effective rates, and closing fees can miss exact half-unit ties.
- **Fix** Preserve decimal inputs through integer half-up rounding, or validate and document a supported scale. Use one normalized rate throughout the schedule.
- **Regression test to add** Assert these three examples and decimal inputs immediately above and below the supported precision boundary.

### [MEDIUM] SQL accepts journal totals the finance package rejects

- **Path** [0001_tenancy_ledger.sql:117](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:117), [finance-core/src/index.ts:48](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:48)
- **Reproduction** Post a balanced entry with `9007199254740991` and `1` on each side across four lines. PGlite commits totals of `9007199254740992`. Passing the same four lines to `journalBalance` raises a finance overflow error.
- **Impact** A valid stored journal cannot be processed by the shared validator.
- **Fix** Align aggregate limits across SQL and TypeScript, or represent aggregate totals losslessly in both layers.
- **Regression test to add** Round-trip a balanced entry at the shared limit and another one unit above it. Require both layers to agree on acceptance and totals.

### [MEDIUM] Vietnamese quick entry still accepts ambiguous amounts

- **Path** [finance-core/src/index.ts:203](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:203)
- **Reproduction** `parseVietnamese('ăn 50k + 60.000đ')` returns `50_000`. `parseVietnamese('ăn 50kđ + 60k')` returns `60_000`.
- **Impact** An ambiguous input produces a draft with a specific incomplete amount.
- **Fix** Recognize explicit `đ` and `đồng`, validate complete numeric tokens, and require a single monetary expression before creating a draft.
- **Regression test to add** Return `null` for both examples. Preserve `1 triệu 2`, `5tr5`, and `2 củ rưỡi`.

### [MEDIUM] Invalid comparable evidence still counts as a zero unit price

- **Path** [finance-core/src/index.ts:178](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:178)
- **Reproduction** `valuation({area:100,comparables:[{source:'fixture',date:'2026-01-01',area:1e300,price:1e-300}]})` reports `user-comparables` and a zero valuation. Adding a valid 2.5-billion-VND comparable over 50 m² yields a count of two and an estimate of 2.5 billion VND. The valid comparable alone yields 5 billion VND.
- **Impact** Invalid evidence can produce a known zero or substantially distort an estimate.
- **Fix** Validate comparable area bounds and integer VND price, then require a finite, positive derived unit price before including the row.
- **Regression test to add** Return `insufficient` for invalid-only evidence. With the mixed fixture, return one source and 5 billion VND.

### [MEDIUM] The migration revokes access to unrelated functions

- **Path** [0001_tenancy_ledger.sql:220](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:220)
- **Reproduction** In a fresh in-memory database, create an unrelated `public.synthetic_unrelated()` SQL function returning `1`, then apply the migration as its owner. The function loses its default `PUBLIC EXECUTE` grant.
- **Impact** Applying the ledger migration to an existing database can break callers of unrelated functions.
- **Fix** Revoke execution on the specific schema-qualified function signatures introduced by this migration.
- **Regression test to add** Verify the unrelated function retains its effective ACL while the new helpers have only their intended grants.

### [MEDIUM] The alpha build can pass with zero tests

- **Path** [.vercelignore:5](/Users/alexnguyen/Code/vioi/vioi-build/.vercelignore:5), [vercel.json:3](/Users/alexnguyen/Code/vioi/vioi-build/vercel.json:3), [package.json:11](/Users/alexnguyen/Code/vioi/vioi-build/package.json:11)
- **Reproduction** The upload filter excludes `tests`, which the build command expects. On Node 26.4.0, `node --test 'missing-alpha-test-fixture/*.test.mjs'` exits successfully with zero tests.
- **Impact** The alpha build can report success without running its pre-build regression suite.
- **Fix** Include the required test inputs in the build context or require a verified upstream test job. Make empty test discovery fail.
- **Regression test to add** Verify on a clean upload-shaped fixture that the suite runs and that a failing test stops the build.

### [MEDIUM] CI can regenerate missing token exports and report a clean checkout

- **Path** [ci.yml:19](/Users/alexnguyen/Code/vioi/vioi-build/.github/workflows/ci.yml:19)
- **Reproduction** Inspect the job against a fixture commit that omits the generated package files. Generation runs before the export tests and recreates the files. The `git diff --exit-code` check ignores newly generated untracked files.
- **Impact** CI can pass while the same commit has broken exports in a fresh checkout.
- **Fix** Assert that the export targets are tracked and resolve before running the generator. Compare regenerated outputs with the committed files.
- **Regression test to add** Require the check to fail for a fixture commit missing either generated export.

### [LOW] `mulDivRound` accepts operands outside its declared contract

- **Path** [finance-core/src/index.ts:24](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:24)
- **Reproduction** `mulDivRound(1, -2, 3)` returns without error. Zero divisors and fractional operands raise native exceptions from BigInt operations.
- **Impact** Direct callers of the exported helper receive inconsistent validation. Existing internal callers constrain the operands.
- **Fix** Keep the helper internal or validate nonnegative safe-integer operands and a positive safe-integer divisor before conversion.
- **Regression test to add** Assert consistent `FinanceError` results for negative, fractional, unsafe, and zero-divisor inputs. Preserve exact half-up results for valid operands.

## Tests run

| Check | Result |
|---|---|
| `git diff --check main...HEAD` | Passed. |
| `pnpm typecheck` | 2 package checks passed. |
| `pnpm test:all` | 28 passed, 1 failed. The sandbox denied the existing alpha loopback listener with `EPERM`, so the command stopped before the workspace suites. |
| `pnpm -r --if-present test` | 59 passed, 0 failed. DB 28, finance 24, tokens 7. |
| Independent in-memory finance assertions | 4 passed, 13 failed against expected behavior. Included an exact BigInt annuity oracle, decimal rounding, journal bounds, quick entry, valuation, missing values, and P&L arithmetic. |
| Independent in-memory database checks | Confirmed SQL accepts the out-of-range aggregate and the migration changes an unrelated function’s ACL. The two high-severity database findings are based on static inspection. |
| Workflow and token checks | Both YAML files parsed. Both token outputs are tracked and byte-identical to `brand/dist`. The missing-test glob returned zero tests with exit status 0. |

Local runtime was Node `26.4.0`, pnpm `10.28.0`, and PGlite `0.6.1`, reporting PostgreSQL `19.0`. Passing tests provide regression evidence only.

## Not reviewed / out of scope

- Native PostgreSQL 16 execution, concurrent database sessions, effective deployed pool privileges, hosted CI, advisory scanning, and clean-install reproducibility remain unverified.
- The diff has no production API or client for end-to-end identity, SSO, passkey recovery, MCP OAuth and PKCE, webhooks, uploads and SSRF, prompt injection, asset/debt deduplication, provider P&L reconciliation, responsive accessibility, or SEO checks.
- The review was read-only. Public deployment and vendor changes were outside scope.
