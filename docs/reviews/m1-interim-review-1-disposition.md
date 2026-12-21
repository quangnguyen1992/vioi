# M1 interim review 1 — disposition

Owner of all items: Claude (lead). Date: 2026-11-30. Evidence: `pnpm test:all` 179/179 pass
(alpha 29, tooling 10, tokens 7, finance-core 42, db 50, api 41); `pnpm -r typecheck` clean. PGlite 0.6.1 only:
native Postgres 16 and hosted CI not run here.

| # | Disposition | Evidence |
|---|-------------|----------|
| 1 | **Fixed.** 0002 rewritten: codes are generated in SQL and HMAC'd with a DB-only pepper (`auth_secrets`, no runtime grant); mail is queued in `mail_outbox`, drained only by a separate `vioi_mailer` role (`apps/api/src/mail-worker.ts`, own login, own session check, must not be in `vioi_app`). TOTP seeds sit in the owner-only `admin_users.totp_secret` and are checked in SQL against the DB clock (±1 step, step must exceed `totp_last_step`). Email code + TOTP are verified in one call; failure consumes the challenge and is audited. The API holds no auth secret (`VIOI_OTP_PEPPER`/`VIOI_TOTP_KEY` removed). | `apps/api/test/m1-review.test.ts` HIGH-1 (consumer and admin), runtime cannot read codes/pepper/seeds or claim mail, mailer cannot read users/sessions/ledger, code erased after send |
| 2 | **Fixed.** Non-admin start records a decoy challenge (null hash, no mail) under the same advisory lock and limit. | `admin.test.ts` "rate limited the same way…" |
| 3 | **Fixed.** Cookie decode wrapped; malformed → no session (401). | `m1-review.test.ts` malformed cookie |
| 4 | **Accepted.** Keys are client-generated UUIDs scoped to a household whose members already share data; documented in the API contract. Revisit if households gain untrusted members (M3). | — |
| 5 | **Deferred to M2.** Replay will compare a payload digest and return 409 on mismatch. | tracked in V1-PLAN M2 |
| 6 | **Accepted with mitigation.** Per-address cap stays (it protects the victim's inbox); per-IP limiter on auth routes; codes expire in 10 min. CAPTCHA/edge rate limits are a launch item (owner, M7). | `auth.test.ts` per-IP limiter |
| 7 | **Fixed.** ≥20 failed attempts per address and audience in 24 h locks verification. | `m1-review.test.ts` 24 h lockout |
| 8 | **Fixed.** Only expired windows are evicted; when still full the limiter fails closed. | code review (`limiter` in `app.ts`) |
| 9 | **Fixed.** `VIOI_TRUST_PROXY_HOPS` (0–5, default 0) trusts exactly N hops. | `config.test.ts` |
| 10 | **Fixed.** `audit_log` removed; admin events are written only inside security-definer functions; runtime insert denied. | `m1-review.test.ts` audit forge |

Open: Codex review of M0 round 4 and M1 (blocked on credits). Not merged to `main`.
