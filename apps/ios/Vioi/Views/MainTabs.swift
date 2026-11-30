// Five tabs, matching apps/web/lib/features.ts MOBILE_TABS: Tổng quan · Thu chi · Chia tiền · Kế hoạch · Tài sản.
// Books, members, privacy and sign-out open from the profile button.
import SwiftUI

struct MainTabs: View {
  @Environment(AppModel.self) private var model
  var body: some View {
    TabView {
      Tab("Tổng quan", systemImage: "square.grid.2x2") { Screen(title: "Tổng quan") { OverviewView() } }
      Tab("Thu chi", systemImage: "wallet.bifold") { Screen(title: "Thu chi") { MoneyView() } }
      Tab("Chia tiền", systemImage: "person.2") { Screen(title: "Chia tiền") { TogetherView() } }
      Tab("Kế hoạch", systemImage: "target") { Screen(title: "Kế hoạch") { PlanView() } }
      Tab("Tài sản", systemImage: "square.stack.3d.up") { Screen(title: "Tài sản") { AssetsView() } }
    }
  }
}

/// Navigation shell shared by every tab: title, profile button, sync note.
struct Screen<Content: View>: View {
  @Environment(AppModel.self) private var model
  let title: String
  @ViewBuilder var content: Content
  @State private var profile = false
  var body: some View {
    NavigationStack {
      content
        .safeAreaInset(edge: .top) {
          if model.demo {
            Button { profile = true } label: {
              Label("Đang xem thử với số liệu mẫu", systemImage: "eye").font(.footnote.weight(.medium)).foregroundStyle(Theme.primary)
                .padding(.horizontal, 12).padding(.vertical, 6).background(Theme.accent.opacity(0.35), in: Capsule())
                .frame(maxWidth: .infinity).padding(.bottom, 4)
            }.buttonStyle(.plain)
          } else if let note = model.syncNote {
            Text(note).font(.footnote).foregroundStyle(Theme.textMuted).frame(maxWidth: .infinity).padding(8).background(Theme.accent.opacity(0.6))
          }
        }
        .scrollContentBackground(.hidden).background(Theme.bg)
        .navigationTitle(title)
        .toolbar {
          ToolbarItem(placement: .topBarTrailing) {
            Button { profile = true } label: { Image(systemName: "person.crop.circle") }.accessibilityLabel("Tài khoản và sổ")
          }
        }
        .sheet(isPresented: $profile) { ProfileSheet() }
    }
  }
}

struct ProfileSheet: View {
  @Environment(AppModel.self) private var model
  @Environment(\.dismiss) private var dismiss
  @State private var confirmSignOut = false
  var body: some View {
    @Bindable var model = model
    NavigationStack {
      Form {
        if let me = model.me, me.households.count > 1 {
          Section("Đang xem sổ") {
            Picker("Sổ", selection: Binding(get: { model.household?.id ?? "" }, set: { model.householdId = $0; model.revision += 1 })) {
              ForEach(me.households) { h in Text(h.name).tag(h.id) }
            }.pickerStyle(.inline).labelsHidden()
          }
        }
        Section("Riêng tư") {
          Toggle("Ẩn số tiền", isOn: $model.hideAmounts)
          if BiometricLock.available { Toggle("Khoá bằng \(BiometricLock.label)", isOn: $model.lockEnabled) }
        }
        Section {
          if model.demo { Button("Thoát chế độ xem thử") { Task { await model.signOut() } } }
          else { Button("Đăng xuất", role: .destructive) { confirmSignOut = true } }
        } footer: {
          if model.demo { Text("Số liệu mẫu chỉ nằm trên máy này và mất khi thoát. Đăng nhập bằng email để có sổ thật.") }
          else if !model.pending.isEmpty { Text("Còn \(model.pending.count) giao dịch chưa gửi. Đăng xuất sẽ xoá chúng khỏi máy.") }
        }
      }
      .navigationTitle(model.me?.user.displayName ?? "Tài khoản")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Xong") { dismiss() } } }
      .confirmationDialog("Đăng xuất khỏi Vioi trên máy này?", isPresented: $confirmSignOut, titleVisibility: .visible) {
        Button("Đăng xuất", role: .destructive) { Task { await model.signOut() } }
      }
    }
  }
}
