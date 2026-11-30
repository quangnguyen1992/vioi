// Semantic colours from brand/tokens.json (light and dark). Tokens.swift carries the raw palette; screens
// use these names only, so a token change never needs a screen change.
import SwiftUI
import UIKit

private func dynamic(_ light: UInt32, _ dark: UInt32) -> Color {
  func ui(_ hex: UInt32) -> UIColor {
    UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
  }
  return Color(UIColor { $0.userInterfaceStyle == .dark ? ui(dark) : ui(light) })
}

enum Theme {
  static let bg = dynamic(0xF5F3EA, 0x0F1D18)
  static let surface = dynamic(0xFFFFFF, 0x16291F)
  static let text = dynamic(0x252925, 0xEEF1E8)
  static let textMuted = dynamic(0x57685C, 0xA9B8AC)
  static let primary = dynamic(0x193C32, 0xDDF4A7)
  static let onPrimary = dynamic(0xFFFFFF, 0x0F1D18)
  static let accent = dynamic(0xDDF4A7, 0x2C4A3C)
  static let positive = dynamic(0x246342, 0x8FD3A6)
  static let negative = dynamic(0xA73F35, 0xF0A196)
  static let border = dynamic(0xD9DED3, 0x2A3F33)
}

/// Icon for a category, decided from its name with the same rules as the web and the API
/// (packages/finance-core/src/categorize.ts NAME_RULES): matched without diacritics, first rule wins.
enum CategoryIcon {
  private static let rules: [(String, String)] = [
    (#"ca phe|cafe|coffee|tra sua|tra chanh"#, "cup.and.saucer"),
    (#"an uong|an sang|an trua|an toi|com|bun|pho|nha hang|do an|thuc pham|an vat|\ban\b|food"#, "fork.knife"),
    (#"du lich|ve may bay|khach san|travel"#, "airplane"),
    (#"di lai|xang|grab|taxi|gui xe|xe buyt|\bxe\b|transport|ve tau"#, "car"),
    (#"dien thoai|internet|wifi|4g|cuoc"#, "iphone"),
    (#"hoa don|dien|nuoc|gas|bill|phi dich vu|quan ly"#, "bolt"),
    (#"nha|thue nha|tien nha|sua nha|noi that|home|rent"#, "house"),
    (#"mua sam|quan ao|giay|sieu thi|shopping|do dung"#, "bag"),
    (#"suc khoe|thuoc|benh vien|y te|kham|bao hiem"#, "cross.case"),
    (#"giao duc|hoc|sach|khoa hoc|truong"#, "book"),
    (#"giai tri|phim|game|nhac|the thao|gym"#, "ticket"),
    (#"qua|bieu|hieu hi|cuoi|sinh nhat|tu thien"#, "gift"),
    (#"con cai|tre em|em be|sua bot|\bcon\b"#, "figure.and.child.holdinghands"),
    (#"lam dep|cat toc|spa|my pham"#, "sparkle"),
    (#"luong|salary"#, "banknote"),
    (#"thuong|bonus|lai|co tuc|dau tu|hoa hong"#, "chart.line.uptrend.xyaxis"),
  ]
  private static let compiled = rules.compactMap { r in (try? NSRegularExpression(pattern: r.0)).map { ($0, r.1) } }

  static func plain(_ s: String) -> String {
    s.replacingOccurrences(of: "đ", with: "d").replacingOccurrences(of: "Đ", with: "D")
      .folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil).lowercased()
  }
  static func symbol(for name: String, income: Bool = false) -> String {
    let n = plain(name), range = NSRange(n.startIndex..., in: n)
    return compiled.first { $0.0.firstMatch(in: n, range: range) != nil }?.1 ?? (income ? "arrow.down.left" : "circle.grid.2x2")
  }
}

/// A category's icon on a soft round tile: quiet in the list, enough to find a row at a glance.
struct CategoryBadge: View {
  let name: String; var income = false
  var body: some View {
    Image(systemName: CategoryIcon.symbol(for: name, income: income))
      .font(.system(size: 14, weight: .medium))
      .foregroundStyle(income ? Theme.positive : Theme.primary)
      .frame(width: 30, height: 30)
      .background(Circle().fill(Theme.accent.opacity(income ? 0.55 : 0.8)))
      .accessibilityHidden(true)
  }
}
