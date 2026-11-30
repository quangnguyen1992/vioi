// Terms of use. Draft pending legal review (B6).
import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT_EMAIL, LEGAL } from '../../../lib/site.ts';

export const metadata: Metadata = { title: 'Điều khoản sử dụng', description: 'Điều khoản sử dụng Vioi trong giai đoạn thử nghiệm.' };

export default function Terms() {
  return (
    <article className="wrap doc">
      <h1>Điều khoản sử dụng</h1>
      <p className="stamp">Cập nhật ngày 30/11/2026</p>
      <p className="draft-note">Đây là bản nháp trong giai đoạn thử nghiệm, đang chờ rà soát pháp lý.</p>

      <h2>Vioi là gì</h2>
      <p>Vioi là công cụ giúp bạn ghi chép và theo dõi tài chính cá nhân, do {LEGAL.company} ({LEGAL.brand}) phát triển. Vioi không phải ngân hàng, ví điện tử hay tổ chức tín dụng, không giữ tiền và không thực hiện giao dịch thay bạn.</p>

      <h2>Không phải tư vấn tài chính</h2>
      <p>Lịch trả nợ, khả năng vay và các con số khác trong Vioi là ước tính dựa trên dữ liệu bạn nhập, để bạn tham khảo. Đây không phải tư vấn đầu tư, tư vấn vay hay cam kết của bất kỳ ngân hàng nào. Trước quyết định lớn, bạn nên đối chiếu với hợp đồng và hỏi ý kiến chuyên gia.</p>

      <h2>Tài khoản của bạn</h2>
      <ul>
        <li>Bạn từ 18 tuổi trở lên và cung cấp email của chính mình.</li>
        <li>Bạn giữ an toàn hộp thư và thiết bị dùng để đăng nhập.</li>
        <li>Khi mời người khác vào sổ chung, bạn chịu trách nhiệm về việc chia sẻ đó và có thể thu hồi bất cứ lúc nào.</li>
      </ul>

      <h2>Dùng đúng mục đích</h2>
      <p>Bạn không dùng Vioi để lưu nội dung trái pháp luật, dò quét hay tấn công hệ thống, hoặc truy cập dữ liệu của người khác. Vioi có thể tạm khoá tài khoản vi phạm sau khi thông báo cho bạn.</p>

      <h2>Giai đoạn thử nghiệm</h2>
      <p>Vioi đang thử nghiệm nên có thể thay đổi, tạm ngừng hoặc gặp lỗi. Vioi cố gắng giữ an toàn dữ liệu của bạn, nhưng bạn nên giữ bản gốc các giấy tờ quan trọng ở nơi khác.</p>

      <h2>Dữ liệu của bạn</h2>
      <p>Số liệu bạn nhập thuộc về bạn. Cách Vioi xử lý dữ liệu được nêu trong <Link href="/privacy" className="textlink">chính sách quyền riêng tư</Link>.</p>

      <h2>Liên hệ</h2>
      <p>Mọi câu hỏi về điều khoản, bạn gửi tới <a className="textlink" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
    </article>
  );
}
