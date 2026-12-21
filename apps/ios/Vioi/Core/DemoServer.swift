// "Xem thử không cần tài khoản": the app's own API contract answered on the device from synthetic data, so
// every screen behaves as it does signed in, and nothing leaves the phone. Plugged in as a URLProtocol on a
// private URLSession; the real client, keychain and outbox are never touched in this mode. Writes live in
// memory until the person leaves the demo. Totals are recomputed from the entries (whole đồng, Int only).
import Foundation

final class DemoServer: URLProtocol, @unchecked Sendable {
  static let base = URL(string: "https://demo.vioi.invalid")!
  static let session: URLSession = {
    let c = URLSessionConfiguration.ephemeral
    c.protocolClasses = [DemoServer.self]
    c.httpCookieStorage = nil; c.urlCache = nil
    return URLSession(configuration: c)
  }()
  static func reset() { lock.withLock { state = Store() } }

  private static let lock = NSLock()
  nonisolated(unsafe) private static var state = Store()

  override class func canInit(with request: URLRequest) -> Bool { request.url?.host == base.host }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func stopLoading() {}

  override func startLoading() {
    let url = request.url!, method = request.httpMethod ?? "GET"
    var body = request.httpBody
    if body == nil, let s = request.httpBodyStream { body = Data(reading: s) }
    let (status, json) = DemoServer.lock.withLock { DemoServer.state.handle(method: method, url: url, body: body) }
    let resp = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: ["content-type": "application/json"])!
    client?.urlProtocol(self, didReceive: resp, cacheStoragePolicy: .notAllowed)
    client?.urlProtocol(self, didLoad: (try? JSONSerialization.data(withJSONObject: json)) ?? Data("{}".utf8))
    client?.urlProtocolDidFinishLoading(self)
  }
}

private extension Data {
  init(reading s: InputStream) {
    self.init(); s.open(); defer { s.close() }
    var buf = [UInt8](repeating: 0, count: 4096)
    while s.hasBytesAvailable { let n = s.read(&buf, maxLength: buf.count); if n <= 0 { break }; append(buf, count: n) }
  }
}

/// The demo book. Ids are stable strings; dates are relative to today so the month always looks lived in.
private struct Store {
  struct Acct { let id, name, type: String }
  struct Line { let account: String; let debit, credit: Int }
  struct E { let id, day, memo: String; let lines: [Line] }

  let hid = "demo-book"
  let accounts: [Acct] = [
    .init(id: "a-cash", name: "Ví tiền mặt", type: "asset"), .init(id: "a-vcb", name: "Vietcombank", type: "asset"),
    .init(id: "a-visa", name: "Thẻ tín dụng", type: "liability"),
    .init(id: "c-food", name: "Ăn uống", type: "expense"), .init(id: "c-coffee", name: "Cà phê", type: "expense"),
    .init(id: "c-move", name: "Đi lại", type: "expense"), .init(id: "c-shop", name: "Mua sắm", type: "expense"),
    .init(id: "c-home", name: "Nhà cửa", type: "expense"), .init(id: "c-salary", name: "Lương", type: "income"),
  ]
  /// opening balances (not shown as entries): cash 2.500.000, bank 38.000.000, card owes 0
  let opening: [String: Int] = ["a-cash": 2_500_000, "a-vcb": 38_000_000]
  var entries: [E] = []
  var seq = 0

  init() {
    let cal = Calendar.current, today = Date()
    let dom = cal.component(.day, from: today)
    func day(_ back: Int) -> String { Money.isoDay(cal.date(byAdding: .day, value: -back, to: today)!) }
    // (days ago, memo, kind, amount, wallet, category); the first of each month is salary
    var rows: [(Int, String, String, Int, String, String)] = [
      (0, "Cà phê sáng", "expense", 45_000, "a-cash", "c-coffee"), (0, "Phở bò", "expense", 60_000, "a-cash", "c-food"),
      (1, "Grab đi làm", "expense", 72_000, "a-vcb", "c-move"), (1, "Cơm trưa", "expense", 55_000, "a-cash", "c-food"),
      (2, "Đi chợ cuối tuần", "expense", 640_000, "a-vcb", "c-food"), (3, "Cà phê với bạn", "expense", 90_000, "a-cash", "c-coffee"),
      (4, "Áo khoác", "expense", 890_000, "a-visa", "c-shop"), (5, "Xăng xe", "expense", 120_000, "a-cash", "c-move"),
      (6, "Tiền điện", "expense", 1_150_000, "a-vcb", "c-home"), (7, "Bún chả", "expense", 50_000, "a-cash", "c-food"),
      (9, "Internet", "expense", 250_000, "a-vcb", "c-home"), (11, "Ăn tối cả nhà", "expense", 780_000, "a-visa", "c-food"),
      (13, "Cà phê", "expense", 39_000, "a-cash", "c-coffee"), (16, "Sách", "expense", 210_000, "a-visa", "c-shop"),
      (20, "Tiền nhà", "expense", 6_500_000, "a-vcb", "c-home"), (24, "Đi chợ", "expense", 520_000, "a-vcb", "c-food"),
      (31, "Grab", "expense", 65_000, "a-vcb", "c-move"), (35, "Siêu thị", "expense", 1_240_000, "a-visa", "c-food"),
    ]
    rows.append((dom - 1, "Lương tháng này", "income", 25_000_000, "a-vcb", "c-salary"))
    rows.append((dom - 1 + 30, "Lương tháng trước", "income", 25_000_000, "a-vcb", "c-salary"))
    for r in rows.sorted(by: { $0.0 > $1.0 }) { _ = post(kind: r.2, amount: r.3, account: r.4, other: r.5, day: day(r.0), memo: r.1) }
  }

  mutating func post(kind: String, amount: Int, account: String, other: String, day: String, memo: String?) -> String {
    seq += 1
    let id = String(format: "demo-e-%04d", seq)
    let lines: [Line]
    switch kind {
    case "income": lines = [.init(account: account, debit: amount, credit: 0), .init(account: other, debit: 0, credit: amount)]
    case "transfer": lines = [.init(account: other, debit: amount, credit: 0), .init(account: account, debit: 0, credit: amount)]
    default: lines = [.init(account: other, debit: amount, credit: 0), .init(account: account, debit: 0, credit: amount)]
    }
    entries.append(.init(id: id, day: day, memo: memo ?? "", lines: lines))
    return id
  }

  func balance(_ a: Acct) -> Int {
    var n = opening[a.id] ?? 0
    for e in entries { for l in e.lines where l.account == a.id { n += a.type == "liability" ? l.credit - l.debit : l.debit - l.credit } }
    return n
  }

  mutating func handle(method: String, url: URL, body: Data?) -> (Int, Any) {
    let parts = url.path.split(separator: "/").map(String.init)   // v1, households, id, resource
    let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    func q(_ k: String) -> String? { query.first { $0.name == k }?.value }
    let obj = body.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]

    if parts == ["v1", "me"] {
      return (200, ["user": ["id": "demo-user", "displayName": "Bạn"], "households": [["id": hid, "name": "Sổ xem thử", "kind": "personal", "role": "owner"]]])
    }
    if parts == ["v1", "auth", "logout"] { return (204, [String: Any]()) }
    guard parts.count >= 4, parts[0] == "v1", parts[1] == "households", parts[2] == hid else { return (404, ["error": "not_found"]) }

    switch (method, parts[3]) {
    case ("GET", "accounts"):
      return (200, ["accounts": accounts.map { ["id": $0.id, "name": $0.name, "type": $0.type, "currency": "VND", "private": false] }])
    case ("GET", "entries"):
      let limit = Int(q("limit") ?? "") ?? 50
      let list = entries.sorted { ($0.day, $0.id) > ($1.day, $1.id) }.prefix(limit)
      return (200, ["entries": list.map { e in ["id": e.id, "occurred_on": e.day, "memo": e.memo, "reverses_entry_id": NSNull(),
        "lines": e.lines.map { ["account_id": $0.account, "debit": $0.debit, "credit": $0.credit] }] as [String: Any] }])
    case ("GET", "summary"):
      return (200, summary(month: q("month") ?? Money.isoMonth()))
    case ("GET", "assets"):
      let a = accounts.filter { $0.type == "asset" }.reduce(0) { $0 + balance($1) }
      return (200, ["assets": [["id": "demo-house", "name": "Căn hộ", "kind": "real_estate", "status": "owned", "value": 2_400_000_000, "ownership": "joint", "private": false],
                               ["id": "demo-bike", "name": "Xe máy", "kind": "vehicle", "status": "owned", "value": NSNull(), "ownership": "sole", "private": false]] as [[String: Any]],
                    "loans": [["id": "demo-loan", "name": "Vay mua nhà", "principal": 1_200_000_000, "rate": "7.5", "months": 240, "balance": 1_080_000_000]],
                    "netWorth": ["gross": 2_400_000_000 + a, "debt": 1_080_000_000, "net": 2_400_000_000 + a - 1_080_000_000, "missing": 1]] as [String: Any])
    case ("GET", "splits"):
      return (200, ["groups": [["id": "demo-g1", "name": "Đi Hội An", "archived": false], ["id": "demo-g2", "name": "Tiền nhà chung", "archived": false]]])
    case ("POST", "quick-parse"):
      return (200, quickParse((obj["text"] as? String) ?? ""))
    case ("POST", "transactions"):
      guard let kind = obj["kind"] as? String, let amount = obj["amount"] as? Int, amount > 0,
            let acc = obj["accountId"] as? String, let other = obj["otherAccountId"] as? String,
            accounts.contains(where: { $0.id == acc }), accounts.contains(where: { $0.id == other }) else { return (400, ["error": "invalid_account"]) }
      let id = post(kind: kind, amount: amount, account: acc, other: other, day: (obj["occurredOn"] as? String) ?? Money.isoDay(), memo: obj["memo"] as? String)
      return (201, ["entryId": id])
    default:
      return (404, ["error": "not_found"])
    }
  }

  func summary(month: String) -> [String: Any] {
    var byCat: [String: Int] = [:]
    for e in entries where e.day.hasPrefix(month) {
      for l in e.lines { guard let a = accounts.first(where: { $0.id == l.account }) else { continue }
        if a.type == "expense" { byCat[a.id, default: 0] += l.debit - l.credit }
        if a.type == "income" { byCat[a.id, default: 0] += l.credit - l.debit } }
    }
    let cats = accounts.filter { ($0.type == "expense" || $0.type == "income") && (byCat[$0.id] ?? 0) != 0 }
    let income = cats.filter { $0.type == "income" }.reduce(0) { $0 + byCat[$1.id]! }
    let expense = cats.filter { $0.type == "expense" }.reduce(0) { $0 + byCat[$1.id]! }
    let assets = accounts.filter { $0.type == "asset" }.reduce(0) { $0 + balance($1) }
    let debt = accounts.filter { $0.type == "liability" }.reduce(0) { $0 + balance($1) }
    let budgets: [(String, String, Int)] = [("demo-b1", "c-food", 3_000_000), ("demo-b2", "c-coffee", 400_000), ("demo-b3", "c-shop", 1_000_000)]
    return [
      "month": month, "income": income, "expense": expense, "net": income - expense,
      "categories": cats.sorted { byCat[$0.id]! > byCat[$1.id]! }.map { ["accountId": $0.id, "name": $0.name, "type": $0.type, "amount": byCat[$0.id]!] },
      "netWorth": ["assets": assets, "liabilities": debt, "net": assets - debt],
      "budgets": budgets.map { b in let s = byCat[b.1] ?? 0
        return ["id": b.0, "accountId": b.1, "limit": b.2, "spent": s, "remaining": b.2 - s, "over": s > b.2] as [String: Any] },
      "goals": [["id": "demo-goal", "name": "Quỹ du lịch Đà Lạt", "target": 10_000_000, "saved": 6_500_000, "percent": 65]],
    ]
  }

  /// Same idea as the server's quick parse, simplified: last token that reads as an amount, a keyword category.
  func quickParse(_ text: String) -> [String: Any] {
    let words = text.split(separator: " ").map(String.init)
    guard let i = words.lastIndex(where: { Money.parse($0) != nil }), let amount = Money.parse(words[i]) else { return ["parsed": NSNull(), "suggestedAccount": NSNull()] }
    let note = words.enumerated().filter { $0.offset != i }.map(\.element).joined(separator: " ")
    // fold accents so "pho" and "phở", "ca phe" and "cà phê" match alike, as people type both ways
    func fold(_ s: String) -> String { s.lowercased().replacingOccurrences(of: "đ", with: "d").folding(options: .diacriticInsensitive, locale: nil) }
    let lower = fold(note)
    let income = ["luong", "thuong"].contains { lower.contains($0) }
    let keys: [(String, [String])] = [("c-coffee", ["cà phê", "cafe", "trà sữa"]), ("c-move", ["grab", "xăng", "taxi", "xe"]),
      ("c-home", ["điện", "nước", "nhà", "internet"]), ("c-shop", ["áo", "giày", "mua"]), ("c-food", ["phở", "cơm", "bún", "ăn", "chợ"])]
    // history first, like the server: the latest entry whose memo has the same words (amounts and accents ignored)
    func key(_ s: String) -> String { fold(s).split(separator: " ").filter { Money.parse(String($0)) == nil }.joined(separator: " ") }
    let type = income ? "income" : "expense"
    let past = key(note).isEmpty ? nil : entries.sorted { ($0.day, $0.id) > ($1.day, $1.id) }
      .first { key($0.memo) == key(note) && $0.lines.contains { l in accounts.contains { $0.id == l.account && $0.type == type } } }
      .flatMap { e in e.lines.lazy.compactMap { l in self.accounts.first { $0.id == l.account && $0.type == type } }.first }
    let cat = past?.id ?? (income ? "c-salary" : keys.first { $0.1.contains { lower.contains(fold($0)) } }?.0)
    let acct = cat.flatMap { c in accounts.first { $0.id == c } }
    return ["parsed": ["kind": type, "amount": amount, "category": acct?.name ?? NSNull(), "note": note.isEmpty ? NSNull() : note] as [String: Any],
            "suggestedAccount": acct.map { ["id": $0.id, "name": $0.name] } ?? NSNull(),
            "source": (past != nil ? "history" : acct != nil ? "rules" : nil) as Any? ?? NSNull()]
  }
}
