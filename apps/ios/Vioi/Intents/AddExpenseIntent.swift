// "Thêm khoản chi" for Siri, Shortcuts and the Action button. It needs an unlocked device, files the
// expense against the last wallet and category used in the app, and goes through the outbox, so it works
// offline and a retried run can never post twice (the key is minted once per run, before anything else).
import AppIntents
import Foundation

struct AddExpenseIntent: AppIntent {
  static let title: LocalizedStringResource = "Thêm khoản chi"
  static let description = IntentDescription("Ghi nhanh một khoản chi vào Vioi.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication

  @Parameter(title: "Số tiền", description: "Ví dụ 45k hoặc 1,5tr")
  var amount: String

  @Parameter(title: "Ghi chú")
  var note: String?

  static var parameterSummary: some ParameterSummary { Summary("Chi \(\.$amount)") { \.$note } }

  enum Failure: Error, CustomLocalizedStringResourceConvertible {
    case signedOut, noDefaults, badAmount
    var localizedStringResource: LocalizedStringResource {
      switch self {
      case .signedOut: "Bạn mở Vioi và đăng nhập trước nhé."
      case .noDefaults: "Bạn ghi một khoản chi trong Vioi trước, để Vioi biết dùng ví và danh mục nào."
      case .badAmount: "Số tiền chưa hợp lệ. Ví dụ: 45k hoặc 1,5tr."
      }
    }
  }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    guard Keychain.get() != nil else { throw Failure.signedOut }
    guard let d = QuickAddDefaults.load() else { throw Failure.noDefaults }
    guard let n = Money.parse(amount) else { throw Failure.badAmount }
    let memo = note?.trimmingCharacters(in: .whitespacesAndNewlines)
    let body = TransactionBody(kind: "expense", amount: n, accountId: d.accountId, otherAccountId: d.categoryId,
                               occurredOn: Money.isoDay(), memo: memo?.isEmpty == false ? memo : nil, idempotencyKey: UUID().uuidString)
    // queue first (durable), then try to send; the app flushes anything left on next launch
    try await Outbox.shared.enqueue(householdId: d.householdId, body: body)
    let api = APIClient(base: APIClient.configuredBase)
    let outcome = await Outbox.shared.flush { item in try await api.raw("POST", "/v1/households/\(item.householdId)/transactions", body: item.body) }
    let sent = outcome == .done
    return .result(dialog: sent ? "Đã ghi \(Money.vnd(n))." : "Đã lưu \(Money.vnd(n)), Vioi sẽ gửi khi có mạng.")
  }
}

struct VioiShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: AddExpenseIntent(), phrases: ["Thêm khoản chi vào \(.applicationName)", "Ghi chi tiêu với \(.applicationName)"],
                shortTitle: "Thêm khoản chi", systemImageName: "wallet.bifold")
  }
}
