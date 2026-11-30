// Ids of the last wallet and category used, so the App Intent can file an expense without opening the app.
// Ids only, no names or amounts; they are useless without the session token in the Keychain.
import Foundation

struct QuickAddDefaults: Codable, Equatable {
  var householdId: String
  var accountId: String
  var categoryId: String

  private static let key = "vioi.quickAddDefaults"
  static func load(_ d: UserDefaults = .standard) -> QuickAddDefaults? {
    d.data(forKey: key).flatMap { try? JSONDecoder().decode(QuickAddDefaults.self, from: $0) }
  }
  func save(_ d: UserDefaults = .standard) { d.set(try? JSONEncoder().encode(self), forKey: Self.key) }
  static func clear(_ d: UserDefaults = .standard) { d.removeObject(forKey: key) }
}
