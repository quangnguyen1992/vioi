// Offline outbox: transactions written without a connection wait here and are sent later. Each carries
// an idempotency key minted at creation, so a retry after a lost response can never post twice (the API
// replays the original entry with 200). The file is written with complete data protection: unreadable
// while the device is locked, excluded from backups.
//
// Threats handled: duplicate posts on retry (idempotency key), poison items blocking the queue (a
// permanent 4xx marks the item failed and the queue moves on), data at rest (file protection), token loss
// (401 stops the flush without dropping anything).
import Foundation

struct PendingTransaction: Codable, Identifiable, Equatable {
  let id: String
  let householdId: String
  let body: TransactionBody
  let createdAt: Date
  var attempts: Int = 0
  var failure: String? = nil           // set when the server refused it for good; the user decides
}

enum FlushOutcome: Equatable { case done, offline, unauthenticated, retryLater }

actor Outbox {
  static let shared = Outbox()
  private let url: URL
  private(set) var items: [PendingTransaction] = []

  init(url: URL = Outbox.defaultURL) {
    self.url = url
    if let d = try? Data(contentsOf: url), let v = try? JSONDecoder().decode([PendingTransaction].self, from: d) { items = v }
  }

  static var defaultURL: URL {
    let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir.appendingPathComponent("outbox.json")
  }

  func all() -> [PendingTransaction] { items }
  var pendingCount: Int { items.filter { $0.failure == nil }.count }

  @discardableResult
  func enqueue(householdId: String, body: TransactionBody) throws -> PendingTransaction {
    let p = PendingTransaction(id: UUID().uuidString, householdId: householdId, body: body, createdAt: Date())
    items.append(p)
    try persist()
    return p
  }

  func discard(id: String) throws { items.removeAll { $0.id == id }; try persist() }
  /// Signing out removes everything queued: it belongs to that session's user.
  func clear() throws { items = []; try persist() }

  /// Sends queued items oldest first. Stops at the first offline/auth/transient error so order is kept.
  func flush(send: (PendingTransaction) async throws -> Void) async -> FlushOutcome {
    var i = 0
    defer { try? persist() }
    while i < items.count {
      if items[i].failure != nil { i += 1; continue }
      do {
        try await send(items[i])
        items.remove(at: i)
      } catch let e as APIError {
        if e.isOffline { return .offline }
        if e.status == 401 { return .unauthenticated }
        if e.isPermanent { items[i].failure = e.errorDescription; i += 1; continue }
        items[i].attempts += 1
        return .retryLater
      } catch {
        items[i].attempts += 1
        return .retryLater
      }
    }
    return .done
  }

  private func persist() throws {
    let data = try JSONEncoder().encode(items)
    try data.write(to: url, options: [.atomic, .completeFileProtection])
    var u = url
    var rv = URLResourceValues(); rv.isExcludedFromBackup = true
    try? u.setResourceValues(rv)
  }
}
