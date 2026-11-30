# Vioi pricing model theo giai đoạn (đề xuất, 30/11/2026)

Tài liệu này là đề xuất để chủ dự án quyết định, chưa phải cam kết công khai. Website và App Store chỉ được nêu một tính năng sau khi tính năng đó đã chạy thật. Các giá dưới đây khớp với bảng tạm tính trong `docs/BUSINESS.md`, đã chỉnh lại theo chi phí đo được và theo những gì 1.0 thực sự có.

## 1. Nguyên tắc

1. **Ghi chép luôn miễn phí.** Ghi tay không giới hạn, ngân sách, mục tiêu, chia tiền kèm VietQR, sổ chung, tài sản và khoản vay nhập tay, xuất và xoá dữ liệu. Đây là phần giữ chân người dùng và là lời hứa trên trang Bảng giá. Không bao giờ chuyển phần này sang trả phí.
2. **Thu phí ở những chỗ tốn tiền thật cho mỗi lần dùng**: AI, đọc hoá đơn, hộp thư nhận chứng từ, đồng bộ ngân hàng qua bên được cấp phép, dữ liệu bất động sản có bản quyền. Mỗi gói phải có biên lợi nhuận gộp từ 75% trở lên, sau phí Apple/Google và thuế.
3. **Hạn mức nằm ở máy chủ và chỉnh được** (như `AI_FREE_MONTHLY` / `AI_PLUS_MONTHLY` hiện tại), không nằm cứng trong app. Khi một tính năng chưa ra mắt thì hạn mức của nó không được xuất hiện ở bất kỳ đâu.
4. **Ít gói, khác nhau rõ ràng:** Miễn phí, Plus, Pro, Gia đình. Báo cáo bất động sản bán lẻ từng lần.
5. **Người ủng hộ sớm được giữ giá.** Khi tăng giá Plus, App Store Connect cho phép giữ giá cũ với người đang đăng ký. Nên chọn giữ giá cũ.

## 2. Chi phí cho mỗi đơn vị (ước tính, tỷ giá giả định 1 USD = 26.000đ)

| Thao tác | Chi phí mỗi lần | Cơ sở | Độ chắc chắn |
|---|---|---|---|
| Gợi ý danh mục bằng AI (Claude Haiku 5.5) | khoảng 2đ | khoảng 700 token vào, 30 token ra, giá $0,10 / $0,50 mỗi triệu token | Cao (giá công bố) |
| Đọc một hoá đơn (ảnh) | 10–200đ | Haiku khoảng 10đ, model mạnh hơn khoảng 200đ | Trung bình, cần đo trên bộ ảnh thật |
| Nhận một email chứng từ (Resend inbound) kèm AI phân loại | khoảng 50–150đ | | Thấp, cần xác nhận giá Resend |
| Đồng bộ một tài khoản ngân hàng mỗi tháng (SePay, NAPAS…) | chưa biết, giả định 5.000–20.000đ | | Chưa xác minh, cần báo giá và rà soát pháp lý |
| Một báo cáo bất động sản (dữ liệu có bản quyền, AI, geocoding) | chưa biết, giả định 15.000–40.000đ | | Chưa xác minh, chưa có hợp đồng dữ liệu |
| Chi phí cố định hiện tại (Vercel, Neon, Resend, Workspace, phí Apple Developer) | khoảng 2,0 triệu đ mỗi tháng | | Cao |

**Doanh thu thực nhận** ≈ giá niêm yết × 0,90 (thuế nhà thầu nước ngoài Apple khấu trừ, khoảng 10%) × 0,85 (phí Apple khi đã vào Small Business Program) ≈ **76% giá niêm yết**. Tỷ lệ thuế cần kế toán xác nhận. Google Play tương tự (15% cho gói đăng ký).

**Số thật từ ASC (30/11/2026):** Apple hiển thị mức thực nhận 24.852đ cho giá 29.000đ và 213.380đ cho giá 249.000đ, tức khoảng 85,7% giá niêm yết. Con số này cao hơn giả định 76% ở trên, nhiều khả năng vì Apple chưa khấu trừ thuế ở bước này. Các phép tính bên dưới vẫn giữ 76% để thận trọng, cho đến khi kế toán xác nhận.

Kết luận từ bảng: AI văn bản gần như không tốn tiền. Chi phí thật nằm ở **ngân hàng** và **dữ liệu bất động sản**, nên hai thứ này phải ở gói cao hoặc bán theo lần.

## 3. Lộ trình theo giai đoạn

### Giai đoạn 1: bản 1.0 (đang làm)
| | Miễn phí | **Plus (người ủng hộ sớm)** |
|---|---|---|
| Giá | 0đ | **29.000đ/tháng, 249.000đ/năm** (đã tạo trên ASC) |
| Có gì | Toàn bộ tính năng ghi chép, 30 gợi ý AI mỗi tháng | 300 gợi ý AI mỗi tháng, ủng hộ Vioi |

- **Mục tiêu:** kiểm chứng ai sẵn lòng trả tiền và đo tỷ lệ chuyển đổi. Không phải để có doanh thu.
- **Rủi ro:** Plus mỏng, App Review có thể hỏi theo guideline 3.1.2 (gói phải mang lại giá trị liên tục). Trang mua trong app đã nói rõ quyền lợi và có điều khoản, khôi phục giao dịch.

### Giai đoạn 2: khi có hộp thư chứng từ, đọc hoá đơn, bản tin, Phím tắt và Android (khoảng 3–6 tháng)
| | Miễn phí | **Plus** |
|---|---|---|
| Giá | 0đ | **49.000đ/tháng, 399.000đ/năm** (người đăng ký từ giai đoạn 1 giữ giá cũ) |
| AI | 30 | 300 |
| Đọc hoá đơn | 5/tháng | 60/tháng |
| Email chứng từ | 5/tháng | 60/tháng |
| Bản tin | hằng tháng | hằng tuần |
| Khác | | Tự động hoá qua Phím tắt và Apple Wallet (chỉ những gì đã test trên máy thật) |

- **Chi phí biến đổi tối đa mỗi người Plus:** khoảng 300×2 + 60×200 + 60×150 ≈ 22.000đ. Đây là trường hợp xấu nhất, người dùng trung bình dùng dưới 20%.
- **Doanh thu thực nhận mỗi tháng:** khoảng 37.000đ (gói tháng) hoặc 25.000đ (gói năm). Biên lợi nhuận gộp khi dùng trung bình vẫn trên 75%.
- **Lưu ý:** nếu đọc hoá đơn bằng Haiku đủ chính xác (khoảng 10đ một lần) thì nâng hạn mức Plus lên 150.

### Giai đoạn 3: khi có đồng bộ ngân hàng qua bên được cấp phép và tính năng tài sản nâng cao
| | Plus | **Pro** | **Gia đình** |
|---|---|---|---|
| Giá | 49.000đ / 399.000đ | **89.000đ/tháng, 699.000đ/năm** | **129.000đ/tháng, 999.000đ/năm** |
| AI / hoá đơn / email | 300 / 60 / 60 | 1.000 / 150 / 200 | dùng chung 2.000 / 300 / 400 |
| Ngân hàng | | tối đa 3 tài khoản | tối đa 6 tài khoản dùng chung |
| Tài sản | nhập tay | Dự báo dòng tiền, thử độ chịu đựng của khoản vay, lịch sử định giá | như Pro |
| Bất động sản | | 2 báo cáo mỗi năm, theo dõi tối đa 5 căn | 3 báo cáo mỗi năm |
| Thành viên | 1 | 1 | tối đa 5 người, mỗi người một danh tính riêng, mục riêng tư vẫn riêng |

- **Pro:** chi phí ngân hàng (giả định 3 × 10.000đ) cộng AI và dữ liệu khoảng 40.000đ, trên doanh thu thực khoảng 44.000–68.000đ, nên biên chỉ còn 40–55%. Vì vậy **chưa chốt giá Pro trước khi có báo giá ngân hàng.** Nếu mỗi tài khoản tốn từ 15.000đ/tháng trở lên, Pro nên là 119.000đ hoặc giới hạn 2 tài khoản.
- **Gia đình:** gắn với sổ chung đã có. Người trả tiền là chủ sổ, quyền lợi áp dụng cho thành viên trong sổ đó. Không dựa vào Apple Family Sharing, vì giao dịch Apple đang gắn với một tài khoản Vioi qua `appAccountToken`.

### Bán theo lần: báo cáo bất động sản
- **Một báo cáo:** 79.000đ. Đây là giao dịch mua trong app loại dùng một lần (consumable), máy chủ ghi nhận quyền dùng giống cách đang làm với Plus.
- **So sánh 3 căn:** 149.000đ.
- **Điều kiện bán:** chỉ khi đã có hợp đồng dữ liệu, được chuyên gia pháp lý và bất động sản rà soát (PROPERTY.md), và có đủ bằng chứng giá. Khi không đủ dữ liệu thì không thu tiền, hoặc tự động hoàn quyền dùng.

## 4. Kịch bản doanh thu (giai đoạn 2–3, giả định, chưa phải dự báo)

Giả định:
- Doanh thu trung bình mỗi người trả phí khoảng 45.000đ/tháng theo giá niêm yết (60% gói năm, 25% Plus tháng, 15% Pro hoặc Gia đình), tức khoảng 34.000đ thực nhận.
- Tỷ lệ trả phí 4%, nằm trong mục tiêu 4–7% của BUSINESS.md.

| Người dùng hoạt động mỗi tháng | Người trả phí | Doanh thu thực/tháng | Chi phí hạ tầng + biến đổi (ước tính) | Còn lại (chưa trừ lương) |
|---|---|---|---|---|
| 1.000 | 40 | 1,4 triệu | khoảng 2,5 triệu | -1,1 triệu |
| 10.000 | 400 | 13,6 triệu | khoảng 6 triệu | +7,6 triệu |
| 50.000 | 2.000 | 68 triệu | khoảng 20 triệu | +48 triệu |

Mỗi người dùng hoạt động mang về khoảng 1.360đ/tháng (4% × 34.000đ) và tốn khoảng 400đ biến đổi, trên nền 2 triệu cố định. Vậy hoà vốn hạ tầng ở khoảng 2.000–3.000 người dùng hoạt động. Muốn trả thêm một kỹ sư (khoảng 40 triệu/tháng) cần khoảng 45.000 người dùng hoạt động. Vì vậy tăng trưởng và giữ chân người dùng quan trọng hơn giá.

## 5. Việc cần làm để mô hình chạy được

1. **Plumbing:**
   - Bảng `entitlements` theo tính năng, thay cho `me_is_plus()`.
   - Hạn mức cho từng tính năng trong DB, giống `ai_usage`.
   - Gói Gia đình áp dụng theo sổ.
   - Hỗ trợ Google Play Billing cho Android và cổng thanh toán (VNPay, MoMo) cho người chỉ dùng web.
   - Cân nhắc RevenueCat khi có từ hai cửa hàng trở lên.
2. **Đo lường:**
   - Chi phí thật mỗi lần gọi AI hoặc đọc hoá đơn, ghi vào sổ chi phí vận hành (BUSINESS.md).
   - Tỷ lệ chuyển đổi, tỷ lệ huỷ, doanh thu trung bình mỗi người trả phí, theo từng nhóm người dùng.
3. **Thử giá:**
   - Phỏng vấn 20–30 người dùng thật trước giai đoạn 2.
   - Thử ưu đãi cho gói năm (mặc định trên trang mua đã là gói năm).
   - Không giảm giá ảo, không đếm ngược giả.
4. **Pháp lý và thuế:**
   - Kế toán xác nhận cách hạch toán doanh thu qua Apple: thuế nhà thầu, ghi nhận theo kỳ dịch vụ.
   - Điều khoản cho từng gói mới.
   - Chính sách hoàn tiền cho báo cáo bất động sản.

## 6. Quyết định chủ dự án cần đưa ra
- Đồng ý hướng "ghi chép miễn phí mãi mãi" và bốn gói như trên.
- ~~Có giữ giá 29.000đ/249.000đ cho người ủng hộ sớm khi tăng lên 49.000đ/399.000đ không.~~ **Đã quyết (30/11/2026): có.** Website và điều khoản nêu giá tương lai là "dự kiến"; người gia hạn liên tục giữ giá; hết hạn rồi đăng ký lại thì theo giá lúc đó. Khi tăng giá trên ASC phải chọn "preserve prices" cho từng lần đổi giá.
- Website (30/11/2026) đã hiện đủ bốn gói và báo cáo nhà đất; phần chưa có gắn "Sắp có", không có nút mua.
- Giá Pro chỉ chốt khi có báo giá ngân hàng. Giá báo cáo bất động sản chỉ chốt khi có hợp đồng dữ liệu.
