# M0 Codex review round 2: disposition

Report: [`m0-codex-review-2.md`](m0-codex-review-2.md) (BLOCK, 3 HIGH, 7 MEDIUM, 1 LOW). All findings are fixed with regression
tests. Each new test was confirmed to fail against the round-2 code (commit 822f707) before the fix and pass after.

| # | Sev | Finding | Fix | Regression tests |
|---|---|---|---|---|
| 1 | HIGH | Tenant isolation depends on an unchecked runtime role | `runtime_role_violation(name)`: refuses a runtime principal that is, or can act as, a superuser or BYPASSRLS role, has CREATEROLE/REPLICATION, or can become the owner of any table or function in `public`. The migration fails closed on an unsafe pre-existing `vioi_app` (checked before and after the tables exist). `assert_runtime_session()` checks the pool login and active role; the API must call it on every pooled connection (M1 acceptance criterion). | `packages/db/test/review-m0-2.test.ts`: 5 unsafe pre-existing roles refused, safe one accepted; pool login `vioi_api` passes the guard and RLS binds it directly; owner-capable login, non-member login and superuser refused |
| 2 | HIGH | Reversal compared only net per account; checked only on header insert | `check_reversal()` compares gross debit and credit per account (exact mirror) and runs from both deferred triggers, for the entry itself and for any entry reversing it, so the final state is checked even after `SET CONSTRAINTS ... IMMEDIATE` | same file: equivalent split accepted; equal-net/different-gross rejected (slot stays free); lines added after early evaluation rejected; lines added to a same-transaction target rejected |
| 3 | HIGH | 75% annuity still produced a balloon | Schedule is now fully exact: cumulative principal `P((1+r)^k-1)/((1+r)^n-1)` in BigInt, rounded half-up; zero-rate and equal-principal use exact `Pk/n`; one rational rate for allocation and interest | `packages/finance-core/test/review-m0-2.test.ts`: 75/78/39/9.5% over 600 months against an independent 60-digit recursion oracle (every balance within 0.5 đồng, every payment within [level-1, level+2]); 75% max = 62,500,001; affordability no longer `pressure`; MAX_SAFE_INTEGER zero-rate and equal-principal installments exact |
| 4 | MED | Decimal inputs quantized | `percentUnits()`: percentages parsed from decimal digits to exact 10^-6 % units; more than 6 decimal places fails closed (documented `PERCENT_PLACES`). Used for ownership, interest rate and fees | 12.345% ownership, 0.00004% rate, 1.005% fee, boundary and exponent cases |
| 5 | MED | SQL accepted journal totals above finance-core's limit | `check_entry_balanced` rejects totals above 9,007,199,254,740,991 (same as `journalBalance`) | DB and finance tests at the limit and one above |
| 6 | MED | Quick entry accepted mixed notations | đ/đồng/vnđ amounts count as candidates (alone or after a unit); a single explicit đồng amount is parsed with thousands separators | both review examples null; `60.000đ`, `65kđ`, `1,250,000 đồng`; `1 triệu 2`, `5tr5`, `2 củ rưỡi` kept |
| 7 | MED | Invalid comparable became a zero unit price | Comparable area must be within 1-100,000 m², price a safe positive whole number, unit price finite and positive | invalid-only → insufficient; mixed → count 1, 5 billion |
| 8 | MED | Migration revoked unrelated functions | Revokes only the 11 function signatures it creates | unrelated function keeps PUBLIC EXECUTE, helper does not |
| 9 | MED | Alpha build could pass with zero tests | `.vercelignore` no longer excludes `tests/`. Test scripts use `scripts/run-tests.mjs`, which fails on an empty or missing test directory | `tests/generated.test.mjs`: empty and missing directory fail; failing test fails |
| 10 | MED | CI regenerated missing token exports | `scripts/check-generated.mjs`: generated files must be tracked before regenerating; afterwards `git status --porcelain --untracked-files=all` must be clean | complete fixture repo passes; fixture missing either export fails |
| 11 | LOW | `mulDivRound` operand validation | validates non-negative safe-integer operands and positive divisor, throws `FinanceError` | 7 invalid operand sets, 3 exact half-up cases |

## Totals
`pnpm test:all`: alpha 34, tokens 7, finance-core 36, db 41 = **118 pass, 0 fail**. `pnpm typecheck` clean.

## Still unverified (unchanged from round 2)
Native PostgreSQL 16, concurrent sessions, hosted CI run, a real Vercel build with the tests uploaded (next alpha deploy), deployed pool privileges.
