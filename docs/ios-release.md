# Phát hành iOS

Vioi dùng chung tài khoản Apple Developer và cách ký app **y hệt Nominute** và các app Clever Academy: team **CLEVER ACADEMY JOINT STOCK COMPANY**, Team ID `VPM3U5P9HY`, chứng chỉ Apple Distribution `L4Y826ACAJ` trong keychain `vietdemy-build` trên MacBook (chỉ mở khoá trong lúc build). Pháp nhân phát triển: Clever Academy (Công ty Cổ phần Học thuật Thông minh), thành viên VNIS Group.

Mã nguồn: `apps/ios` (SwiftUI, iOS 18 trở lên, bundle ID `app.vioi.ios`). Màu, khoảng cách và chữ lấy từ `brand/dist/Tokens.swift` (sinh từ `brand/tokens.json`).

## Trạng thái (30/11/2026)

- Đã có: khung ứng dụng (màn hình chào theo brand, tiếng Việt và tiếng Anh), biểu tượng 1024 px, `project.yml`, fastlane (`Fastfile`, `Appfile`), nội dung App Store vi/en-US trong `fastlane/metadata`.
- Đã kiểm chứng: `xcodegen generate` và `xcodebuild test` trên simulator iPhone 17 (Xcode 27.2): build thành công, 2/2 bài test qua. Chạy thử trên simulator, màn hình chào hiển thị đúng màu và font của brand.
- Đã làm (30/11/2026, chủ dự án đồng ý): bundle ID `app.vioi.ios` đã đăng ký (bước 1), app "Vioi: Thu chi & Tài sản" đã có trên App Store Connect, Apple ID `6840869820`, SKU `vioi-ios`, Full Access (bước 2).
- Nhóm TestFlight nội bộ `Vioi thử nội bộ` đã tạo, tự phân phối mọi build (bước 3).
- Hồ sơ ký `Vioi App Store` đã tạo. Bản TestFlight đầu tiên 1.0.0 (263340645) đã xử lý xong ngày 30/11/2026.
- **Chưa làm:** chưa có tester trong nhóm. Bản này chưa đăng nhập được vì `api.vioi.app` chưa chạy. Chưa có khoá APNs.
- Ứng dụng chưa có tính năng thật: đăng nhập, sổ thu chi và chế độ xem thử thuộc các mốc M1-M4 (`docs/V1-PLAN.md`). **Không gửi Apple duyệt** cho tới khi chế độ "Xem thử không cần tài khoản" mà `fastlane/metadata/review_information/notes.txt` mô tả đã có trong app.

## Làm một lần (chủ dự án)

1. **Đăng ký bundle ID**: developer.apple.com → Certificates, IDs & Profiles → Identifiers → **+** → App IDs → App → Description `Vioi`, Bundle ID (Explicit) `app.vioi.ios`. Chưa cần bật capability nào.
2. **Tạo app trong App Store Connect**: appstoreconnect.apple.com → Apps → **+** → New App
   - Platform: iOS
   - Name: `Vioi: Thu chi & Tài sản`
   - Primary language: Vietnamese
   - Bundle ID: `app.vioi.ios`
   - SKU: `vioi-ios`
   - User Access: Full Access
3. **Nhóm TestFlight**: TestFlight → Internal Testing → **+** → tên `Vioi thử nội bộ`, bật tự động phân phối build.
4. **Email liên hệ duyệt** `hello@vioi.app` phải nhận được thư trước khi gửi duyệt (blocker B5: Google Workspace cho vioi.app chưa cài).

Sau bước 1, lệnh `fastlane ios beta` đầu tiên tự tạo hồ sơ ký `Vioi App Store` gắn với chứng chỉ `L4Y826ACAJ`.

## Ra bản TestFlight: một lệnh

Trên MacBook, trong `apps/ios`:

```bash
LC_ALL=en_US.UTF-8 fastlane ios beta ghi_chu:"Có gì mới để thử"
```

Giống Nominute: đọc khoá API App Store Connect từ `~/.appstoreconnect/vietdemy-api.env`, sinh `Vioi.xcodeproj`, tải hồ sơ ký, mở khoá keychain `vietdemy-build` bằng mật khẩu trong `~/.appstoreconnect/dist/secrets.env`, build Release, xuất `build/Vioi.ipa`, khoá keychain lại, rồi tải lên TestFlight cho nhóm **Vioi thử nội bộ**. Số build là dấu thời gian UTC nên luôn tăng. Số phiên bản (`MARKETING_VERSION`) sửa trong `project.yml`.

Bí mật không nằm trong repo: các file `.env` và `.p8` chỉ có trên MacBook, `.gitignore` đã chặn.

## Các lệnh khác

| Việc | Lệnh (trong `apps/ios`) |
|---|---|
| Ra bản TestFlight | `fastlane ios beta ghi_chu:"..."` |
| Chỉ build `.ipa`, không tải lên | `fastlane ios build_ipa` |
| Chạy test trên simulator | `fastlane ios test` |
| Sửa tên, phụ đề, từ khoá, mô tả | sửa `fastlane/metadata/**` rồi `fastlane ios metadata` |
| Thay ảnh chụp màn hình | đặt ảnh vào `fastlane/screenshots/<vi|en-US>/` rồi `fastlane ios screenshots_upload` |
| Gửi Apple duyệt | `fastlane ios release` (cần chủ dự án duyệt riêng, gate G10) |

Chạy mọi lệnh với `LC_ALL=en_US.UTF-8`, dùng fastlane của Homebrew như Nominute.

## Nội dung App Store (`fastlane/metadata`)

| Mục | Tiếng Việt | English |
|---|---|---|
| Tên | Vioi: Thu chi & Tài sản | Vioi: Money & Net Worth |
| Phụ đề | Hiểu tiền, vui sống. | Know your money, enjoy life |
| Danh mục | Finance (chính), Lifestyle (phụ) | |
| Bản quyền | 2026 Clever Academy Joint Stock Company | |
| URL | vioi.app, vioi.app/privacy, vioi.app/support | |

Mô tả không hứa tính năng chưa có trong bản gửi duyệt. Phải sửa lại trước lần gửi đầu tiên nếu bản 1.0 thiếu tính năng nào trong mô tả. Trang `/privacy` và `/support` trên vioi.app phải có trước khi gửi duyệt (hiện chưa có).

## Nếu lỗi

- "Signing keychain not found" / "Could not unlock the signing keychain": xem `docs/ios-release.md` của Nominute, dùng chung keychain.
- "No profile for app.vioi.ios": chưa đăng ký bundle ID (bước 1 ở trên).
- Lỗi 90474 (orientation / iPad multitasking): build đang khai báo hỗ trợ iPad. `TARGETED_DEVICE_FAMILY: "1"` phải đặt trong `settings` của từng target, vì preset iOS của xcodegen ghi đè giá trị ở cấp project.
- Chứng chỉ `L4Y826ACAJ` hết hạn 23/11/2027. Khi gia hạn, đổi `DIST_CERT_ID` trong `fastlane/Fastfile` của cả Vioi và Nominute.

## Mở bằng Xcode

```bash
cd apps/ios && xcodegen generate && open Vioi.xcodeproj
```
