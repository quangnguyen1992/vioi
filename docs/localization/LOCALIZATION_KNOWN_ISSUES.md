# Vấn đề còn mở về nội dung tiếng Việt

Cập nhật 01/12/2026, nhánh `feat/vi-localization`.

## A. Cần chủ dự án quyết (có thể đổi nghĩa pháp lý, cam kết hoặc sản phẩm)

| # | Vấn đề | Nơi | Đề xuất |
|---|---|---|---|
| A1 | Trạng thái Vioi Plus. Bảng giá nay ghi "Chưa mở đăng ký" và "Plus mở đăng ký cùng ứng dụng iPhone" | `(site)/pricing/page.tsx` | Xác nhận. Khi app lên App Store, bỏ nhãn `pending` của Plus |
| A2 | Câu khóa giá: "Người đăng ký Plus ở mức giá đầu tiên…" là cam kết thương mại | `pricing/page.tsx` (PROMISES) | Xác nhận còn giữ cam kết này |
| A3 | Ô đồng ý "Mình đồng ý" → "Tôi đồng ý" (3 form). Câu thứ nhất cũng đổi "gửi tin" → "gửi thông báo" | `(site)/forms.tsx` | Duyệt. Nếu văn bản đồng ý có phiên bản lưu trữ, cần tăng phiên bản |
| A4 | Điều khoản ghi "chưa được bán" và "29.000đ" (không theo định dạng "29.000 ₫") | `(site)/terms/page.tsx` | Văn bản pháp lý, chưa sửa. Sửa cùng lần cập nhật điều khoản |
| A5 | Email ứng tuyển hứa "lưu tối đa 12 tháng", "phản hồi trong khoảng 7 ngày làm việc". `CRM_CONSENT_TEXT` gửi sang VNIS Group (đổi chữ phải tăng `CONSENT_VERSION`) | `apps/api/src/email/templates.ts`, `jobs-worker.ts` | Xác nhận quy trình tuyển dụng thật |
| A6 | `jobs.json`: "Dùng miễn phí gói trả phí của Vioi" (gói chưa mở bán), bảo hiểm, 12 ngày phép | `content/jobs.json` | Xác nhận với HR |
| A7 | Mẫu email nháp mô tả tính năng chưa phát hành (invoice-received, property-report, reward). Brief bài viết nói Open Banking, Apple Pay, Siri… | `content/email-templates.json`, `content/articles.json` | Duyệt khi viết thật, không gửi khi tính năng chưa có |
| A8 | Mô tả Google Play (vi-VN, en-US) nói nhiều tính năng app Android chưa có | `apps/android/fastlane/metadata` | **P0 trước khi đăng:** viết lại hoặc dùng mô tả ngắn "đang hoàn thiện" |
| A9 | Cam kết "không bán dữ liệu", "không đọc tài khoản ngân hàng" ở cửa hàng ứng dụng và màn Plus | iOS PlusView, metadata | Đối chiếu chính sách quyền riêng tư đang deploy |
| A10 | Brief yêu cầu thanh tab: Tổng quan, Thu chi, Kế hoạch, Chia tiền, Tài sản, Thêm. Web đang có 5 tab (không có Kế hoạch). iOS có 5 tab, dùng nút hồ sơ thay cho "Thêm" | `lib/modules.ts` `MOBILE_TABS`, iOS MainTabs | Đổi cấu trúc, cần thiết kế duyệt. Không làm trong đợt chỉnh nội dung |
| A11 | "Tất toán" (email settlement, fixtures API) khác glossary "Thanh toán khoản chia" | `apps/api` | Chốt một từ. App web không còn dùng "Tất toán" |
| A12 | Email OTP ký "Vioi / Hiểu tiền, vui sống." trong khi chân thư cũng có khẩu hiệu | `templates.ts`, `layout.ts` | Có thể bỏ một trong hai |

## B. Dữ liệu đã lưu (không sửa được bằng đổi chuỗi)

- **Tên do migration ghi:** "Tài khoản đã xoá" (0007/0009/0015) giữ cách bỏ dấu cũ. Không sửa migration đã áp dụng. Nếu muốn đổi, viết migration mới cập nhật dữ liệu.
- **Danh mục mặc định cũ:** "Hoá đơn", "Sức khoẻ" đã tạo trong DB giữ tên cũ. Danh mục mới dùng "Hóa đơn", "Sức khỏe". Nhận diện dùng `plain()` nên không lệch.
- **Memo cũ:** "Đảo bút toán", "Điều chỉnh đối soát" vẫn hiện ở giao dịch cũ. Bản ghi mới là "Hủy giao dịch", "Điều chỉnh số dư". Tài khoản hệ thống đã tạo vẫn tên "Điều chỉnh đối soát …" (tra theo `system_key`, không tạo trùng).

## C. Kỹ thuật và bố cục

- **Chưa có framework i18n.** Chuỗi nằm trong component. Hướng tách ở style guide §10.
- **Hai trường chưa dùng trong `lib/modules.ts`:**
  - `NAV` và `shortName` (`lib/features.ts`) chưa dùng và vẫn là tiếng Anh.
  - Test `features.test.ts` khẳng định nhãn tiếng Anh `label` (tên Design Kit).
  - Giao diện dùng `vi`.
- **Thời hạn mã trên web viết cứng:** trang đăng nhập ghi "Mã có hiệu lực 10 phút." Email lấy từ cấu hình. Nên trả thời hạn từ API.
- **Tràn ngang ở 320 px (có sẵn từ nhánh gốc):**
  - Trang chủ rộng 374 px, bảng giá 340 px (`.stamp-mark` "Miễn phí"), tính lịch trả nợ 328 px.
  - Header công khai xuống hai dòng ở 320 px.
- **Trang chủ chưa có hàng giới thiệu Tài chính gia đình** (Vioi Family). Cần nội dung và hình minh họa.
- **iOS:**
  - Siri `AddExpenseIntent` vẫn nói "sẽ gửi khi có mạng" khi lỗi vĩnh viễn.
  - Nhãn "Chuyển khoản" ở `EntryRow` dễ hiểu nhầm là Vioi chuyển tiền.
  - Cả hai là logic, chưa sửa.
- **Chưa xem trên trình duyệt:** màn app sau đăng nhập, admin, email HTML (xem QA_REPORT).
