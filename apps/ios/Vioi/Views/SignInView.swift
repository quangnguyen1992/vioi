import SwiftUI

struct SignInView: View {
  @Environment(AppModel.self) private var model
  @State private var email = ""
  @State private var code = ""
  @State private var challengeId: String?
  @State private var busy = false
  @State private var error: String?

  var body: some View {
    NavigationStack {
      Form {
        Section {
          VStack(alignment: .leading, spacing: 6) {
            Text("Vioi").font(.largeTitle.weight(.bold)).foregroundStyle(Theme.primary)
            Text("Hiểu tiền, vui sống.").foregroundStyle(Theme.textMuted)
          }.listRowBackground(Color.clear)
        }
        if challengeId == nil {
          Section {
            TextField("Email", text: $email).textContentType(.emailAddress).keyboardType(.emailAddress)
              .textInputAutocapitalization(.never).autocorrectionDisabled()
              .submitLabel(.send).onSubmit { if email.contains("@") { Task { await send() } } }
          } footer: { Text("Vioi gửi mã 6 số vào email của bạn. Không cần mật khẩu.") }
          Section {
            PrimaryButton(title: "Gửi mã", busy: busy) { Task { await send() } }.disabled(busy || !email.contains("@"))
              .listRowSeparator(.hidden)
            Button("Xem thử không cần tài khoản") { Task { await model.startDemo() } }
              .frame(maxWidth: .infinity).padding(.top, 12).foregroundStyle(Theme.primary).disabled(busy)
              .listRowSeparator(.hidden)
          } footer: { Text("Chế độ xem thử dùng số liệu mẫu ngay trên máy, không gửi gì lên máy chủ.").padding(.top, 8) }
            .listRowBackground(Color.clear).listRowInsets(EdgeInsets())
        } else {
          Section {
            TextField("Mã 6 số", text: $code).textContentType(.oneTimeCode).keyboardType(.numberPad)
          } footer: { Text("Đã gửi mã tới \(email).") }
          Section {
            PrimaryButton(title: "Đăng nhập", busy: busy) { Task { await verify() } }.disabled(busy || code.count != 6)
            Button("Dùng email khác") { challengeId = nil; code = ""; error = nil }
              .frame(maxWidth: .infinity).padding(.top, 12).foregroundStyle(Theme.primary)
          }.listRowBackground(Color.clear).listRowInsets(EdgeInsets())
        }
        if let error { Section { Text(error).foregroundStyle(Theme.negative) } }
      }
      .scrollContentBackground(.hidden).background(Theme.bg)
    }
  }

  private func send() async {
    busy = true; error = nil; defer { busy = false }
    do { challengeId = try await model.requestCode(email: email.trimmingCharacters(in: .whitespaces)) }
    catch { self.error = (error as? LocalizedError)?.errorDescription }
  }
  private func verify() async {
    guard let challengeId else { return }
    busy = true; error = nil; defer { busy = false }
    do { try await model.verify(challengeId: challengeId, email: email.trimmingCharacters(in: .whitespaces), code: code) }
    catch { self.error = (error as? LocalizedError)?.errorDescription }
  }
}

/// The brand's primary action: a full-width filled pill (BRAND.md: pill buttons), dimmed when disabled.
struct PrimaryButton: View {
  let title: String
  var busy = false
  let action: () -> Void
  @Environment(\.isEnabled) private var enabled

  var body: some View {
    Button(action: action) {
      ZStack {
        Text(title).font(.body.weight(.semibold)).opacity(busy ? 0 : 1)
        if busy { ProgressView().tint(Theme.onPrimary) }
      }
      .frame(maxWidth: .infinity, minHeight: 50)
      .foregroundStyle(Theme.onPrimary)
      .background(Theme.primary.opacity(enabled ? 1 : 0.4), in: Capsule())
    }
    .buttonStyle(.plain)
  }
}
