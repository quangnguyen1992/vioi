import SwiftUI

// MARK: Vioi Together

struct SplitGroupsResponse: Decodable { struct Group: Decodable, Identifiable { let id: String; let name: String; let archived: Bool }; let groups: [Group] }

struct TogetherView: View {
  var body: some View {
    Loaded<SplitGroupsResponse, _>(path: { "\($0.base)/splits" }) { r in
      List {
        Section {
          if r.groups.isEmpty { Text("Chưa có nhóm chia tiền nào.").foregroundStyle(Theme.textMuted) }
          ForEach(r.groups) { g in
            HStack { Text(g.name); Spacer(); if g.archived { Text("Đã lưu trữ").font(.footnote).foregroundStyle(Theme.textMuted) } }
          }
        } footer: { Text("Thêm khoản chi nhóm và xem cách thanh toán đơn giản nhất trên vioi.app. Phần này trên iPhone sắp có.") }
      }
    }
  }
}

// MARK: Vioi Plan

/// the month's summary and the accounts that name its budgets, fetched together so a budget never renders unnamed
struct PlanData { let summary: Summary; let accounts: [Account] }

struct PlanView: View {
  @Environment(AppModel.self) private var model
  @State private var month = Money.isoMonth()
  var body: some View {
    Loaded<PlanData, _>(key: month, fetch: { [month] m in
      async let a = m.loadAccounts()
      let s = try await m.api.send("GET", "\(m.base)/summary?month=\(month)", as: Summary.self)
      return await PlanData(summary: s, accounts: a)
    }) { r in
      let s = r.summary
      List {
        Section { MonthPicker(month: $month) }
        Section("Ngân sách") {
          if s.budgets.isEmpty { Text("Chưa đặt ngân sách cho tháng này.").foregroundStyle(Theme.textMuted) }
          ForEach(s.budgets) { b in
            VStack(alignment: .leading, spacing: 6) {
              let name = r.accounts.first { $0.id == b.accountId }?.name ?? "Danh mục"
              MoneyRow(label: name, value: "\(model.money(b.spent)) / \(model.money(b.limit))", icon: name)
              Meter(fraction: Double(b.spent) / Double(max(1, b.limit)), over: b.over)
              Text(b.over ? "Vượt \(model.money(-b.remaining))" : "Còn \(model.money(b.remaining))").font(.footnote).foregroundStyle(b.over ? Theme.negative : Theme.textMuted)
            }
          }
        }
        Section("Mục tiêu") {
          if s.goals.isEmpty { Text("Chưa có mục tiêu nào.").foregroundStyle(Theme.textMuted) }
          ForEach(s.goals) { g in
            VStack(alignment: .leading, spacing: 6) {
              MoneyRow(label: g.name, value: "\(g.percent)%")
              Meter(fraction: Double(g.percent) / 100)
              Text("\(model.money(g.saved)) / \(model.money(g.target))").font(.footnote).foregroundStyle(Theme.textMuted)
            }
          }
        }
      }
    }
  }
}

// MARK: Vioi Assets (with Vioi Loans)

struct AssetsView: View {
  @Environment(AppModel.self) private var model
  var body: some View {
    Loaded<AssetsOverview, _>(path: { "\($0.base)/assets" }) { o in
      List {
        Section("Tài sản ròng") {
          if let nw = o.netWorth {
            MoneyRow(label: "Tài sản", value: model.money(nw.gross))
            MoneyRow(label: "Các khoản nợ", value: model.money(nw.debt))
            MoneyRow(label: "Ròng", value: model.money(nw.net)).fontWeight(.semibold)
            if nw.missing > 0 { Text("\(nw.missing) mục chưa có giá trị nên chưa được tính.").font(.footnote).foregroundStyle(Theme.textMuted) }
          } else { Text("Tổng quá lớn nên chưa tính được.").foregroundStyle(Theme.textMuted) }
        }
        Section("Tài sản") {
          if o.assets.isEmpty { Text("Chưa có tài sản nào.").foregroundStyle(Theme.textMuted) }
          ForEach(o.assets) { a in MoneyRow(label: a.name, value: a.value.map { model.money($0) } ?? "Chưa có giá trị") }
        }
        Section {
          if o.loans.isEmpty { Text("Chưa có khoản vay nào.").foregroundStyle(Theme.textMuted) }
          ForEach(o.loans) { l in
            VStack(alignment: .leading, spacing: 2) {
              MoneyRow(label: l.name, value: l.balance.map { model.money($0) } ?? model.money(l.principal))
              Text("Lãi \(l.rate.replacingOccurrences(of: ".", with: ","))%/năm · \(l.months) tháng").font(.footnote).foregroundStyle(Theme.textMuted)
            }
          }
        } header: { Text("Khoản vay") } footer: { Text("Số liệu chỉ để tham khảo, không phải tư vấn tài chính.") }
      }
    }
  }
}
