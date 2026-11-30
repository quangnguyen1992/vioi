import Foundation
import Testing
@testable import Vioi

struct LocalCacheTests {
  private func cache() -> LocalCache { LocalCache(dir: FileManager.default.temporaryDirectory.appendingPathComponent("cache-\(UUID().uuidString)")) }
  private let acct = Account(id: "a1", name: "Ăn uống", type: "expense", currency: "VND", private: false)

  @Test func roundTrips() {
    let c = cache()
    c.save([acct], as: "accounts-0e221a91")
    #expect(c.load([Account].self, "accounts-0e221a91") == [acct])
  }

  @Test func missingIsNil() { #expect(cache().load([Account].self, "accounts-nope") == nil) }

  @Test(arguments: ["../me", "a/b", "", ".hidden", "x y"])
  func refusesUnsafeNames(_ name: String) {
    let c = cache()
    c.save([acct], as: name)
    #expect(c.load([Account].self, name) == nil)
  }

  @Test func clearRemovesEverything() {
    let c = cache()
    c.save([acct], as: "me"); c.clear()
    #expect(c.load([Account].self, "me") == nil)
  }
}
