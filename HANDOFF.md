# HANDOFF: Vioi (read this first)

> Cho chủ dự án: file này giúp một tài khoản Claude Code khác (cùng máy) tiếp tục ngay mà không cần hỏi lại. Phần tóm tắt tiếng Việt ở đầu, chi tiết kỹ thuật tiếng Anh ở dưới.

## Tóm tắt (tiếng Việt)
- **Đang chạy:** https://vioi.app là bản alpha (dữ liệu mẫu, không đăng nhập), để `noindex`. Brand book xem tại https://vioi.app/brand.
- **Đã xong:** brand system v1.0, kế hoạch v1.0 (`docs/V1-PLAN.md`), nền móng monorepo (lõi tài chính TypeScript, database có sổ cái kép và phân quyền theo hộ gia đình, CI).
- **Chưa xong:** ứng dụng web, admin, iOS, Android bản production. Lộ trình khoảng 12 tuần theo `docs/V1-PLAN.md`. Một số việc **chỉ chủ dự án làm được** (tài khoản Apple/Google Play, chọn nhà cung cấp, pháp lý, pentest), xem mục 5 của kế hoạch.
- **Quy trình:** Claude viết code, rồi Codex review độc lập theo `docs/codex/REVIEW-BRIEF.md`. Lỗi nghiêm trọng/cao phải sửa trước khi merge.

---

## 1. Where things are
| Item | Location |
|---|---|
| Repo (local git, no remote yet) | `/Users/alexnguyen/Code/vioi/vioi-build` · branches `main`, `feat/m0-monorepo` |
| Lead instructions | `CLAUDE.md` (mandatory work loop) · reviewer contract `AGENTS.md` |
| Plan, ADRs, owner blockers, gate tracker | `docs/V1-PLAN.md` |
| Brand system | `brand/BRAND.md`, `brand/tokens.json` (source), `brand/dist/*` (generated), `brand/logo|icons|png|social` · live `/brand` |
| Codex review brief / reports | `docs/codex/REVIEW-BRIEF.md` · `docs/reviews/*.md` |
| Alpha (reference UI + oracle) | `server.mjs`, `web/`, `core/finance.mjs`, `tests/` (kept unchanged as reference) |
| New packages | `packages/finance-core` (TS port + parity tests), `packages/db` (SQL migrations + RLS tests on PGlite), `packages/tokens` |

## 2. Commands
```bash
cd /Users/alexnguyen/Code/vioi/vioi-build
pnpm install
pnpm test:all        # alpha 25 + tokens 6 + finance-core 18 + db 16 = 65 tests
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

## 4. Current state of work
| Track | Status |
|---|---|
| Brand system v1.0 | ✅ done (prototype vectors; trademark and final artwork = owner blocker B7) |
| M0 foundation | 🟡 branch `feat/m0-monorepo`: finance-core port ✅, db 0001 ledger + RLS ✅, tokens pkg ✅, CI file ✅ (not yet running: no GitHub remote, B2). First Codex review: see `docs/reviews/m0-codex-review-1.md` and resolve findings before merging to `main`. |
| M1 identity/tenancy | 🔴 next: blocked on vendor sign-off B1 (Clerk proposed). Can start with an auth adapter interface plus a test IdP. |
| M2–M7 | 🔴 not started |

## 5. Next steps (in order)
1. Read the Codex report in `docs/reviews/`. Fix every CRITICAL/HIGH and add regression tests. Re-run `pnpm test:all`. Re-run the Codex review until clean, then merge `feat/m0-monorepo` → `main`.
2. Ask the owner for B1 (vendors) and B2 (GitHub repo). Push and get CI green. Pin action SHAs.
3. M1 on `feat/m1-identity`: `apps/api` (Fastify) with an auth adapter, session revocation, a `set local app.user_id` per request, and an adversarial IDOR suite per endpoint.
4. M2 ledger API plus `apps/web` console. M4 `apps/mobile` (Expo). M5 website plus Payload admin. Follow the `docs/V1-PLAN.md` track table; one branch per track; Codex review per PR.
5. Keep `docs/V1-PLAN.md` §6 gate tracker updated with evidence links.

## 6. Rules that must not be broken
- Synthetic data only. No real sổ đỏ, IDs or bank data in fixtures.
- Money is integer minor units. No floats stored. Missing ≠ 0. AI never does ledger arithmetic.
- Authorization is enforced in the DB (RLS) **and** the server, never only in the frontend.
- No purchases, live integrations, public launch or vendor changes without the owner's explicit OK.
- Customer-facing Vietnamese must be natural and polite (see `brand/BRAND.md` §10).
- Report tested vs untested honestly. Never weaken a test to make it pass.
