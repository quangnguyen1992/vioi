## Summary

**BLOCK** — `feat/m0-monorepo` at `5d8dcfb` against `main` at `b2c517b`.

Five high-severity findings block merge. The migration exposes private journal metadata, accepts invalid reversals, and breaks authorized reads under a non-superuser migration owner. The finance package can mark a loan affordable while its schedule contains a billion-đồng final payment. The CI workflow fails YAML parsing before any job runs.

The branch advanced from `d48dc03` during the review. I reviewed the two documentation files added or changed by `5d8dcfb` and verified that the tested code was identical.

## Findings

### [HIGH] Household members can read private journal memos

- **Path** [0001_tenancy_ledger.sql:159](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:159), [line 163](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:163)
- **Reproduction** Extend the existing Alice/Bob fixture with a second Bob-owned private VND account. As Bob, post a balanced entry between his two private accounts with memo `Synthetic personal memo`. In a separate authorized Alice transaction, run `SELECT memo FROM journal_entries WHERE id = $1` for that fixture entry. It returns the memo. A mixed entry also exposes its header and the amount on the shared side.
- **Impact** Household membership exposes the memo, creator, and dates of a wholly private transaction. Mixed postings have no explicit rule for what counterparties may see.
- **Fix** Define entry-level visibility and enforce it on both headers and lines. Define the fields a mixed posting may expose to the household and return those through a scoped projection.
- **Regression test to add** Verify that Bob can read the whole private posting, Alice sees neither its header nor its lines, and mixed postings reveal only the fields authorized by the sharing rule.

### [HIGH] A balanced but unrelated posting can consume the original entry’s reversal slot

- **Path** [0001_tenancy_ledger.sql:74](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:74), [line 79](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:79)
- **Reproduction** Using the existing `post` helper as Alice, post `[[ids.food, 3000, 0], [ids.cash, 0, 3000]]`. Then post `[[ids.cash, 1, 0], [ids.food, 0, 1]]` with `{ reverses: originalId }`. The second transaction commits. The foreign-key definition also confirms that the target is scoped only by entry UUID.
- **Impact** The ledger records a reversal while leaving 2,999 VND of the original posting in place. The unique reversal constraint then blocks a correct reversal. The target link also lacks household and currency enforcement.
- **Fix** Scope the reversal reference to the same household and currency. In the posting transaction, establish permission to reverse the target, reject self-links, and require the original debit and credit totals to be exactly swapped per account.
- **Regression test to add** Reject wrong amounts, wrong accounts, self-links, and cross-household or cross-currency targets. Verify that a rejected attempt leaves the original eligible for one valid reversal.

### [HIGH] Membership checks break under least-privilege migration ownership

- **Path** [0001_tenancy_ledger.sql:46](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:46), [line 143](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:143), [line 153](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:153), [line 171](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:171)
- **Reproduction** Run the migration in a fresh PGlite instance as a `NOSUPERUSER NOBYPASSRLS` migration owner with `CREATEROLE` and `USAGE, CREATE` on `public`. Reset the role and seed a user, household, and owner membership. Under `vioi_app` with that user’s authenticated context, `SELECT id FROM households` returns no rows. The same authorized read passes with the existing superuser-owned fixture. A catalog check also found effective `PUBLIC EXECUTE` on both helpers, `search_path=public`, and database `TEMP` access for `vioi_app`.
- **Impact** `FORCE ROW LEVEL SECURITY` makes the helper’s membership lookup evaluate a policy that calls the helper again. Privileged ownership masks that dependency in the current suite. The definer functions also leave an unqualified relation lookup exposed to temporary-schema resolution and retain broader execute privileges than the explicit grant suggests.
- **Fix** Make membership lookup nonrecursive under a narrowly privileged role. Schema-qualify references, pin a safe search path with `pg_temp` last, and revoke `PUBLIC EXECUTE` before granting access to intended callers.
- **Regression test to add** Run authorized and denied reads and writes with the intended non-superuser ownership on PostgreSQL 16. Assert helper ownership, effective ACLs, and search-path configuration.

### [HIGH] Affordability ignores a balloon payment created by rounding

- **Path** [finance-core/src/index.ts:104](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:104), [line 125](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:125)
- **Reproduction** `loanSchedule(1_000_000_000, 39, 600)` pays zero principal in months 1–599 and charges `1_032_500_000` VND in month 600. `affordability({price: 1_000_000_000, cash: 0, reserve: 0, income: 100_000_000, living: 20_000_000, other: 0, feePct: 0, rate: 39, months: 600}).status` returns `cashflow-possible`.
- **Impact** Affordability reports feasible cash flow using month one, even though a later scheduled payment exceeds available monthly cash by more than 950 million VND. The alpha parity oracle shares this behavior.
- **Fix** Define how amortization carries rounding residuals and detect schedules that fail to amortize as specified. Evaluate cash flow against every scheduled payment in the base and stressed scenarios.
- **Regression test to add** Use the fixture above and assert that either the schedule amortizes as specified or the balloon is surfaced and drives a `pressure` result. Verify principal conservation in both scenarios.

### [HIGH] The CI workflow cannot be parsed

- **Path** [ci.yml:5](/Users/alexnguyen/Code/vioi/vioi-build/.github/workflows/ci.yml:5), [HANDOFF.md:46](/Users/alexnguyen/Code/vioi/vioi-build/HANDOFF.md:46)
- **Reproduction** Run `ruby -rpsych -e 'Psych.parse_file(".github/workflows/ci.yml")'`. It fails at the `concurrency` flow mapping because the unquoted expression contains braces. Quoting the group value in memory made the file parse.
- **Impact** The workflow cannot run tests, secret scanning, or dependency scanning. The handoff marks the CI file complete and identifies the missing remote as the remaining blocker.
- **Fix** Quote the concurrency group expression or use a block mapping with a quoted group value. Update the handoff to reflect the verified CI state.
- **Regression test to add** Parse and lint the workflow, then record a successful run of the test, secret-scan, and dependency-scan jobs on an authorized CI runner.

### [MEDIUM] Posting inside a savepoint rejects valid journal lines

- **Path** [0001_tenancy_ledger.sql:128](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:128)
- **Reproduction** In the Alice fixture transaction, run `SAVEPOINT post_one`, then call the existing `post` helper with a valid balanced posting. The first line insert fails with `42501`. The inserted header’s `xmin` identifies the subtransaction, while `pg_current_xact_id()` identifies the top-level transaction.
- **Impact** A caller using nested transactions cannot post a valid entry. Comparing only 32 bits of the transaction ID also discards the epoch.
- **Fix** Use a restricted atomic posting routine or a database-controlled marker for the full top-level transaction ID.
- **Regression test to add** Post successfully inside a savepoint, verify rollback leaves no partial posting, and retain the test that adding lines in a later transaction fails.

### [MEDIUM] Finance arithmetic misrounds exact decimal inputs and covers a narrower range than the ledger

- **Path** [finance-core/src/index.ts:6](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:6), [line 87](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:87), [line 108](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:108), [0001_tenancy_ledger.sql:88](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:88)
- **Reproduction** `netWorth([{status:'owned',value:250,ownership:'64.60'}], []).gross` returns `161` for an exact `161.5`. `loanSchedule(1000, '10.20', 1).rows[0].interest` returns `8` for an exact `8.5`. At 100% ownership, `9007199254740990` loses one VND. The SQL `bigint` amount range also permits `9007199254740992`, which `amount('9007199254740992')` rejects.
- **Impact** Valid inputs can silently lose a minor unit. Some ledger amounts cannot be processed by the shared finance package.
- **Fix** Align the ledger and finance money contracts. Use exact decimal or scaled integer arithmetic for rates and intermediate products, with an explicit rounding rule at the minor-unit boundary.
- **Regression test to add** Assert independently calculated half-unit results, exact preservation at 100% ownership, and a database-to-finance round trip at the supported money limit.

### [MEDIUM] TypeScript and SQL disagree on valid journal lines

- **Path** [finance-core/src/index.ts:30](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:30), [0001_tenancy_ledger.sql:90](/Users/alexnguyen/Code/vioi/vioi-build/packages/db/migrations/0001_tenancy_ledger.sql:90)
- **Reproduction** `journalBalance([{debit:'1',credit:'0'},{debit:'0',credit:'1'}])` throws because `'0'` is truthy. `journalBalance([{debit:1},{credit:1},{}])` returns `balanced: true` even though SQL rejects the zero-only row.
- **Impact** Application validation can reject a valid posting or accept a posting the database rejects.
- **Fix** Normalize each side once and require exactly one positive side per line before summing.
- **Regression test to add** Exercise equivalent number, string, and omitted-side representations against both validators. Include zero-only and both-positive lines.

### [MEDIUM] Vietnamese quick entry accepts the first of multiple amounts

- **Path** [finance-core/src/index.ts:163](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:163)
- **Reproduction** `parseVietnamese('ăn 50k+60k')` returns an expense of `50000` VND. The parser misses the second amount because the `+` is outside its recognized token boundary.
- **Impact** An ambiguous expression can produce an understated expense draft with a specific amount.
- **Fix** Recognize punctuation-separated amount candidates and require one complete, unambiguous monetary expression.
- **Regression test to add** Return `null` for `50k+60k` and `65k/70k`. Preserve `1 triệu 2`, `5tr5`, and `2 củ rưỡi`.

### [MEDIUM] Invalid comparable evidence yields a known zero valuation

- **Path** [finance-core/src/index.ts:139](/Users/alexnguyen/Code/vioi/vioi-build/packages/finance-core/src/index.ts:139)
- **Reproduction** `valuation({area:100,comparables:[{source:'fixture',date:'2026-01-01',area:'Infinity',price:500000}]})` returns `status: 'user-comparables'`, `count: 1`, and `value: 0`.
- **Impact** An invalid comparable is counted as evidence and reported as a zero valuation. The function is exported from the new package while the product valuation feature remains deferred.
- **Fix** Require finite positive dimensions, a valid positive price, and a valid calendar date before calculating a comparable’s unit value. Use `insufficient` when no credible comparables or explicit scenario inputs remain.
- **Regression test to add** Test infinite area, invalid dates, and mixed valid and invalid rows. Assert that only valid rows contribute to the result and evidence count.

### [MEDIUM] Neither token package export resolves

- **Path** [packages/tokens/package.json:7](/Users/alexnguyen/Code/vioi/vioi-build/packages/tokens/package.json:7)
- **Reproduction** From `packages/tokens`, run `node --input-type=module -e "await import('@vioi/tokens')"`. Node returns `ERR_INVALID_PACKAGE_TARGET`. Resolver checks return the same error for `@vioi/tokens/tokens.css`.
- **Impact** Workspace consumers cannot import either advertised entry point. The existing token tests read the brand source directly and pass.
- **Fix** Generate or copy the shared artifacts into the token package and point both exports to paths within the package.
- **Regression test to add** Resolve the package root and CSS exports from a workspace consumer and verify that both targets exist.

### [MEDIUM] CI action dependencies are pinned to mutable tags

- **Path** [ci.yml:10](/Users/alexnguyen/Code/vioi/vioi-build/.github/workflows/ci.yml:10), [RELEASE-GATES.md:7](/Users/alexnguyen/Code/vioi/vioi-build/docs/RELEASE-GATES.md:7)
- **Reproduction** Run `rg -n 'uses:' .github/workflows/ci.yml`. All seven references use version tags. The workflow also lacks the SAST and SBOM jobs required for G1.
- **Impact** CI can run different action code from the same repository commit. The workflow cannot provide the required G1 evidence.
- **Fix** Pin each action to a reviewed full commit SHA and add the SAST and SBOM checks before recording G1 completion.
- **Regression test to add** Reject action references without full SHA pins and verify that the required checks and SBOM artifact are present in a CI run.

## Tests run

| Check | Result |
|---|---|
| `git diff --check main...5d8dcfb` | Passed |
| `pnpm typecheck` | Both package checks passed |
| `pnpm test:all` | 24 passed, 1 failed. The sandbox denied the existing alpha loopback listener with `EPERM`, so the command stopped before the workspace suites. |
| `pnpm -r --if-present test` | 40 passed, 0 failed. DB 16, finance 18, tokens 6. |
| Independent in-memory PGlite assertions | 8 failed against expected behavior across privacy, reversals, savepoints, helper configuration, and migration ownership. |
| Independent finance assertions | 9 failed against expected behavior across rounding, money range, amortization, journal validation, parsing, and valuation evidence. |
| Workflow parse and token resolution | Workflow parse failed, the in-memory quoting check passed, and both token exports failed to resolve. |
| `pnpm install --frozen-lockfile --offline --ignore-scripts` | Sandbox denied the temporary file required to begin install. Clean-install behavior remains unverified. |

Tests used Node `26.4.0`, pnpm `10.28.0`, and PGlite `0.6.1`, which reported PostgreSQL `19.0`. The passing suites provide regression evidence only.

## Not reviewed / out of scope

- Native PostgreSQL 16, concurrent database sessions, hosted CI execution, and advisory scanning remain unverified.
- The diff has no first-party API or production app to exercise end to end. Session, SSO, passkey and recovery flows, MCP OAuth and PKCE, webhooks, uploads and SSRF, prompt injection, P&L ingestion and reconciliation, upstream asset/debt deduplication, and production accessibility and SEO therefore remain outside this review.
- No repository files were modified. Public deployment and vendor authorization were outside scope.
