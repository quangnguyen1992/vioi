# Vấn đề còn mở về nội dung tiếng Việt

Cập nhật 01/12/2026, nhánh `feat/vi-localization`.

## A. Quyết định của chủ dự án (đã áp dụng 01/12/2026)

| # | Vấn đề | Quyết định | Đã làm |
|---|---|---|---|
| A1 | Trạng thái Vioi Plus | Đã mở đăng ký | Bỏ nhãn "Chưa mở đăng ký" và câu "mở đăng ký cùng ứng dụng iPhone". Bảng giá ghi "đăng ký trong ứng dụng Vioi trên iPhone, thanh toán qua Apple". **Không thêm nút "Đăng ký Plus" trên web:** repo chỉ có luồng mua StoreKit trong app iOS (`apps/ios/Vioi/Core/Store.swift` → `/v1/billing/apple/transactions`), không có trang thanh toán web hay đường dẫn App Store. HANDOFF vẫn ghi bản 1.0.0 ở trạng thái PREPARE_FOR_SUBMISSION. **Còn mở:** chủ dự án xác nhận app đã lên App Store và cho đường dẫn, khi đó mới thêm nút |
| A2 | Câu khóa giá Plus | Giữ | Không đổi |
| A3 | "Tôi đồng ý", "gửi thông báo" | Duyệt | `CONSENT_VERSION` `2026-11` → `2026-12` (`apps/api/src/routes/site.ts`). Không test nào khẳng định giá trị này. `CRM_CONSENT_TEXT` giữ nguyên (cùng nghĩa với form, A5 giữ) |
| A4 | Điều khoản | Sửa | "Cập nhật ngày 01/12/2026"; "29.000 ₫", "249.000 ₫", "49.000 ₫"; "chưa được bán" → "chưa mở đăng ký" (Pro, Gia đình, báo cáo nhà đất vẫn chưa mua được nên giữ nghĩa). `LEGAL_VERSIONS.terms` → `2026-12-01.1`: người dùng sẽ được mời đồng ý lại điều khoản ở Cài đặt. Không đổi điều khoản khác |
| A5, A6 | Nội dung tuyển dụng | Giữ | Không đổi |
| A7 | Mẫu email và brief bài viết mô tả tính năng chưa có | Giữ làm nháp | Thêm trường `note` "Bản nháp… chỉ dùng khi tính năng đã có trong bản phát hành" cho `invoice-received`, `property-report`, `reward` và article-21, 22, 23, 25, 29, 30. Hai file không được mã nào đọc |
| A8 | Mô tả Google Play | Viết lại | vi-VN và en-US: chỉ nói bản Android hiện có màn hình chào mừng; các tính năng khác ghi "Sắp ra mắt trên Android". Mô tả ngắn: "Bản Android đang được hoàn thiện". Tên app không đổi |
| A9 | "Không bán dữ liệu", "không đọc tài khoản ngân hàng" | Đối chiếu chính sách | Trang quyền riêng tư đã ghi cả hai ("không kết nối vào tài khoản ngân hàng", "không bán dữ liệu của bạn") nên giữ ở App Store, Google Play, PlusView |
| A10 | Thanh tab | Giữ 5 tab | Không đổi |
| A11 | "Tất toán" | "Thanh toán khoản chia" | Email settlement: "Một khoản chia tiền đã được thanh toán xong". Fixture support-reply dùng đúng nhãn nút web "Ghi nhận đã trả". Không đổi tên field, route, enum (`settlement`, `/settlements`) |
| A12 | Chữ ký trong email OTP | Bỏ | Bỏ dòng "Vioi / Hiểu tiền, vui sống." trong thân email mã; chân thư giữ khẩu hiệu |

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
