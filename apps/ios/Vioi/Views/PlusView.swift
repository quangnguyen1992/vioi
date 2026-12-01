// Vioi Plus, sold through Apple's own subscription sheet (prices, renewal terms, restore and policy links come
// from StoreKit, so they always match the App Store). Every purchase is tied to this Vioi account through
// appAccountToken; the API decides the plan after verifying Apple's signature.
import StoreKit
import SwiftUI

struct PlusView: View {
  @Environment(AppModel.self) private var model
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let store = model.plus
    SubscriptionStoreView(productIDs: PlusStore.productIds) {
      VStack(alignment: .leading, spacing: 12) {
        Text("Vioi Plus").font(.largeTitle.weight(.semibold)).foregroundStyle(Theme.primary)
        Text("Dành cho người dùng Vioi mỗi ngày và muốn ủng hộ Vioi phát triển lâu dài.")
          .font(.body).foregroundStyle(.secondary)
        VStack(alignment: .leading, spacing: 8) {
          Feature(icon: "sparkles", text: "300 lượt gợi ý danh mục bằng AI mỗi tháng (bản miễn phí: 30)")
          Feature(icon: "heart", text: "Ủng hộ Vioi tiếp tục không quảng cáo và không bán dữ liệu của bạn")
          Feature(icon: "checkmark.seal", text: "Mọi tính năng ghi chép, ngân sách, tài sản vẫn miễn phí")
        }.padding(.top, 4)
        Text("Gợi ý AI chạy khi bạn bật trong Tài khoản > Gợi ý danh mục bằng AI.")
          .font(.footnote).foregroundStyle(.secondary)
      }
      .padding(.horizontal, 24).padding(.vertical, 16)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .subscriptionStoreControlStyle(.prominentPicker)
    .subscriptionStoreButtonLabel(.multiline)
    .storeButton(.visible, for: .restorePurchases)
    .storeButton(.visible, for: .policies)
    .subscriptionStorePolicyDestination(url: URL(string: "https://vioi.app/terms")!, for: .termsOfService)
    .subscriptionStorePolicyDestination(url: URL(string: "https://vioi.app/privacy")!, for: .privacyPolicy)
    .inAppPurchaseOptions { _ in
      // ties the subscription to this Vioi account; without it the API refuses the purchase
      if let t = store.token(model) { [.appAccountToken(t)] } else { [] }
    }
    .onInAppPurchaseCompletion { _, result in
      if case .success(.success(let v)) = result {
        await store.deliver(v, model)
        if store.plan?.isPlus == true { dismiss() }
      }
    }
    .disabled(store.token(model) == nil)   // never sell a subscription that cannot be tied to this account
    .tint(Theme.primary)
    .safeAreaInset(edge: .top) {
      if let m = store.message {
        Text(m).font(.footnote).padding(12).frame(maxWidth: .infinity, alignment: .leading)
          .background(.yellow.opacity(0.15), in: .rect(cornerRadius: 10)).padding(.horizontal, 16)
      }
    }
    .onAppear { store.message = nil }
  }

  private struct Feature: View {
    let icon: String; let text: String
    var body: some View {
      Label { Text(text).font(.subheadline) } icon: { Image(systemName: icon).foregroundStyle(Theme.primary) }
    }
  }
}

/// The plan row in the account sheet: current plan, AI use this month, and the way to Plus or to manage it.
struct PlanSection: View {
  @Environment(AppModel.self) private var model
  @State private var showPlus = false
  @State private var manage = false
  @State private var restoring = false

  var body: some View {
    let store = model.plus
    Section {
      if let p = store.plan {
        LabeledContent("Gói hiện tại", value: p.isPlus ? "Vioi Plus" + (p.sandbox ? " (thử)" : "") : "Miễn phí")
        if p.isPlus, let d = p.expiry {
          LabeledContent("Gia hạn hoặc hết hạn", value: d.formatted(date: .abbreviated, time: .omitted))
        }
        LabeledContent("Gợi ý AI tháng này", value: "\(p.ai.used)/\(p.ai.limit)")
        if p.isPlus { Button("Quản lý gói") { manage = true } }
        else { Button("Xem Vioi Plus") { showPlus = true } }
      } else {
        ProgressView().frame(maxWidth: .infinity)
      }
      Button(restoring ? "Đang khôi phục…" : "Khôi phục giao dịch mua") {
        Task { restoring = true; await store.restore(model); restoring = false }
      }.disabled(restoring)
    } header: { Text("Gói") } footer: {
      if let m = store.message { Text(m) }
      else { Text("Gói Plus tự động gia hạn qua Apple. Bạn có thể hủy bất cứ lúc nào trong Cài đặt > Apple ID > Đăng ký.") }
    }
    .task { await store.refresh(model) }
    .sheet(isPresented: $showPlus, onDismiss: { Task { await store.refresh(model) } }) { PlusView() }
    .manageSubscriptionsSheet(isPresented: $manage)
  }
}
