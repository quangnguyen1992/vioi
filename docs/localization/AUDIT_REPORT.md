# Báo cáo rà soát nội dung tiếng Việt

Ngày 01/12/2026, nhánh `feat/vi-localization` (tách từ `feat/m3-assets-groups` @ 3a01d32). Chuẩn đối chiếu: [VIETNAMESE_STYLE_GUIDE.md](VIETNAMESE_STYLE_GUIDE.md), [VIETNAMESE_GLOSSARY.md](VIETNAMESE_GLOSSARY.md). Chi tiết từng chuỗi: [COPY_CHANGELOG.md](COPY_CHANGELOG.md).

## Mức độ

| Mức | Định nghĩa |
|---|---|
| P0 | Sai sự thật về sản phẩm, hứa điều chưa làm được, hoặc giao diện hiện tiếng Anh/khó hiểu ở luồng chính |
| P1 | Sai thuật ngữ nghiệp vụ, lỗi khó hiểu, giọng phán xét, chính tả ở chỗ dễ thấy |
| P2 | Không nhất quán thuật ngữ, câu gượng, dịch từng chữ |
| P3 | Dấu câu, "&", "nhé", chính tả ở chỗ ít thấy |

## Phạm vi đã rà

- **Website công khai:** trang chủ, bảng giá, tính năng (danh sách và 7 trang con), giới thiệu, hỗ trợ, tuyển dụng, công cụ tính lịch trả nợ, blog, quyền riêng tư, điều khoản, 404, metadata/SEO.
- **App web:** đăng nhập, tổng quan, thu chi (ghi, nhập nhanh, giao dịch, lịch, báo cáo, danh mục, tỷ giá, đối soát), kế hoạch, chia tiền, tài sản, khả năng mua, sổ và thành viên, lời mời, cài đặt, trang Thêm, sidebar, tab bar, bảng lỗi `lib/api.ts`.
- **Admin:** `/admin/ung-vien` (giữ thuật ngữ nghiệp vụ theo glossary).
- **API:** email (`templates.ts`), memo bút toán hệ thống, trang hủy đăng ký, prompt AI (`ai.ts`, tiếng Anh theo thiết kế, đầu ra là số thứ tự nên không có chữ hiển thị), `content/*.json`.
- **iOS, Android, metadata App Store và Google Play.**

## Phát hiện chính

### P0 (8 chỗ trên web, 2 chỗ trên mobile; đã sửa hết trừ một chỗ cần chủ dự án)

| Phát hiện | Nơi | Xử lý |
|---|---|---|
| Sidebar desktop hiện tên tiếng Anh (Dashboard, Money, Plan…) | `app/app/shell.tsx`, `lib/modules.ts` | Hiện nhãn tiếng Việt (`m.vi`): Thu chi, Kế hoạch tài chính, Chia tiền, Tài sản, Hộp thư giao dịch, Kết nối ngân hàng, Phân tích nhà đất, Trợ lý tài chính AI. Trang Thêm bỏ dòng tên tiếng Anh |
| Bảng giá nói "Hôm nay bạn dùng được… Vioi Plus" và có nút mua, trong khi Plus chỉ mua qua StoreKit và app iPhone chưa lên App Store | `(site)/pricing/page.tsx` | Tiêu đề theo brief; nhãn "Chưa mở đăng ký" trên thẻ Plus; "mở bán" → "mở đăng ký"; chỉ giữ nút "Bắt đầu miễn phí". Giá không đổi |
| Mô tả App Store (vi, en-US) nói app iPhone đặt được ngân sách, có lịch trả nợ chi tiết, hiện VietQR | `apps/ios/fastlane/metadata` | Viết lại theo đúng tính năng app iPhone |
| Mô tả Google Play nói nhiều tính năng app Android chưa có (app mới là màn chào) | `apps/android/fastlane/metadata` | **Chưa viết lại**: chỉ sửa chính tả. Phải viết lại trước khi đăng (KNOWN_ISSUES) |

### P1 (66 chỗ trên web)

- **Đảo bút toán → Hủy giao dịch:** nút, hộp xác nhận, thông báo thành công, nhãn trong danh sách ("giao dịch hủy", "đã hủy"), câu hỏi thường gặp, memo API. Hộp xác nhận nói rõ bản gốc vẫn còn trong lịch sử.
- **"Nhóm" dùng cho danh mục** ở nhập nhanh, giao dịch, kế hoạch, trang tính năng → "danh mục". "Nhóm" chỉ còn cho nhóm chia tiền.
- **Bảng lỗi web** viết lại theo mẫu nguyên nhân + việc nên làm ("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.").
- **Đối soát:** "bút toán điều chỉnh" → "khoản điều chỉnh số dư", "lần đối soát trước" → "lần đối chiếu gần nhất".
- **Khả năng mua:** lời khuyên kiểu ra lệnh ("Bạn thử kéo dài…") và nhãn "Khá áp lực" → câu gợi ý trung lập.
- **Marketing hứa tính năng chưa có:** đăng nhập TOTP, liên kết ngân hàng → bỏ hoặc ghi "đang phát triển".
- **Mobile:** chính tả khóa/xóa/hủy ở Face ID, xóa tài khoản; hộp xác nhận nêu hậu quả thật; bảng lỗi APIClient bỏ câu hứa "tự gửi lại" ở nơi không có cơ chế gửi lại; ghi chú review App Store sai về việc bán trong app.

### P2 (71 chỗ trên web)

Thuật ngữ theo glossary: thời hạn (mục tiêu, khoản vay), tỷ giá thực tế khi giao dịch, cách thanh toán đơn giản nhất, tự động gợi ý danh mục, người dùng đăng ký sớm, đường dẫn mời (thay "link"), mã xác thực; giọng "chúng tôi" ở giới thiệu và tuyển dụng; định vị "ứng dụng quản lý tài chính cá nhân và gia đình" ở metadata, trang giới thiệu, mô tả SEO mặc định.

### P3 (32 chỗ trên web)

"&" → "và" ở tiêu đề; bỏ "nhé" dồn dập; "Mình đồng ý" → "Tôi đồng ý" ở ô đồng ý (chờ chủ dự án duyệt); dấu câu.

## Chưa xử lý

Xem [LOCALIZATION_KNOWN_ISSUES.md](LOCALIZATION_KNOWN_ISSUES.md). Tóm tắt các việc chủ dự án cần quyết:
- trạng thái Plus;
- văn bản pháp lý và văn bản đồng ý;
- mô tả Google Play;
- tab "Kế hoạch" trên thanh tab di động;
- các câu cam kết trong email ứng tuyển và tuyển dụng.

## Kiến trúc chuỗi

Không có framework i18n. Chuỗi nằm ngay trong component (web), SwiftUI `Text`, `strings.xml`, template email. Câu lỗi web tập trung ở `apps/web/lib/api.ts`. Đề xuất khi cần ngôn ngữ thứ hai: style guide §10.
