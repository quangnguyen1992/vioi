# Quy chuẩn tiếng Việt của Vioi

Áp dụng cho mọi chữ người dùng nhìn thấy: website, app web, iOS, Android, email, thông báo, lỗi API, prompt AI, metadata cửa hàng ứng dụng. Thuật ngữ chi tiết ở [VIETNAMESE_GLOSSARY.md](VIETNAMESE_GLOSSARY.md).

Thương hiệu: **Vioi**, khẩu hiệu **Hiểu tiền, vui sống.** (giữ nguyên, có dấu chấm cuối). Vioi là ứng dụng quản lý tài chính cá nhân và gia đình cho người Việt, không chỉ là sổ ghi thu chi.

## 1. Giọng văn

- Rõ ngay lần đọc đầu. Câu ngắn, một ý một câu.
- Gần gũi nhưng không suồng sã: không "nhé" dồn dập, không tiếng lóng, không emoji trong giao diện.
- Chuyên nghiệp nhưng không hành chính: tránh "quý khách", "vui lòng tiến hành", "thực hiện thao tác".
- Không dịch từng chữ từ tiếng Anh. Viết như một người Việt nói về tiền của mình.
- Không phán xét thói quen chi tiêu. Nêu số liệu, không nêu nhận xét đạo đức.
  - Không: "Bạn đã tiêu quá nhiều." Có: "Chi ăn uống tháng này cao hơn tháng trước 15%."
- Linh vật Vivi không bình luận về nợ hay chi tiêu của người dùng.

## 2. Xưng hô

- Người dùng: **bạn**. Thương hiệu: **Vioi**. Bài viết giới thiệu thương hiệu, tuyển dụng: **chúng tôi**.
- Không dùng "quý khách", "mình", "khách hàng" trong giao diện người dùng. "Người dùng" chỉ dùng trong văn bản pháp lý và admin.
- Câu đã rõ thì bỏ đại từ: "Thêm giao dịch", "Kiểm tra thông tin trước khi lưu".

## 3. Viết hoa và dấu câu

- Sentence case: chỉ viết hoa chữ đầu câu và tên riêng. "Mục tiêu tiết kiệm", không "Mục Tiêu Tiết Kiệm".
- Tên module giữ nguyên tiếng Anh vì là tên thương hiệu: Vioi Money, Vioi Plan, Vioi Together, Vioi Assets, Vioi Plus...
- Nút, nhãn, tiêu đề ngắn: không chấm cuối. Câu mô tả, thông báo: có chấm cuối.
- Dấu ba chấm dùng ký tự "…" trong trạng thái đang tải: "Đang lưu…".
- Ngoặc kép tiếng Việt: “ ”. Trong mã nguồn có thể dùng `&ldquo;`/`&rdquo;`.
- Không dùng dấu gạch ngang dài (—) để nối câu; tách thành hai câu hoặc dùng dấu phẩy, hai chấm.

## 4. Chính tả

- Bỏ dấu kiểu mới, nhất quán toàn sản phẩm: **hóa, xóa, khóa, hủy, tùy, thỏa, khỏe, họa, hòa, thụy**.
  - Không trộn "hoá/hóa", "xoá/xóa" trong cùng sản phẩm.
  - Ngoại lệ: dữ liệu đã nằm trong cơ sở dữ liệu hoặc migration đã áp dụng (ví dụ tên "Tài khoản đã xoá" do migration 0007/0009/0015 ghi) giữ nguyên, ghi ở LOCALIZATION_KNOWN_ISSUES.md.
- "Hằng tháng", "hằng năm", "hằng ngày" (không "hàng tháng").
- "Nhà đất", "tài chính cá nhân", "sao kê", "tỷ giá", "tỷ" (không "tỉ").
- Chuỗi tiếng Việt lưu ở dạng Unicode NFC. So khớp văn bản người dùng luôn chuẩn hóa NFC và bỏ dấu khi cần (`plain()` trong finance-core), nên đổi cách bỏ dấu không ảnh hưởng nhận diện danh mục.

## 5. Số, tiền, ngày

- Chuẩn vi-VN: dấu chấm ngăn nghìn, dấu phẩy thập phân: 45.000 ₫, 1.250.000 ₫, 8,5%, 25.400,50 ₫/USD.
- Ký hiệu tiền: "₫" có khoảng trắng phía trước, đặt sau số. Văn bản thường có thể viết "đồng".
- Rút gọn (45k, 2,5tr, 1 tỷ) chỉ dùng trong ví dụ nhập nhanh, lịch tháng và chỗ chật. Báo cáo dùng số đầy đủ.
- Ngày: 01/12/2026. Tháng: "Tháng 12/2026" hoặc "tháng 12". Khoảng: "7 ngày qua", "Tháng này", "Tháng trước".
- Không đổi kiểu dữ liệu, đơn vị, quy tắc làm tròn hay công thức để phục vụ hiển thị. Định dạng nằm ở `apps/web/lib/format.ts`, `lib/fx.ts`, `apps/api/src/email/format.ts`.

## 6. Trạng thái sản phẩm và cam kết

- Chỉ nói "có", "dùng được" với tính năng đã chạy trên production. Tính năng chưa phát hành ghi **Sắp có** (nhãn ngắn) hoặc "đang phát triển".
- Không nói "đăng ký", "mua", "nâng cấp" ở nơi người dùng chưa thể làm thao tác đó.
- Không thêm cam kết bảo mật, mã hóa, thời hạn lưu dữ liệu, hoàn tiền hay giấy phép chưa có trong chính sách và mã nguồn.
- Không nói Vioi chuyển tiền. Vioi chỉ hiện thông tin VietQR để người dùng tự chuyển trong app ngân hàng.
- Không nói đã liên kết ngân hàng. Vioi Connect là "Sắp có".
- Ước tính là "ước tính" hoặc "tham khảo", không bao giờ là "thẩm định". Không hứa duyệt vay, không hứa lợi nhuận.
- Giá trị chưa có hiển thị "Chưa có giá trị" hoặc để trống, không hiển thị 0.

## 7. Vi mô (microcopy)

### Trạng thái trống
Ba ý: chưa có gì, vì sao nên dùng, làm gì tiếp. Ví dụ:
> **Chưa có giao dịch nào**
> Ghi khoản thu hoặc chi đầu tiên để bắt đầu theo dõi tài chính của bạn.
> Nút: Thêm giao dịch

### Thành công
Động từ quá khứ "Đã ...": "Đã lưu giao dịch.", "Đã thêm tài sản.", "Đã gửi lời mời." Chỉ hiện sau khi máy chủ xác nhận.

### Lỗi
- Nói nguyên nhân và việc nên làm. Không lộ mã lỗi, tên kỹ thuật, tiếng Anh.
- Mẫu: "Chưa thể kết nối. Vui lòng kiểm tra mạng và thử lại." / "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." / "Bạn chưa có quyền thực hiện thao tác này."
- "Vui lòng" dùng một lần trong câu, ở vế hướng dẫn.
- Không nói dữ liệu "đã được lưu tạm" nếu hệ thống không lưu.
- Mã lỗi giữ nguyên trong API (`error` code) và log; chỉ câu hiển thị (`message`) được viết lại.

### Đang tải
"Đang tải dữ liệu…", "Đang lưu…", "Đang gửi…". Không "Loading", không "Vui lòng chờ hệ thống xử lý".

### Hộp xác nhận
- Tiêu đề nêu thao tác: "Xóa giao dịch này?"
- Nội dung nêu hậu quả thật: giao dịch trong sổ được **đảo bút toán**, lịch sử vẫn còn, nên dùng "Hủy giao dịch" hoặc nói rõ "bản gốc vẫn còn trong lịch sử". Chỉ nói "xóa vĩnh viễn" khi dữ liệu thật sự bị xóa (ví dụ xóa tài khoản).
- Nút nêu đúng hành động: "Xóa tài khoản", "Rời nhóm", "Hủy lời mời", "Đăng xuất". Không dùng "OK", "Đồng ý" chung chung.

## 8. AI và phân tích

- Trung lập, gợi ý chứ không ra lệnh: "Nếu muốn tiết kiệm thêm, bạn có thể xem lại các khoản chi không thường xuyên."
- Phân biệt số thật và số ước tính; nêu nguồn và thời điểm khi có.
- AI chỉ gợi ý danh mục; số tiền do bộ đọc tất định của Vioi tính, người dùng xác nhận trước khi lưu.
- Không tự tạo tỷ giá, giá giao dịch, dữ liệu thị trường.

## 9. Email và thông báo

- Tiêu đề email ngắn, nói rõ việc: "Mã đăng nhập Vioi của bạn".
- Mở đầu "Chào bạn," (hoặc "Chào {tên},"). Kết "Vioi" và khẩu hiệu.
- Không đưa số dư, tài sản, số tiền nhạy cảm vào tiêu đề email hay thông báo màn hình khóa.
- Thời hạn mã lấy từ cấu hình (`vars.ts`/config), không viết cứng trong câu.

## 10. Kiến trúc chuỗi

- Hiện không có framework i18n: chuỗi tiếng Việt nằm ngay trong component (web), `Text("...")` (SwiftUI), `strings.xml` (Android), template trong `apps/api/src/email/templates.ts`. Dự án chỉ có tiếng Việt cho giao diện người dùng; tiếng Anh chỉ có ở metadata App Store `en-US`.
- Bảng câu lỗi web tập trung ở `apps/web/lib/api.ts` (`MESSAGES`), lỗi API ở `ApiError` trong `apps/api/src`.
- Không đổi khóa, mã lỗi, slug, route, tên cột. Chỉ đổi phần chữ hiển thị.
- Khi thêm ngôn ngữ thứ hai sau này: tách chuỗi theo từng màn hình vào `lib/copy/*.ts` (web) và String Catalog (iOS), giữ tiếng Việt là ngôn ngữ gốc.
