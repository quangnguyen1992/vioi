import SwiftUI

/// Loads a value for the current book and reloads when the book or the data revision changes.
struct Loaded<T, Content: View>: View {
  @Environment(AppModel.self) private var model
  let fetch: (AppModel) async throws -> T
  /// anything else the request depends on (the month on screen, say); a change reloads
  let key: String
  @ViewBuilder var content: (T) -> Content

  init(path: @escaping (AppModel) -> String, key: String = "", @ViewBuilder content: @escaping (T) -> Content) where T: Decodable {
    self.fetch = { m in try await m.api.send("GET", path(m)) }; self.key = key; self.content = content
  }
  /// for screens that need several requests to render one consistent value
  init(key: String = "", fetch: @escaping (AppModel) async throws -> T, @ViewBuilder content: @escaping (T) -> Content) {
    self.fetch = fetch; self.key = key; self.content = content
  }
  @State private var value: T?
  @State private var error: String?

  var body: some View {
    Group {
      if let value { content(value) }
      else if let error {
        ContentUnavailableView { Label("Chưa tải được", systemImage: "exclamationmark.triangle") } description: { Text(error) }
          actions: { Button("Thử lại") { Task { await load() } } }
      } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
    }
    .task(id: "\(model.household?.id ?? "")#\(model.revision)#\(key)") { await load() }
    .refreshable { await model.sync(); await load() }
  }

  private func load() async {
    do { value = try await fetch(model); error = nil }
    catch { if value == nil { self.error = (error as? LocalizedError)?.errorDescription ?? "Vioi đang gặp sự cố. Hãy thử lại sau ít phút." } }
  }
}

struct MoneyRow: View {
  let label: String; let value: String; var tone: Color = Theme.text
  /// category name whose icon leads the row, when the row is about a category
  var icon: String? = nil; var income = false
  var body: some View {
    HStack(spacing: 12) {
      if let icon { CategoryBadge(name: icon, income: income) }
      Text(label).foregroundStyle(icon == nil ? Theme.textMuted : Theme.text); Spacer(); Text(value).monospacedDigit().foregroundStyle(tone)
    }
  }
}

struct Meter: View {
  let fraction: Double; var over = false
  var body: some View {
    GeometryReader { g in
      ZStack(alignment: .leading) {
        Capsule().fill(Theme.border)
        Capsule().fill(over ? Theme.negative : Theme.primary).frame(width: g.size.width * min(1, max(0, fraction)))
      }
    }.frame(height: 8).accessibilityHidden(true)
  }
}
