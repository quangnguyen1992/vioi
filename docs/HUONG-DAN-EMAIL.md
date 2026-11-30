# Hướng dẫn cài email cho Vioi (chủ dự án tự làm)

Cập nhật 30/11/2026. Bản tiếng Anh đầy đủ hơn nằm ở `docs/EMAIL-SETUP.md`.

**Trạng thái hiện tại (đã kiểm tra bằng `dig` và `vercel env ls`):**
- Đã có:
  - MX Google
  - SPF Google
  - DKIM Google
  - DKIM Resend (`resend._domainkey`)
  - Bản ghi trả thư `send.vioi.app`
  - Các biến `RESEND_API_KEY`, `VIOI_MAIL_FROM`, `VIOI_MAIL_REPLY_TO`, `CRON_SECRET`
- Còn thiếu:
  - DMARC
  - MX nhận thư `inbox.vioi.app` (chỉ cần khi làm hộp thư chứng từ)
  - `VIOI_UNSUBSCRIBE_SECRET`
  - `ANTHROPIC_API_KEY`

DNS của vioi.app nằm ở **Vercel** (nameserver `ns1/ns2.vercel-dns.com`), nên mọi bản ghi DNS đều sửa trong Vercel, không sửa ở nhà đăng ký tên miền.

## Bước 1. Tạo alias trong Google Workspace (khoảng 10 phút)

1. Vào admin.google.com, chọn **Thư mục > Người dùng**, rồi chọn hộp thư sẽ nhận thư, ví dụ hộp thư của bạn.
2. Chọn **Thêm email thay thế** (Alternate emails / alias) và thêm sáu địa chỉ sau:

   | Địa chỉ | Dùng cho | Cần người đọc trả lời? |
   |---|---|---|
   | hello@vioi.app | chào mừng, đạt mục tiêu, địa chỉ trả lời mặc định | Có |
   | accounts@vioi.app | lời mời sổ chung, cảnh báo ngân sách, nhắc hoá đơn, nhắc trả nợ | Thỉnh thoảng |
   | security@vioi.app | mã đăng nhập, đăng nhập mới, báo cáo DMARC | Có, nên theo dõi |
   | digest@vioi.app | bản tin hằng tuần | Hiếm |
   | support@vioi.app | phiếu hỗ trợ, trả lời hỗ trợ | Có |
   | billing@vioi.app | dự phòng cho thanh toán | Tuỳ |

3. Nếu muốn nhiều người cùng đọc, có thể tạo **Nhóm** (Groups) thay cho alias. Khi đó vào cài đặt nhóm, chọn **Ai có thể đăng bài: Bất kỳ ai trên web**. Nếu không, thư khách trả lời sẽ bị trả về.
4. Kiểm tra: từ Gmail cá nhân, gửi một thư tới support@vioi.app và xem thư có về hộp thư không.

## Bước 2. Xác minh domain trong Resend (khoảng 5 phút)

1. Vào resend.com, chọn **Domains**, rồi chọn `vioi.app`.
2. Nếu trạng thái là **Verified**: xong bước này.
3. Nếu là **Pending** hoặc **Failed**: so từng bản ghi Resend hiển thị với Vercel (Bước 3), rồi bấm **Verify DNS records**.
4. Không cần đăng ký riêng từng địa chỉ gửi. Domain đã xác minh thì gửi được từ hello@, security@ và các địa chỉ khác.

## Bước 3. Thêm DMARC trong Vercel (khoảng 3 phút)

1. Vào vercel.com, mở team **vnis-group**, chọn **Domains**, chọn `vioi.app`, rồi **DNS Records > Add**.
2. Nhập:
   - Type: `TXT`
   - Name: `_dmarc`
   - Value: `v=DMARC1; p=none; rua=mailto:security@vioi.app; adkim=r; aspf=r`
   - TTL: để mặc định
3. Sau khoảng 2 tuần, nếu báo cáo gửi về security@ không có nguồn lạ, đổi `p=none` thành `p=quarantine`.
4. **Không** thêm bản ghi `v=spf1` thứ hai. SPF ở gốc domain chỉ cần Google, vì Resend gửi qua `send.vioi.app` và bản ghi đó đã có SPF riêng.
5. Kiểm tra bằng lệnh sau (có kết quả là được):

```bash
dig +short TXT _dmarc.vioi.app
```

## Bước 4. Đặt biến môi trường trong Vercel

Bạn tự gõ giá trị. Không dán secret vào chat, không commit.

1. **`VIOI_UNSUBSCRIBE_SECRET`**: bắt buộc trước khi gửi bản tin, vì nó dùng cho link huỷ nhận tin.
   - Tạo giá trị ngẫu nhiên trong Terminal:

     ```bash
     openssl rand -base64 48
     ```

   - Thêm vào Vercel (lệnh sẽ hỏi giá trị, dán vào):

     ```bash
     vercel env add VIOI_UNSUBSCRIBE_SECRET production --scope vnis-group
     ```

   - Giữ cố định. Đổi giá trị này sẽ làm hỏng các link huỷ nhận tin đã gửi.
2. **`ANTHROPIC_API_KEY`**: cho tính năng gợi ý danh mục bằng AI. Tạo key ở console.anthropic.com và đặt hạn mức chi tiêu tháng, ví dụ 20 USD. Thêm bằng lệnh:

   ```bash
   vercel env add ANTHROPIC_API_KEY production --scope vnis-group
   ```

3. **Tuỳ chọn:** `VIOI_MAIL_LEGACY_SENDER=1` là công tắc khẩn cấp. Khi bật, mọi thư được gửi từ `VIOI_MAIL_FROM` như trước đây.
4. Biến môi trường chỉ có hiệu lực từ lần deploy sau. Hãy báo tôi để tôi deploy lại, hoặc chạy lệnh sau từ thư mục gốc repo:

   ```bash
   vercel deploy --prod --yes --scope vnis-group -A apps/web/vercel.json
   ```

## Bước 5. Nhận thư vào Resend (chỉ khi làm hộp thư chứng từ, chưa cần cho 1.0)

1. Trong Resend, mở **Receiving / Inbound** và thêm domain `inbox.vioi.app`.
2. Thêm vào Vercel DNS đúng bản ghi MX mà Resend hiển thị, với Name là `inbox`.
3. **Không** đổi MX của gốc `vioi.app`. Gốc domain vẫn nhận thư qua Google.

## Bước 6. Kiểm tra cuối

1. Đăng nhập vioi.app/app/dang-nhap bằng email thật của bạn, và kiểm tra mã đăng nhập đến từ security@vioi.app.
2. Trong Gmail, mở thư đó, chọn **Hiển thị bản gốc** (Show original). SPF, DKIM và DMARC phải đều là **PASS**.
3. Trả lời thư đó và xem thư trả lời có về hộp thư của bạn không.

## Việc chưa làm phía code (để biết)

- Hiện chỉ có mã đăng nhập được gửi thật. Các thư như chào mừng, nhắc ngân sách, bản tin đã có mẫu nhưng chưa được gắn với sự kiện trong sản phẩm.
- Chưa có webhook xử lý thư bị trả về (bounce) và báo spam từ Resend.
