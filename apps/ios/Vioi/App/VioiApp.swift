import SwiftUI

@main
struct VioiApp: App {
  @State private var model = AppModel()
  @Environment(\.scenePhase) private var scenePhase

  var body: some Scene {
    WindowGroup {
      RootView()
        .environment(model)
        .tint(Theme.primary)
        // app switcher snapshot never shows figures
        .overlay { if scenePhase != .active && model.phase == .ready { PrivacyCover() } }
        .task { await model.start() }
        .onChange(of: scenePhase) { _, p in
          if p == .background { model.didEnterBackground() }
          if p == .active { Task { await model.willEnterForeground() } }
        }
    }
  }
}

struct PrivacyCover: View {
  var body: some View {
    ZStack { Theme.bg.ignoresSafeArea(); Text("Vioi").font(.largeTitle.weight(.bold)).foregroundStyle(Theme.primary) }
  }
}

struct RootView: View {
  @Environment(AppModel.self) private var model
  var body: some View {
    switch model.phase {
    case .signedOut: SignInView()
    case .loading: ProgressView("Đang tải…").frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.bg)
    case .failed(let msg):
      ContentUnavailableView {
        Label("Chưa mở được sổ", systemImage: "wifi.exclamationmark")
      } description: { Text(msg) } actions: {
        Button("Thử lại") { Task { await model.start() } }.buttonStyle(.borderedProminent)
      }
    case .ready:
      if model.locked { LockView() } else { MainTabs() }
    }
  }
}

struct LockView: View {
  @Environment(AppModel.self) private var model
  var body: some View {
    VStack(spacing: 16) {
      Image(systemName: "lock").font(.system(size: 40)).foregroundStyle(Theme.primary)
      Text("Vioi đang khóa").font(.title2.weight(.semibold))
      Button("Mở bằng \(BiometricLock.label)") { Task { await model.unlock() } }.buttonStyle(.borderedProminent)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.bg)
    .task { await model.unlock() }
  }
}
