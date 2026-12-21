# M2 interim review 1: disposition (lead, 2026-11-30)

| # | Disposition | Where |
|---|---|---|
| 1 | **Fixed.** `CLIENT_KEY` schema rejects `rec:`/`csv:` prefixes on every client-keyed route | `apps/api/src/ledger/post.ts`, `test/m2-review.test.ts` |
| 2 | **Accepted, documented.** Shared balances must stay correct, so the shared-side line of a mixed posting counts; co-members can infer the amount and date of money moved in or out of a shared account, never the private account, memo or creator. Documented in `docs/SECURITY.md`; console copy to say "số dư gồm cả tiền thành viên chuyển từ tài khoản riêng" (M3 UI) | SECURITY.md |
| 3 | **Fixed.** Sign-in starts are limited per address as well as per IP; deployments behind the console proxy set `VIOI_TRUST_PROXY_HOPS=1` (documented). API must not be reachable except via the proxy when hops > 0 | `apps/api/src/app.ts`, `routes/admin.ts`, SECURITY.md |
| 4 | **Fixed.** `asUser` answers a viewer's non-GET household request with 403 before RLS | `apps/api/src/app.ts` |
| 5 | **Accepted.** A retry after the 409 replays correctly; owner: lead, revisit if mobile sync shows it (M4) | — |
| 6 | **Deferred to M7** (nonce-based CSP via middleware, measured with Lighthouse). Owner: lead | V1-PLAN gate tracker |
| 7 | **Partly deferred.** Export escaping lands with M6 export; encoding detection and locale hints in M7 polish. Owner: lead | — |
| 8 | **Fixed.** Console mailer also needs `VIOI_ALLOW_DEV_MAILER=1` | `apps/api/src/config.ts`, `test/config.test.ts` |
| 9 | **Fixed.** Household picker with fallback and a friendly message | `apps/web/lib/pick.ts`, `lib/household.tsx` |
| 10 | **Fixed** (memo clear). Far-past start stays a documented 422 | `apps/api/src/routes/planning.ts` |
