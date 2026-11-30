import Foundation
import Testing
@testable import Vioi

struct MoneyTests {
  @Test func formats() {
    #expect(Money.vnd(1_234_567) == "1.234.567 ₫")
    #expect(Money.vnd(-45_000) == "−45.000 ₫")
    #expect(Money.vnd(0) == "0 ₫")
    #expect(Money.vnd(999) == "999 ₫")
    #expect(Money.vnd(5, hidden: true) == "••• ₫")
  }

  @Test(arguments: [("65000", 65_000), ("65.000", 65_000), ("1 250 000", 1_250_000), ("45k", 45_000), ("1,5tr", 1_500_000),
                    ("1.25 triệu", 1_250_000), ("2 tỷ", 2_000_000_000), ("250 nghìn", 250_000), ("12.000 ₫", 12_000), ("0,5k", 500)])
  func parsesValid(_ input: String, _ expected: Int) { #expect(Money.parse(input) == expected) }

  @Test(arguments: ["", "0", "abc", "1.5", "12.34", "-5", "1,2345tr", "tr", "0tr", "12345tr", "9999999999999999", "1.0000"])
  func rejectsAmbiguous(_ input: String) { #expect(Money.parse(input) == nil) }

  @Test func isoDates() {
    var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Asia/Ho_Chi_Minh")!
    let d = c.date(from: DateComponents(year: 2026, month: 3, day: 7))!
    #expect(Money.isoDay(d, calendar: c) == "2026-03-07")
    #expect(Money.isoMonth(d, calendar: c) == "2026-03")
  }

  @Test func dayLabels() {
    #expect(Money.dayLabel("2026-11-30") == "30/11/2026")
    #expect(Money.dayLabel("2026-11-30T00:00:00.000Z") == "30/11/2026")
    #expect(Money.dayLabel("bad") == "bad")
  }
}
