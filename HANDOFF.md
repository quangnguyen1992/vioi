# HANDOFF: Vioi (read this first)

> Cho chủ dự án: file này giúp một tài khoản Claude Code khác (cùng máy) tiếp tục ngay mà không cần hỏi lại. Phần tóm tắt tiếng Việt ở đầu, chi tiết kỹ thuật tiếng Anh ở dưới.

## Trạng thái mới nhất (01/12/2026), đọc phần này trước

### Phiên 01/12: Việt hóa toàn bộ và biên tập nội dung (nhánh `feat/vi-localization`, đã push, đã deploy)
- **Đã deploy production** theo yêu cầu "Push deploy đi" của chủ dự án (01/12): deploy `vioi-4nm8cboi9` (commit `44da96b`, đã gồm lát 5), alias vioi.app. Không có migration mới. Sau deploy: `/`, `/pricing`, `/terms`, `/app/tai-san`, `/app/tai-san/kha-nang-mua` trả 200; `/v1/me` 401; URL lạ 404; bảng giá có "Miễn phí và Plus dùng được ngay", điều khoản ngày 01/12/2026. Từ nay production đi theo nhánh `feat/vi-localization` (chứa toàn bộ `feat/m3-assets-groups`); worktree `vioi-l10n` đã được link Vercel (`.vercel/project.json`, bị ignore). Bản điều khoản `2026-12-01.1`: người dùng cũ sẽ thấy nút đồng ý lại trong Cài đặt.
- **Worktree:** `/Users/alexnguyen/Code/vioi/vioi-l10n`, tách từ `feat/m3-assets-groups` @ 3a01d32. Chỉ đổi chữ hiển thị: không đổi công thức, schema, route, API contract, giá, quyền lợi gói, migration.
- **Tài liệu** ở `docs/localization/`:
  - `VIETNAMESE_STYLE_GUIDE.md`, `VIETNAMESE_GLOSSARY.md`: quy chuẩn và thuật ngữ, dùng cho mọi chuỗi mới.
  - `AUDIT_REPORT.md`: phát hiện xếp mức P0–P3.
  - `COPY_CHANGELOG.md`: từng chuỗi trước/sau.
  - `QA_REPORT.md`, `LOCALIZATION_KNOWN_ISSUES.md`.
- **Thay đổi chính:**
  - Sidebar app hiện nhãn tiếng Việt; trước đây hiện tên tiếng Anh.
  - Bảng giá: Plus đăng ký trong app iPhone (không có nút mua trên web).
  - "Đảo bút toán" → "Hủy giao dịch" ở web và memo API.
  - "Nhóm" → "danh mục"; bảng lỗi web viết lại.
  - Chính tả kiểu mới (hóa, xóa, hủy).
  - Email OTP theo khuôn mới.
  - Mô tả App Store sửa cho đúng tính năng app iPhone.
- **Kiểm tra:**
  - Đã qua: typecheck; web 40/40 (sửa 1 test theo câu lỗi 429 mới); finance-core 55/55; API 185 qua, 3 bỏ qua; `next build`; iOS build và test.
  - Android chưa chạy.
  - Trình duyệt: trang công khai ở 320/390/1440, sáng và tối; sidebar đo bằng CSS thật. Chưa xem màn app sau đăng nhập.
- **Chủ dự án đã quyết mục A** (chi tiết ở KNOWN_ISSUES mục A, đã áp ở commit sau `e4fcabb`):
  - Plus đã mở đăng ký: bỏ nhãn chưa mở; bảng giá ghi "đăng ký trong ứng dụng Vioi trên iPhone". **Chưa có nút "Đăng ký Plus" trên web** vì repo chỉ có luồng StoreKit trong app iOS; cần chủ dự án xác nhận app đã lên App Store và cho đường dẫn.
  - Tăng `CONSENT_VERSION` → `2026-12` và `LEGAL_VERSIONS.terms` → `2026-12-01.1` (người dùng sẽ được mời đồng ý lại điều khoản).
  - Điều khoản: ngày 01/12/2026, giá viết "29.000 ₫", "chưa được bán" → "chưa mở đăng ký".
  - Google Play viết lại theo đúng app Android (màn chào mừng, còn lại "sắp ra mắt").
  - "Tất toán" → "thanh toán xong" trong email; bỏ chữ ký thừa ở email mã; mẫu email và brief bài viết nháp có trường `note`.
  - Giữ: câu khóa giá, nội dung tuyển dụng, 5 tab, câu về quyền riêng tư (chính sách đã ghi).
  - Kiểm tra lại: typecheck, web 40/40, API 185 qua/3 bỏ qua, `next build` qua.
- **Launch config:** `web-l10n` (cổng 3003, `next start`, cần `pnpm --dir vioi-l10n/apps/web build` trước) đã thêm vào `/Users/alexnguyen/Code/vioi/.claude/launch.json`.

### Phiên 01/12 (tiếp): Design Kit v2, lát 5 (M05 Danh mục tài sản, M09 Khả năng mua & vay). Đã push, đã deploy
- **Đã deploy production** theo yêu cầu "Push và deploy" của chủ dự án: deploy `vioi-hpzwf7s8o` (commit `e0ea6b6`), alias vioi.app, www, api. Không có migration mới. Sau deploy: `/`, `/app/tai-san`, `/app/tai-san/kha-nang-mua` trả 200; `/v1/me` trả 401; URL lạ trả 404.
- `app/app/tai-san/page.tsx` làm lại theo M05: thẻ forest "Tài sản ròng ước tính" có nút ẩn số và thanh cơ cấu theo loại (số thật, có danh sách % bằng chữ đi kèm, không có biểu đồ mẫu); hai thẻ Tổng tài sản / Tổng nợ; "Bạn đang sở hữu" nhóm theo loại, ô màu pastel, số mục và tổng nhóm (tính bằng `netWorth` của finance-core trên trình duyệt; nhóm toàn mục chưa có giá trị hiện "Chưa có giá trị", không hiện 0); mục đang theo dõi tách thành phần riêng, không tính vào tài sản ròng. Khoản vay, lịch trả và hai form giữ nguyên.
- Màn mới `/app/tai-san/kha-nang-mua` (M09): tính bằng `affordability()` của finance-core ngay trên máy, không gửi dữ liệu đi. Hiện trả góp/tháng, còn lại/tháng, tỷ lệ trả nợ, kịch bản lãi +3 điểm, tình trạng (dưới 35% / 35–50% / áp lực). Luôn ghi rõ không phải thẩm định hay cam kết cho vay, chưa gồm chi phí sở hữu. Đường vào: link dưới phần Khoản vay (chưa có mục riêng trong `lib/modules.ts`).
- Nút "Xoá"/"Lịch trả" trong danh sách tăng lên cao 44px (trước là 32px) cho đúng quy tắc chạm, có hiệu lực ở mọi trang dùng `ul.list`.
- Kiểm tra: typecheck, 40 test web, `next build` qua. Trình duyệt với DB dev và dữ liệu giả: 320/390/1440px, sáng và tối, không tràn ngang, không lỗi console. Số trả góp đối chiếu độc lập bằng công thức annuity (19.574.755 ₫ và 23.858.952 ₫ cho 2,1 tỷ, 9,5%, 20 năm) khớp. Đã có reviewer độc lập; đã sửa: gõ "0" ở ô tuỳ chọn bị báo lỗi, ô bắt buộc sai định dạng không báo lỗi, số năm hiển thị nguyên văn, câu trống mời thêm tài sản với vai trò chỉ xem.
- Chưa làm: M06–M08 (Property Intelligence, sổ đỏ) vì chưa có backend/dữ liệu; điền sẵn thu nhập từ dữ liệu thu chi cho M09.

### Phiên 01/12 (tiếp): áp hướng B cho mọi giao diện
- **Đã deploy production (chủ dự án cho phép trong phiên này, "Cấp quyền cho Claude"):** https://vioi.app, deploy `vioi-hbjgdnna8` (commit `417f7e2`), không có migration mới. Sau deploy: `/` và `/careers` trả 200, `/v1/me` trả 401, URL lạ trả 404 (trang 404 mới); `/icon.svg` là logo mới, `/opengraph-image.png` và `/apple-icon.png` trả 200; trang chủ có wordmark viewBox 236. Nhánh đã push lên origin.
- Chủ dự án yêu cầu "update lại vào web và tca các giao diện" (qua phiên chính). Đã áp cho: app sau đăng nhập, console admin (gồm `/admin/ung-vien`), trang đăng nhập/OTP, trang 404 mới (`app/not-found.tsx`), template email (`apps/api/src/email/layout.ts`: tiêu đề serif, chấm lime-300, bo 12/6), icon app iOS (`AppIcon.appiconset/icon-1024.png`) và Android (`ic_launcher_foreground.png`). Banner blog không có logo nên không đổi.
- `globals.css`: h1 dùng Newsreader, bo góc theo token editorial (4/8/12/16), nút 6px; thanh tab mobile vẫn dạng viên thuốc. Thẻ, số tiền và chữ giao diện giữ Be Vietnam Pro.
- Test email đổi điều kiện màu từ `#8DBE36` sang `#C8EA7C` (chấm header) và thêm kiểm tra `Newsreader`.
- Kiểm tra: 185 test API, 40 test web, typecheck API và web, `next build` qua. Trình duyệt (bản build): admin, 404, đăng nhập ở mobile tối; email mẫu render bằng Chrome headless. **Chưa xem bằng mắt các màn hình sau đăng nhập** (cần API và phiên đăng nhập); chưa build app iOS/Android.
- **Đã deploy production** (`vioi-nthjvdmr7`, commit `417f7e2`) và push nhánh. Kiểm tra trên vioi.app: `/`, `/careers`, `/blog`, `/tinh-nang`, `/admin/ung-vien` trả 200; `/v1/me` trả 401; trang không tồn tại trả 404; `icon.svg`, `apple-icon.png`, ảnh OG trả 200. `favicon.ico` trả 404, vì repo chưa bao giờ có file đó (trang dùng `icon.svg`).

### Phiên 01/12: logo và design system hướng B · Editorial. (phiên đầu)
- **Chủ dự án đã chọn hướng "B · Editorial"** trong ba hướng A/B/C (làm theo skill logo-design-skill của kaankiziltug, đã đọc mã trước khi chạy, script chỉ chạy cục bộ và không tải gì). Commit `674e222` trên `feat/m3-assets-groups`.
- **Logo mới:** chữ v nét đậm bên trái và nét mảnh bên phải, chữ i cắt vát ở đầu, chữ o nét dày hai bên hông, dấu chấm cuối màu lime (lime-500 trên nền sáng, lime-300 trên nền tối). Lưới 236×100. Hình giống hệt nhau ở `brand/logo.svg` và `apps/web/app/(site)/wordmark.tsx`.
- **Đã thay:** mọi SVG trong `brand/logo`, `brand/icons`, `brand/social` (og, fb cover); xuất lại PNG trong `brand/png`; web có favicon mới `app/icon.svg`, thêm `app/apple-icon.png` và `app/opengraph-image.png` (trước đây web chưa có ảnh OG).
- **Token:** thêm `font.family.display` (Newsreader) thành `--vi-font-display`. Web tải Newsreader 500 qua `next/font` (tự host, có bộ tiếng Việt, OFL).
- **Chỉ áp cho website công khai (`.site`):** h1/h2 dùng Newsreader; bo góc 4/8/12, nút bo 6px. Console, app và admin giữ Be Vietnam Pro và bộ bo góc mềm cũ. `brand/BRAND.md` đã ghi lại các điều này.
- **Kiểm tra:** 7 test token/brand, 40 test web, typecheck, `next build` đều qua. Đã mở bản build (`next start`) trên trình duyệt: trang chủ và `/tinh-nang` ở desktop, chế độ tối; `/blog` và `/app/dang-nhap` ở mobile 375, chế độ sáng; không có lỗi console.
- **Lưu ý:** dev server cổng 3002 (của phiên khác) vẫn giữ chunk wordmark cũ. Muốn thấy logo mới thì khởi động lại server đó.
- **Chưa làm (việc sau):** icon app iOS/Android trong `apps/ios`, `apps/android`; font khẩu hiệu ở ảnh bìa LinkedIn và Facebook; `brand/png/linkedin-cover` và `vivi@3x` chưa xuất lại; chưa tra cứu nhãn hiệu cho logo mới.

### Phiên 01/12 đêm: website (tính năng, blog, banner), tuyển dụng, đồng bộ VNIS CRM. Đã deploy, đã push nhánh
- **Đã deploy production (chủ dự án duyệt 01/12, "Duyệt. Làm tất"):** https://vioi.app, deploy `vioi-r6l6jdso4` (commit `cbd5c49`). Build đã áp **migration 0015** (15 migration). Sau deploy: `/`, `/tinh-nang`, `/blog`, `/careers`, `/careers/software-developer` (có JobPosting), `/privacy`, `/admin/ung-vien` trả 200; `/v1/me` 401; `/cron/jobs` không có secret trả 404; apply với job lạ trả 404 `unknown_job`. Chưa nộp hồ sơ thật trên production. Ghi chú: `apps/web` không có route `/health` (dòng "Route sức khoẻ: `/health`" bên dưới là của bản alpha cũ).
- Nội dung (chủ dự án đã duyệt cùng deploy): đọc lại nội dung 3 tin tuyển dụng (`content/jobs.json`), các bài blog (`lib/posts.ts`) và trang tính năng (`lib/feature-pages.ts`). Tin tuyển dụng ghi lương "Thoả thuận", không bịa con số.
- **Website:** trang `/tinh-nang` và `/tinh-nang/[slug]`, blog có banner tự sinh (`app/(site)/banner.tsx`, SVG theo seed, không tốn ảnh), link Facebook https://www.facebook.com/vioiapp ở chân trang, sitemap cập nhật. Dữ liệu trang tính năng ở `lib/feature-pages.ts` (`lib/features.ts` là của app shell, đừng ghi đè).
- **Tuyển dụng:** `/careers` và `/careers/[slug]` (JobPosting schema). Form gửi `POST /v1/site/apply`: link CV (không upload), có honeypot, rate limit `site.ip`/`site.email` và thêm `site.apply.all` 30/giờ toàn site.
- **Email (gửi từ hello@):** `apply-received` cho ứng viên (kèm FB và vioi.app), `apply-new` báo hello@vioi.app (không chứa liên hệ ứng viên, giới hạn 60/giờ), `apply-followup` ngày 3 nếu hồ sơ còn mới/đang sàng lọc, `apply-update` khi đổi trạng thái.
- **Console:** `/admin/ung-vien` (owner, support): lọc, xem chi tiết, đổi trạng thái (có ô "không gửi thư"), ghi chú nội bộ, gửi lại CRM, xoá. Đăng nhập email OTP + TOTP như admin cũ.
- **Migration 0015** (`job_applications`, chưa chạy trên production): bảng có RLS không policy, các hàm security definer, `mail_enqueue` định nghĩa lại (thêm 4 template), `me_account_delete` định nghĩa lại để xoá cả hồ sơ ứng tuyển. Xoá tự động sau 12 tháng.
- **Cron mới** `/cron/jobs` mỗi 10 phút (`apps/web/vercel.json`, `maxDuration` 60s): thư nhắc ngày 3, đồng bộ CRM, xoá hồ sơ quá hạn.
- **VNIS CRM** (repo `/Users/alexnguyen/Documents/VNIS CRM/vnis-crm`): gửi multipart tới `POST {CRM}/api/v2/public-jobs/apply`, header `X-VNIS-API-KEY`. Tắt (fail closed) cho tới khi chủ dự án đặt trên Vercel 2 biến `VNIS_CRM_URL` (https) và `VNIS_CRM_ATS_KEY`. 429/5xx thử lại tối đa 5 lần; 401/403 trả hồ sơ về hàng đợi không tính lượt và dừng lượt chạy; 4xx khác báo lỗi, admin bấm "Gửi lại".
- **Biến CRM (01/12, chủ dự án duyệt "Cách 1"):** khoá riêng cho Vioi, không dùng chung `WEBSITE_ATS_KEY`. Agent sinh khoá ngẫu nhiên 48 ký tự hex (không in ra) và nạp thẳng: `VIOI_ATS_KEY` (Sensitive, Production) trên project vnis-crm, `VNIS_CRM_ATS_KEY` (Sensitive, Production) trên project vioi; `VNIS_CRM_URL=https://crm.vnisgroup.com`. Vioi đã redeploy (`vioi-cca0lofjs`) nên đã nạp cả hai biến. Muốn đổi khoá: sinh khoá mới, đặt lại ở cả hai project, redeploy cả hai.
- **Sửa phía CRM CHƯA LÊN PRODUCTION:** nhánh `feat/vioi-ats-key` (commit `4e1233b`, dựa trên `cefc7e5` = main = bản production hiện tại) thêm vioi.app vào bảng `SITES` của `src/app/api/v2/public-jobs/apply/route.ts` (source `vioi`, `confirmsItself: true` vì Vioi tự gửi thư xác nhận) và so khoá thời gian hằng. Đã push và mở PR https://github.com/quangnguyen1992/vnis-crm/pull/35 (chưa merge). Repo CRM chặn `vercel deploy --prod` từ máy cá nhân (`scripts/chan-deploy-production.ts`), chỉ build production từ main qua PR, nên lần deploy CLI bị chặn (không ảnh hưởng production). **Cần:** review và merge PR #35. Trước khi merge, CRM trả 401 cho Vioi: worker trả hồ sơ về hàng đợi không tính lượt, không mất hồ sơ; sau merge hồ sơ tự đồng bộ ở lượt cron kế tiếp.
- **Việc chủ dự án phải làm:** merge PR quangnguyen1992/vnis-crm#35. Tài khoản admin production (vai trò owner, email của chủ dự án) đã tạo ngày 01/12 bằng `apps/api/scripts/admin-create.mjs`, chạy trong terminal của chủ dự án nên mã TOTP chỉ hiện ở đó, agent không đọc. Đăng nhập tại `/admin`: mã OTP gửi qua email, kèm mã TOTP. Mất app TOTP thì phải tạo lại bằng owner DB (xoá dòng trong `admin_users` rồi chạy lại script). IP khách trên Vercel lấy từ `x-vercel-forwarded-for` trong route `/v1`, không phụ thuộc `VIOI_TRUST_PROXY_HOPS`.
- **Hạn chế CRM (báo, chưa sửa):** sau khi merge nhánh trên, nguồn ghi `vioi` (Vioi vẫn ghi "Nguồn: vioi.app, mã UV-..." trong cover note); xoá hồ sơ ở Vioi không xoá bên CRM; CRM không có idempotency key nên lỗi mạng sau khi CRM đã nhận có thể tạo trùng (CRM tự gộp theo email nếu có).
- **Kiểm tra:** test API (gồm 11 test ứng tuyển mới), test web, typecheck, `next build`. Trên trình duyệt local: nộp hồ sơ giả ở `/careers/software-developer` trả 200, 2 thư được gửi qua console mailer, `/admin/ung-vien` hiện cổng đăng nhập.
- **Review agent Claude:** đã sửa HIGH (flood form/mail: thêm bucket toàn site, cap `apply-new`; xoá tài khoản bỏ sót hồ sơ ứng tuyển) và MEDIUM (claim CRM kẹt ở pending, key CRM sai làm hỏng hàng loạt, câu "không gửi thư quảng cáo" trên privacy). Sau đó đã sửa nốt LOW: thư `apply-*` trong `mail_outbox` xoá theo 12 tháng; đổi lại trạng thái cũ vẫn gửi thư; lô thư nhắc dùng savepoint nên một người chạm cap không chặn cả lô; `cv_url`/phone kiểm ký tự bidi; LinkedIn kiểm hostname; danh sách job tính lại mỗi request. **Chưa làm:** Turnstile/bot challenge (cần đăng ký dịch vụ, chủ dự án quyết); CRM chưa có idempotency key.

### Phiên 01/12 khuya: Design Kit v2, lát 4 (M04 Ghi chi bằng câu nói / giọng nói), chưa push
- **Đã deploy production (chủ dự án duyệt 01/12):** https://vioi.app, deploy `vioi-owtlpfqss` (commit `4a6c6d9`). Không có migration mới. Sau deploy: `/`, `/privacy`, `/app/dang-nhap`, `/app/thu-chi` trả 200; `/v1/me` trả 401; header `permissions-policy` có `microphone=(self)`; `/privacy` có đoạn giọng nói. API mới (memoKey bỏ từ chỉ ngày) đã chạy cùng bản này.
- **Tab Ghi có ô "câu ghi nhanh" mới** (`app/app/thu-chi/nhap-nhanh.tsx`), thay cho ô `.quick` cũ.
  - Gõ hoặc nói một câu (ví dụ "65k Highlands sáng nay"), rồi bấm "Đọc câu". Câu được gửi tới `/quick-parse` có sẵn; số tiền vẫn do parser tất định đọc.
  - Kết quả hiện thành **thẻ nháp**: số tiền, nội dung, nhóm, ví, ngày. Người dùng bấm "Xác nhận lưu" (POST `/transactions` kèm idempotency key), "Sửa số tiền" (chuyển sang bàn phím) hoặc "Bỏ". Không có gì được lưu nếu chưa xác nhận.
  - `lib/draft.ts` đọc từ chỉ ngày ("hôm qua", "tối hôm qua", "sáng nay", "hôm kia") ra ngày cụ thể, và bỏ số tiền cùng từ chỉ ngày khỏi nội dung.
  - `memoKey` (finance-core) giờ cũng bỏ từ chỉ ngày, để câu "65k Highlands sáng nay" vẫn khớp lịch sử "Highlands".
- **Giọng nói (chủ dự án chọn "Bật kèm cảnh báo"):**
  - Dùng Web Speech API của trình duyệt. Nút micro chỉ hiện khi trình duyệt hỗ trợ.
  - Lần đầu bấm, Vioi hỏi đồng ý và nói rõ tiếng nói do nhà phát triển trình duyệt xử lý. Lựa chọn được nhớ trong localStorage `vioi.voice.consent.v1`.
  - Chữ nghe được **chỉ điền vào ô**, người dùng đọc lại rồi mới bấm "Đọc câu".
  - `Permissions-Policy` đổi `microphone=()` thành `microphone=(self)` (`apps/web/next.config.mjs`). Nếu không đổi, micro bị chính header của Vioi chặn.
  - Trang `/privacy` có thêm đoạn "Ghi bằng giọng nói trên web" và đổi ngày cập nhật thành 01/12/2026.
  - **Chưa thử với micro thật**: trình duyệt trong app không có micro.
- **Kiểm tra:**
  - Test: 40 web và 55 finance-core qua. Typecheck sạch, `next build` qua.
  - Trên trình duyệt với dữ liệu giả: đã thử câu chi, câu thu, lưu, "Sửa số tiền", "Bỏ" và bảng hỏi micro, xem cả 320px (tối) lẫn 1280.
  - Không còn tràn ngang. Lỗi tràn ở 320px do ô câu đã sửa.
- **Review bằng agent Claude:**
  - Đã sửa 2 lỗi HIGH: header chặn micro, và câu nói tự gửi đi trước khi người dùng xem lại.
  - Đã sửa các lỗi MEDIUM:
    - Gỡ handler khi huỷ nghe.
    - Chặn gửi hai lần; câu trả lời cũ không đè thẻ nháp mới.
    - Lịch sử không khớp khi câu có từ chỉ ngày.
    - Dòng "do AI gợi ý" vẫn hiện sau khi người dùng đổi nhóm.
    - Nội dung còn sót "tối" trong "tối hôm qua".
    - Focus cho bảng hỏi, thẻ nháp và ô câu.
  - Đã sửa các lỗi LOW về câu chữ, nhãn micro và số tiền dài ở 320px.
  - **Chưa làm (LOW):**
    - Chưa có công tắc rút lại đồng ý micro (phải xoá dữ liệu trang).
    - Thẻ nháp chưa đổi được thu/chi; người dùng đổi qua "Sửa số tiền".

### Phiên 01/12 tối: Design Kit v2, lát 3 (M03 Thu chi & giao dịch)
- **Tab mới "Giao dịch" (`app/app/thu-chi/giao-dich.tsx`) là tab mặc định của `/app/thu-chi`:**
  - Chọn tháng, thẻ Thu nhập / Chi tiêu (từ `/calendar`), "Chi theo nhóm" (5 nhóm chi lớn nhất từ `/summary`), và danh sách giao dịch.
  - Bấm một nhóm để lọc danh sách theo nhóm đó. Bộ lọc loại: Tất cả / Khoản chi / Khoản thu / Chuyển tiền.
  - `#ghi` vẫn mở bàn phím ghi (nút + và "Ghi khoản chi đầu tiên" trỏ vào đó). "Xem tất cả" ở Tổng quan trỏ vào `#giao-dich`.
  - Trên điện thoại, thanh 5 tab cuộn ngang và tự đưa tab đang mở vào giữa.
- **Kiểm tra:** 38 test qua, typecheck sạch, `next build` qua. Đã xem trên trình duyệt ở 320 (tối) và 1280 (sáng): không tràn ngang, ẩn số tiền không lộ số (thanh nhóm để đều 100%), lọc nhóm và lọc loại đúng, tháng trước đúng.
- **Đã deploy production (chủ dự án duyệt 01/12):** https://vioi.app, deploy `vioi-ldbxau73y` (commit `ea2ab6a`, gồm cả lát 1–3 của kit v2). Không có migration mới. Kiểm tra sau deploy: `/`, `/app/dang-nhap`, `/app/thu-chi` trả 200; `/v1/me` trả 401 khi chưa đăng nhập (API chạy).
  - Lưu ý 1: `/health` và `/v1/health` đều trả 404 trên production (route nằm trong Fastify nhưng không khớp đường dẫn khi nhúng dưới `/v1`). Dòng "Route sức khoẻ: `/health`" bên dưới không còn đúng; dùng `/v1/me` (401) để kiểm tra.
  - Lưu ý 2: biến `VIOI_INDEXABLE` đã được thêm vào Production khoảng 15 giờ trước lần deploy này (không phải phiên này đặt). Vì vậy trang công khai `/` **không còn noindex** và robots.txt cho phép index; `/app` vẫn noindex. **Chủ dự án đã xác nhận 01/12/2026: cố ý mở index trang công khai, giữ nguyên** (G10 đã duyệt).
- **Review bằng agent Claude:** không có lỗi nặng. Đã sửa: vùng chạm 44px, dữ liệu cũ khi đổi sổ, tỷ lệ thanh lộ khi ẩn số tiền, ghi chú bộ lọc khi tháng quá 500 giao dịch, câu chữ. Chưa sửa: khi tải lỗi, tab chỉ hiện "Đang tải…" (lỗi vẫn báo ở thanh thông báo chung).

### Phiên 01/12 tối: Design Kit v2, lát 2 (M01 Đăng nhập, M02 Tổng quan), chưa push
- Lưu ý: trong kit, M01 = Đăng nhập & Passkey, M02 = Tổng quan (không phải Home/Money).
- **M01 `/app/dang-nhap`:**
  - Wordmark, mascot Vivi (`app/app/vivi.tsx`, vẽ theo màu theme, chỉ trang trí), lời chào, đăng nhập bằng email OTP như cũ.
  - Thẻ "Tiền của bạn. Dữ liệu của bạn." dùng đúng câu đã có trên site.
  - Có link Điều khoản và Quyền riêng tư; ô nhập mã tự focus.
  - **Không vẽ nút Passkey, Apple, Google** vì chưa có (chờ quyết định IdP B1). Trang chỉ ghi "Hiện Vioi chỉ hỗ trợ đăng nhập bằng email."
- **M02 `/app`:**
  - Thêm ngày tiếng Việt (`longDate`), lời chào và nút ẩn số tiền ngay trên thẻ lớn.
  - 4 thao tác nhanh: Ghi thu chi, Tài sản, Chia tiền, Ngân sách. Không có Nhà đất hay Hỏi Vioi vì chưa có màn hình.
  - Hai thẻ số liệu:
    - "Có thể chi mỗi ngày": xử lý riêng các trường hợp chưa có thu, thu = chi, chi > thu, và tháng cũ.
    - "Chia tiền": `splitTotals`. Nhóm lỗi, không có "tôi" hoặc số ngoài khoảng an toàn được tính là "chưa tính được", không coi là 0. Tối đa 12 nhóm, dùng `allSettled`, gắn theo household.
  - Danh sách "Gần đây": 5 giao dịch của tháng đang chọn; đánh dấu đảo bút toán theo cả tháng.
  - Phần cũ giữ nguyên: dòng tiền, tài sản ròng, chi nhiều nhất, ngân sách, định kỳ, mục tiêu.
  - **Chưa làm:** biểu đồ tài sản ròng theo thời gian (1M/3M/1Y/All) như trong kit, vì API chưa có lịch sử tài sản ròng. Không tự suy ngược từ dòng tiền vì dễ sai khi có tỷ giá hoặc định giá lại. Cần endpoint snapshot.
  - **Chưa làm:** gộp tài sản nhập tay (`/assets`) vào tài sản ròng ở Tổng quan, vì có nguy cơ tính trùng với ví tiền gửi.
- **Kiểm tra:**
  - Web: 38 test qua; typecheck sạch; `next build` qua.
  - Đã xem trên trình duyệt, với dữ liệu giả lập (thu chi và nhóm "Đà Lạt cuối tuần"), ở các cỡ 320, 375 và 1280, cả sáng lẫn tối.
  - Đăng nhập OTP chạy hết vòng.
  - Bật ẩn số tiền không còn số nào lộ ra; tháng trước hiển thị đúng nhãn.
  - Review bằng agent Claude ra 11 điểm (5 vừa, 6 nhẹ); đã sửa hết, trừ việc chưa xét `calendar.truncated` (tháng trên 500 giao dịch).
- **Ý cho lát sau:** endpoint `GET /splits/summary` để khỏi gọi từng nhóm.

### Phiên 01/12 chiều: Design Kit v2, lát 1 (khung điều hướng console), chưa push
- **Tài liệu thiết kế chính mới:** `design/ui-kit-v2/` (giải nén từ Vioi_UI_Design_Kit_v2.0.zip). Đọc `CLAUDE-UI-IMPLEMENTATION-PROMPT.md` trước. HTML trong kit chỉ là tham chiếu, không copy; dựng component dùng lại được.
- **Đã làm (web console):**
  - `apps/web/lib/modules.ts`: bản đồ 21 module tiếng Anh, có phụ đề tiếng Việt, 4 nhóm. Module nào có màn hình mới có `href`; còn lại hiện "Sắp có", không bấm được.
  - **Khi ra mắt một module:** thêm `href`, và test `modules.test.ts` sẽ đòi cập nhật danh sách.
  - `app/app/shell.tsx` và `shell.css` dựng lại khung:
    - Desktop: sidebar 246px (218px khi ≤1080px).
    - Điện thoại (≤760px): thanh trên mỏng cùng viên nang kính nổi có 5 tab (Tổng quan, Thu chi, Tài sản, Chia tiền, Tất cả) và nút tròn "Ghi nhanh" mở `/app/thu-chi#ghi`.
    - Hiệu ứng kính chỉ dùng cho viên nang; có xử lý reduced-transparency, chế độ tối và safe-area. Đã thêm `viewportFit: 'cover'`.
  - Màn hình mới `/app/them` (Tất cả) liệt kê mọi module không có tab, kèm Sổ & thành viên.
  - Highlight theo #hash: `ModuleLink` và `hash.ts`. Ví dụ `#bao-cao` sáng Cash Flow, `#danh-muc` sáng Accounts, `#khoan-vay` sáng Loans, `#ngan-sach` sáng Budgets.
    - Tab trong Thu chi giờ báo cho nav biết.
    - Back/Forward vẫn khớp.
    - Mục `#ngan-sach` và `#khoan-vay` tự cuộn tới sau khi dữ liệu tải xong.
- **Kiểm tra:**
  - Web: 36 test qua (thêm `modules.test.ts`); typecheck sạch; `next build` qua.
  - Đã xem trên trình duyệt, đăng nhập bằng tài khoản giả lập trên Postgres cục bộ, ở các cỡ 320, 375, 1024, 1280 và 1440, cả sáng lẫn tối. Không có tràn ngang; vùng bấm ≥44px.
  - Review bằng agent Claude ra 10 điểm. Đã sửa: tab sáng nhầm "Tất cả" khi đang ở Thu chi#bao-cao; skip link làm reset tab; lỗi khi #hash sai định dạng; độ tương phản của chữ "Sắp có"; dùng `aria-disabled` sai chỗ; `role="list"`; viewport-fit; thêm test cho `currentTab` và cho việc mọi #hash đích có thật.
  - Còn lại (thấp): một khung hình highlight cũ khi chuyển trang sang trang có #hash; chưa có test hành vi cho `ModuleLink`.
- **Test đỏ có sẵn từ trước, không do phiên này** (đã chạy lại trên HEAD `0bbb100` sạch):
  - `scripts/test/upload.test.mjs`: 3 test về hình dạng upload Vercel cũ.
  - `packages/db`: 2 test (consents; erasure bypass).
  - Cần xem riêng.
- **Lệch với kit, giữ nguyên:**
  - Kit gợi ý Expo/React Native, repo dùng SwiftUI native. Giữ SwiftUI; khung tab tương tự cho iOS là việc sau.
  - Kit có quick-add bằng giọng nói hoặc camera: chưa làm, không hiện.
- **Plugin Claude Code (theo ảnh chủ dự án gửi):** đã quét rồi cài Ponytail, Lemo-Opuscar, Agent Reach, SkillSpector. **Không cài FreeLLMAPI** (proxy gom API key LLM miễn phí, rủi ro lộ dữ liệu và key).
- **Bước tiếp theo theo kit:**
  - Các màn hình M01–M09 (Home, Money, ...), W01–W05 (desktop), A01–A07 (admin console).
  - Property Intelligence (chưa có backend; chỉ dựng khi có dữ liệu thật hoặc giả lập rõ ràng).
  - Mascot Vivi tiết chế.
  - Mỗi lát: test, xem trên trình duyệt, review, rồi mới commit.
- **Chạy thử cục bộ có đăng nhập:**
  - Cách nhanh nhất là Postgres 16 (Homebrew) với `migrate.mjs` (`VIOI_EMBEDDED_API=1`, `DATABASE_URL_UNPOOLED`, hai mật khẩu ngẫu nhiên ≥32 ký tự).
  - Sau đó chạy API `apps/api` với `VIOI_MAILER=console VIOI_ALLOW_DEV_MAILER=1 VIOI_COOKIE_INSECURE=1`. Mã đăng nhập in ra log API.
  - Web dev: `VIOI_API_ORIGIN=http://127.0.0.1:<port>`.
  - Cổng 8787 và 55432 có thể đang bị một phiên khác chiếm.
- **Worktree:** `/Users/alexnguyen/Code/vioi/vioi-m2`, nhánh `feat/m3-assets-groups`. **Đã push** (chủ dự án yêu cầu 30/11) và đã mở **PR #1 vào `main`**: https://github.com/quangnguyen1992/vioi/pull/1 (chưa merge).
- **CI của PR #1 chưa chạy:** GitHub không khởi động job vì lỗi thanh toán hoặc hết hạn mức chi tiêu của Actions. Chủ dự án cần sửa ở GitHub > Settings > Billing & plans, rồi bấm Re-run all jobs. Không merge khi CI chưa xanh. Chỉ chủ dự án merge.
- **Production web:** https://vioi.app, deploy `vioi-qq33pa1j8`. Migration **0001–0014** đã áp. Lệnh deploy, chạy từ gốc repo: `vercel deploy --prod --yes --scope vnis-group -A apps/web/vercel.json`. Route sức khoẻ: `/health`. Lần deploy này đã nạp `ANTHROPIC_API_KEY` và `VIOI_UNSUBSCRIBE_SECRET`, nên gợi ý AI chạy thật trên production (người dùng phải bật).
- **iOS / ASC:** build TestFlight **263341514** đã gắn vào phiên bản 1.0.0 (PREPARE_FOR_SUBMISSION, encryption=false). Paid Apps Agreement, ngân hàng (VND) và thuế đã **Active**. Chạy fastlane phải có `LC_ALL=en_US.UTF-8 LANG=en_US.UTF-8`.
- **Hai gói Plus:** API báo MISSING_METADATA nhưng web ASC hiện "Prepare for Submission" và không đánh dấu thiếu gì (ảnh chủ dự án gửi 30/11). Ảnh review của cả hai gói là COMPLETE qua API (thumbnail gói tháng trên web hiện trống, có thể chỉ do tải chậm). Banner ASC: gói đầu tiên phải nộp cùng một phiên bản app, nên bước tiếp theo là bấm **Add for Review** ở trang nhóm Vioi Plus rồi nộp cùng 1.0.0.
- **Đã xong phiên này:**
  - Website theo giai đoạn cuối (`5ed123f`): /pricing có đủ 4 gói (Miễn phí, Plus 29k/249k "người ủng hộ sớm", Pro 89k và Gia đình 129k "dự kiến") và báo cáo nhà đất 79k/149k. Phần chưa có gắn chấm rỗng "Sắp có", không có nút mua. Plus ghi "mở bán cùng ứng dụng iPhone". Lộ trình 3 chặng nằm ở `app/(site)/roadmap.ts` và hiện trên trang chủ, /tinh-nang#lo-trinh, /pricing. **Khi một tính năng ra mắt: chuyển nó khỏi roadmap.ts và bỏ `soon` trong PLANS.**
  - Điều khoản `2026-11-30.2`: giữ giá cho người gia hạn liên tục, giá tương lai dự kiến 49k; Pro, Gia đình và báo cáo nhà đất chưa bán. Người dùng cũ sẽ được hỏi đồng ý lại.
  - `docs/PRICING.md`: chủ dự án đã quyết giữ giá cho người ủng hộ sớm; ghi chú tỷ lệ thực nhận 85,7% (tính toán vẫn dùng 76% cho đến khi kế toán xác nhận).
  - Email: chủ dự án đã cấu hình Resend, DMARC (`p=none`), MX `inbox.vioi.app`, các biến môi trường.
  - Review bằng agent Claude: đã sửa các điểm về tính trung thực (Plus chưa lên App Store, Phím tắt iPhone đã có trong build nên bỏ khỏi lộ trình, AI chạy cả web và iPhone, chữ "Sắp có" cho trình đọc màn hình).
  - Kiểm tra: tsc sạch, web 29 test qua, `next build` qua, trang live đã kiểm bằng curl.
- **Chủ dự án phải tự làm (chặn nộp App Review):**
  1. Trên trang nhóm Vioi Plus, bấm **Add for Review** để gắn hai gói vào phiên bản 1.0.0.
  2. Khai **App Privacy**: thêm Purchases, và ghi rõ AI chỉ chạy khi người dùng bật.
  3. Đặt **App Store Server Notifications V2** (Production và Sandbox): `https://vioi.app/v1/billing/apple/notifications`.
  4. ~~Số điện thoại App Review~~: đã có và đã đẩy lên ASC (30/11, kiểm lại qua API). File `review_information/phone_number.txt` chỉ ở máy local, đã gitignore. Tài khoản khác chạy `fastlane ios metadata` mà thiếu file này thì dùng `khong_lien_he:true` để không ghi đè.
  5. Gắn hai gói Plus vào phiên bản 1.0 rồi nộp review.
- **Chưa làm hoặc còn nợ:**
  - Ngày hết hạn Plus chưa tính grace period và billing retry. Hạn mức AI đếm cả lượt lỗi. `billing_apple_notify` chưa tách vai trò DB.
  - Intent Siri/Phím tắt (`AddExpenseIntent`) có trong build nhưng chưa có `AppShortcutsProvider`; website chưa nhắc đến nó. Nêu lên website sau khi app lên App Store.
  - Email mới chỉ gửi thật mã đăng nhập; chưa có webhook bounce.
- **Tự phê bình:** lần đầu viết trang tính năng tôi ghi "dùng được trên web và iPhone" khi app chưa phát hành, và để Plus mang nhãn "Có ngay". Reviewer bắt được, đã sửa trước khi deploy. Bài học: đối chiếu từng câu "có ngay" với trạng thái phát hành thật, không chỉ với code. Mô tả PR #1 ban đầu ghi mọi chặng do agent Claude review, trong khi M1–M7 có lúc dùng Codex; đã sửa mô tả PR.
- **Quy tắc giữ nguyên:** không ghi hay echo secret; không `git stash` trần; không sửa migration đã áp; chỉ push khi chủ dự án bảo, không bao giờ merge hay force-push; chỉ dữ liệu giả lập; reviewer là agent Claude; không nêu tính năng chưa làm; báo cáo bằng tiếng Việt.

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
- Deploy from the repo root of the `vioi-l10n` worktree (branch `feat/vi-localization`, since 01/12; `vioi-m2` is behind it): `vercel deploy --prod --yes --scope vnis-group -A apps/web/vercel.json` (`-A` is required: otherwise the CLI applies the alpha's root `vercel.json`). `.vercelignore` paths are anchored with `/`.
- Database: Neon `vioi-db` (Vercel Marketplace, Free plan, Singapore), Production only. The build runs `apps/web/scripts/migrate.mjs` as the owner (advisory lock, checksums) and creates/rotates the runtime logins `vioi_api` and `vioi_mail_login` from `VIOI_DB_APP_PASSWORD` / `VIOI_DB_MAILER_PASSWORD` (Vercel Secrets). Preview deployments have no database: pages work, `/v1` does not.
- Email: Resend, `Vioi <no-reply@vioi.app>`, reply-to `hello@vioi.app`. Sign-in codes are sent right after `/v1/auth/email/start`; `/cron/mail` (every minute, `CRON_SECRET`) is the backstop. Resend DNS records for vioi.app were already on Vercel DNS.
- Rollback to the static alpha: `vercel rollback https://vioi-gu48ivmkr-vnis-group.vercel.app --scope vnis-group` (project settings would also need the old root/build settings for a fresh alpha build).
- Known gap (M7): the Neon integration also exposes the owner URL to the runtime env; the app never uses it, but a code-execution bug could. Rate limits are shared across instances (migration 0008, `rate_limit_hit()` in Postgres; limit table in `apps/api/src/app.ts`); the in-process limiter stays as a cheap first line. Deployed 30/11/2026 together with 0009.
- Public pages are indexable since 01/12/2026 (`VIOI_INDEXABLE=1`, owner confirmed, G10 approved); `/app` and `/v1` stay noindex. The owner explicitly authorised deploying the alpha to vioi.app on 2026-11-30.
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
| Deploy | ✅ vioi.app serves apps/web + embedded API on Vercel, Neon Singapore (public pages indexable since 01/12, owner approved) |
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
