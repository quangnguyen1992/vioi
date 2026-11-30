import type { Metadata } from 'next';
import { CONTACT_EMAIL } from '../../../lib/site.ts';
import { ContactForm } from '../forms.tsx';

export const metadata: Metadata = { title: 'Hỗ trợ', description: 'Câu hỏi thường gặp và cách liên hệ với Vioi.' };

const FAQ = [
  ['Vioi có kết nối với tài khoản ngân hàng của tôi không?', 'Không. Bạn tự ghi khoản chi hoặc nhập tệp CSV tải từ ngân hàng. Vioi không hỏi và không lưu mật khẩu ngân hàng.'],
  ['Tôi đăng nhập bằng gì?', 'Bằng email. Vioi gửi một mã dùng một lần, bạn nhập mã là vào. Bạn có thể bật thêm ứng dụng xác thực (TOTP) cho chắc.'],
  ['Người khác trong sổ chung có thấy hết không?', 'Không. Mục bạn đánh dấu riêng tư chỉ mình bạn thấy, kể cả với chủ sổ.'],
  ['Tôi muốn xuất hoặc xoá dữ liệu của mình?', 'Bạn tự làm được trong ứng dụng web: đăng nhập tại vioi.app/app, mở Cài đặt & dữ liệu, rồi chọn Tải dữ liệu của tôi hoặc Xoá tài khoản. Xoá tài khoản không hoàn tác được, và nếu bạn là chủ duy nhất của một sổ chung thì cần chuyển quyền chủ sổ trước. Nếu không tự làm được, bạn gửi yêu cầu qua biểu mẫu bên dưới, chọn chủ đề Dữ liệu cá nhân và quyền riêng tư; Vioi sẽ xác nhận lại qua email trước khi xử lý.'],
  ['Lịch trả nợ trong Vioi có chính xác không?', 'Vioi tính theo đúng công thức dư nợ giảm dần hoặc trả đều, làm tròn đến đồng. Ngân hàng có thể tính khác một chút do phí, ngày trả hay lãi thả nổi, nên bạn dùng để tham khảo và đối chiếu với hợp đồng vay.'],
] as const;

export default function Support() {
  return (
    <div className="wrap doc">
      <h1>Hỗ trợ</h1>
      <p className="lede">Bạn cần gì, cứ hỏi. Vioi trả lời bằng email trong vài ngày làm việc.</p>
      <h2>Câu hỏi thường gặp</h2>
      {FAQ.map(([q, a]) => <details key={q} style={{ borderBottom: '1px solid var(--vi-border)', padding: 'var(--vi-space-3) 0' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{q}</summary><p style={{ marginBottom: 0 }}>{a}</p></details>)}
      <h2>Gửi tin nhắn</h2>
      <ContactForm />
      <p className="muted" style={{ marginTop: 'var(--vi-space-5)' }}>Hoặc viết thư tới <a className="textlink" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
    </div>
  );
}
