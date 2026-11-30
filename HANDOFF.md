# HANDOFF: Vioi (read this first)

> Cho chủ dự án: file này giúp một tài khoản Claude Code khác (cùng máy) tiếp tục ngay mà không cần hỏi lại. Phần tóm tắt tiếng Việt ở đầu, chi tiết kỹ thuật tiếng Anh ở dưới.

## Trạng thái mới nhất (30/11/2026), đọc phần này trước
- **Worktree làm việc:** `/Users/alexnguyen/Code/vioi/vioi-m2`, nhánh `feat/m3-assets-groups` (chưa merge `main`, chưa push). Commit gần nhất: `cb79654` (website), `750293a` (đa tiền tệ).
- **Production:** https://vioi.app chạy bản web mới (Next 16, API Fastify nhúng ở `/v1`), vẫn `noindex`. Deploy: `vercel deploy --prod --scope vnis-group -y -A apps/web/vercel.json` từ thư mục gốc repo; build tự chạy migration (đến 0010).
- **Đã xong phiên này:**
  - Đa tiền tệ: migration 0010, ví ngoại tệ (15 loại), ghi giao dịch có quy đổi theo tỷ giá tự nhập, trang Tỷ giá, Đối soát với sao kê kèm bút toán điều chỉnh tuỳ chọn. Test API 134, web 29 đều qua.
  - Website: trang chủ mới (hero rừng, 5 hàng tính năng có hình minh hoạ HTML), `/tinh-nang`, `/gioi-thieu`, cập nhật nav, sitemap, bảng giá. Đã kiểm tra desktop, điện thoại 375px, chế độ tối.
  - Email: agent khác làm ở nhánh `refs/heads/worktree-agent-a91b623bf60845128` (commit cb67701, worktree `/Users/alexnguyen/Code/vioi/vioi-build/.claude/worktrees/agent-a91b623bf60845128`): migration 0011 hàng đợi email, 15 mẫu, huỷ đăng ký, `docs/EMAIL-SETUP.md`. **Chưa merge, cần chủ dự án đồng ý.**
- **Chưa làm / việc tiếp theo:**
  1. Review độc lập diff website (agent review bị dừng do hết hạn mức). Chạy lại: review claim trên `app/(site)/*.tsx` so với code thật.
  2. Merge nhánh email (sau khi chủ dự án OK), áp 0011 lên Neon, đặt `VIOI_UNSUBSCRIBE_SECRET`.
  3. Hạn chế đa tiền tệ: tiền gốc cố định VND; ví ngoại tệ riêng tư chưa chuyển hai vế; tỷ giá nhập tay; xuất dữ liệu chưa có fx/tỷ giá/đối soát; vai trò "chỉ xem" vẫn thấy nút ghi; số tiền trong form Ghi chưa bị che khi bật ẩn số.
  4. `/v1/health` trả 404 trên production (route `/households/.../fx` hoạt động). Kiểm tra cách mount health.
- **Việc chỉ chủ dự án làm:** alias Workspace (hello, accounts, security, digest, support, billing), xác minh domain Resend, DMARC `_dmarc`, MX inbound `inbox.vioi.app`, quyết định webhook bounce, duyệt bỏ `noindex`.
- **Quy tắc giữ nguyên:** không ghi/echo secret; không `git stash` trần; không sửa migration đã áp; không push/merge `main` khi chưa review; dữ liệu giả lập; OTP lấy từ `api.log` của API local; dùng agent Claude làm reviewer (Codex hết credit). Mọi báo cáo cho chủ dự án bằng tiếng Việt.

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
- **Since 2026-11-30 the project builds `apps/web`** (Root Directory `apps/web`, framework Next.js, region `sin1`) with the Fastify API embedded at `/v1/*` (`apps/web/app/v1/[...path]`). Owner authorised deploying the web and real email sending on 2026-11-30.
- Deploy from the repo root of the `vioi-m2` worktree: `vercel deploy --prod --yes --scope vnis-group -A apps/web/vercel.json` (`-A` is required: otherwise the CLI applies the alpha's root `vercel.json`). `.vercelignore` paths are anchored with `/`.
- Database: Neon `vioi-db` (Vercel Marketplace, Free plan, Singapore), Production only. The build runs `apps/web/scripts/migrate.mjs` as the owner (advisory lock, checksums) and creates/rotates the runtime logins `vioi_api` and `vioi_mail_login` from `VIOI_DB_APP_PASSWORD` / `VIOI_DB_MAILER_PASSWORD` (Vercel Secrets). Preview deployments have no database: pages work, `/v1` does not.
- Email: Resend, `Vioi <no-reply@vioi.app>`, reply-to `hello@vioi.app`. Sign-in codes are sent right after `/v1/auth/email/start`; `/cron/mail` (every minute, `CRON_SECRET`) is the backstop. Resend DNS records for vioi.app were already on Vercel DNS.
- Rollback to the static alpha: `vercel rollback https://vioi-gu48ivmkr-vnis-group.vercel.app --scope vnis-group` (project settings would also need the old root/build settings for a fresh alpha build).
- Known gap (M7): the Neon integration also exposes the owner URL to the runtime env; the app never uses it, but a code-execution bug could. Rate limits are shared across instances (migration 0008, `rate_limit_hit()` in Postgres; limit table in `apps/api/src/app.ts`); the in-process limiter stays as a cheap first line. Deployed 30/11/2026 together with 0009.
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
| M5 admin tools / P&L CSV | ✅ API + migration 0006 (no admin UI yet) |
| Deploy | ✅ vioi.app serves apps/web + embedded API on Vercel, Neon Singapore (noindex kept) |
| M5 Payload CMS | ⏸ deferred: content stays in `content/*.json`; jobs are drafts and are never auto-published |
| M6 email, export/delete, consents | 🟡 real sign-in email via Resend live (owner approved 2026-11-30). Self-service done in code, not deployed: migration 0007 (consent events, `me_export`, `me_account_delete` with tombstone user + erasure bypass for the append-only ledger), API `GET/POST /v1/me/consents`, `GET /v1/me/export`, `POST /v1/me/delete`, console page `/app/cai-dat`, privacy/support copy updated (still drafts, B6). Decisions to confirm: 30-minute reauth window, sole-owner rule, kept-vs-deleted rules (see the M6 report). Not done: iOS UI for these, consent checkbox on the sign-in screen |
| M7 hardening | 🟡 deployed 30/11/2026: shared Postgres rate limits (0008); M6 review fixes (0009: tombstone sessions never resolve, deletion locks user and households, erased posting keys, export shows VietQR only for own row; sign-in consent non-fatal); console redesign (Be Vietnam Pro, forest month card, mobile tab bar); favicon. Lighthouse mobile on vioi.app (/, /pricing, /tools/loan, /app/dang-nhap): perf 98-99, a11y 100, best practices 100, SEO 63 only because of the deliberate noindex (G10). Local load test (dev API + PG16, 20 connections, 15 s): GET /v1/me ~7.5k req/s p99 5 ms; POST entries 50,809 writes ~3.4k/s p99 12 ms, all 201, ledger balanced exactly. Remaining: restore drill (needs a Neon API key, owner OK), signed-in console Lighthouse, M6 review open items (export needs no fresh sign-in; export size cap; consent version not checked against documents in force; consent rows deleted on erasure: retention decision; L1 no-email identity cannot delete), pentest/legal/store review (humans) |

## 5. Next steps (in order)
1. Confirm a real sign-in email arrives (owner test at vioi.app/app/dang-nhap).
2. Point `api.vioi.app` at the same Vercel project (iOS uses `https://api.vioi.app/v1`), then add TestFlight testers.
3. M6: self-service export and delete (the privacy page and store copy promise them only via support until then), consent records.
4. M7: a11y and Lighthouse on the site and console, load test, restore drill; independent review of the whole branch, then merge to `main`.
5. Before App Store review: APNs key, screenshots (`vioi.app/privacy` and `/support` are live since 2026-11-30, still drafts pending legal review B6).
6. Keep `docs/V1-PLAN.md` §6 gate tracker updated with evidence links.

## 6. Rules that must not be broken
- Synthetic data only. No real sổ đỏ, IDs or bank data in fixtures.
- Money is integer minor units. No floats stored. Missing ≠ 0. AI never does ledger arithmetic.
- Authorization is enforced in the DB (RLS) **and** the server, never only in the frontend.
- No purchases, live integrations, public launch or vendor changes without the owner's explicit OK.
- Customer-facing Vietnamese must be natural and polite (see `brand/BRAND.md` §10).
- Report tested vs untested honestly. Never weaken a test to make it pass.
