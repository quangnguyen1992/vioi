// Vioi Plus through StoreKit 2. Purchases carry appAccountToken = the signed-in Vioi user id, so the API links the
// subscription to this account only. Every verified transaction (purchase, renewal seen on device, restore) is
// sent to the API, which re-verifies Apple's signature; the transaction is finished once the API has answered,
// so one made offline is delivered again on the next launch. Nothing here decides the plan: the API does.
import Foundation
import Observation
import StoreKit

struct PlanInfo: Codable, Equatable {
  struct AI: Codable, Equatable { let used: Int; let limit: Int }
  let plan: String
  let expiresAt: String?
  let productId: String?
  let sandbox: Bool
  let ai: AI
  var isPlus: Bool { plan == "plus" }
  var expiry: Date? { expiresAt.flatMap { ISO8601DateFormatter.withFraction.date(from: $0) ?? ISO8601DateFormatter().date(from: $0) } }
}

extension ISO8601DateFormatter {
  static let withFraction: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
}

@MainActor @Observable
final class PlusStore {
  static let productIds = ["app.vioi.ios.plus.yearly", "app.vioi.ios.plus.monthly"]
  static let groupName = "Vioi Plus"

  var plan: PlanInfo?
  var message: String?
  private var listener: Task<Void, Never>?

  /// Starts delivering transactions that arrive outside a purchase (renewals, Ask to Buy, other devices).
  func listen(_ model: AppModel) {
    guard listener == nil, !model.demo else { return }
    listener = Task { [weak self, weak model] in
      for await v in Transaction.updates {
        guard let self, let model else { return }
        await self.deliver(v, model)
      }
    }
    Task { for await v in Transaction.unfinished { await deliver(v, model) } }
  }

  func stop() { listener?.cancel(); listener = nil; plan = nil }

  func refresh(_ model: AppModel) async {
    guard !model.demo else { plan = nil; return }
    if let p = try? await model.api.send("GET", "/v1/me/plan", as: PlanInfo.self) { plan = p }
  }

  /// StoreKit's appAccountToken for this account; nil (no purchase possible) when not signed in.
  func token(_ model: AppModel) -> UUID? { model.me.flatMap { UUID(uuidString: $0.user.id) } }

  func deliver(_ v: VerificationResult<Transaction>, _ model: AppModel) async {
    guard case .verified(let t) = v else { message = "Apple chưa xác minh được giao dịch này. Hãy thử lại sau."; return }
    guard Self.productIds.contains(t.productID) else { await t.finish(); return }
    // bought by another Vioi account on this device: leave it for that account (it is restorable there)
    if let owner = t.appAccountToken, owner != token(model) { return }
    struct Body: Encodable { let signedTransaction: String }
    do {
      plan = try await model.api.send("POST", "/v1/billing/apple/transactions", body: Body(signedTransaction: v.jwsRepresentation), as: PlanInfo.self)
      message = nil
      await t.finish()
    } catch let e as APIError where e.status == 0 || e.status >= 500 || e.status == 429 || e.status == 401 || e.status == 503 {
      message = "Chưa kết nối được Vioi. Gói của bạn vẫn còn, Vioi sẽ cập nhật khi có mạng."   // not finished: delivered again later
    } catch let e as APIError {
      // only a definitive refusal finishes the transaction; Apple keeps it restorable either way
      message = switch e.code {
        case "linked_to_other_account": "Gói này đang gắn với một tài khoản Vioi khác. Hãy đăng nhập tài khoản đó, hoặc liên hệ hỗ trợ tại vioi.app/support."
        case "wrong_account": "Gói này được mua cho một tài khoản Vioi khác. Hãy đăng nhập tài khoản đó."
        default: "Vioi chưa ghi nhận được gói này. Hãy thử lại sau."
      }
      await t.finish()
    } catch { message = "Vioi chưa ghi nhận được gói này. Hãy thử lại sau." }
  }

  /// "Khôi phục giao dịch": asks Apple for the current entitlements and sends each to the API.
  func restore(_ model: AppModel) async {
    try? await AppStore.sync()
    for await v in Transaction.currentEntitlements { await deliver(v, model) }
    await refresh(model)
  }
}
