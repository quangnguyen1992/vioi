# HANDOFF: Vioi (read this first)

> Cho chủ dự án: file này giúp một tài khoản Claude Code khác (cùng máy) tiếp tục ngay mà không cần hỏi lại. Phần tóm tắt tiếng Việt ở đầu, chi tiết kỹ thuật tiếng Anh ở dưới.

## Tóm tắt (tiếng Việt)
- **Đang chạy:** https://vioi.app là bản alpha (dữ liệu mẫu, không đăng nhập), để `noindex`. Brand book xem tại https://vioi.app/brand.
- **Đã xong (nhánh `feat/m3-assets-groups`, chưa merge `main`):** đăng nhập bằng mã email + TOTP, sổ cái kép, console web (thu chi, chia tiền, kế hoạch, tài sản và khoản vay), app iOS native với ghi offline. Bản TestFlight 1.0.0 (263340645) đã lên App Store Connect. Website mới trong `apps/web` (trang chủ, bảng giá, tuyển dụng, hỗ trợ, quyền riêng tư, điều khoản, công cụ tính lịch trả nợ, form nhận tin và liên hệ).
- **Đang làm / chưa xong:** công cụ admin và P&L (M5), xuất/xoá dữ liệu và email thật (M6), kiểm thử hoàn thiện (M7), Android, deploy API lên `api.vioi.app`. Website mới chưa deploy lên vioi.app (cần chủ dự án duyệt). Việc **chỉ chủ dự án làm được**: chọn nhà cung cấp hạ tầng (B1), pháp lý (B6), thiết bị thật (B9), duyệt phát hành (B10).
- **Quy trình:** Claude viết code, rồi Codex review độc lập theo `docs/codex/REVIEW-BRIEF.md`. Lỗi nghiêm trọng/cao phải sửa trước khi merge.

---

## 1. Where things are
| Item | Location |
|---|---|
| Repo | `/Users/alexnguyen/Code/vioi/vioi-build`, remote `github.com/quangnguyen1992/vioi` · branches `main`, `feat/m0-monorepo`, `feat/release-setup` (worktree `/Users/alexnguyen/Code/vioi/vioi-release`) |
| Lead instructions | `CLAUDE.md` (mandatory work loop) · reviewer contract `AGENTS.md` |
| Plan, ADRs, owner blockers, gate tracker | `docs/V1-PLAN.md` |
| Brand system | `brand/BRAND.md`, `brand/tokens.json` (source), `brand/dist/*` (generated), `brand/logo|icons|png|social` · live `/brand` |
| Codex review brief / reports | `docs/codex/REVIEW-BRIEF.md` · `docs/reviews/*.md` |
| Alpha (reference UI + oracle) | `server.mjs`, `web/`, `core/finance.mjs`, `tests/` (kept unchanged as reference) |
| Native apps | `apps/ios` (SwiftUI, xcodegen, fastlane) · `apps/android` (Kotlin/Compose, JDK 17) · release guides `docs/ios-release.md`, `docs/android-release.md` |
| New packages | `packages/finance-core` (TS port + parity tests), `packages/db` (SQL migrations + RLS tests on PGlite), `packages/tokens` |

## 2. Commands
```bash
cd /Users/alexnguyen/Code/vioi/vioi-build
pnpm install
pnpm test:all        # alpha 34 + tokens 7 + finance-core 36 + db 41 = 118 tests
pnpm typecheck
npm start            # alpha at http://127.0.0.1:4173 (loopback only, by design)
node brand/build-tokens.mjs   # regenerate brand/dist after editing tokens.json
```
Toolchain on this machine: Node 26, pnpm 10.28, Xcode 27.2, Android SDK, Gradle, codex-cli 0.172, vercel CLI 64, rsvg-convert. No Docker (use PGlite for DB tests).

## 3. Deploy (Vercel)
- Team **vnis-group** (VNIS Group, Pro), project **vioi**, domains `vioi.app` + `www.vioi.app` (Vercel DNS, bought 2026-11-30, renews 2027-11-30).
- CLI is logged in as the owner's Vercel user on this machine. `.vercel/` links the folder.
- Deploy the alpha: `vercel deploy --prod --yes --scope vnis-group` (runs `npm test && node scripts/build-static.mjs`. Only routes in `server.mjs` `routeTable` are published. `vercel.json` sets security headers and `X-Robots-Tag: noindex`).
- **Do not** remove noindex or announce publicly until the owner approves (G10). The owner explicitly authorised deploying the alpha to vioi.app on 2026-11-30.
- `.env.local` holds a Vercel OIDC token: gitignored, never commit it.

## 4. Current state of work (30/11/2026)
All of M1–M5 so far lives on branch `feat/m3-assets-groups` (worktree `vioi-m2`); `feat/release-setup` is merged into it. Nothing is merged to `main` yet: an independent review (Codex hit its weekly limit) is still owed before that.

| Track | Status |
|---|---|
| Brand system v1.0 | ✅ (trademark and final artwork = owner blocker B7) |
| M1 identity/tenancy | ✅ email OTP + TOTP, sessions, CSRF, RLS + runtime-role guard, IDOR suites |
| M2 ledger + web console | ✅ double-entry ledger, quick parse, CSV import, console at `/app` |
| M3 Together / Plan / Assets | ✅ split groups with VietQR, budgets and goals, assets and loans |
| M4 iOS | ✅ native SwiftUI, offline cache + outbox, Face ID. TestFlight build 1.0.0 (263340645) uploaded; internal group has no testers yet, and it cannot sign in until `api.vioi.app` serves |
| M4 Android | 🔴 not started (scaffold only); Play app = owner blocker B4 |
| M5 website | ✅ `(site)` pages in apps/web: home, pricing, careers (published roles only), support + contact form, privacy and terms (drafts, B6), loan tool, waitlist; robots/noindex gated on `VIOI_INDEXABLE` |
| M5 forms backend | ✅ migration 0005, `/v1/site/waitlist` and `/v1/site/contact` |
| M5 admin tools / P&L CSV | 🟡 in progress (migration 0006) |
| M5 Payload CMS | ⏸ deferred: content stays in `content/*.json`; jobs are drafts and are never auto-published |
| M6 email, export/delete, consents | 🔴 not started; real email needs the owner's go-ahead even though the Resend key is in Vercel |
| M7 hardening | 🔴 not started |

## 5. Next steps (in order)
1. Finish M5 admin tools (support grants, submissions, P&L CSV) and review them.
2. M6: self-service export and delete (the privacy page and store copy promise them only via support until then), consent records, mail outbox wired to Workspace once the owner authorises real sending.
3. Deploy the API (`api.vioi.app`, vendor B1) so TestFlight and the web console work off this machine; then add internal testers.
4. M7: a11y and Lighthouse on the site and console, load test, restore drill; independent review of the whole branch, then merge to `main`.
5. Before App Store review: `vioi.app/privacy` and `/support` must be live (they exist in apps/web, not yet on the deployed alpha), APNs key, screenshots.
6. Keep `docs/V1-PLAN.md` §6 gate tracker updated with evidence links.

## 6. Rules that must not be broken
- Synthetic data only. No real sổ đỏ, IDs or bank data in fixtures.
- Money is integer minor units. No floats stored. Missing ≠ 0. AI never does ledger arithmetic.
- Authorization is enforced in the DB (RLS) **and** the server, never only in the frontend.
- No purchases, live integrations, public launch or vendor changes without the owner's explicit OK.
- Customer-facing Vietnamese must be natural and polite (see `brand/BRAND.md` §10).
- Report tested vs untested honestly. Never weaken a test to make it pass.
