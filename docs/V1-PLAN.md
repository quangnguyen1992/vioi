# Vioi 1.0: delivery plan, decision records and gate tracker

Owner request (2026-11-30): build Vioi 1.0 production-ready across **website, user console (web app), admin console, iOS and Android**. Codex is the independent reviewer per `AGENTS.md`. Claude Code is the lead implementer per `CLAUDE.md`.

**Honest status:** "production-ready" means release gates G0–G10 (`docs/RELEASE-GATES.md`) are satisfied with evidence. Several gates depend on things code alone cannot produce: owner decisions, vendor accounts, real devices, legal review and an external penetration test. These are listed in §5 as **owner blockers**. Engineering proceeds in parallel and fails closed where an input is missing. Nothing is marked green by assumption.

---

## 1. Scope of 1.0

| Surface | 1.0 scope (P0 from PRODUCT.md) | Deferred to 1.x |
|---|---|---|
| **Website** (`apps/web`, vioi.app) | Marketing pages vi/en, pricing, careers (drafts only), privacy/terms, public calculators (loan, affordability), brand page, waitlist and contact forms, SEO (sitemap, hreflang, valid schema), CMS-driven content | Creator portal, blog at scale |
| **User console** (`apps/web` under `/app`, app.vioi.app) | Passwordless sign-in (passkey, Apple, Google, email OTP), Tổng quan, Thu chi (manual, Vietnamese quick text, CSV import), budgets, goals, recurring, Tài sản (manual assets, loans, missing ≠ 0), Chia tiền (groups, splits, manual settlement, VietQR display), Kế hoạch (property affordability, loan schedule), settings (devices, sessions, export/delete, consents), privacy-hide amounts, dark mode | Bank sync, OCR, AI document intake, MCP write, property research and valuation (G4) |
| **Admin console** (`apps/admin`, admin.vioi.app) | Separate identity audience plus mandatory MFA, users (no default financial data access), support with time-limited audited access, CMS (Payload: pages, media, nav, SEO, forms, jobs as drafts), audit log, feature flags, business P&L manual and CSV ingest | Provider auto-sync, creator payouts |
| **iOS / Android** (`apps/ios` SwiftUI, `apps/android` Kotlin/Compose, same toolchain as Nominute) | Same P0 as the user console, offline encrypted SQLite with opt-in sync, Face ID/biometric lock, Dynamic Type, VoiceOver/TalkBack, share sheet import, App Intents (iOS: "Thêm khoản chi"), push for budget and recurring alerts | Wallet automation, Android notification capture, widgets beyond one |
| **API** (`apps/api`) | Versioned REST, typed validation, resource authorization plus Postgres RLS, idempotency, rate limits, audit events | Public MCP server (read-only beta 1.1) |
| **Email** | Google Workspace outbound for transactional mail (verify, OTP, new-login, security), React Email templates | Resend inbound (`inbox.vioi.app`), digests at scale |
| **Billing** | Free tier only at 1.0, with entitlements plumbing in place | Plus/Pro/Family via App Store/Play plus RevenueCat (G7) |

1.0 ships **no** AI ledger writes, bank credentials, payment initiation, custody or valuations (PRODUCT.md release boundaries).

---

## 2. Architecture decision records

Status: **Proposed** = default chosen by lead so work can start, swappable behind an adapter, awaiting owner sign-off. **Accepted** = owner-approved in the kit.

| ADR | Decision | Status | Rationale / alternatives |
|---|---|---|---|
| 001 | Monorepo: pnpm workspaces plus Turborepo, TypeScript strict, Node 24 LTS | Accepted | Per ARCHITECTURE.md; Node 24 is the active LTS on the build machine and Vercel. Alt: Nx. |
| 002 | Domain **vioi.app** on Vercel (team `vnis-group`, project `vioi`) | Accepted | Owner bought the domain on 2026-11-30. Currently serves the alpha with noindex. |
| 003 | Web and user console: Next.js App Router on Vercel. Marketing SSG, console under `app.vioi.app` with SSR auth | Proposed | Alt: separate SPA. One codebase keeps tokens and i18n shared. |
| 004 | Admin: Next.js plus Payload CMS 3 on `admin.vioi.app`, separate auth audience, IP allowlist optional | Proposed | Per ARCHITECTURE.md. |
| 005 | API: Fastify modular monolith (`apps/api`), container on Fly.io or Cloud Run (Singapore) | Proposed | Latency to VN. Data residency needs legal review (§5). |
| 006 | Database: PostgreSQL 16 (Supabase Pro, Singapore region) with Drizzle migrations, **RLS on every tenant table** plus app-layer authz | Proposed | Alt: Neon, RDS. Tests run on PGlite locally (no Docker on the dev machine). |
| 007 | Identity: **Clerk** for consumer (passkeys, Apple, Google, email OTP). Internal UUID mapping table, no linking by unverified email. Admin as a separate Clerk instance with MFA enforced | Proposed | Alt: Better Auth (self-hosted, lower cost, more work), Supabase Auth. Decide at G2 POC. |
| 008 | Money: bigint minor units plus ISO 4217, `numeric` for rates and quantities, double-entry journal, immutable with reversals, idempotency unique keys | Accepted (kit) | ARCHITECTURE.md invariants. Port `core/finance.mjs` to `packages/finance-core` and keep its tests as the oracle. |
| 009 | Mobile: fully native, SwiftUI (`apps/ios`, xcodegen, fastlane) and Kotlin/Jetpack Compose (`apps/android`, AGP 8.7.3, fastlane supply). Shared brand tokens from `brand/dist`; business rules stay server-side and in `finance-core` parity fixtures | Accepted (owner, 30/11/2026: mirror Nominute) | Same team, signing, keychain and Play account as Nominute, so release tooling is reused as-is (`docs/ios-release.md`, `docs/android-release.md`). Cost: two UI codebases. Rejected: Expo plus native modules (would add EAS, a third toolchain). |
| 010 | Offline: op-sqlite with SQLCipher, key in Keychain/Keystore, event-sourced sync with server idempotency | Amended (M4 iOS) | iOS ships native SwiftUI rather than Expo. Offline data is a small file cache (`me` and account names/types per book, no balances or entries) plus a write outbox, stored with `.completeFileProtection` and excluded from backup instead of SQLCipher. Each queued write keeps its idempotency key, so a retry never posts twice. Revisit SQLCipher if the device ever needs to hold entries or balances offline |
| 011 | Design system: `brand/tokens.json` is the source. `packages/ui` (web, Tailwind preset from tokens) and `packages/ui-native` | Accepted (this repo) | See `brand/BRAND.md`. |
| 012 | i18n: vi default, en secondary, ICU messages in `packages/i18n`, amounts formatted vi-VN | Proposed | |
| 013 | Email: Google Workspace outbound (Gmail API send scope), Resend inbound later | Accepted (kit) | |
| 014 | Observability: Sentry (with PII scrubbing), OpenTelemetry, PostHog EU/self-hosted with no financial values | Proposed | |
| 015 | CI: GitHub Actions pinned by SHA, gitleaks, CodeQL, osv-scanner, SBOM (syft), Playwright, Maestro (mobile E2E) | Proposed | |
| 016 | Review: every PR is reviewed by Codex (`docs/codex/`), critical/high block merge | Accepted (kit) | AGENTS.md |

---

## 3. Milestones (maps to RELEASE-GATES)

| M | Weeks | Deliverable | Exit gate |
|---|---|---|---|
| M0 | 1 | Monorepo, CI, secret scan, tokens, finance-core TS port with parity tests, ADR sign-off | G0, G1 |
| M1 | 2–4 | Identity POC (web plus mobile), tenant model, RLS adversarial suite, session revocation, admin MFA | G2 |
| M2 | 4–7 | Ledger API (accounts, journal, transactions, budgets, goals, recurring), CSV import, Vietnamese quick input; console Tổng quan/Thu chi | G3 |
| M3 | 6–9 | Assets and loans, affordability, groups/splits/settlement, households with private/shared scopes | G3 |
| M4 | 6–10 | Mobile parity: offline SQLite, sync, biometrics, App Intents, push | G8 (partial) |
| M5 | 8–10 | Website plus Payload CMS, forms, careers drafts, SEO; admin support tools, audit, P&L CSV | G8 web |
| M6 | 10–11 | Transactional email (Workspace), export/delete, consents | G6 (outbound) |
| M7 | 11–12 | Hardening: a11y, Lighthouse, real-device QA, load test, restore drill, external pentest, legal review, store review, staged rollout | G8, G9, G10 |

Timings are provisional. A feature does not ship because time elapsed.

---

## 4. Work breakdown and ownership

Each track is an independent Claude Code session/branch. Codex reviews each PR with `docs/codex/REVIEW-BRIEF.md`.

| Track | Branch prefix | Depends on | Primary files |
|---|---|---|---|
| T0 Foundation | `feat/m0-*` | — | root config, `packages/finance-core`, `packages/tokens`, CI |
| T1 Identity and tenancy | `feat/m1-identity` | T0 | `apps/api/src/auth`, `packages/db` (RLS), `apps/web/app/(auth)` |
| T2 Ledger API | `feat/m2-ledger` | T0, T1 | `apps/api/src/ledger`, `packages/db/schema/ledger.ts` |
| T3 User console | `feat/m2-console` | T2 contracts | `apps/web/app/app/*` |
| T4 Mobile | `feat/m4-mobile` | T2 contracts | `apps/ios`, `apps/android` |
| T5 Website and CMS | `feat/m5-web` | T0 | `apps/web/app/(marketing)`, `apps/admin` |
| T6 Admin ops | `feat/m5-admin` | T1 | `apps/admin` |

---

## 5. Owner blockers (need a human, cannot be produced by code)

| # | Item | Needed for | Status |
|---|---|---|---|
| B1 | Sign off ADR-005/006/007/009 vendors (Supabase, Clerk, Fly/Cloud Run), including cost and data-region review | M1 | ⏳ open |
| B2 | GitHub org/repo for vioi (push target plus CI) | M0 CI | ✅ `quangnguyen1992/vioi` |
| B3 | Apple Developer Program (Clever Academy entity, D-U-N-S), bundle ID `app.vioi.ios`, App Store Connect | M4, G10 | ✅ 30/11/2026: team VPM3U5P9HY, cert L4Y826ACAJ, bundle ID registered, ASC app 6840869820 (SKU vioi-ios), TestFlight group "Vioi thử nội bộ". APNs key still to do |
| B4 | Google Play Console (organization), package `app.vioi.android` | M4, G10 | 🟡 Clever Academy organization account exists; owner creates the app, upload key and service account (`docs/android-release.md`) |
| B5 | Google Workspace on vioi.app (MX, SPF, DKIM, DMARC), send-as addresses | M6 | ⏳ open |
| B6 | Vietnam legal review: Decree 13/2023 personal data (now PDP Law), cross-border transfer, finance and valuation boundaries, T&C, privacy policy | G9 | ⏳ open |
| B7 | Trademark search and filing for "Vioi" (NOIP, classes 9/36/42); final logo and Vivi artwork by a designer | G0 | ⏳ open |
| B8 | External penetration test vendor | G9 | ⏳ open |
| B9 | Real iOS/Android test devices (at least iPhone SE-class plus a current Pro; Android low-end plus Samsung flagship) | G8 | ⏳ open |
| B10 | Signed release approval | G10 | ⏳ open |
| B11 | Confirm company legal details (MST 0106793422) for the footer and stores | G0 | ✅ same entity as Nominute: Clever Academy Joint Stock Company |

---

## 6. Gate tracker

| Gate | Status | Evidence link |
|---|---|---|
| G0 | 🟡 partial: brand system v1.0, domain bought. ADR sign-off, trademark and legal details pending | `brand/BRAND.md`, this file |
| G1 | 🟡 monorepo, CI, migrations 0001–0005 with PGlite + PG16 tests; merge to `main` pending review | `feat/m3-assets-groups` |
| G8 | 🟡 web site builds, iOS 15+2 simulator tests pass, TestFlight build 263340645 processed; no real-device, a11y or Lighthouse evidence yet | commits `9adb2b0`, `e359d85` |
| G2–G7, G9, G10 | 🔴 not started | — |

Update this table in every PR that moves a gate. Never mark ✅ without an evidence link.
