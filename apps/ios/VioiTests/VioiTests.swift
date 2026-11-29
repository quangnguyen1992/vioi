import XCTest
@testable import Vioi

final class VioiTests: XCTestCase {
  func testBundleIdentityMatchesStoreRecord() {
    XCTAssertEqual(Bundle.main.bundleIdentifier, "app.vioi.ios")
    XCTAssertEqual(Bundle(for: Self.self).bundleIdentifier, "app.vioi.ios.tests")
  }
  func testSpacingScaleIsMonotonic() {
    let s = [VioiSpace.s1, VioiSpace.s2, VioiSpace.s3, VioiSpace.s4, VioiSpace.s5, VioiSpace.s6]
    XCTAssertEqual(s, s.sorted())
  }
}
