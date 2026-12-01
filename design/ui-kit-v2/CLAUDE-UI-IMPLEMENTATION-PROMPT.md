# Vioi UI implementation prompt — v2.0 Premium Editorial

Paste this instruction into Claude Code with this folder and the existing Vioi Master Build Kit. The UI reference overrides older visual sketches only. Existing security, accounting and product requirements remain mandatory.

## Mission
Implement Vioi (Vietnamese-first, English second), a premium but cute, human personal finance and property intelligence product. Use the 63 reference screens as design intent, not as production HTML. Keep the approved tagline **Hiểu tiền, vui sống.** and forest/cream/lime identity. Developer: Clever Academy (Công ty Cổ phần Học thuật Thông minh, MST 0106793422), member of VNIS Group. Preserve factual/legal claims and demo labels until verified.

## Read first
- `index.html` is the local visual gallery; `screen-manifest.json` maps screen IDs to feature names and target viewport. `html/` is a standalone animated reference; `screens/` contains viewport PNGs. `brand/` holds draft assets, motion CSS and tokens. Treat colors, iconography, layout and states as references, not a backend or tested native app.
- Read Master Build Kit CLAUDE.md, AGENTS.md, security/financial/property/email requirements. Audit discrepancies before coding. Do not deploy publicly or use real user data in fixtures.

## Visual language
Playful editorial, not cartoon banking. Forest #193C32, Paper #F5F3EA, Lime #DDF4A7, Ink #252925, Sage #9EB6A4; functional peach #F5D7C7, lavender #E1DEF5, sky #D5E5EE, butter #F5E6BA. Use color for category and hierarchy, never color alone for status. Use a consistent rounded vector icon family, 1.75–2px stroke at 24px, filled pastel tiles, 44pt minimum hit targets. Rounded cards, white space, strong tabular financial numerals, modest elevation. Avoid glass effects on content cards, neon gradients and generic AI sparkle graphics. Glass material is reserved for the floating navigation layer. Use native system typography on mobile, Be Vietnam Pro on web with Vietnamese glyph checks. Mascot Vivi is a draft custom V character, not the financial advisor; use in onboarding, home, empty/success states, educational hints; never shame debt or distress. Console is professional, denser, with small semantic icons, clear tables, few mascot appearances. Dark mode semantic tokens, not a filter.

## Motion & video-like storytelling
- Native use Reanimated (or validated native animation library) and vector assets/Lottie/Rive only where useful; web CSS/SVG or a lightweight animation library. Use native transitions, haptics on explicit actions, reduced-motion mode. Reference timings: press 120–180ms, navigation 180–280ms, card reveal 220–350ms, chart line reveal 750–1050ms, bar grow 650–850ms, mascot entrance 500–800ms. No constant animation in dashboards. No looping confetti. No layout shift. Pause offscreen/background animations, stop on low-power mode when appropriate.
- Render chart series using actual deterministic engine results; animate geometry from previous to current validated values, never simulate price fluctuations. Respect missing-data gaps. Charts must support accessible text/table fallback, locale amounts, time period, data source, last update, estimates vs confirmed, zero/negative values and long labels. Tooltips on touch and keyboard; no hover-only. Donut: proportions sum to actual totals; line: axes and explicit time range; bar: zero baseline; stacked: honest totals. Do not invent numeric points just to animate. Use animated skeletons only during loading; reduced motion uses static states.
- Property: show a real stage-by-stage pipeline capture → extract → confirm → research → valuation/affordability → report; asynchronous stages only advance from actual state. Scan overlay is feedback, not proof of legal verification. Report has price band, comparison, evidence, unknowns, debt stress tests and action options. If data insufficient, abstain. No guarantee of purchase or credit approval. Save to watchlist, then ownership only after explicit confirmation. Keep owned vs watched separate.
- Public website: short optional muted product demos (local reference motion reel is not a live product). Lazy-load video, poster fallback, no autoplay audio, captions, pause control. Do not embed video in email; use static poster and link. Prefer animation of SVG/HTML instead of expensive video for ordinary UI.


## v2 navigation and layout — overrides v1.1
- iOS: floating capsule / native Liquid Glass tab bar when supported; five visible English labels: Home, Money, Assets, Together, More. Separate circular quick-add action. Prefer actual system tab APIs with platform version fallback; do not copy CSS blur into native or fake native controls. Keep safe-area, keyboard, reduced transparency, dynamic type, VoiceOver and 44pt touch targets. The quick-add sheet supports manual entry, voice, camera, import and draft confirmation. More exposes all secondary modules without leaving the mobile shell. Keep Ask Vioi accessible from header; Assets groups owned assets, Property, Investments, Vehicles, Loans and Vault. Preserve state and scroll per tab, deep links, back behavior and privacy.
- Desktop web: 246px reference sidebar, compact English module labels with semantic icons, group labels and active state. All 21 entries: Dashboard, Money, Accounts, Cash Flow, Budgets, Recurring, Assets, Property, Property Compare, Investments, Vehicles, Loans, Vault, Together, Plan, Inbox, Digest, Ask Vioi, Connect, Rewards, Settings. No icon-only default. Responsive tablet collapsible sidebar and mobile drawer; accessible search and keyboard navigation. Body copy remains natural Vietnamese. Add English locale and translation management.
- Console: own privileged session, denser workspace and sidebar, 12 reference areas. Include all approved admin functions from Master Build Kit even if grouped into the 12 routes; enforce authorization server-side. Never expose sensitive user files or financial data by default.
- Visual: use content hierarchy, no mascot in core charts; Vivi in onboarding, educational hints, success and marketing. Keep approved brand paper #F5F3EA and use neutral surface #F7F7F2 for app/workspace; preserve approved brand colors. Financial data is foreground. Use 20–22px consumer cards, 12–14px admin cards, restrained shadows, semantic icon tiles and chart contrast.
- Production charts: period selection, real series and accessible hover/touch/keyboard data points, labeled axes and units, time zone, drilldown, reduced motion, no mock series. The sample chart controls are illustrative only. Preserve user preference and data-source provenance.
- Public website: premium editorial product-led hero, lightweight motion previews, no autoplay sound, static fallback and speed budgets. Use native UI where possible.
- References: Apple HIG Tab Bars and Materials, Apple WWDC26 Communicate your brand identity on iOS, Copilot Money for Web. Use principles, never copy proprietary artwork or branding.
- QA: compare production screenshots against 63 reference views; test 320/390/430px, iPad portrait/landscape, 1024/1440px, dark mode, zoom 200%, reduced motion, safe-area and keyboard, native device tests, real navigation, security and accessibility. Local HTML render checks are not functional production tests.

## Build map
- M01: Mobile — Đăng nhập & Passkey
- M02: Mobile — Tổng quan
- M03: Mobile — Thu chi & giao dịch
- M04: Mobile — Ghi chi bằng AI / giọng nói
- M05: Mobile — Danh mục tài sản
- M06: Mobile — Nhà đất — bắt đầu phân tích
- M07: Mobile — Đọc sổ đỏ — xác nhận
- M08: Mobile — Báo cáo mua nhà
- M09: Mobile — Khả năng mua & vay
- M10: Mobile — Chia tiền cùng bạn bè
- M11: Mobile — Kế hoạch & mục tiêu
- M12: Mobile — Hỏi Vioi
- M13: Mobile — Kho giấy tờ
- M14: Mobile — Hộp thư & hóa đơn
- M15: Mobile — Bảo mật tài khoản
- M16: Mobile — Tổng quan — Dark mode
- M17: Mobile — Đầu tư & danh mục
- M18: Mobile — Xe & giấy tờ
- W01: Web app — Tổng quan tài chính
- W02: Web app — Thu chi & đối soát
- W03: Web app — Tài sản & đầu tư
- W04: Web app — Property Intelligence — báo cáo
- W05: Web app — So sánh nhà đất
- W06: Web app — Vay nợ & lịch trả
- W07: Web app — Hỏi Vioi & kết nối AI
- W08: Web app — Chia tiền & gia đình
- A01: Console — Điều hành & P&L
- A02: Console — Tài chính — đối soát
- A03: Console — CMS & SEO — trình dựng trang
- A04: Console — AI Operations & chi phí
- A05: Console — Property Intelligence — chất lượng dữ liệu
- A06: Console — Email & biểu mẫu
- A07: Console — Bảo mật & quyền truy cập
- A08: Console — Tuyển dụng & ATS
- A09: Console — Creator & referral
- A10: Console — Visual form builder
- A11: Console — Tích hợp & đồng bộ
- A12: Console — Khách hàng & thuê bao
- P01: Public website — Trang chủ
- P02: Public website — Trang tính năng nhà đất
- P03: Public website — Bảng giá
- P04: Public website — Careers
- M19: Mobile — More — tất cả module
- W09: Web app — Accounts — Tài khoản
- W10: Web app — Cash Flow — Dòng tiền
- W11: Web app — Budgets — Ngân sách
- W12: Web app — Recurring — Khoản chi định kỳ
- W13: Web app — Investments — Danh mục đầu tư
- W14: Web app — Vehicles — Xe cộ
- W15: Web app — Vault — Kho giấy tờ
- W16: Web app — Plan — Kế hoạch tài chính
- W17: Web app — Inbox — Hộp thư hóa đơn
- W18: Web app — Digest — Báo cáo định kỳ
- W19: Web app — Connect — Kết nối dịch vụ
- W20: Web app — Rewards — Giới thiệu bạn bè
- W21: Web app — Settings — Cài đặt & bảo mật
- M20: Mobile — Accounts
- M21: Mobile — Cash Flow
- M22: Mobile — Budgets
- M23: Mobile — Recurring
- M24: Mobile — Digest
- M25: Mobile — Connect
- M26: Mobile — Rewards

## Implementation
Use Next.js public/web/admin and Expo React Native native UI as agreed; avoid wrapping website in WebView. Establish shared tokens, icons, typography and reusable components first. Build responsive 320/390/430px phone, 768/1024 tablet and 1440 desktop. Use sticky native tabs/safe areas, bottom sheets, accessible dialogs, keyboard-aware forms, adaptive tablet sidebar. Web tables support narrow layout and keyboard. Admin uses role-checked server data, no secrets or sensitive documents in UI, separate privileged sessions. Public marketing static/SSR, CMS/SEO/forms, draft-only career seed jobs. Follow authentication (SSO, passkey, Apple/Google), Resend inbound / Gmail Workspace outbound, OpenAI/Anthropic adapters, MCP scoped permissions, independent finance review. Do not silently substitute providers or fabricate integration success.

## Vietnamese copy
Use natural polite Vietnamese. Vioi calls users bạn and refers to itself as Vioi. Short labels: Thu chi, Tài sản, Chia tiền, Kế hoạch, Hỏi Vioi, Tìm hiểu nhà đất. Use Vietnamese punctuation and VND formatting; avoid literal AI translations, exaggerated praise and judgment. All strings localized, no hardcoded English in user UI except recognized brand/proper names. Verify bilingual email templates and notification privacy.

## Acceptance and QA loop
1. Inventory reference screen IDs and link each to route, feature, API, permissions and test. Report dependencies and actual vs demo state.
2. Implement tokens/components, then core screens M01–M09/W01–W05/A01–A07, then rest. Include real loading, empty, stale, partial, error, offline, unauthorized, reduced motion and dark states; draft assets may be refined only within approved direction.
3. Claude builds; Codex independently reviews correctness/security/UX and visual diffs. Run tests before and after each change. Do not alter tests merely to pass. No critical/high unresolved issues; no production deployment without owner approval.
4. Capture screenshot baselines at stated viewports, keyboard/VoiceOver/TalkBack, color contrast WCAG 2.2 AA, 200% text, 320px narrow, dark mode, reduced motion, real mobile hardware (including low-end Android), native gestures, loading behavior. Web Lighthouse and performance budgets from Master Build Kit. Measure dropped frames, avoid heavy libraries and overdraw; aim 60fps where feasible, verify instead of claim. Check chart correctness and formatting against unit test fixtures.
5. Deliver a screen-by-screen implementation matrix, changed files, reproducible commands, test outputs, known gaps, screenshots and security review. Stop before public release. Ask owner only for irreversible/credential/legal/provider decisions. Do not claim full app or production security until measured and independently reviewed.

## Non-negotiable
Never expose raw sổ đỏ, bank credentials, actual account data or tokens in demos, logs, analytics, model prompts or AI tools. Explicit consent for external processing, enforce tenant and record-level access. No fake values, sources, claims or fake live animations. P&L, financial engine, valuations and user authorization remain deterministic or verified. No unapproved public hosting.
