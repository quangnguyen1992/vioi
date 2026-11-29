import SwiftUI

/// First screen of the 1.0 scaffold. Product screens (Tổng quan, Thu chi, Tài sản, Chia tiền, Kế hoạch)
/// land in M4 against the API contracts; until then the app holds no personal data.
struct WelcomeView: View {
  @Environment(\.colorScheme) private var scheme
  private var c: VioiSemantic { scheme == .dark ? .dark : .light }

  var body: some View {
    VStack(alignment: .leading, spacing: VioiSpace.s4) {
      Spacer()
      Text("Vioi")
        .font(.system(size: 56, weight: .bold, design: .serif))
        .foregroundStyle(c.textStrong)
        .accessibilityAddTraits(.isHeader)
      Text("welcome.slogan")
        .font(.system(.title2, design: .serif))
        .foregroundStyle(c.textStrong)
      Text("welcome.body")
        .font(.body)
        .foregroundStyle(c.textMuted)
      Spacer()
      Text("welcome.legal")
        .font(.footnote)
        .foregroundStyle(c.textMuted)
    }
    .padding(VioiSpace.s5)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(c.bg.ignoresSafeArea())
  }
}

#Preview { WelcomeView() }
