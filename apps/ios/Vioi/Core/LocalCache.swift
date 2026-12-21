// Last-known copies of what the app needs to work without a connection: who is signed in, their books and
// each book's accounts (names and types only, never balances or entries). Written with complete file
// protection and excluded from backups, like the outbox; removed entirely on sign-out.
import Foundation

struct LocalCache: Sendable {
  let dir: URL

  init(dir: URL = LocalCache.defaultDir) { self.dir = dir }

  static var defaultDir: URL {
    FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("cache", isDirectory: true)
  }

  /// file names come from our own constants plus server ids; anything else is refused rather than escaped
  private func file(_ name: String) -> URL? {
    guard !name.isEmpty, name.allSatisfy({ $0.isLetter || $0.isNumber || $0 == "-" || $0 == "." }), !name.hasPrefix(".") else { return nil }
    return dir.appendingPathComponent(name + ".json")
  }

  func save<T: Encodable>(_ value: T, as name: String) {
    guard let url = file(name), let data = try? JSONEncoder().encode(value) else { return }
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    guard (try? data.write(to: url, options: [.atomic, .completeFileProtection])) != nil else { return }
    var u = url; var rv = URLResourceValues(); rv.isExcludedFromBackup = true
    try? u.setResourceValues(rv)
  }

  func load<T: Decodable>(_ type: T.Type, _ name: String) -> T? {
    guard let url = file(name), let data = try? Data(contentsOf: url) else { return nil }
    return try? JSONDecoder().decode(T.self, from: data)
  }

  func clear() { try? FileManager.default.removeItem(at: dir) }
}
