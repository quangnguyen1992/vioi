# Roadmap and release gates
M0 1–2 weeks decisions, provider POCs, brand and data threat model. M1 3–5 website CMS/form/Careers drafts, identity, infra/CI. M2 6–8 ledger/offline/sync, assets/loans manual, property capture/draft and affordability; identity and isolation must pass first. M3 9–11 Together, household, planning, native workflows. M4 12–14 document vault/AI/inbound, property OCR and source-backed report subject to data partner. M5 15–17 digests/referral/creators/P&L, billing. M6 18–20 MCP, App Intents, bank/market POCs, native polish. M7 21–24 staging beta, security review, launch approval. Android parity and licensed bank/valuation integrations may extend schedule. Timings provisional; do not ship a feature because time elapsed.

| Gate | Evidence required |
|---|---|
| G0 | owner approves scope, brand assets, domains, identity vendor, legal entities, data classification |
| G1 | reproducible build, CI pinned deps, secret scan, SAST/SCA, SBOM, environments separated |
| G2 | identity/passkey real device tests, tenant isolation adversarial suite, session revocation, admin MFA |
| G3 | financial invariant tests incl random/property tests, independent accounting review, concurrency/idempotency, exports |
| G4 | property field evidence, privacy/consent, licensed sources, independent valuation benchmark and no-answer rules |
| G5 | AI red-team, scoped MCP OAuth, draft confirmation, quota/fallback consent, provider evaluation |
| G6 | email signature/replay/attachment tests, quota capacity, deliverability, unsubscribe, no real address in staging |
| G7 | provider integrations sandbox and reconciliation, refund/entitlement tests, no missing treated as zero |
| G8 | mobile real devices iOS/Android, accessibility, responsive 320px to desktop, offline/recovery, Lighthouse/CWV, VN copy review |
| G9 | external penetration test, privacy/legal review, backup restore and incident tabletop, no critical/high findings |
| G10 | signed owner release approval; store review, DNS/HTTPS, staged rollout, rollback, monitoring, support runbook |

Every fix triggers relevant suite plus full regression. Claude lead -> Codex independent review -> fix -> rerun -> review -> record evidence. Gates not satisfied remain blocked; no green status by assumption. Maintain test manifest with timestamps, commit hashes, versions, results and unresolved issues. Do not remove failed assertions. Production launch is prohibited until approval.
