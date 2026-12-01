# Vioi Brand System v1.0

**Hiểu tiền, vui sống.** / Know your money. Enjoy your life.

Source of truth for every Vioi surface: website, user console (web app), admin console, iOS, Android, email, social and print. The visual reference lives at `/brand` (vioi.app/brand), built from `web/brand.html`. Tokens live in `brand/tokens.json`. Run `node brand/build-tokens.mjs` to regenerate `brand/dist/*`.

> Status: the logo, monogram and Vivi are **prototype vectors** derived from the approved direction. A trademark search (VN NOIP plus Madrid classes 9/36/42) and final production artwork are still pending. Do not register or print at scale until the owner signs off (Release gate G0).

---

## 1. Brand core

| | |
|---|---|
| **Purpose** | Help people in Vietnam understand their money calmly, so they can make the big decisions (a home, a loan, a family) with confidence and enjoy the everyday ones. |
| **Promise** | Clear numbers, honest about what is unknown, never shaming. |
| **Audience** | Young professionals, couples, families, friend groups, travellers, freelancers and first-time property buyers in Vietnam. |
| **Positioning** | The Vietnam-first money companion that joins everyday spending, shared expenses, assets and loans, and property affordability in one calm place. |
| **Differentiators** | Property and loan intelligence · household and group money (Together) · natural Vietnamese input ("2 củ", "1 triệu 2") · missing data is never treated as zero. |
| **Personality** | Calm · Clear · Warm · Honest · Quietly clever |
| **Not** | Flashy, preachy, "get-rich", bank-stiff, childish, guilt-tripping |

### Brand pillars
1. **Rõ ràng (Clarity):** one number at a time, with its source and time.
2. **Trung thực (Honesty):** say "chưa biết" (unknown) when data is missing. No fake precision.
3. **Ấm áp (Warmth):** a friend who is good with money, not a bank teller.
4. **Riêng tư (Privacy):** private by default. Show the user what is shared, and with whom.

---

## 2. Logo

### Assets (`brand/logo/`)
| File | Use |
|---|---|
| `vioi-wordmark-forest.svg` | **Primary.** On paper, white and light surfaces. |
| `vioi-wordmark-forest-limedot.svg` | Marketing on paper. The lime-500 dot adds energy (decorative only). |
| `vioi-wordmark-paper.svg` | On forest and dark photography. Paper letters with a lime dot. |
| `vioi-wordmark-on-forest.svg` / `-on-lime.svg` | Self-contained lockups with their background (avatars, stickers). |
| `vioi-wordmark-black.svg` / `-white.svg` | Single-colour production (fax, emboss, partner co-branding). |
| `vioi-mark-forest.svg` / `-paper.svg` | Monogram **v.** for small spaces. |
| `brand/icons/*` | App icon (iOS 1024 square, the OS applies the mask), Android adaptive foreground and monochrome, favicon. |
| `brand/png/*` | Raster exports (app icons, favicon, OG image, wordmark @4x). |

### Construction (Editorial cut, v1.1, Dec 2026)
Drawn letters, not a typeface: a **v** with a thick left stroke and a hairline right stroke, **i** stems with an angled flag cut at the top, an **o** with vertical stress (thin top and bottom, thick sides), and a round full stop that is the brand signature. Grid: 236 × 100, x-height 30–88. The full stop is lime-500 on light and lime-300 on dark; the letters follow the text colour. `brand/logo.svg` and `apps/web/app/(site)/wordmark.tsx` must keep the same geometry.

### Rules
- **The dot is part of the name.** "vioi." is always lowercase with a trailing dot. In running text, write **Vioi** (capital V, no dot).
- **Clear space:** at least the height of the "i" dot (9/100 of the logo height) on all sides. Use 2× on busy backgrounds.
- **Minimum size:** wordmark 72 px wide on screen, 20 mm in print. Below that, use the monogram (minimum 16 px).
- **Allowed colours:** forest on light, paper on forest, forest on lime, single-colour black or white.
- **Don't:** stretch, rotate, outline, add shadows or gradients, recolour the letters lime on paper (lime fails contrast on light), capitalise it, drop the dot, set it in a typeface, or place it on low-contrast photography.

---

## 3. Vivi (mascot)

Vivi is a friendly "v" with arms and legs. Vivi refers to itself as **mình** and calls the user **bạn**.

- **Use for:** empty states, onboarding, success moments, Hỏi Vioi (Ask Vioi) entry points, error recovery, social content.
- **Don't use for:** security warnings, failed payments, debt collection, legal pages. Serious moments stay serious.
- **Variants:** `logo/vivi.svg` (on light), `logo/vivi-on-dark.svg` (on forest). Planned expressions for the illustrator brief: neutral, happy, thinking, celebrating, sleeping (offline), magnifier (searching).
- **Size:** at least 48 px. Never crop the feet. Never place Vivi touching the logo.

---

## 4. Colour

Core (owner-approved) plus extended scales. Full values are in `tokens.json`.

| Role | Token | Hex | Notes |
|---|---|---|---|
| Forest | `forest-800` | `#193C32` | Primary brand, headings, primary buttons |
| Paper | `neutral-100` | `#F5F3EA` | Default background, warm not white |
| Lime | `lime-200` | `#DDF4A7` | Accent surfaces, active nav, highlight. **Never as text on light.** |
| Ink | `neutral-900` | `#252925` | Body text |
| Muted | `neutral-600` | `#57685C` | Secondary text (AA on paper and white) |
| Line | `neutral-300` | `#D9DED3` | Borders, dividers |
| Terracotta | `terracotta-400` | `#C87559` | Illustration, charts. Use `-700` for text. |
| Butter | `butter-400` | `#F2D88D` | Demo and notice banners, warmth |
| Sky | `sky-400` | `#B9D3E5` | Info cards, property |
| Sage | `sage-400` | `#9EB6A4` | Secondary decoration |

**Proportion (60/30/10):** about 60% paper and white, 30% forest, 10% lime and accents.

**Semantic tokens** (`semantic.light` / `semantic.dark`): `bg, surface, text, textMuted, primary, accent, positive, negative, warning, info…`. Product code must use semantic tokens, never raw scale values. Every text pair is tested for WCAG AA (≥ 4.5:1) in `tests/brand.test.mjs`.

**Money colours:** positive (income, surplus) is `positive`; negative (expense over budget, debt) is `negative`. Ordinary expenses are **not** red; red means "attention". Always pair colour with a sign or icon (`+`, `−`, ↑, ↓), never colour alone.

**Dark mode:** a deep forest background (`#0F1D18`). The primary action becomes lime with forest text. It is required on iOS, Android and the web console.

---

## 5. Typography

- **Brand and web:** **Be Vietnam Pro**, designed for Vietnamese diacritics. Weights 400/500/600/700/800, self-hosted (`/fonts`, required by CSP `font-src 'self'`). Licence: SIL OFL.
- **Display:** **Newsreader** 500 for page titles (Modern Editorial): h1/h2 on the public site, h1 in the app, admin, sign-in and 404, and email headings (system serif fallback in mail clients). Self-hosted by `next/font` at build, Vietnamese subset, SIL OFL. Token `font.family.display` / `--vi-font-display`. Site sizes: h1 54/1.12 (hero 64), h2 34/1.18, tracking −0.015em / −0.01em. Card headings, UI text and amounts stay Be Vietnam Pro (amounts always tabular).
- **iOS:** SF Pro (system) with Dynamic Type. Use Be Vietnam Pro only for marketing headlines inside the app.
- **Android:** Be Vietnam Pro bundled, scaled with `sp`.
- **Numbers:** always `font-variant-numeric: tabular-nums` for amounts and tables.
- **Mono:** JetBrains Mono for admin IDs and logs only.

| Style | Size / line-height | Weight | Tracking |
|---|---|---|---|
| Display | 72 / 1.10 | 800 | −0.045em |
| H1 | 48 / 1.12 | 780 | −0.04em |
| H2 | 36 / 1.16 | 700 | −0.03em |
| H3 | 24 / 1.25 | 700 | −0.015em |
| H4 | 18 / 1.35 | 650 | 0 |
| Body L | 18 / 1.6 | 400 | 0 |
| Body | 16 / 1.6 | 400 | 0 |
| Small | 14 / 1.5 | 400 | 0 |
| Caption | 12 / 1.45 | 500 | +0.01em |
| Eyebrow | 12 / 1.3 CAPS | 750 | +0.13em |
| Amount | 40 / 1.1 | 750 | −0.04em, tabular |

**Vietnamese rule:** stacked diacritics (ễ, ỗ, ặ) clip below line-height 1.1. The alpha's `h1 { line-height: 1.04 }` must move to ≥ 1.1 in production. Do not use ALL CAPS for Vietnamese sentences (eyebrows only, at most 4 words).

---

## 6. Layout, shape, elevation

- **Spacing:** 4-pt base: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- **Radius:** 8 (inputs, chips) · 12 (tiles, nav items) · 16 (small cards) · 20 (cards) · 24–36 (hero panels) · pill (buttons). **Web (all surfaces, Dec 2026):** tighter editorial corners override the token scale: 4 · 8 · 12 (cards, panels) · 16 (largest), buttons 6; the mobile tab capsule stays a pill. Email: cards 12, buttons 6.
- **Grid:** web max width 1200 (marketing), 1100 (console content), 1440 (admin). 12 columns, 24 px gutters. Mobile gutter 16 px.
- **Touch targets:** at least 44×44 pt (iOS) and 48×48 dp (Android).
- **Elevation:** prefer borders over shadows. Shadows only for floating elements (`shadow.md` for menus, `shadow.lg` for hero mockups).

---

## 7. Iconography

- Line icons, 1.75 px stroke at 24 px, rounded caps and joins, 2 px corner radius. Recommended base set: **Lucide** (ISC) on the web and Android; **SF Symbols** on iOS (map names in `packages/ui/icon-map.ts`).

### 7.1 Feature family

Each feature has a product name, a Vietnamese subtitle and one icon. The source of truth is `apps/web/lib/features.ts` (it also maps icons to SF Symbols and Material Symbols). Only **live** features may appear in navigation, store listings, social posts or ads; **sau 1.0** features are roadmap and must not be presented as available.

| Feature | Subtitle | Icon (Lucide · SF Symbol · Material) | Status |
|---|---|---|---|
| Vioi Money | Thu chi hằng ngày | wallet · wallet.bifold · account_balance_wallet | live |
| Vioi Together | Chia tiền cùng bạn bè | users · person.2 · group | live |
| Vioi Plan | Ngân sách và mục tiêu | target · target · track_changes | live |
| Vioi Assets | Tài sản cá nhân | layers · square.stack.3d.up · layers | live |
| Vioi Loans | Các khoản vay | landmark · building.columns · account_balance | live (inside Assets) |
| Vioi Property | Nhà đất và giấy tờ | home · house · home | sau 1.0 |
| Vioi Vehicles | Ô tô và xe máy | car · car · directions_car | sau 1.0 |
| Vioi Invest | Danh mục đầu tư | chart-line · chart.line.uptrend.xyaxis · show_chart | sau 1.0 |
| Vioi Inbox | Hóa đơn và email | inbox · tray · inbox | sau 1.0 |
| Ask Vioi | Trợ lý tài chính | message-circle · bubble.left · chat_bubble | sau 1.0 |
| Vioi Vault | Kho giấy tờ bảo mật | lock · lock · lock | sau 1.0 |
| Vioi Connect | Kết nối tài khoản | link · link · link | sau 1.0 |

Usage rules:
- Inside the product, drop the "Vioi" prefix (the brand is already on screen): nav label "Money" with the subtitle underneath. Marketing uses the full name.
- Web console nav: Tổng quan (layout-dashboard) · Money · Together · Plan · Assets · Sổ & thành viên (book).
- Mobile keeps **five tabs**: Tổng quan · Money · Together · Plan · Assets. Books, members and settings open from the profile button in the top bar. New features join as sections inside a tab, not as new tabs.
- A feature's icon never changes between platforms in meaning; only the glyph set differs.
- The alpha's emoji and glyph icons are placeholders. Replace them in production.

---

## 8. Data visualisation

- Categorical order: forest → terracotta → sky-deep → butter-deep → sage-deep → plum (`dataviz.categorical`). There is a dark set.
- Sequential: forest 50→900. Diverging: negative ↔ neutral ↔ positive.
- **Missing data:** hatched `dataviz.missing` with a "Chưa có dữ liệu" (no data yet) label. Never draw it as zero.
- Show the source and time under every valuation chart ("Nguồn: bạn nhập · 30/11/2026"). Use direct labels rather than a legend when there are 4 series or fewer.
- Amounts: `6.930.000.000 ₫` in full, or compact `6,93 tỷ` / `35 tr` in charts. Use the vi-VN locale (dot for thousands, comma for decimals). Put the currency symbol after the number with a space.

---

## 9. Motion

- Durations: 100 (instant) / 160 (fast) / 240 (base) / 400 (slow) ms. Easing `standard: cubic-bezier(.2,0,0,1)`.
- iOS spring: response 0.35, damping 0.85. Android: `spring(dampingRatio = 0.85f, stiffness = 400f)`.
- Motion explains a change (a number counts to its new value, a card expands). Vivi may wave once per session at most.
- Respect `prefers-reduced-motion` and Reduce Motion: switch to cross-fades and drop count-ups.

---

## 10. Voice & tone

**Vioi speaks like a calm friend who is good with money.** Polite, plain Vietnamese, with no jargon unless it is explained.

| Do | Don't |
|---|---|
| "Tháng này bạn đã chi 7,4 triệu, ít hơn tháng trước 600 nghìn." | "Chúc mừng!!! Bạn đã tiết kiệm siêu đỉnh 🎉🎉" |
| "Vioi chưa có giá trị hiện tại của căn hộ này, nên chưa tính vào tổng tài sản." | "Tổng tài sản: 0 ₫" |
| "Khoản này có vẻ trùng với giao dịch hôm qua. Bạn xem lại giúp Vioi nhé?" | "Lỗi: giao dịch trùng lặp." |
| "Bạn đã vượt ngân sách ăn uống 300 nghìn." | "Bạn tiêu hoang quá rồi!" |

- **Pronouns:** Vioi addresses the user as **bạn** and refers to itself as **Vioi**. Vivi refers to itself as **mình**.
- **Sentence-final particles:** use "nhé" or "nha" sparingly (at most 1 per screen). Avoid "ạ" in the app; reserve it for formal support emails.
- **Numbers:** be specific, and say where the number comes from. Avoid absolutes ("chắc chắn" / certainly, "đảm bảo" / guaranteed) about markets and property values.
- **Errors:** what happened, then why (if known), then what to do. Never blame the user.
- **Legal and safety:** Vioi does not give investment advice. Use the phrase "Đây là ước tính để bạn tham khảo, không phải tư vấn đầu tư." (This is an estimate for your reference, not investment advice.)
- **English (secondary):** sentence case, warm and brief. "Know your money. Enjoy your life."
- **Emoji:** at most one, only in celebratory or social moments. Never in money or error copy.

### Tone by context
| Context | Tone |
|---|---|
| Onboarding, empty states | Warm, encouraging, Vivi may appear |
| Everyday numbers | Neutral, precise |
| Over budget, debt | Calm, factual, solution-first |
| Security, payments, legal | Formal, direct, no mascot, no jokes |
| Marketing | Confident, human, never "get-rich" |

---

## 11. Applications

- **Website:** paper background, forest headings, lime hero panel, Vivi beside the product mockup. Demo and alpha banners use butter.
- **User console (web app) and mobile:** semantic tokens, sidebar (desktop) or tab bar (mobile), lime active state, privacy toggle that hides all amounts (••• ₫).
- **Admin console:** denser (14 px body, 1440 grid), neutral surfaces, a forest top bar with an environment badge (`STAGING` in butter, `PRODUCTION` in terracotta-700). No Vivi.
- **Email:** 600 px card on paper, wordmark at top, lime header block, plain-text alternative, dark-mode safe. Never put amounts in subject lines by default.
- **Social:** OG image `png/og-image-1200x630.png`. Avatar: `app-icon.svg`.
- **Store listing:** screenshots on a paper background with a forest headline, one benefit per screenshot, Vietnamese first.

---

## 12. Accessibility checklist
- Text contrast ≥ 4.5:1 (3:1 for ≥ 24 px bold); focus ring 3 px `focus` with 3 px offset.
- Never convey money state by colour alone.
- Support Dynamic Type and font scale to 200% without truncating amounts (wrap them).
- VoiceOver and TalkBack read amounts as "bảy triệu bốn trăm mười lăm nghìn đồng", not digit by digit.
- Hidden-amount mode is also hidden from screen readers ("Số tiền đã ẩn").

---

## 13. Legal line
"Vioi được phát triển bởi Clever Academy (Công ty Cổ phần Học thuật Thông minh), thành viên của VNIS Group. MST: 0106793422." (Vioi is developed by Clever Academy, a member of VNIS Group. Tax ID: 0106793422.) The owner supplied these details; verify before publication.
