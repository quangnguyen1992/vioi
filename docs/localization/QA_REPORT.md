# Báo cáo kiểm thử bản tiếng Việt

Ngày 01/12/2026, nhánh `feat/vi-localization`. Chỉ dùng dữ liệu giả, không đăng nhập tài khoản thật.

## 1. Kiểm thử tự động

| Lệnh | Kết quả |
|---|---|
| `pnpm -r typecheck` (db, finance-core, api, web) | Qua |
| `pnpm --dir apps/web test` | 40/40 qua. Sửa 1 test theo câu mới: `test/format.test.ts` lỗi 429 `/hơi nhanh/` → `/quá nhanh/` (vẫn khớp chuỗi cụ thể, không nới lỏng) |
| `pnpm --dir packages/finance-core test` | 55/55 qua |
| `pnpm --dir apps/api test` | 188 test: 185 qua, 0 lỗi, 3 bỏ qua (cần Postgres thật qua `VIOI_TEST_PG_URL`) |
| `pnpm --dir apps/web build` (Next 16.4.6) | Qua, toàn bộ trang tĩnh và SSG dựng được |
| iOS `xcodebuild build` + `xcodebuild test` (iPhone 17 simulator) | BUILD SUCCEEDED, TEST SUCCEEDED (15 test Swift Testing và XCTest) |
| Android `./gradlew` | **Chưa chạy.** Chỉ sửa file `.txt` metadata |

## 2. Trình duyệt

Bản build production (`next start`, cổng 3003), so sánh với nhánh gốc (cổng 3002) khi thấy lỗi bố cục.

### Vòng 1: nội dung (HTML máy chủ trả về, 16 đường dẫn)

`/`, `/pricing`, `/gioi-thieu`, `/tinh-nang`, 4 trang `/tinh-nang/*`, `/support`, `/careers`, `/tools/loan`, `/privacy`, `/terms`, `/app/dang-nhap`, `/blog`, 404.

- Tất cả trả 200 (404 trả 404), có `<title>` và mô tả tiếng Việt.
- Quét các từ cấm: Coming soon, OTP, Dashboard, Loading, hoá/xoá/huỷ/khoá, nhé, bút toán, Mình đồng ý, ủng hộ sớm, cách trả gọn, Tỉ giá, hàng tháng.
  - Kết quả: không còn từ nào.
  - "thẩm định" chỉ xuất hiện trong câu phủ định ("Không phải thẩm định giá"), đúng quy chuẩn.
- Tìm toàn bộ mã nguồn app web: không còn "đảo", "Đảo bút toán", "Tất toán".

### Vòng 2: bố cục

| Khổ | Chế độ | Trang | Kết quả |
|---|---|---|---|
| 320 px | tối | 8 trang công khai + đăng nhập | Không tràn ngang: giới thiệu, tính năng, hỗ trợ, tuyển dụng, đăng nhập. Trang chủ (374), bảng giá (340), tính lịch trả nợ (328) rộng hơn 320 px. **Nhánh gốc có cùng số đo**, nên đây là lỗi có sẵn, không do nội dung mới (KNOWN_ISSUES) |
| 320 px | tối | header | "Tính năng" và "Đăng nhập" xuống hai dòng; nhánh gốc giống hệt |
| 390 px | sáng | bảng giá | Không tràn (390/390), nền sáng đúng |
| 1440 px | tối | bảng giá | Không tràn; tiêu đề mới hiển thị đủ |
| 1440 và 1024 px | | sidebar app | Dựng lại sidebar bằng đúng class CSS của app với 11 nhãn mới và 3 tiêu đề nhóm. Mọi dòng một hàng (cao 36 px), không tràn, kể cả "Trợ lý tài chính AI" kèm nhãn "Sắp có"; sidebar rộng 218 px |

### Chưa kiểm trên trình duyệt

- **Các màn trong app sau khi đăng nhập** (thu chi, kế hoạch, tài sản…) chưa xem trực tiếp.
  - Lý do: cần API cục bộ có mailer console, mà API cổng 8788 thuộc phiên khác nên không đọc được mã đăng nhập.
  - Các chuỗi này đã qua typecheck, build và rà thủ công. Sidebar đã đo riêng.
- **Admin console, email HTML** chưa xem trên trình duyệt. Email đã qua test API.
- **Android** chưa chạy.

## 3. Đợt 2: áp quyết định mục A (01/12/2026)

Chạy lại sau khi sửa: `pnpm -r typecheck` qua; web 40/40; API 188 test, 185 qua, 0 lỗi, 3 bỏ qua (cần Postgres thật); `pnpm --dir apps/web build` qua (45 trang). Không test nào khẳng định `CONSENT_VERSION`, `LEGAL_VERSIONS` hay chữ "tất toán" nên không phải sửa test. Đợt này không mở lại trình duyệt; Android vẫn chưa build.
