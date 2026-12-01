import SwiftUI

struct OverviewView: View {
  @Environment(AppModel.self) private var model
  @State private var month = Money.isoMonth()

  var body: some View {
    Loaded<Summary, _>(path: { "\($0.base)/summary?month=\(month)" }, key: month) { s in
      List {
        Section {
          MonthPicker(month: $month)
          MoneyRow(label: "Thu", value: model.money(s.income))
          MoneyRow(label: "Chi", value: model.money(s.expense))
          MoneyRow(label: "Còn lại", value: model.money(s.net, sign: true), tone: s.net < 0 ? Theme.negative : Theme.positive)
          if s.income > 0 && !model.hideAmounts {
            let used = Double(s.expense) / Double(s.income)
            VStack(alignment: .leading, spacing: 6) {
              Meter(fraction: used, over: used > 1)
              Text(used > 1 ? "Chi vượt thu \(Int((used - 1) * 100))% trong tháng" : "Đã chi \(Int(used * 100))% số thu trong tháng")
                .font(.footnote).foregroundStyle(Theme.textMuted)
            }
          }
        }
        Section("Chi theo danh mục") {
          let cats = s.categories.filter { $0.type == "expense" && $0.amount > 0 }.sorted { $0.amount > $1.amount }
          if cats.isEmpty { Text("Chưa có khoản chi nào trong tháng này.").foregroundStyle(Theme.textMuted) }
          ForEach(cats, id: \.accountId) { c in MoneyRow(label: c.name, value: model.money(c.amount), icon: c.name) }
        }
        Section("Tài sản ròng") {
          MoneyRow(label: "Tài sản", value: model.money(s.netWorth.assets))
          MoneyRow(label: "Các khoản nợ", value: model.money(s.netWorth.liabilities))
          MoneyRow(label: "Ròng", value: model.money(s.netWorth.net)).fontWeight(.semibold)
        }
      }
    }
  }
}

struct MonthPicker: View {
  @Binding var month: String
  var body: some View {
    HStack {
      Button { month = shift(-1) } label: { Image(systemName: "chevron.left") }.accessibilityLabel("Tháng trước")
      Spacer()
      Text("Tháng \(month.suffix(2))/\(month.prefix(4))").font(.headline)
      Spacer()
      Button { month = shift(1) } label: { Image(systemName: "chevron.right") }.accessibilityLabel("Tháng sau")
    }.buttonStyle(.borderless)
  }
  private func shift(_ d: Int) -> String {
    var y = Int(month.prefix(4))!, m = Int(month.suffix(2))! + d
    if m < 1 { m = 12; y -= 1 } else if m > 12 { m = 1; y += 1 }
    return String(format: "%04d-%02d", y, m)
  }
}
