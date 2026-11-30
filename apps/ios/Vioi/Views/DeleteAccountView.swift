// In-app account deletion (App Review 5.1.1(v)); same API and rules as the web settings page: the person types
// their sign-in email, the session must be under 30 minutes old, and a sole owner of a shared book transfers it first.
import SwiftUI

struct DeleteAccountView: View {
  @Environment(AppModel.self) private var model
  @State private var email = ""
  @State private var busy = false
  @State private var error: String?
  @State private var confirm = false

  var body: some View {
    Form {
      Section {
        Text("Sẽ bị xoá: email, tên hiển thị, phiên đăng nhập, các lựa chọn đồng ý, và mọi sổ chỉ có mình bạn cùng toàn bộ giao dịch, ngân sách, tài sản, khoản vay trong đó. Trong sổ chung, các mục chỉ mình bạn xem bị xoá.")
        Text("Được giữ lại: trong sổ chung còn người khác, các giao dịch chung vẫn ở lại để sổ của họ không sai lệch, nhưng không còn gắn với email hay tên của bạn.")
      }
      Section {
        Text("Gói Vioi Plus không tự huỷ khi xoá tài khoản. Hãy huỷ trong Cài đặt > Apple ID > Đăng ký nếu bạn đang dùng Plus.")
        Text("Muốn giữ một bản sao số liệu? Tải dữ liệu của bạn tại vioi.app/app/cai-dat trước khi xoá.")
      }
      Section {
        TextField("Email đăng nhập của bạn", text: $email)
          .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
        Button("Xoá tài khoản vĩnh viễn", role: .destructive) { confirm = true }
          .disabled(busy || email.trimmingCharacters(in: .whitespaces).isEmpty)
      } header: { Text("Xác nhận") } footer: {
        if let error { Text(error).foregroundStyle(.red) } else { Text("Để an toàn, bạn cần vừa đăng nhập trong vòng 30 phút gần đây.") }
      }
    }
    .navigationTitle("Xoá tài khoản")
    .confirmationDialog("Xoá vĩnh viễn tài khoản Vioi này?", isPresented: $confirm, titleVisibility: .visible) {
      Button("Xoá vĩnh viễn", role: .destructive) { Task { await delete() } }
    } message: { Text("Không hoàn tác được.") }
  }

  private func delete() async {
    struct Body: Encodable { let confirmEmail: String }
    busy = true; error = nil; defer { busy = false }
    do {
      _ = try await model.api.raw("POST", "/v1/me/delete", body: Body(confirmEmail: email.trimmingCharacters(in: .whitespaces)))
      await model.signOut()   // the session is already gone server-side; this clears the device
    } catch {
      self.error = (error as? LocalizedError)?.errorDescription ?? "Chưa xoá được. Bạn thử lại sau nhé."
    }
  }
}
