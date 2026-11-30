# M2 interim review 1 (independent subagent; Codex blocked: workspace out of credits)

Scope: `git diff b0a0cd6..70f34a5` (0003_planning, ledger/post, money, planning, ledger routes, db adapter, apps/web).
Evidence: API suite 61/61, pg-parity on native Postgres 16.14 2/2. Findings reproduced where marked.

No CRITICAL or HIGH.

| # | Sev | Finding | Evidence |
|---|---|---|---|
| 1 | MEDIUM | Client could post under the server's `rec:<rule>:<date>` / `csv:` idempotency keys, squatting a future recurring occurrence; the runner then 409s forever | reproduced |
| 2 | MEDIUM | A private→shared transfer raises the shared account balance in `/summary` for co-members (shared-side line visible by design in 0001), without a visible entry | reproduced |
| 3 | MEDIUM | Behind the Next rewrite every request comes from 127.0.0.1; with `trustProxyHops=0` all users share one auth rate bucket | reasoned |
| 4 | LOW | Viewer writes answered 422/404 instead of 403 | reproduced |
| 5 | LOW | Concurrent same-key posts: loser gets 409 `conflict` instead of a replay | reasoned |
| 6 | LOW | CSP keeps `script-src 'unsafe-inline'` (no HTML sinks found) | reasoned |
| 7 | LOW | CSV edges: physical line numbers, non-UTF-8 files, `1.500` locale ambiguity, formula-leading text stored raw | reasoned |
| 8 | LOW | Unset NODE_ENV lets `VIOI_MAILER=console` print codes | reasoned |
| 9 | LOW | Console crashes for a user with no household | reasoned |
| 10 | LOW | Recurring memo cannot be cleared; far-past startOn needs stepwise asOf | reproduced |
