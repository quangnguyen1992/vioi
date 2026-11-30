// App state: session, the selected book (household), privacy toggles and the offline outbox. Screens read
// from here and call the API through it; nothing here does money arithmetic.
import Foundation
import Observation
import SwiftUI

@MainActor @Observable
final class AppModel {
  enum Phase: Equatable { case signedOut, loading, ready, failed(String) }

  private(set) var api: APIClient
  /// "Xem thử không cần tài khoản": answered on the device by DemoServer, never the network or the keychain.
  private(set) var demo = UserDefaults.standard.bool(forKey: "vioi.demo") { didSet { UserDefaults.standard.set(demo, forKey: "vioi.demo") } }
  let outbox: Outbox
  let cache: LocalCache
  var phase: Phase = .signedOut
  var me: Me?
  var householdId: String? { didSet { UserDefaults.standard.set(householdId, forKey: "vioi.household") } }
  var hideAmounts = UserDefaults.standard.bool(forKey: "vioi.hideAmounts") { didSet { UserDefaults.standard.set(hideAmounts, forKey: "vioi.hideAmounts") } }
  var lockEnabled = UserDefaults.standard.bool(forKey: "vioi.lock") { didSet { UserDefaults.standard.set(lockEnabled, forKey: "vioi.lock") } }
  var locked = false
  var pending: [PendingTransaction] = []
  /// accounts of the selected book: live when online, the last copy on this device when not
  var accounts: [Account] = []
  var syncNote: String?
  /// Bumped after every successful write or sync, so screens reload.
  var revision = 0
  let plus = PlusStore()
  private var backgroundedAt: Date?

  init(api: APIClient = APIClient(base: APIClient.configuredBase), outbox: Outbox = .shared, cache: LocalCache = LocalCache()) {
    self.api = api; self.outbox = outbox; self.cache = cache
    if demo { self.api = AppModel.demoClient; phase = .loading }
    else if Keychain.get() != nil { phase = .loading; locked = lockEnabled }
  }

  private static var demoClient: APIClient { APIClient(base: DemoServer.base, session: DemoServer.session, token: { nil }) }

  /// Opens the synthetic book. Nothing is sent to a server and nothing is kept after leaving it.
  func startDemo() async {
    DemoServer.reset()
    api = AppModel.demoClient; demo = true; phase = .loading
    await start()
  }

  var household: Household? { me?.households.first { $0.id == householdId } ?? me?.households.first }
  var base: String { "/v1/households/\(household?.id ?? "")" }
  func money(_ n: Int, sign: Bool = false) -> String {
    hideAmounts ? Money.vnd(0, hidden: true) : (sign && n > 0 ? "+" : "") + Money.vnd(n)
  }

  // MARK: session

  func start() async {
    guard demo || Keychain.get() != nil else { phase = .signedOut; return }
    do {
      let m: Me = try await api.send("GET", "/v1/me")
      cache.save(m, as: "me")
      open(m)
      await refreshPending(); await sync()
    } catch let e as APIError where e.status == 401 {
      await signOutLocally()
    } catch let e as APIError where e.isOffline {
      // offline launch: open with the last known books so quick add still works; the outbox sends later
      if let m = cache.load(Me.self, "me") {
        open(m); await refreshPending()
        syncNote = "Đang ngoại tuyến. Vioi sẽ tự gửi khi có mạng."
      } else {
        phase = .failed("Chưa kết nối được Vioi. Kiểm tra mạng rồi thử lại nhé.")
      }
    } catch {
      phase = .failed((error as? LocalizedError)?.errorDescription ?? "Vioi đang gặp sự cố. Bạn thử lại sau ít phút nhé.")
    }
  }

  private func open(_ m: Me) {
    me = m
    let saved = UserDefaults.standard.string(forKey: "vioi.household")
    householdId = m.households.contains { $0.id == saved } ? saved : m.households.first?.id
    phase = .ready
    plus.listen(self)   // no-op in demo; delivers renewals and purchases left unfinished
  }

  /// Refreshes the selected book's accounts; without a connection keeps the last copy from this device.
  @discardableResult
  func loadAccounts() async -> [Account] {
    guard let hid = household?.id else { accounts = []; return [] }
    struct R: Decodable { let accounts: [Account] }
    if let r = try? await api.send("GET", "/v1/households/\(hid)/accounts", as: R.self) {
      cache.save(r.accounts, as: "accounts-\(hid)")
      if household?.id == hid { accounts = r.accounts }
      return r.accounts
    }
    let cached = cache.load([Account].self, "accounts-\(hid)") ?? []
    if household?.id == hid { accounts = cached }   // this book's copy, never another book's leftovers
    return cached
  }

  struct StartResponse: Decodable { let challengeId: String }
  struct VerifyResponse: Decodable { let token: String }

  func requestCode(email: String) async throws -> String {
    struct Body: Encodable { let email: String }
    let r: StartResponse = try await api.send("POST", "/v1/auth/email/start", body: Body(email: email))
    return r.challengeId
  }

  func verify(challengeId: String, email: String, code: String) async throws {
    struct Body: Encodable { let challengeId: String; let email: String; let code: String; let device: String; let client = "app" }
    let r: VerifyResponse = try await api.send("POST", "/v1/auth/email/verify",
      body: Body(challengeId: challengeId, email: email, code: code, device: UIDevice.current.model))
    Keychain.set(r.token)
    phase = .loading
    await start()
  }

  func signOut() async {
    _ = try? await api.raw("POST", "/v1/auth/logout")
    await signOutLocally()
  }

  /// Everything tied to the session leaves the device: token, queued items, quick-add ids, selection.
  private func signOutLocally() async {
    Keychain.delete()
    try? await outbox.clear()
    QuickAddDefaults.clear()
    cache.clear()
    UserDefaults.standard.removeObject(forKey: "vioi.household")
    if demo { demo = false; DemoServer.reset(); api = APIClient(base: APIClient.configuredBase) }
    plus.stop()
    me = nil; householdId = nil; pending = []; accounts = []; phase = .signedOut
  }

  // MARK: lock

  func didEnterBackground() { backgroundedAt = Date() }
  func willEnterForeground() async {
    if lockEnabled, let t = backgroundedAt, Date().timeIntervalSince(t) > BiometricLock.grace { locked = true }
    backgroundedAt = nil
    if phase == .ready { await refreshPending(); await sync() }
  }
  func unlock() async { if await BiometricLock.unlock() { locked = false } }

  // MARK: writes and sync

  /// Posts now when online; on no connection the item waits in the outbox and is sent later.
  func add(_ body: TransactionBody) async throws -> Bool {
    guard let hid = household?.id else { return false }
    do {
      try await api.raw("POST", "\(base)/transactions", body: body)
      revision += 1
      return true
    } catch let e as APIError where e.isOffline || e.status >= 500 || e.status == 429 || e.status == 408 {
      try await outbox.enqueue(householdId: hid, body: body)
      await refreshPending()
      return false
    }
  }

  func refreshPending() async { pending = await outbox.all() }

  func sync() async {
    let api = self.api
    let outcome = await outbox.flush { item in try await api.raw("POST", "/v1/households/\(item.householdId)/transactions", body: item.body) }
    await refreshPending()
    switch outcome {
    case .done: syncNote = nil; revision += 1
    case .offline: syncNote = "Đang ngoại tuyến. Vioi sẽ tự gửi khi có mạng."
    case .retryLater: syncNote = "Vioi chưa gửi được, sẽ thử lại sau."
    case .unauthenticated: await signOutLocally()
    }
  }

  func discard(_ id: String) async { try? await outbox.discard(id: id); await refreshPending() }
}
