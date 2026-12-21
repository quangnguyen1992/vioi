// Money on the client is display and input only: whole đồng (VND has no minor unit), always Int64-safe
// integers, never Double. All ledger arithmetic happens on the server (finance-core); the app formats it.
import Foundation

enum Money {
  /// 1234567 → "1.234.567 ₫"; hidden → "••• ₫". Negative values keep a real minus sign.
  static func vnd(_ amount: Int, hidden: Bool = false) -> String {
    if hidden { return "••• ₫" }
    let digits = String(amount.magnitude)
    var out = ""
    for (i, ch) in digits.enumerated() {
      if i > 0 && (digits.count - i) % 3 == 0 { out.append(".") }
      out.append(ch)
    }
    return (amount < 0 ? "−" : "") + out + " ₫"
  }

  /// User input to whole đồng: accepts "1.250.000", "1 250 000", "1250000", "1,5tr", "250k", "2 tỷ".
  /// Returns nil for anything ambiguous, zero, negative or above the API's safe-integer ceiling.
  static func parse(_ raw: String) -> Int? {
    var s = raw.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
      .replacingOccurrences(of: "₫", with: "").replacingOccurrences(of: "đ", with: "")
      .replacingOccurrences(of: "vnd", with: "").trimmingCharacters(in: .whitespaces)
    guard !s.isEmpty else { return nil }
    let units: [(String, Int)] = [("tỷ", 1_000_000_000), ("ty", 1_000_000_000), ("triệu", 1_000_000), ("trieu", 1_000_000),
                                  ("tr", 1_000_000), ("nghìn", 1_000), ("nghin", 1_000), ("ngàn", 1_000), ("k", 1_000)]
    for (suffix, mult) in units where s.hasSuffix(suffix) {
      let num = s.dropLast(suffix.count).trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
      // a unit suffix allows one decimal separator: "1,5tr" = 1.500.000
      guard num.range(of: #"^\d{1,4}(\.\d{1,3})?$"#, options: .regularExpression) != nil else { return nil }
      let parts = num.split(separator: ".", omittingEmptySubsequences: false)
      let whole = Int(parts[0])!, frac = parts.count > 1 ? String(parts[1]) : ""
      var fracValue = 0
      if !frac.isEmpty { fracValue = Int(frac)! * mult / Int(pow(10.0, Double(frac.count))) }
      return bounded(whole * mult + fracValue)
    }
    s = s.replacingOccurrences(of: " ", with: "")
    // plain number: dots or commas only as thousands separators in groups of three
    guard s.range(of: #"^\d{1,3}([.,]\d{3})*$|^\d+$"#, options: .regularExpression) != nil else { return nil }
    return Int(s.replacingOccurrences(of: ".", with: "").replacingOccurrences(of: ",", with: "")).flatMap(bounded)
  }

  private static func bounded(_ v: Int) -> Int? { (v > 0 && v <= 9_007_199_254_740_991) ? v : nil }

  /// Local calendar date as the API's yyyy-MM-dd.
  static func isoDay(_ date: Date = Date(), calendar: Calendar = .current) -> String {
    let c = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
  }
  /// "2026-11-30" or "2026-11-30T00:00:00.000Z" (the API serialises SQL dates as UTC midnight) → "30/11/2026".
  static func dayLabel(_ api: String) -> String {
    let parts = api.prefix(10).split(separator: "-")
    guard parts.count == 3 else { return api }
    return "\(parts[2])/\(parts[1])/\(parts[0])"
  }
  static func isoMonth(_ date: Date = Date(), calendar: Calendar = .current) -> String { String(isoDay(date, calendar: calendar).prefix(7)) }
}
