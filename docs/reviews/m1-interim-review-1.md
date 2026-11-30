# M1 interim review 1 (Claude subagent, not Codex)

Date: 2026-11-30. Scope: `feat/m1-identity` at 28b6103 (0002_auth.sql, apps/api auth/admin/ledger routes).
Reviewer: an independent Claude subagent given the diff only. **Codex review is blocked: the Codex workspace
is out of credits (owner action).** This interim review does not replace the Codex gate in CLAUDE.md.

| # | Sev | Finding |
|---|-----|---------|
| 1 | HIGH | The runtime role (`vioi_app`) could mint consumer and admin sessions by itself: the caller supplied the OTP hash to `auth_challenge_issue`/`auth_email_sign_in` and the verified TOTP step to `admin_sign_in`. A compromised API process (or SQL injection) bypassed both factors. |
| 2 | MEDIUM | Admin enumeration: `/v1/admin/auth/start` for a non-admin returned a random id without touching the per-address limiter, so 429 appeared only for real admins. |
| 3 | LOW | A malformed cookie made `decodeURIComponent` throw, returning 500. |
| 4 | LOW | Idempotency keys: a 409 reveals that another member used the key (oracle inside one household). |
| 5 | LOW | Idempotent replay returns the original entry without comparing payloads. |
| 6 | LOW | Victim lockout / mail bombing: 5 codes per 15 min per address can be triggered by anyone. |
| 7 | LOW | OTP brute force budget: 5 attempts × 5 challenges per 15 min per address with no long window. |
| 8 | LOW | Rate limiter cleared every entry at 50k keys (attacker could reset everyone's window). |
| 9 | LOW | `trustProxy` not configurable; behind a proxy all clients share one limiter key. |
| 10 | LOW | `audit_log()` granted to the runtime role let it forge audit entries. |
