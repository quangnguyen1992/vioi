// Vioi Money: quick add (Vietnamese text → parse → confirm), recent entries, and anything still waiting
// in the offline outbox.
import SwiftUI

struct EntriesResponse: Decodable { let entries: [Entry] }
/// entries and the accounts that name them, fetched together so a row never renders without its category
/// `entries` is nil when there is no connection: the tab still opens so queued items stay visible
struct MoneyData { let entries: [Entry]?; let accounts: [Account] }

struct MoneyView: View {
  @Environment(AppModel.self) private var model
  @State private var adding = false

  var body: some View {
    Loaded<MoneyData, _>(fetch: { m in
      async let a = m.loadAccounts()
      do {
        let e = try await m.api.send("GET", "\(m.base)/entries?limit=50", as: EntriesResponse.self)
        return await MoneyData(entries: e.entries, accounts: a)
      } catch let e as APIError where e.isOffline {
        return await MoneyData(entries: nil, accounts: a)
      }
    }) { r in
      List {
        if !model.pending.isEmpty {
          Section {
            ForEach(model.pending) { p in
              VStack(alignment: .leading, spacing: 4) {
                MoneyRow(label: p.body.memo ?? "Khoản chi", value: model.money(p.body.amount))
                if let f = p.failure { Text(f).font(.footnote).foregroundStyle(Theme.negative) }
                else { Text("Chờ gửi").font(.footnote).foregroundStyle(Theme.textMuted) }
              }
              .swipeActions { Button("Bỏ", role: .destructive) { Task { await model.discard(p.id) } } }
            }
          } header: { Text("Chưa gửi") } footer: { Text("Vioi tự gửi khi có mạng. Mỗi khoản chỉ được ghi một lần.") }
        }
        Section("Giao dịch gần đây") {
          if let entries = r.entries {
            if entries.isEmpty { Text("Chưa có giao dịch nào.").foregroundStyle(Theme.textMuted) }
            ForEach(entries) { e in EntryRow(entry: e, accounts: r.accounts) }
          } else {
            Text("Cần có mạng để xem giao dịch. Bạn vẫn ghi khoản chi được, Vioi gửi sau.").foregroundStyle(Theme.textMuted)
          }
        }
      }
    }
    .toolbar {
      ToolbarItem(placement: .topBarLeading) {
        Button { adding = true } label: { Label("Thêm khoản chi", systemImage: "plus") }
      }
    }
    // the sheet also opens offline (with the last known accounts), so the outbox can take the entry
    .task { if model.accounts.isEmpty { await model.loadAccounts() } }
    .sheet(isPresented: $adding) { QuickAddSheet() }
  }
}

struct EntryRow: View {
  @Environment(AppModel.self) private var model
  let entry: Entry; let accounts: [Account]
  var body: some View {
    // the category side of the entry names it; the money side gives the sign
    let byId = Dictionary(uniqueKeysWithValues: accounts.map { ($0.id, $0) })
    let category = entry.lines.compactMap { byId[$0.account_id] }.first { $0.type == "expense" || $0.type == "income" }
    let amount = entry.lines.map { max($0.debit, $0.credit) }.max() ?? 0
    let income = category?.type == "income"
    HStack(spacing: 12) {
      if let category { CategoryBadge(name: category.name, income: income) }
      else { Image(systemName: "arrow.left.arrow.right").font(.system(size: 14, weight: .medium)).foregroundStyle(Theme.textMuted).frame(width: 30, height: 30).accessibilityHidden(true) }
      VStack(alignment: .leading, spacing: 2) {
        HStack { Text(entry.memo ?? category?.name ?? "Giao dịch").foregroundStyle(Theme.text).lineLimit(1); Spacer()
          Text(model.money(income ? amount : -amount)).monospacedDigit().foregroundStyle(income ? Theme.positive : Theme.text) }
        Text("\(category?.name ?? "Chuyển khoản") · \(Money.dayLabel(entry.occurred_on))")
          .font(.footnote).foregroundStyle(Theme.textMuted)
      }
    }
  }
}

struct QuickAddSheet: View {
  @Environment(AppModel.self) private var model
  @Environment(\.dismiss) private var dismiss
  @State private var text = ""
  @State private var amount = ""
  @State private var memo = ""
  @State private var accountId = ""
  @State private var categoryId = ""
  @State private var key = UUID().uuidString            // fixed while the sheet is open: a retry never posts twice
  @State private var busy = false
  @State private var error: String?
  @State private var hint: String?

  /// refreshed when the sheet opens, so a wallet or category just created on the web shows up; offline it is
  /// the last copy kept on this device
  private var accounts: [Account] { model.accounts }
  private var wallets: [Account] { accounts.filter { $0.type == "asset" || $0.type == "liability" } }
  private var categories: [Account] { accounts.filter { $0.type == "expense" } }
  private var parsed: Int? { Money.parse(amount) }

  var body: some View {
    NavigationStack {
      Form {
        Section {
          TextField("cà phê 45k", text: $text).onSubmit { Task { await parse() } }.submitLabel(.done)
        } footer: { Text("Gõ như khi nhắn tin, Vioi điền sẵn số tiền và danh mục.") }
        Section {
          TextField("Số tiền", text: $amount).keyboardType(.numbersAndPunctuation)
          if !amount.isEmpty { Text(parsed.map { Money.vnd($0) } ?? "Số tiền chưa hợp lệ").font(.footnote).foregroundStyle(parsed == nil ? Theme.negative : Theme.textMuted) }
          Picker("Từ ví", selection: $accountId) { Text("Chọn").tag(""); ForEach(wallets) { Text($0.name).tag($0.id) } }
          Picker("Danh mục", selection: $categoryId) { Text("Chọn").tag(""); ForEach(categories) { c in Label(c.name, systemImage: CategoryIcon.symbol(for: c.name)).tag(c.id) } }
          if let hint { Text(hint).font(.footnote).foregroundStyle(Theme.textMuted) }
          TextField("Ghi chú", text: $memo)
        }
        if wallets.isEmpty || categories.isEmpty {
          Section { Text("Hãy tạo ví và danh mục chi trên vioi.app trước.").foregroundStyle(Theme.textMuted) }
        }
        if let error { Section { Text(error).foregroundStyle(Theme.negative) } }
      }
      .navigationTitle("Thêm khoản chi").navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Hủy") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) { Button("Lưu") { Task { await save() } }.disabled(busy || parsed == nil || accountId.isEmpty || categoryId.isEmpty) }
      }
      .task {
        let d = QuickAddDefaults.load()
        if d?.householdId == model.household?.id { accountId = d?.accountId ?? ""; categoryId = d?.categoryId ?? "" }
        await model.loadAccounts()
        // drop remembered ids the book no longer has, then preselect the only wallet
        if !wallets.contains(where: { $0.id == accountId }) { accountId = "" }
        if !categories.contains(where: { $0.id == categoryId }) { categoryId = "" }
        if accountId.isEmpty, wallets.count == 1 || model.demo, let w = wallets.first { accountId = w.id }
      }
    }
  }

  private func parse() async {
    struct Body: Encodable { let text: String }
    guard let r = try? await model.api.send("POST", "\(model.base)/quick-parse", body: Body(text: text), as: QuickParse.self), let p = r.parsed else {
      if let n = Money.parse(text) { amount = String(n) }   // offline: at least the number
      return
    }
    amount = String(p.amount); memo = p.note ?? p.category ?? memo
    if let s = r.suggestedAccount, categories.contains(where: { $0.id == s.id }) {
      categoryId = s.id
      hint = switch r.source {
        case "history": "Như lần trước bạn ghi. Đổi nếu chưa đúng."
        case "ai": "AI gợi ý danh mục \(s.name). Hãy kiểm tra lại."
        default: "Vioi gợi ý \(s.name). Đổi nếu chưa đúng."
      }
    } else { hint = nil }
  }

  private func save() async {
    guard let n = parsed, let hid = model.household?.id else { return }
    busy = true; error = nil; defer { busy = false }
    let body = TransactionBody(kind: "expense", amount: n, accountId: accountId, otherAccountId: categoryId,
                               occurredOn: Money.isoDay(), memo: memo.isEmpty ? nil : memo, idempotencyKey: key)
    do {
      _ = try await model.add(body)
      QuickAddDefaults(householdId: hid, accountId: accountId, categoryId: categoryId).save()
      dismiss()
    } catch { self.error = (error as? LocalizedError)?.errorDescription }
  }
}
