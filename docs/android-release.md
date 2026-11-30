# Phát hành Android lên Google Play

Ứng dụng nằm trong `apps/android` (Kotlin, Jetpack Compose, minSdk 26, targetSdk 36, mã ứng dụng `app.vioi.android`). Cấu trúc, bộ công cụ và cách ký **y hệt Nominute**: Gradle 8.11.1, AGP 8.7.3, Kotlin 2.1.0, Play App Signing với khoá tải lên nằm ngoài kho mã. Tài khoản Play Console: tài khoản tổ chức của Clever Academy (đang phát hành Vietdemy và Nominute). Màu lấy từ `brand/dist/VioiTokens.kt`.

## Trạng thái (30/11/2026)

- Đã có: khung ứng dụng (màn hình chào theo brand, splash, biểu tượng thích ứng, tiếng Việt mặc định và tiếng Anh), không xin quyền nào, chặn sao lưu Android cho mọi dữ liệu, nội dung cửa hàng vi-VN/en-US trong `fastlane/metadata/android`.
- Đã kiểm chứng: `./gradlew :app:testDebugUnitTest :app:assembleDebug` (JDK 17): 3/3 bài test qua, tạo được `app-debug.apk`.
- **Chưa làm (cần chủ dự án đồng ý):** tạo khoá tải lên, tạo ứng dụng trên Play Console, tài khoản dịch vụ cho fastlane. Chưa có ảnh biểu tượng 512 px, ảnh nổi bật và ảnh màn hình.

## 1. Chuẩn bị máy build

- JDK 17: `export JAVA_HOME=$(brew --prefix openjdk@17)/libexec/openjdk.jdk/Contents/Home`
- Android SDK: `apps/android/local.properties` (không đưa vào git) ghi `sdk.dir=$HOME/Library/Android/sdk`.

## 2. Khoá tải lên (chủ dự án duyệt trước khi tạo)

Tạo giống Nominute, ngoài kho mã:

```bash
mkdir -p ~/.vioi-android && chmod 700 ~/.vioi-android
keytool -genkeypair -v -storetype PKCS12 -keystore ~/.vioi-android/upload-keystore.jks -alias vioi-upload -keyalg RSA -keysize 4096 -validity 10000
```

Sau đó chép `apps/android/keystore.properties.example` thành `~/.vioi-android/keystore.properties` (quyền 600) và điền mật khẩu. `app/build.gradle.kts` tìm tệp này theo thứ tự: biến `VIOI_KEYSTORE_PROPERTIES`, `apps/android/keystore.properties`, `~/.vioi-android/keystore.properties`. Sao lưu cả hai tệp vào trình quản lý mật khẩu của công ty. Không bao giờ đưa `.jks` hay mật khẩu vào git (`.gitignore` đã chặn).

## 3. Build

```bash
cd apps/android
./gradlew :app:testDebugUnitTest
./gradlew :app:assembleDebug
./gradlew :app:bundleRelease      # cần khoá tải lên; ra app/build/outputs/bundle/release/app-release.aab
```

Mỗi lần phát hành: tăng `versionCode`, đổi `versionName`, thêm `fastlane/metadata/android/<ngôn ngữ>/changelogs/<versionCode>.txt`.

## 4. Tạo ứng dụng và kênh kiểm thử nội bộ (chủ dự án)

1. Play Console (tài khoản Clever Academy) → Create app: tên `Vioi: Thu chi & Tài sản`, ngôn ngữ mặc định Tiếng Việt, App, Free.
2. Testing → Internal testing → Create new release → bật Play App Signing → tải `app-release.aab` → Start rollout.
3. Tải lên bằng fastlane, khi đã có tài khoản dịch vụ (cùng cách Nominute, cấp quyền **Release apps to testing tracks** cho riêng app Vioi):

```bash
cd apps/android
fastlane supply --aab app/build/outputs/bundle/release/app-release.aab --track internal \
  --package_name app.vioi.android --json_key ~/.vioi-android/play-service-account.json \
  --metadata_path fastlane/metadata/android
```

## 5. App content: những điểm khác Nominute

- **Category**: Finance. **Ads**: No. **Target audience**: 18 tuổi trở lên.
- **Financial features** (bắt buộc với app tài chính): Vioi là công cụ quản lý tiền cá nhân (ghi thu chi, ngân sách, theo dõi tài sản, tính thử khoản vay). Vioi **không** cho vay, không giữ tiền, không chuyển tiền, không môi giới chứng khoán hay tiền mã hoá. VietQR chỉ hiển thị mã để người dùng tự chuyển khoản trong ứng dụng ngân hàng của họ.
- **Data safety**: khung hiện tại không thu thập và không gửi dữ liệu nào. Phải điền lại bảng này khi có đăng nhập và đồng bộ (M1-M4), căn cứ vào dữ liệu ứng dụng thực sự gửi lên máy chủ và chính sách quyền riêng tư tại vioi.app/privacy (trang này chưa có).
- **App access**: hướng dẫn người duyệt dùng chế độ "Xem thử không cần tài khoản" (chưa có trong app, thuộc M4).
- **Bản quyền**: 2026 Clever Academy Joint Stock Company. Liên hệ: hello@vioi.app (blocker B5).

## 6. Việc còn lại trước khi phát hành

1. Chủ dự án duyệt việc tạo khoá tải lên (mục 2) và tạo app trên Play Console (mục 4).
2. Ảnh cửa hàng: biểu tượng 512 px (có sẵn `brand/png/app-icon-512.png`), ảnh nổi bật 1024×500, ảnh màn hình chụp từ chế độ xem thử.
3. Trang vioi.app/privacy và vioi.app/support, email hello@vioi.app hoạt động.
4. Bảng Data safety và Financial features theo tính năng thật của bản 1.0.
5. Phát hành công khai cần chủ dự án duyệt riêng (gate G10).
