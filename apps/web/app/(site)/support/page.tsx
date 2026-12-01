// Support: answers first, the contact form beside them. The questions are native <details> so they work without
// JavaScript; where the browser supports it, opening one eases its height instead of snapping.
import type { Metadata } from 'next';
import { CONTACT_EMAIL } from '../../../lib/site.ts';
import { ContactForm } from '../forms.tsx';

export const metadata: Metadata = { title: 'Hỗ trợ', description: 'Câu hỏi thường gặp và cách liên hệ với Vioi.' };

const FAQ = [
  ['Vioi có kết nối với tài khoản ngân hàng của tôi không?', 'Chưa. Hiện bạn tự ghi khoản chi hoặc nhập tệp sao kê CSV tải từ ngân hàng. Kết nối ngân hàng (Vioi Connect) đang được phát triển. Vioi không hỏi và không lưu mật khẩu ngân hàng.'],
  ['Tôi đăng nhập bằng gì?', 'Bằng email. Vioi gửi một mã xác thực dùng một lần, bạn nhập mã để đăng nhập. Bạn có thể bật thêm ứng dụng xác thực để tăng bảo mật.'],
  ['Người khác trong sổ chung có thấy hết không?', 'Không. Mục bạn đánh dấu riêng tư chỉ mình bạn thấy, kể cả với chủ sổ.'],
  ['Tôi muốn xuất hoặc xóa dữ liệu của mình?', 'Bạn tự làm được trong ứng dụng web: đăng nhập tại vioi.app/app, mở Cài đặt & dữ liệu, rồi chọn Tải dữ liệu của tôi hoặc Xóa tài khoản. Xóa tài khoản không hoàn tác được, và nếu bạn là chủ duy nhất của một sổ chung thì cần chuyển quyền chủ sổ trước. Nếu không tự làm được, bạn gửi yêu cầu qua biểu mẫu bên cạnh, chọn chủ đề Dữ liệu cá nhân và quyền riêng tư; Vioi sẽ xác nhận lại qua email trước khi xử lý.'],
  ['Lịch trả nợ trong Vioi có chính xác không?', 'Vioi tính theo đúng phương thức dư nợ giảm dần hoặc trả góp đều hằng tháng, làm tròn đến đồng. Ngân hàng có thể tính khác một chút do phí, ngày trả hay lãi suất thả nổi, nên bạn hãy dùng kết quả để tham khảo và đối chiếu với hợp đồng vay.'],
] as const;

export default function Support() {
  return (
    <>
      <header className="wrap page-hero">
        <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Hỗ trợ</p>
        <h1 className="rise" style={{ ['--d' as string]: 1 }}>Vioi có thể giúp gì cho bạn?</h1>
        <p className="lede rise" style={{ ['--d' as string]: 2 }}>Nhiều câu đã có lời đáp ngay bên dưới. Nếu chưa tìm thấy câu trả lời, bạn hãy nhắn cho Vioi; Vioi sẽ trả lời qua email trong vài ngày làm việc.</p>
      </header>

      <div className="wrap support-grid">
        <section aria-labelledby="faq-h" className="rise" style={{ ['--d' as string]: 3 }}>
          <h2 id="faq-h">Câu hỏi thường gặp</h2>
          <div className="faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary><span>{q}</span><i aria-hidden="true" /></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <aside className="contact-card rise" style={{ ['--d' as string]: 4 }} aria-labelledby="ct-h">
          <h2 id="ct-h">Gửi tin nhắn</h2>
          <ContactForm />
          <p className="muted ct-alt">Hoặc viết thư tới <a className="textlink" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
        </aside>
      </div>
    </>
  );
}
