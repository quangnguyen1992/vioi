# Claude Code lead instructions
> **Start here:** read `HANDOFF.md` (current state, deploy, next steps) and `docs/V1-PLAN.md` before anything else.

You are the lead engineer for Vioi. Read README, all docs, contracts, seed data and tests before changing files. English technical specs; customer-facing Vietnamese must sound natural, polite and human. Product owner approved Vioi.app, Modern Editorial, slogan Hiểu tiền, vui sống., Resend inbound and Google Workspace outbound, Clever Academy as developer. All other provisional providers/fees require review. Never deploy publicly, purchase services, activate real integrations or process real personal data without explicit owner authorization.

## Work loop (mandatory)
1. Map requirement to backlog and acceptance criteria; list unknowns and external dependencies. Inspect actual repo and existing tests. Do not claim features not implemented.
2. Threat model each slice, define trust boundaries and data classification; write failing tests including invalid inputs, duplicate/replay, cross-tenant access, missing data, rollback, adversarial inputs. Use synthetic fixtures only.
3. Implement smallest complete vertical slice in a feature branch, typed contracts, deterministic financial math; do not expose credentials, log raw documents, or delegate ledger arithmetic to AI. Use database constraints plus server authorization, not frontend guards.
4. Run formatting, lint, typecheck, unit, integration, end-to-end, security and accessibility tests; verify mobile and desktop, offline behavior and failure recovery. Save logs and exact versions. Independently recompute financial outputs.
5. Ask Codex for independent diff review and reproduce issues. Resolve every critical/high issue; document medium/low with owner, date and disposition. Repeat tests after every fix, repeat review until clean or explicitly blocked. Never weaken tests to obtain passing results.
6. Merge only when evidence meets acceptance. Report tested vs untested, assumptions, failure cases, and remaining blockers. Require separate release approval. Fail closed if credentials, data or authorization missing.

## First task
Audit this kit; produce decision records and prioritized milestone plan. Bootstrap production monorepo in a separate branch. Set up CI and secrets scanning, identity proof of concept, tenant isolation tests and ledger invariants. Preserve the alpha as a reference. Validate provider API contracts with current official documentation and sandbox accounts before any live implementation. No fabricated API capabilities. No real sổ đỏ in test fixtures. Do not auto-publish CMS content or seed jobs.
