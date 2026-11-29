# M0 Codex review 1: disposition

Report: `m0-codex-review-1.md` (verdict BLOCK, 5 HIGH, 7 MEDIUM). Every finding below now has a regression test that fails on the reviewed commit `5d8dcfb`.

| # | Sev | Finding | Disposition | Regression test |
|---|---|---|---|---|
| 1 | HIGH | Private journal memos visible to household | Fixed. `journal_entries.visibility`; private headers visible only to their creator. Entries touching a private account must be private and created by its owner. Mixed postings show the household only the shared-side line. | `packages/db/test/ledger.test.ts` "H1: …" (3 tests) |
| 2 | HIGH | Unrelated posting consumes reversal slot | Fixed. Same-household composite FK, no self-link, target must be visible to the caller, and a deferred check that the reversal negates the original exactly per account, with matching currency and visibility. | "H2: …" (2 tests) |
| 3 | HIGH | Membership checks break under non-superuser owner; PUBLIC EXECUTE; search_path | Fixed. Tables are no longer FORCE'd (RLS binds `vioi_app`, which owns nothing and has no BYPASSRLS). Helpers are schema-qualified, use `search_path = pg_catalog, pg_temp`, and have EXECUTE revoked from PUBLIC. | `packages/db/test/owner.test.ts` (4 tests, run as `NOSUPERUSER NOBYPASSRLS` migrator) |
| 4 | HIGH | Affordability ignores rounding balloon | Fixed. Cumulative-rounded principal allocation conserves principal with no balloon (39%/600 months: last payment within 22 đồng of the first, previously 1.03 billion). Status uses the largest payment in the base and stressed scenarios. Diverges from the alpha oracle on purpose; parity compares by invariants and tolerance. | `packages/finance-core/test/review-m0-1.test.ts` "H4: …" |
| 5 | HIGH | CI YAML does not parse | Fixed. Concurrency is a block mapping with a quoted group. | `tests/ci.test.mjs` + `ruby -rpsych` parse |
| 6 | MED | Savepoint posting rejected; 32-bit xmin | Fixed. Trigger-stamped `created_txid xid8` (top-level, 64-bit, not client-forgeable). | "M: posting inside a savepoint…", "M: created_txid cannot be forged" |
| 7 | MED | Decimal misrounding; DB range wider than finance | Fixed. Exact BigInt half-up `mulDivRound` for ownership and interest. `money_minor` domain caps DB amounts at 2^53−1. | "M: exact half-up…", "M: amounts above MAX_SAFE_INTEGER…" |
| 8 | MED | TS vs SQL journal line rules | Fixed. Exactly one positive side per line, the same as SQL. | "M: journal validation agrees with SQL" |
| 9 | MED | Quick entry takes first of several amounts | Fixed. Any glued amount token counts, and more than one returns null. | "M: quick entry with several amounts…" |
| 10 | MED | Invalid comparables yield zero valuation | Fixed. Finite positive area and price plus a real calendar date are required. | "M: invalid comparables…" |
| 11 | MED | Token exports unresolvable | Fixed. The generator copies to `packages/tokens/dist`, exports point inside the package, and CI checks drift. | `packages/tokens/test/exports.test.mjs` |
| 12 | MED | Actions on mutable tags; no SAST/SBOM | Fixed. Every action, including `alpha-ci.yml`, is pinned to a full SHA. CodeQL and syft SBOM jobs added. A CI run on GitHub is still needed as G1 evidence. | `tests/ci.test.mjs` |

Not verifiable locally: native PostgreSQL 16 (tests run on PGlite, which reports PG 19), and a hosted CI run.
