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
