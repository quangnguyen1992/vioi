# M3 interim review (independent subagent; Codex unavailable: weekly limit reached)

Scope: `e2665a4..c25e784` (M3 API, DB migration 0004, console pages). Reviewer: independent Claude subagent,
read-only, with repro scripts. No CRITICAL or HIGH findings.

| # | Sev | Finding | Disposition |
|---|---|---|---|
| 1 | MEDIUM | Any writer could claim an unlinked participant (`me:true`) and repoint its VietQR | **Fixed**: `me` removed from PATCH; trigger makes the user link creation-only; RLS lets only the linked user or the creator of an unlinked participant update it. Test `m3-review #1` |
| 2 | MEDIUM | Removed member's open invites still worked; their participants stayed linked with stale QR | **Fixed**: accept re-checks the inviter's current role; removal revokes their open invites and unlinks their participants (QR cleared). Test `#2` |
| 3 | MEDIUM | Huge values overflowed totals → `GET /assets` 422 for everyone | **Fixed**: per-item caps (assets/loans 10^14 ₫, splits 10^12 ₫); totals return `null` instead of failing, lists stay readable. Test `#3` |
| 4 | MEDIUM | Invite token lost across sign-in | **Not reproduced**: `HouseholdProvider` renders nothing until `/v1/me` resolves, so `keepInvite()` runs before `/app/moi` mounts. Verified end to end in the browser (M3 smoke). Sign-in redirect now re-validates the token (#8) |
| 5 | LOW | Archive only blocked new expenses | **Fixed**: DB trigger freezes participants, expenses and settlements of an archived group (409 `archived`). Test `#5` |
| 6 | LOW | Role check before lock in `household_member_set_role` | **Fixed**: lock first, then check |
| 7 | LOW | Calculators shared the sign-in rate bucket | **Fixed**: separate bucket. Test `#7` |
| 8 | LOW | Sign-in redirect used the stored invite unvalidated | **Fixed**: `tokenFromHash` check before redirect |
| 9 | INFO | VietQR memo sanitised to ASCII ≤25 chars | No action |

Evidence: API 82 pass / 3 skipped, DB 50 pass, tsc clean (2026-11-30).
