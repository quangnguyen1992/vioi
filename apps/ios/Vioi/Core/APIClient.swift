// Thin client for the Vioi REST API (contracts in apps/api). Mobile authenticates with a bearer token
// (no cookies, so no CSRF header). Errors map to the same short, polite Vietnamese messages as the web.
import Foundation

struct APIError: Error, LocalizedError, Equatable {
  let status: Int, code: String
  var errorDescription: String? { APIError.message(code: code, status: status) }
  /// 0 = no response (offline, DNS, TLS): the caller may queue and retry.
  var isOffline: Bool { status == 0 }
  /// 4xx other than 408/429 will fail the same way again; retrying is pointless.
  var isPermanent: Bool { (400..<500).contains(status) && status != 408 && status != 429 }

  static func message(code: String, status: Int) -> String {
    switch code {
    case "invalid_code": return "Mã chưa đúng hoặc đã hết hạn. Hãy kiểm tra lại mã hoặc gửi mã mới."
    case "invalid_account": return "Ví hoặc danh mục đã chọn chưa phù hợp với giao dịch này. Hãy chọn lại."
    case "invalid_reference": return "Không tìm thấy mục đã chọn trong sổ này. Hãy tải lại màn hình và thử lại."
    case "forbidden": return "Bạn chưa có quyền thực hiện thao tác này trong sổ này."
    case "idempotency_mismatch": return "Giao dịch này đã được gửi trước đó với nội dung khác. Hãy đóng màn hình này rồi ghi lại."
    case "not_found": return "Không tìm thấy mục này. Hãy tải lại và thử lại."
    case "reauth_required": return "Để bảo vệ tài khoản, bạn cần đăng nhập lại trước khi xóa. Hãy đăng xuất, đăng nhập lại rồi thử lại."
    case "transfer_required": return "Bạn đang là chủ sổ duy nhất của một sổ chung còn thành viên khác. Hãy chuyển quyền chủ sổ cho người khác rồi thử lại."
    case "email_mismatch": return "Email bạn nhập chưa khớp với email đăng nhập của tài khoản."
    default: break
    }
    switch status {
    case 0: return "Chưa kết nối được Vioi. Hãy kiểm tra mạng và thử lại."
    case 401: return "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại."
    case 429: return "Bạn thao tác hơi nhanh. Hãy đợi một chút rồi thử lại."
    case 500...: return "Vioi đang gặp sự cố. Hãy thử lại sau ít phút."
    default: return "Thông tin chưa hợp lệ. Hãy kiểm tra lại rồi thử lại."
    }
  }
}

final class APIClient: @unchecked Sendable {
  let base: URL
  private let session: URLSession
  var token: () -> String?

  init(base: URL, session: URLSession = APIClient.defaultSession, token: @escaping () -> String? = { Keychain.get() }) {
    self.base = base; self.session = session; self.token = token
  }

  static let defaultSession: URLSession = {
    let c = URLSessionConfiguration.ephemeral          // no disk cache of financial responses
    c.timeoutIntervalForRequest = 20
    c.httpCookieStorage = nil
    c.urlCache = nil
    return URLSession(configuration: c)
  }()

  static var configuredBase: URL {
    let s = (Bundle.main.object(forInfoDictionaryKey: "VioiAPIBaseURL") as? String) ?? ""
    return URL(string: s.isEmpty ? "http://127.0.0.1:8787" : s)!
  }

  func send<T: Decodable>(_ method: String, _ path: String, body: (any Encodable)? = nil, as: T.Type = T.self) async throws -> T {
    let data = try await raw(method, path, body: body)
    do { return try JSONDecoder().decode(T.self, from: data) } catch { throw APIError(status: 502, code: "bad_response") }
  }

  @discardableResult
  func raw(_ method: String, _ path: String, body: (any Encodable)? = nil) async throws -> Data {
    guard let url = URL(string: path, relativeTo: base) else { throw APIError(status: 400, code: "invalid_request") }
    var req = URLRequest(url: url)
    req.httpMethod = method
    req.setValue("application/json", forHTTPHeaderField: "accept")
    if let t = token() { req.setValue("Bearer \(t)", forHTTPHeaderField: "authorization") }
    if let body { req.httpBody = try JSONEncoder().encode(body); req.setValue("application/json", forHTTPHeaderField: "content-type") }
    let (data, resp): (Data, URLResponse)
    do { (data, resp) = try await session.data(for: req) } catch { throw APIError(status: 0, code: "offline") }
    let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
    guard (200..<300).contains(status) else {
      let code = (try? JSONDecoder().decode([String: String].self, from: data))?["error"] ?? "error"
      throw APIError(status: status, code: code)
    }
    return data
  }
}

// MARK: - Contracts (subset of apps/web/lib/api.ts)

struct Household: Codable, Identifiable, Hashable { let id: String; let name: String; let kind: String; let role: String }
struct Me: Codable { struct User: Codable { let id: String; let displayName: String? }; let user: User; let households: [Household] }
struct Account: Codable, Identifiable, Hashable { let id: String; let name: String; let type: String; let currency: String; let `private`: Bool }
struct Summary: Codable {
  struct Category: Codable, Hashable { let accountId: String; let name: String; let type: String; let amount: Int }
  struct NetWorth: Codable { let assets: Int; let liabilities: Int; let net: Int }
  struct Budget: Codable, Identifiable { let id: String; let accountId: String; let limit: Int; let spent: Int; let remaining: Int; let over: Bool }
  struct Goal: Codable, Identifiable { let id: String; let name: String; let target: Int; let saved: Int; let percent: Int }
  let month: String; let income: Int; let expense: Int; let net: Int
  let categories: [Category]; let netWorth: NetWorth; let budgets: [Budget]; let goals: [Goal]
}
struct Entry: Codable, Identifiable {
  struct Line: Codable { let account_id: String; let debit: Int; let credit: Int }
  let id: String; let occurred_on: String; let memo: String?; let reverses_entry_id: String?; let lines: [Line]
}
struct AssetsOverview: Codable {
  struct NetWorth: Codable { let gross: Int; let debt: Int; let net: Int; let missing: Int }
  struct Asset: Codable, Identifiable { let id: String; let name: String; let kind: String; let status: String; let value: Int?; let ownership: String; let `private`: Bool }
  struct Loan: Codable, Identifiable { let id: String; let name: String; let principal: Int; let rate: String; let months: Int; let balance: Int? }
  let assets: [Asset]; let loans: [Loan]; let netWorth: NetWorth?   // null when totals exceed the safe range
}
struct QuickParse: Codable {
  struct Parsed: Codable { let kind: String; let amount: Int; let category: String?; let note: String? }
  struct Suggested: Codable { let id: String; let name: String }
  let parsed: Parsed?; let suggestedAccount: Suggested?; let source: String?
}
struct TransactionBody: Codable, Equatable {
  let kind: String; let amount: Int; let accountId: String; let otherAccountId: String; let occurredOn: String; let memo: String?; let idempotencyKey: String
}
