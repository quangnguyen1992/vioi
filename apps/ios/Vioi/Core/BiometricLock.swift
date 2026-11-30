// App lock: Face ID / Touch ID with the device passcode as fallback. Opt-in from the profile sheet; when on,
// the app asks again after it has been in the background for more than `grace` seconds.
import Foundation
import LocalAuthentication

enum BiometricLock {
  static let grace: TimeInterval = 60

  static var available: Bool { LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) }

  static var label: String {
    let c = LAContext(); _ = c.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
    switch c.biometryType { case .faceID: return "Face ID"; case .touchID: return "Touch ID"; case .opticID: return "Optic ID"; default: return "mật mã máy" }
  }

  static func unlock() async -> Bool {
    let c = LAContext(); c.localizedCancelTitle = "Để sau"
    return (try? await c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Mở khoá Vioi")) ?? false
  }
}
