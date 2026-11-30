import Foundation
import Testing
@testable import Vioi

struct OutboxTests {
  private func tmp() -> URL { FileManager.default.temporaryDirectory.appendingPathComponent("outbox-\(UUID().uuidString).json") }
  private func body(_ key: String, _ amount: Int = 45_000) -> TransactionBody {
    TransactionBody(kind: "expense", amount: amount, accountId: "a", otherAccountId: "c", occurredOn: "2026-11-30", memo: nil, idempotencyKey: key)
  }

  @Test func sendsInOrderAndEmpties() async throws {
    let box = Outbox(url: tmp())
    try await box.enqueue(householdId: "h", body: body("k-00000001"))
    try await box.enqueue(householdId: "h", body: body("k-00000002"))
    var sent: [String] = []
    let r = await box.flush { sent.append($0.body.idempotencyKey) }
    #expect(r == .done); #expect(sent == ["k-00000001", "k-00000002"]); #expect(await box.all().isEmpty)
  }

  @Test func offlineKeepsEverythingAndPersists() async throws {
    let url = tmp()
    let box = Outbox(url: url)
    try await box.enqueue(householdId: "h", body: body("k-00000001"))
    let r = await box.flush { _ in throw APIError(status: 0, code: "offline") }
    #expect(r == .offline)
    let reloaded = Outbox(url: url)
    #expect(await reloaded.all().map(\.body.idempotencyKey) == ["k-00000001"])
  }

  @Test func permanentErrorMarksFailedAndContinues() async throws {
    let box = Outbox(url: tmp())
    try await box.enqueue(householdId: "h", body: body("k-bad00001"))
    try await box.enqueue(householdId: "h", body: body("k-good0001"))
    let r = await box.flush { if $0.body.idempotencyKey == "k-bad00001" { throw APIError(status: 422, code: "invalid_account") } }
    #expect(r == .done)
    let left = await box.all()
    #expect(left.count == 1); #expect(left[0].failure != nil)
  }

  @Test func transientStopsAndCountsAttempt() async throws {
    let box = Outbox(url: tmp())
    try await box.enqueue(householdId: "h", body: body("k-00000001"))
    try await box.enqueue(householdId: "h", body: body("k-00000002"))
    var calls = 0
    let r = await box.flush { _ in calls += 1; throw APIError(status: 503, code: "error") }
    #expect(r == .retryLater); #expect(calls == 1); #expect(await box.all()[0].attempts == 1)
  }

  @Test func unauthorizedStopsWithoutDropping() async throws {
    let box = Outbox(url: tmp())
    try await box.enqueue(householdId: "h", body: body("k-00000001"))
    let r = await box.flush { _ in throw APIError(status: 401, code: "unauthenticated") }
    #expect(r == .unauthenticated); #expect(await box.all().count == 1)
  }

  @Test func retryKeepsTheSameKey() async throws {
    let box = Outbox(url: tmp())
    try await box.enqueue(householdId: "h", body: body("k-00000001"))
    var keys: [String] = []
    _ = await box.flush { keys.append($0.body.idempotencyKey); throw APIError(status: 0, code: "offline") }
    _ = await box.flush { keys.append($0.body.idempotencyKey) }
    #expect(keys == ["k-00000001", "k-00000001"])
  }
}
